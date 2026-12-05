mod assets;
mod opf;

use sha2::{Digest, Sha256};
use std::collections::{HashMap, HashSet};
use std::fs::File;
use std::io::Read;
use std::path::Path;

use crate::infra::parser::html_converter::{html_to_reader_text, HtmlTagInfo};
use crate::infra::parser::security::{decode_text_bytes, strip_html_tags, MAX_DECOMPRESSED_BYTES};

use assets::{
    extract_zip_images, is_boilerplate_spine_item, is_usable_chapter_title, resolve_cover_url,
};
pub use opf::{extract_tag_content, normalize_zip_path, parse_nav_titles, parse_ncx_titles};
use opf::{extract_attr, parse_nav_toc, parse_ncx_toc, parse_opf_details, TocEntry};

#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
pub struct ParsedBook {
    pub title: String,
    pub author: String,
    pub format: String,
    pub cover_url: Option<String>,
    pub isbn: Option<String>,
    pub publisher: Option<String>,
    pub description: Option<String>,
    pub word_count: usize,
    pub chapters: Vec<serde_json::Value>,
}

fn locate_opf_path(
    zip: &mut zip::ZipArchive<File>,
    all_zip_names: &HashSet<String>,
) -> String {
    if let Ok(mut container_file) = zip.by_name("META-INF/container.xml") {
        let mut container_xml = String::new();
        if Read::take(&mut container_file, 2 * 1024 * 1024)
            .read_to_string(&mut container_xml)
            .is_ok()
        {
            if let Some(fp) = extract_attr(&container_xml, "full-path") {
                return normalize_zip_path("", &fp);
            }
        }
    }
    all_zip_names
        .iter()
        .find(|n| n.to_lowercase().ends_with(".opf"))
        .cloned()
        .unwrap_or_default()
}

fn load_toc_entries(
    zip: &mut zip::ZipArchive<File>,
    nav_path: Option<&str>,
    ncx_path: Option<&str>,
    all_zip_names: &HashSet<String>,
    lower_to_actual: &HashMap<String, String>,
) -> HashMap<String, Vec<TocEntry>> {
    let mut by_path: HashMap<String, Vec<TocEntry>> = HashMap::new();
    let resolve = |rel: &str| -> Option<String> {
        if all_zip_names.contains(rel) {
            Some(rel.to_string())
        } else {
            lower_to_actual.get(&rel.to_lowercase()).cloned()
        }
    };

    let mut parsed: Vec<TocEntry> = Vec::new();
    if let Some(actual_nav) = nav_path.and_then(resolve) {
        let n_dir = actual_nav.rfind('/').map(|i| &actual_nav[..=i]).unwrap_or("");
        if let Ok(mut n_file) = zip.by_name(&actual_nav) {
            let mut n_raw = Vec::new();
            if Read::take(&mut n_file, 10 * 1024 * 1024).read_to_end(&mut n_raw).is_ok() {
                parsed = parse_nav_toc(&decode_text_bytes(&n_raw), n_dir);
            }
        }
    }
    if parsed.is_empty() {
        if let Some(actual_ncx) = ncx_path.and_then(resolve) {
            let ncx_dir = actual_ncx.rfind('/').map(|i| &actual_ncx[..=i]).unwrap_or("");
            if let Ok(mut ncx_file) = zip.by_name(&actual_ncx) {
                let mut ncx_raw = Vec::new();
                if Read::take(&mut ncx_file, 10 * 1024 * 1024).read_to_end(&mut ncx_raw).is_ok() {
                    parsed = parse_ncx_toc(&decode_text_bytes(&ncx_raw), ncx_dir);
                }
            }
        }
    }

    for mut entry in parsed {
        let actual = resolve(&entry.path).unwrap_or_else(|| entry.path.clone());
        entry.path = actual.clone();
        by_path.entry(actual).or_default().push(entry);
    }
    by_path
}

fn find_anchor_offset(html: &str, fragment: &str) -> Option<usize> {
    for attr in ["id", "name"] {
        for quote in ['"', '\''] {
            let needle = format!("{attr}={quote}{fragment}{quote}");
            if let Some(pos) = html.find(&needle) {
                return html[..pos].rfind('<').or(Some(pos));
            }
        }
    }
    None
}

fn split_html_by_toc<'a>(html: &'a str, entries: &[TocEntry]) -> Vec<(&'a str, Option<String>, usize)> {
    if entries.len() <= 1 {
        let first = entries.first();
        return vec![(html, first.map(|e| e.title.clone()), first.map(|e| e.level).unwrap_or(0))];
    }
    let mut anchors: Vec<(usize, String, usize)> = Vec::new();
    for e in entries {
        let off = match e.fragment.as_deref() {
            Some(frag) => find_anchor_offset(html, frag),
            None => Some(0),
        };
        if let Some(pos) = off {
            if anchors.last().map(|(p, _, _)| *p) != Some(pos) {
                anchors.push((pos, e.title.clone(), e.level));
            }
        }
    }
    if anchors.len() <= 1 {
        let first = entries.first();
        return vec![(html, first.map(|e| e.title.clone()), first.map(|e| e.level).unwrap_or(0))];
    }
    anchors.sort_by_key(|(p, _, _)| *p);
    let mut slices = Vec::with_capacity(anchors.len());
    for (idx, (start, t, lvl)) in anchors.iter().enumerate() {
        let end = anchors.get(idx + 1).map(|(p, _, _)| *p).unwrap_or(html.len());
        if end > *start {
            slices.push((&html[*start..end], Some(t.clone()), *lvl));
        }
    }
    slices
}

fn resolve_chapter_entries(
    spine_entries: Vec<String>,
    all_zip_names: &HashSet<String>,
    lower_to_actual: &HashMap<String, String>,
) -> Vec<String> {
    let valid_spine: Vec<String> = spine_entries
        .into_iter()
        .filter_map(|p| {
            if all_zip_names.contains(&p) {
                Some(p)
            } else {
                lower_to_actual.get(&p.to_lowercase()).cloned()
            }
        })
        .collect();

    if !valid_spine.is_empty() {
        return valid_spine;
    }

    let mut fallback: Vec<String> = all_zip_names
        .iter()
        .filter(|name| {
            let lower = name.to_lowercase();
            (lower.ends_with(".xhtml") || lower.ends_with(".html") || lower.ends_with(".htm"))
                && !lower.contains("cover")
                && !lower.contains("toc.ncx")
                && !lower.contains("nav.")
        })
        .cloned()
        .collect();
    fallback.sort();
    fallback
}

fn resolve_chapter_image(
    info: &HtmlTagInfo,
    ch_dir: &str,
    prefix_stem: &str,
    covers_dir: &Path,
    image_map: &HashMap<String, String>,
) -> Option<String> {
    let src = info.src.or(info.xlink_href).or(info.href)?;
    if src.starts_with("data:image/") {
        if let Some(comma_pos) = src.find(',') {
            let payload = &src[comma_pos + 1..];
            if let Ok(bytes) =
                base64::Engine::decode(&base64::engine::general_purpose::STANDARD, payload)
            {
                let mut hasher = Sha256::new();
                hasher.update(&bytes);
                let h = hex::encode(hasher.finalize());
                let fname = format!("epub_b64_{}_{}.png", prefix_stem, &h[..12]);
                let _ = std::fs::write(covers_dir.join(&fname), &bytes);
                return Some(format!("/data/covers/{}", fname));
            }
        }
    }

    let norm = normalize_zip_path(ch_dir, src);
    if let Some(u) = image_map.get(&norm).or_else(|| image_map.get(&norm.to_lowercase())) {
        return Some(u.clone());
    }
    if let Some(leaf) = norm.split('/').last() {
        if let Some(u) = image_map.get(leaf).or_else(|| image_map.get(&leaf.to_lowercase())) {
            return Some(u.clone());
        }
    }
    None
}

pub fn parse_epub(
    file_path: &Path,
    default_title: &str,
    default_author: &str,
    covers_dir: &Path,
) -> Result<ParsedBook, String> {
    let f = File::open(file_path).map_err(|e| format!("Failed to open EPUB: {}", e))?;
    let mut zip = zip::ZipArchive::new(f).map_err(|e| format!("Invalid EPUB zip: {}", e))?;

    let book_stem = file_path.file_stem().and_then(|s| s.to_str()).unwrap_or("book");
    let clean_stem: String = book_stem
        .chars()
        .filter(|c| c.is_ascii_alphanumeric() || *c == '_' || *c == '-')
        .take(16)
        .collect();
    let prefix_stem = if clean_stem.is_empty() { "bk" } else { &clean_stem };

    let mut title = default_title.to_string();
    let mut author = default_author.to_string();
    let mut description = String::new();

    let _ = std::fs::create_dir_all(covers_dir);
    let (image_map, all_zip_names, lower_to_actual) =
        extract_zip_images(&mut zip, prefix_stem, covers_dir);

    let opf_path = locate_opf_path(&mut zip, &all_zip_names);
    let mut spine_entries: Vec<String> = Vec::new();
    let mut opf_cover_path: Option<String> = None;
    let mut ncx_path: Option<String> = None;
    let mut nav_path: Option<String> = None;

    if !opf_path.is_empty() {
        let opf_dir = opf_path.rfind('/').map(|i| &opf_path[..=i]).unwrap_or("");
        if let Ok(mut opf_file) = zip.by_name(&opf_path) {
            let mut opf_content = String::new();
            if Read::take(&mut opf_file, 10 * 1024 * 1024)
                .read_to_string(&mut opf_content)
                .is_ok()
            {
                if let Some(t) = extract_tag_content(&opf_content, "dc:title") {
                    let clean_t = strip_html_tags(&t);
                    if !clean_t.trim().is_empty() {
                        title = clean_t.trim().to_string();
                    }
                }
                if let Some(a) = extract_tag_content(&opf_content, "dc:creator") {
                    let clean_a = strip_html_tags(&a);
                    if !clean_a.trim().is_empty() {
                        author = clean_a.trim().to_string();
                    }
                }
                if let Some(d) = extract_tag_content(&opf_content, "dc:description") {
                    description = strip_html_tags(&d).trim().to_string();
                }
                let (parsed_spine, parsed_cover, parsed_ncx, parsed_nav) =
                    parse_opf_details(&opf_content, opf_dir);
                spine_entries = parsed_spine;
                opf_cover_path = parsed_cover;
                ncx_path = parsed_ncx;
                nav_path = parsed_nav;
            }
        }
    }

    let cover_url = resolve_cover_url(opf_cover_path.as_deref(), &image_map);
    let toc_by_path = load_toc_entries(
        &mut zip,
        nav_path.as_deref(),
        ncx_path.as_deref(),
        &all_zip_names,
        &lower_to_actual,
    );
    let chapter_entries = resolve_chapter_entries(spine_entries, &all_zip_names, &lower_to_actual);

    let mut chapters = Vec::new();
    let mut total_words = 0;
    let mut total_decompressed_bytes: u64 = 0;

    for ch_name in &chapter_entries {
        if total_decompressed_bytes >= MAX_DECOMPRESSED_BYTES {
            break;
        }
        let remaining_budget = MAX_DECOMPRESSED_BYTES.saturating_sub(total_decompressed_bytes);
        if let Ok(mut ch_file) = zip.by_name(ch_name) {
            let mut raw = Vec::new();
            if Read::take(&mut ch_file, remaining_budget.min(25 * 1024 * 1024))
                .read_to_end(&mut raw)
                .is_ok()
            {
                total_decompressed_bytes += raw.len() as u64;
                let html = decode_text_bytes(&raw);
                let ch_dir = ch_name.rfind('/').map(|i| &ch_name[..=i]).unwrap_or("");
                let file_tocs = toc_by_path.get(ch_name).map(|v| v.as_slice()).unwrap_or(&[]);

                for (seg_html, toc_title, toc_level) in split_html_by_toc(&html, file_tocs) {
                    let text = html_to_reader_text(seg_html, |info| {
                        resolve_chapter_image(info, ch_dir, prefix_stem, covers_dir, &image_map)
                    });
                    let word_count = text.trim().chars().count();
                    let has_images = text.contains("[[BOOK_IMAGE:");
                    if word_count <= 5 && !has_images {
                        continue;
                    }

                    let heading_title = extract_tag_content(seg_html, "h1")
                        .or_else(|| extract_tag_content(seg_html, "h2"))
                        .or_else(|| extract_tag_content(seg_html, "h3"))
                        .map(|s| strip_html_tags(&s))
                        .filter(|s| is_usable_chapter_title(s, &title));
                    let html_doc_title = extract_tag_content(seg_html, "title")
                        .map(|s| strip_html_tags(&s))
                        .filter(|s| is_usable_chapter_title(s, &title));

                    // Prefer explicit TOC title when present, fall back to heading/title
                    let candidate_title = toc_title.or(heading_title).or(html_doc_title).unwrap_or_default();
                    let trimmed_cand = candidate_title.trim();

                    if !has_images && is_boilerplate_spine_item(trimmed_cand, &text, word_count) {
                        continue;
                    }

                    let order = chapters.len();
                    let final_ch_title = if trimmed_cand.is_empty()
                        || (trimmed_cand == "正文" && order == 0 && word_count > 1500)
                    {
                        format!("第 {} 章", order + 1)
                    } else {
                        trimmed_cand.to_string()
                    };

                    total_words += word_count;
                    chapters.push(serde_json::json!({
                        "id": format!("ch_{}", order + 1),
                        "title": final_ch_title,
                        "content": text,
                        "wordCount": word_count,
                        "order": order,
                        "level": toc_level,
                    }));
                }
            }
        }
    }

    if chapters.is_empty() {
        let dummy_text = format!("《{}》全本内容。\n\n作者：{}", title, author);
        total_words = dummy_text.chars().count();
        chapters.push(serde_json::json!({
            "id": "ch_1",
            "title": "第一章",
            "content": dummy_text,
            "wordCount": total_words,
            "order": 0,
        }));
    }

    Ok(ParsedBook {
        title,
        author,
        format: "epub".to_string(),
        cover_url,
        isbn: None,
        publisher: Some("本地私有书库".to_string()),
        description: if description.is_empty() { None } else { Some(description) },
        word_count: total_words,
        chapters,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_normalize_zip_path_and_ncx() {
        assert_eq!(
            normalize_zip_path("OEBPS/content/", "../Text/chapter%201.xhtml#sec1"),
            "OEBPS/Text/chapter 1.xhtml"
        );
        let ncx = r#"
            <ncx>
              <navMap>
                <navPoint id="np1" playOrder="1">
                  <navLabel><text>第一章 序幕</text></navLabel>
                  <content src="Text/ch01.xhtml#top"/>
                </navPoint>
              </navMap>
            </ncx>
        "#;
        let titles = parse_ncx_titles(ncx, "OEBPS/");
        assert_eq!(titles.get("OEBPS/Text/ch01.xhtml").map(|s| s.as_str()), Some("第一章 序幕"));
    }

    #[test]
    fn test_parse_epub_with_embedded_images() {
        use std::io::Write;
        let temp_dir = std::env::temp_dir().join(format!(
            "epub_test_{}",
            chrono::Utc::now().timestamp_nanos_opt().unwrap_or(0)
        ));
        let _ = std::fs::create_dir_all(&temp_dir);
        let epub_path = temp_dir.join("test.epub");
        let covers_dir = temp_dir.join("covers");

        {
            let file = File::create(&epub_path).unwrap();
            let mut zip = zip::ZipWriter::new(file);
            let options = zip::write::SimpleFileOptions::default()
                .compression_method(zip::CompressionMethod::Stored);

            zip.start_file("mimetype", options).unwrap();
            zip.write_all(b"application/epub+zip").unwrap();

            zip.start_file("META-INF/container.xml", options).unwrap();
            zip.write_all(r#"<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>"#.as_bytes()).unwrap();

            zip.start_file("OEBPS/content.opf", options).unwrap();
            zip.write_all(r#"<?xml version="1.0"?><package version="2.0"><metadata><dc:title>宇宙漫游</dc:title><dc:creator>爱因斯坦</dc:creator><meta name="cover" content="cover_img"/></metadata><manifest><item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/><item id="cover_img" href="images/cover.jpg" media-type="image/jpeg"/><item id="ch1" href="text/ch1.xhtml" media-type="application/xhtml+xml"/></manifest><spine toc="ncx"><itemref idref="ch1"/></spine></package>"#.as_bytes()).unwrap();

            zip.start_file("OEBPS/toc.ncx", options).unwrap();
            zip.write_all(r#"<?xml version="1.0"?><ncx><navMap><navPoint id="np1"><navLabel><text>第一章 相对论与时空</text></navLabel><content src="text/ch1.xhtml"/></navPoint></navMap></ncx>"#.as_bytes()).unwrap();

            zip.start_file("OEBPS/images/cover.jpg", options).unwrap();
            zip.write_all(&[0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x01, 0x00, 0x48, 0x00, 0x48, 0x00, 0x00]).unwrap();

            zip.start_file("OEBPS/images/figure1.png", options).unwrap();
            zip.write_all(&[0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52, 0x00, 0x00, 0x00, 0x01]).unwrap();

            zip.start_file("OEBPS/text/ch1.xhtml", options).unwrap();
            zip.write_all(r#"<?xml version="1.0"?><html><head><title>时空图景</title></head><body><h1>第一章 相对论与时空</h1><p>时空并不是平坦的，它由于质量而弯曲。</p><p><img src="../images/figure1.png" alt="图1.1 时空弯曲示意图"/></p><p>图1.1 时空弯曲示意图：大质量天体导致空间下陷凹曲。</p></body></html>"#.as_bytes()).unwrap();

            zip.finish().unwrap();
        }

        let parsed = parse_epub(&epub_path, "宇宙漫游", "爱因斯坦", &covers_dir)
            .expect("EPUB parse should succeed");
        assert_eq!(parsed.title, "宇宙漫游");
        assert_eq!(parsed.author, "爱因斯坦");
        assert!(parsed.cover_url.is_some());
        assert_eq!(parsed.chapters.len(), 1);

        let content = parsed.chapters[0]["content"].as_str().unwrap();
        assert!(content.contains("[[BOOK_IMAGE:/data/covers/epub_img_"));
        assert!(content.contains("图1.1 时空弯曲示意图"));
        assert!(content.contains("# 第一章 相对论与时空"));

        let _ = std::fs::remove_dir_all(&temp_dir);
    }
}
