use std::collections::HashMap;

use crate::infra::parser::security::strip_html_tags;

pub fn normalize_zip_path(base_dir: &str, href: &str) -> String {
    let without_frag = href
        .split('#')
        .next()
        .unwrap_or(href)
        .split('?')
        .next()
        .unwrap_or(href);
    let decoded = percent_decode(without_frag).replace('\\', "/");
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
    stack.join("/")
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

pub fn extract_tag_content(xml: &str, tag: &str) -> Option<String> {
    let open_pat = format!("<{}", tag);
    let close_pat = format!("</{}>", tag);
    let start_idx = xml.find(&open_pat)?;
    let after_open = start_idx + open_pat.len();
    let first_ch = xml[after_open..].chars().next()?;
    if first_ch != '>' && !first_ch.is_whitespace() {
        return None;
    }
    let content_start = xml[start_idx..].find('>')? + start_idx + 1;
    let end_idx = xml[content_start..].find(&close_pat)? + content_start;
    Some(xml[content_start..end_idx].to_string())
}

pub(super) fn extract_attr(tag_str: &str, attr: &str) -> Option<String> {
    for quote in ['"', '\''] {
        let pat = format!("{}={}", attr, quote);
        if let Some(pos) = tag_str.find(&pat) {
            let start = pos + pat.len();
            if let Some(end) = tag_str[start..].find(quote) {
                return Some(tag_str[start..start + end].to_string());
            }
        }
    }
    None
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

    let mut m_pos = 0;
    while let Some(idx) = opf[m_pos..].find("<meta ") {
        let start = m_pos + idx;
        if let Some(end) = opf[start..].find('>') {
            let tag = &opf[start..start + end + 1];
            if extract_attr(tag, "name").as_deref() == Some("cover") {
                cover_id = extract_attr(tag, "content");
            }
            m_pos = start + end + 1;
        } else {
            break;
        }
    }

    let mut pos = 0;
    while let Some(idx) = opf[pos..].find("<item ") {
        let start = pos + idx;
        if let Some(end) = opf[start..].find('>') {
            let tag = &opf[start..start + end + 1];
            if let (Some(id), Some(href)) = (extract_attr(tag, "id"), extract_attr(tag, "href")) {
                let full_path = normalize_zip_path(opf_dir, &href);
                let props = extract_attr(tag, "properties").unwrap_or_default();
                let media_type = extract_attr(tag, "media-type").unwrap_or_default();
                if props.contains("cover-image") || cover_id.as_deref() == Some(id.as_str()) {
                    cover_path = Some(full_path.clone());
                }
                if media_type.contains("dtbncx") || full_path.to_lowercase().ends_with(".ncx") {
                    ncx_path = Some(full_path.clone());
                }
                if props.contains("nav")
                    || id.to_lowercase() == "nav"
                    || full_path.to_lowercase().ends_with("nav.xhtml")
                {
                    nav_path = Some(full_path.clone());
                }
                manifest.insert(id, full_path);
            }
            pos = start + end + 1;
        } else {
            break;
        }
    }

    let mut spine = Vec::new();
    let mut s_pos = 0;
    while let Some(idx) = opf[s_pos..].find("<itemref ") {
        let start = s_pos + idx;
        if let Some(end) = opf[start..].find('>') {
            let tag = &opf[start..start + end + 1];
            if let Some(idref) = extract_attr(tag, "idref") {
                if let Some(path) = manifest.get(&idref) {
                    let lower = path.to_lowercase();
                    if (lower.ends_with(".xhtml") || lower.ends_with(".html") || lower.ends_with(".htm"))
                        && !lower.contains("cover")
                    {
                        spine.push(path.clone());
                    }
                }
            }
            s_pos = start + end + 1;
        } else {
            break;
        }
    }

    (spine, cover_path, ncx_path, nav_path)
}

pub fn parse_nav_titles(nav_html: &str, nav_dir: &str) -> HashMap<String, String> {
    let mut map = HashMap::new();
    let mut pos = 0;
    while let Some(idx) = nav_html[pos..].find("<a ") {
        let start = pos + idx;
        if let Some(end) = nav_html[start..].find('>') {
            let a_tag = &nav_html[start..start + end + 1];
            if let Some(close_idx) = nav_html[start + end + 1..].find("</a>") {
                let inner = &nav_html[start + end + 1..start + end + 1 + close_idx];
                let title = strip_html_tags(inner).trim().to_string();
                if let Some(href) = extract_attr(a_tag, "href") {
                    let norm = normalize_zip_path(nav_dir, &href);
                    if !title.is_empty() && !map.contains_key(&norm) {
                        map.insert(norm, title);
                    }
                }
            }
            pos = start + end + 1;
        } else {
            break;
        }
    }
    map
}

pub fn parse_ncx_titles(ncx: &str, ncx_dir: &str) -> HashMap<String, String> {
    let mut map = HashMap::new();
    let mut pos = 0;
    while let Some(idx) = ncx[pos..].find("<navPoint") {
        let start = pos + idx;
        let next_point = ncx[start + 9..].find("<navPoint").map(|i| start + 9 + i);
        let close_point = ncx[start..].find("</navPoint>").map(|i| start + i);
        let segment_end = match (next_point, close_point) {
            (Some(a), Some(b)) => a.min(b),
            (Some(a), None) => a,
            (None, Some(b)) => b,
            (None, None) => ncx.len(),
        };
        let segment = &ncx[start..segment_end];
        if let Some(text) = extract_tag_content(segment, "text") {
            let clean_title = strip_html_tags(&text).trim().to_string();
            if let Some(c_idx) = segment.find("<content ") {
                if let Some(c_end) = segment[c_idx..].find('>') {
                    let c_tag = &segment[c_idx..c_idx + c_end + 1];
                    if let Some(src) = extract_attr(c_tag, "src") {
                        let norm_path = normalize_zip_path(ncx_dir, &src);
                        if !clean_title.is_empty() && !map.contains_key(&norm_path) {
                            map.insert(norm_path, clean_title);
                        }
                    }
                }
            }
        }
        pos = start + 9;
    }
    map
}
