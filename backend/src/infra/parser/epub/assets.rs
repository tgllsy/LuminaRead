use sha2::{Digest, Sha256};
use std::collections::{HashMap, HashSet};
use std::fs::File;
use std::io::Read;
use std::path::Path;

fn detect_image_ext(path: &str, bytes: &[u8]) -> &'static str {
    if bytes.starts_with(&[0x89, 0x50, 0x4E, 0x47]) {
        return "png";
    }
    if bytes.starts_with(&[0xFF, 0xD8, 0xFF]) {
        return "jpg";
    }
    if bytes.len() >= 12 && &bytes[0..4] == b"RIFF" && &bytes[8..12] == b"WEBP" {
        return "webp";
    }
    if bytes.starts_with(b"GIF8") {
        return "gif";
    }
    let lower = path.to_lowercase();
    if lower.ends_with(".png") {
        "png"
    } else if lower.ends_with(".webp") {
        "webp"
    } else if lower.ends_with(".gif") {
        "gif"
    } else {
        "jpg"
    }
}

fn is_image_entry(name: &str) -> bool {
    let lower = name.to_lowercase();
    lower.ends_with(".jpg")
        || lower.ends_with(".jpeg")
        || lower.ends_with(".png")
        || lower.ends_with(".webp")
        || lower.ends_with(".gif")
        || lower.ends_with(".bmp")
}

pub(super) fn extract_zip_images(
    zip: &mut zip::ZipArchive<File>,
    prefix_stem: &str,
    covers_dir: &Path,
) -> (HashMap<String, String>, HashSet<String>, HashMap<String, String>) {
    let mut image_map = HashMap::new();
    let mut all_zip_names = HashSet::new();
    let mut lower_to_actual = HashMap::new();
    let mut total_extracted: u64 = 0;

    for i in 0..zip.len() {
        if let Ok(mut entry) = zip.by_index(i) {
            let name = entry.name().to_string();
            all_zip_names.insert(name.clone());
            lower_to_actual.insert(name.to_lowercase(), name.clone());

            let remaining = crate::infra::parser::security::MAX_DECOMPRESSED_BYTES
                .saturating_sub(total_extracted);
            if is_image_entry(&name) && remaining > 16 {
                let mut buf = Vec::new();
                let limit = remaining.min(35 * 1024 * 1024);
                if Read::take(&mut entry, limit)
                    .read_to_end(&mut buf)
                    .is_ok()
                    && buf.len() > 16
                {
                    total_extracted = total_extracted.saturating_add(buf.len() as u64);
                    let ext = detect_image_ext(&name, &buf);
                    let mut hasher = Sha256::new();
                    hasher.update(&buf);
                    let hash_hex = hex::encode(hasher.finalize());
                    let base_leaf = name.split('/').last().unwrap_or("image");
                    let clean_leaf: String = base_leaf
                        .chars()
                        .filter(|c| c.is_ascii_alphanumeric() || *c == '_' || *c == '-')
                        .collect();
                    let file_name = format!(
                        "epub_img_{}_{}_{}.{}",
                        prefix_stem,
                        &hash_hex[..12],
                        if clean_leaf.is_empty() { "fig" } else { &clean_leaf },
                        ext
                    );
                    let out_path = covers_dir.join(&file_name);
                    if !out_path.exists() {
                        let _ = std::fs::write(&out_path, &buf);
                    }
                    let pub_url = format!("/data/covers/{}", file_name);

                    image_map.insert(name.clone(), pub_url.clone());
                    image_map.insert(name.to_lowercase(), pub_url.clone());
                    if let Some(leaf) = name.split('/').last() {
                        image_map.insert(leaf.to_string(), pub_url.clone());
                        image_map.insert(leaf.to_lowercase(), pub_url.clone());
                    }
                }
            }
        }
    }

    (image_map, all_zip_names, lower_to_actual)
}

pub(super) fn resolve_cover_url(
    opf_cover_path: Option<&str>,
    image_map: &HashMap<String, String>,
) -> Option<String> {
    if let Some(cpath) = opf_cover_path {
        if let Some(u) = image_map.get(cpath).or_else(|| image_map.get(&cpath.to_lowercase())) {
            return Some(u.clone());
        }
    }
    for (k, v) in image_map {
        if k.to_lowercase().contains("cover") {
            return Some(v.clone());
        }
    }
    image_map.values().next().cloned()
}

pub(super) fn is_usable_chapter_title(candidate: &str, book_title: &str) -> bool {
    let t = candidate.trim();
    if t.is_empty() || t.chars().count() > 80 {
        return false;
    }
    let lower = t.to_lowercase();
    if matches!(lower.as_str(), "unknown" | "untitled" | "chapter" | "index" | "body") {
        return false;
    }
    t != book_title.trim()
}

pub(super) fn is_boilerplate_spine_item(title: &str, text: &str, word_count: usize) -> bool {
    let t = title.trim();
    if t.contains("读累了记得休息")
        || t.contains("制作信息")
        || t.contains("电子书制作")
        || (word_count < 300 && text.contains("读累了记得休息"))
    {
        return true;
    }
    if word_count < 180
        && matches!(
            t,
            "扉页" | "目录" | "书名" | "书名页" | "封面" | "版权" | "版权页" | "版权信息"
                | "Table of Contents" | "Cover" | "Title Page"
        )
    {
        return true;
    }
    word_count < 600 && matches!(t, "版权" | "版权页" | "版权信息")
}
