use std::collections::HashMap;

use crate::infra::parser::security::strip_html_tags;

#[derive(Debug, Clone)]
pub struct TocEntry {
    pub path: String,
    pub fragment: Option<String>,
    pub title: String,
    pub level: usize,
}

pub fn normalize_zip_path_with_fragment(base_dir: &str, href: &str) -> (String, Option<String>) {
    let (before_frag, frag) = match href.split_once('#') {
        Some((p, f)) => {
            let clean_f = percent_decode(f.trim());
            (p, if clean_f.is_empty() { None } else { Some(clean_f) })
        }
        None => (href, None),
    };
    let without_query = before_frag.split('?').next().unwrap_or(before_frag);
    let decoded = percent_decode(without_query).replace('\\', "/");
    let combined = if decoded.starts_with('/') {
        decoded.trim_start_matches('/').to_string()
    } else if base_dir.is_empty() {
        decoded
    } else if base_dir.ends_with('/') {
        format!("{}{}", base_dir, decoded)
    } else {
        format!("{}/{}", base_dir, decoded)
    };

    let mut stack: Vec<&str> = Vec::new();
    for part in combined.split('/') {
        match part {
            "" | "." => {}
            ".." => {
                stack.pop();
            }
            seg => stack.push(seg),
        }
    }
    (stack.join("/"), frag)
}

pub fn normalize_zip_path(base_dir: &str, href: &str) -> String {
    normalize_zip_path_with_fragment(base_dir, href).0
}

fn percent_decode(input: &str) -> String {
    let bytes = input.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'%' && i + 2 < bytes.len() {
            if let (Some(h), Some(l)) = (
                (bytes[i + 1] as char).to_digit(16),
                (bytes[i + 2] as char).to_digit(16),
            ) {
                out.push(((h << 4) | l) as u8);
                i += 3;
                continue;
            }
        }
        out.push(bytes[i]);
        i += 1;
    }
    String::from_utf8_lossy(&out).into_owned()
}

fn tag_local_name(raw_name: &str) -> &str {
    let trimmed = raw_name.trim_start_matches('/').trim_end_matches('/');
    trimmed.rsplit(':').next().unwrap_or(trimmed)
}

fn find_matching_tags<'a>(xml: &'a str, target_local: &str) -> Vec<(usize, usize, &'a str)> {
    let mut res = Vec::new();
    let bytes = xml.as_bytes();
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'<' {
            let start = i;
            if let Some(rel_end) = xml[start + 1..].find('>') {
                let end = start + 1 + rel_end;
                let inner = xml[start + 1..end].trim();
                if !inner.starts_with('!') && !inner.starts_with('?') && !inner.starts_with('/') {
                    let name_end = inner
                        .find(|c: char| c.is_whitespace() || c == '/')
                        .unwrap_or(inner.len());
                    let raw_name = &inner[..name_end];
                    if tag_local_name(raw_name).eq_ignore_ascii_case(target_local) {
                        res.push((start, end + 1, &xml[start..=end]));
                    }
                }
                i = end + 1;
                continue;
            } else {
                break;
            }
        }
        i += 1;
    }
    res
}

pub fn extract_tag_content(xml: &str, tag: &str) -> Option<String> {
    let target_local = tag_local_name(tag);
    let lower_xml = xml.to_ascii_lowercase();
    for (start, after_open, tag_str) in find_matching_tags(xml, target_local) {
        if tag_str.trim_end_matches('>').trim_end().ends_with('/') {
            continue;
        }
        let inner_open = xml[start + 1..after_open - 1].trim();
        let name_end = inner_open
            .find(|c: char| c.is_whitespace() || c == '/')
            .unwrap_or(inner_open.len());
        let exact_name = inner_open[..name_end].to_ascii_lowercase();
        let close_pat = format!("</{}", exact_name);
        if let Some(rel_close) = lower_xml[after_open..].find(&close_pat) {
            return Some(xml[after_open..after_open + rel_close].to_string());
        }
    }
    None
}

pub(super) fn extract_attr(tag_str: &str, attr: &str) -> Option<String> {
    let lower = tag_str.to_ascii_lowercase();
    let attr_lower = attr.to_ascii_lowercase();
    let bytes = tag_str.as_bytes();
    let mut pos = 0;
    while let Some(rel) = lower[pos..].find(&attr_lower) {
        let idx = pos + rel;
        let boundary_ok = idx == 0
            || bytes[idx - 1].is_ascii_whitespace()
            || bytes[idx - 1] == b':';
        let after_name = idx + attr_lower.len();
        if boundary_ok && after_name < bytes.len() {
            let mut j = after_name;
            while j < bytes.len() && bytes[j].is_ascii_whitespace() {
                j += 1;
            }
            if j < bytes.len() && bytes[j] == b'=' {
                j += 1;
                while j < bytes.len() && bytes[j].is_ascii_whitespace() {
                    j += 1;
                }
                if j < bytes.len() && (bytes[j] == b'"' || bytes[j] == b'\'') {
                    let quote = bytes[j] as char;
                    let val_start = j + 1;
                    if let Some(end_rel) = tag_str[val_start..].find(quote) {
                        return Some(tag_str[val_start..val_start + end_rel].to_string());
                    }
                }
            }
        }
        pos = after_name;
    }
    None
}

fn is_cover_spine_file(path: &str) -> bool {
    let leaf = path.rsplit('/').next().unwrap_or(path).to_ascii_lowercase();
    let stem = leaf.rsplit_once('.').map(|(s, _)| s).unwrap_or(&leaf);
    matches!(stem, "cover" | "coverpage" | "cover_page" | "titlepage")
}

pub(super) fn parse_opf_details(
    opf: &str,
    opf_dir: &str,
) -> (Vec<String>, Option<String>, Option<String>, Option<String>) {
    let mut manifest = HashMap::new();
    let mut cover_id: Option<String> = None;
    let mut cover_path: Option<String> = None;
    let mut ncx_path: Option<String> = None;
    let mut nav_path: Option<String> = None;

    for (_, _, tag) in find_matching_tags(opf, "meta") {
        if extract_attr(tag, "name").as_deref().map(|s| s.eq_ignore_ascii_case("cover")) == Some(true) {
            cover_id = extract_attr(tag, "content");
        }
    }

    for (_, _, tag) in find_matching_tags(opf, "item") {
        if let (Some(id), Some(href)) = (extract_attr(tag, "id"), extract_attr(tag, "href")) {
            let full_path = normalize_zip_path(opf_dir, &href);
            let props = extract_attr(tag, "properties").unwrap_or_default().to_ascii_lowercase();
            let media_type = extract_attr(tag, "media-type").unwrap_or_default().to_ascii_lowercase();
            if props.contains("cover-image") || cover_id.as_deref() == Some(id.as_str()) {
                cover_path = Some(full_path.clone());
            }
            if media_type.contains("dtbncx") || full_path.to_ascii_lowercase().ends_with(".ncx") {
                ncx_path = Some(full_path.clone());
            }
            if props.split_whitespace().any(|p| p == "nav")
                || id.eq_ignore_ascii_case("nav")
                || full_path.to_ascii_lowercase().ends_with("nav.xhtml")
            {
                nav_path = Some(full_path.clone());
            }
            manifest.insert(id, full_path);
        }
    }

    let mut spine = Vec::new();
    for (_, _, tag) in find_matching_tags(opf, "itemref") {
        if let Some(idref) = extract_attr(tag, "idref") {
            if let Some(path) = manifest.get(&idref) {
                let lower = path.to_ascii_lowercase();
                let is_html = lower.ends_with(".xhtml") || lower.ends_with(".html") || lower.ends_with(".htm");
                if is_html && cover_id.as_deref() != Some(idref.as_str()) && !is_cover_spine_file(path) {
                    spine.push(path.clone());
                }
            }
        }
    }

    (spine, cover_path, ncx_path, nav_path)
}

pub fn parse_nav_toc(nav_html: &str, nav_dir: &str) -> Vec<TocEntry> {
    // Prefer <nav epub:type="toc"> section if present to avoid landmarks/page-list noise
    let scope = {
        let lower = nav_html.to_ascii_lowercase();
        let mut found = nav_html;
        for (start, _, tag) in find_matching_tags(nav_html, "nav") {
            let t_lower = tag.to_ascii_lowercase();
            if t_lower.contains("toc") {
                if let Some(end_rel) = lower[start..].find("</nav>") {
                    found = &nav_html[start..start + end_rel + 6];
                    break;
                }
            }
        }
        found
    };

    let mut entries = Vec::new();
    let lower = scope.to_ascii_lowercase();
    let mut ol_depth: usize = 0;
    let mut i = 0;
    let bytes = scope.as_bytes();

    while i < bytes.len() {
        if bytes[i] == b'<' {
            if let Some(rel_end) = scope[i + 1..].find('>') {
                let end = i + 1 + rel_end;
                let tag = &scope[i..=end];
                let inner = scope[i + 1..end].trim();
                let is_close = inner.starts_with('/');
                let name_slice = inner.trim_start_matches('/');
                let name_end = name_slice
                    .find(|c: char| c.is_whitespace() || c == '/')
                    .unwrap_or(name_slice.len());
                let local = tag_local_name(&name_slice[..name_end]).to_ascii_lowercase();

                if local == "ol" || local == "ul" {
                    if is_close {
                        ol_depth = ol_depth.saturating_sub(1);
                    } else if !inner.ends_with('/') {
                        ol_depth += 1;
                    }
                } else if local == "a" && !is_close {
                    if let Some(close_rel) = lower[end + 1..].find("</a>") {
                        let inner_a = &scope[end + 1..end + 1 + close_rel];
                        let title = strip_html_tags(inner_a).trim().to_string();
                        if let Some(href) = extract_attr(tag, "href") {
                            let (path, fragment) = normalize_zip_path_with_fragment(nav_dir, &href);
                            if !title.is_empty() && !path.is_empty() {
                                entries.push(TocEntry {
                                    path,
                                    fragment,
                                    title,
                                    level: ol_depth.saturating_sub(1).min(4),
                                });
                            }
                        }
                        i = end + 1 + close_rel + 4;
                        continue;
                    }
                }
                i = end + 1;
                continue;
            }
        }
        i += 1;
    }
    entries
}

pub fn parse_ncx_toc(ncx: &str, ncx_dir: &str) -> Vec<TocEntry> {
    let mut entries = Vec::new();
    let bytes = ncx.as_bytes();
    let mut depth: usize = 0;
    let mut i = 0;

    while i < bytes.len() {
        if bytes[i] == b'<' {
            if let Some(rel_end) = ncx[i + 1..].find('>') {
                let end = i + 1 + rel_end;
                let inner = ncx[i + 1..end].trim();
                let is_close = inner.starts_with('/');
                let name_slice = inner.trim_start_matches('/');
                let name_end = name_slice
                    .find(|c: char| c.is_whitespace() || c == '/')
                    .unwrap_or(name_slice.len());
                let local = tag_local_name(&name_slice[..name_end]);

                if local.eq_ignore_ascii_case("navpoint") {
                    if is_close {
                        depth = depth.saturating_sub(1);
                    } else {
                        let level = depth.min(4);
                        if !inner.ends_with('/') {
                            depth += 1;
                        }
                        let rest = &ncx[end + 1..];
                        let lower_rest = rest.to_ascii_lowercase();
                        let next_open = lower_rest.find("<navpoint");
                        let next_close = lower_rest.find("</navpoint>");
                        let seg_end = match (next_open, next_close) {
                            (Some(a), Some(b)) => a.min(b),
                            (Some(a), None) => a,
                            (None, Some(b)) => b,
                            (None, None) => rest.len(),
                        };
                        let segment = &rest[..seg_end];
                        if let Some(text) = extract_tag_content(segment, "text") {
                            let clean_title = strip_html_tags(&text).trim().to_string();
                            if let Some((_, _, c_tag)) = find_matching_tags(segment, "content").first() {
                                if let Some(src) = extract_attr(c_tag, "src") {
                                    let (path, fragment) = normalize_zip_path_with_fragment(ncx_dir, &src);
                                    if !clean_title.is_empty() && !path.is_empty() {
                                        entries.push(TocEntry {
                                            path,
                                            fragment,
                                            title: clean_title,
                                            level,
                                        });
                                    }
                                }
                            }
                        }
                    }
                }
                i = end + 1;
                continue;
            }
        }
        i += 1;
    }
    entries
}

pub fn parse_nav_titles(nav_html: &str, nav_dir: &str) -> HashMap<String, String> {
    let mut map = HashMap::new();
    for entry in parse_nav_toc(nav_html, nav_dir) {
        map.entry(entry.path).or_insert(entry.title);
    }
    map
}

pub fn parse_ncx_titles(ncx: &str, ncx_dir: &str) -> HashMap<String, String> {
    let mut map = HashMap::new();
    for entry in parse_ncx_toc(ncx, ncx_dir) {
        map.entry(entry.path).or_insert(entry.title);
    }
    map
}
