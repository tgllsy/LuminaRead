use serde::{Deserialize, Serialize};
use std::collections::HashMap;

pub fn escape_sql_like(s: &str) -> String {
    let mut out = String::with_capacity(s.len() + 4);
    for c in s.chars() {
        if c == '%' || c == '_' || c == '\\' {
            out.push('\\');
        }
        out.push(c);
    }
    out
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct SearchHit {
    pub id: String,
    pub book_id: String,
    pub book_title: String,
    pub book_author: String,
    pub cover_color: String,
    pub chapter_index: i64,
    pub chapter_title: String,
    pub paragraph_index: i64,
    pub char_offset: i64,
    pub match_offset_in_para: usize,
    pub match_count: usize,
    pub snippet_before: String,
    pub match_text: String,
    pub snippet_after: String,
    pub full_paragraph: String,
}

#[derive(Clone)]
pub(super) struct RawParagraph {
    pub id: String,
    pub book_id: String,
    pub book_title: String,
    pub book_author: String,
    pub cover_color: Option<String>,
    pub chapter_index: i64,
    pub chapter_title: String,
    pub paragraph_index: i64,
    pub char_offset: i64,
    pub content: String,
}

fn find_char_subsequence(haystack: &[char], needle: &[char]) -> Option<usize> {
    if needle.is_empty() || needle.len() > haystack.len() {
        return None;
    }
    (0..=(haystack.len() - needle.len())).find(|&i| haystack[i..i + needle.len()] == needle[..])
}

fn count_non_overlapping(haystack: &[char], targets: &[Vec<char>]) -> usize {
    let mut count = 0;
    for lt in targets {
        if lt.is_empty() || lt.len() > haystack.len() {
            continue;
        }
        let mut i = 0;
        while i <= haystack.len() - lt.len() {
            if haystack[i..i + lt.len()] == lt[..] {
                count += 1;
                i += lt.len().max(1);
            } else {
                i += 1;
            }
        }
    }
    count.max(1)
}

impl RawParagraph {
    pub(super) fn into_search_hit(
        self,
        lower_q: &str,
        terms: &[String],
        lower_terms: &[String],
    ) -> SearchHit {
        let char_text: Vec<char> = self.content.chars().collect();
        let lower_char_text: Vec<char> = char_text
            .iter()
            .map(|c| c.to_lowercase().next().unwrap_or(*c))
            .collect();

        let lq_chars: Vec<char> = lower_q.chars().collect();
        let mut char_match_pos = find_char_subsequence(&lower_char_text, &lq_chars);
        let mut active_term_chars = lq_chars.len();

        if char_match_pos.is_none() && terms.len() > 1 {
            let matched_title = self.book_title.to_lowercase().contains(lower_q)
                || self.chapter_title.to_lowercase().contains(lower_q);
            if !matched_title {
                for term in terms {
                    let lt_chars: Vec<char> = term
                        .chars()
                        .map(|c| c.to_lowercase().next().unwrap_or(c))
                        .collect();
                    if let Some(pos) = find_char_subsequence(&lower_char_text, &lt_chars) {
                        char_match_pos = Some(pos);
                        active_term_chars = lt_chars.len();
                        break;
                    }
                }
            }
        }

        let matched_full_q = char_match_pos.is_some() && active_term_chars == lq_chars.len();
        let count_targets: Vec<Vec<char>> = if matched_full_q {
            vec![lq_chars]
        } else {
            lower_terms.iter().map(|s| s.chars().collect()).collect()
        };
        let count_in_para = count_non_overlapping(&lower_char_text, &count_targets);

        let (snippet_before, match_text, snippet_after) = if let Some(char_midx) = char_match_pos {
            let c_len = char_text.len();
            let c_start = char_midx.saturating_sub(24);
            let m_end = (char_midx + active_term_chars).min(c_len);
            let c_end = (m_end + 32).min(c_len);

            let before_str: String = char_text[c_start..char_midx].iter().collect();
            let match_str: String = char_text[char_midx..m_end].iter().collect();
            let after_str: String = char_text[m_end..c_end].iter().collect();

            (
                format!("{}{}", if c_start > 0 { "…" } else { "" }, before_str),
                match_str,
                format!("{}{}", after_str, if c_end < c_len { "…" } else { "" }),
            )
        } else {
            let len = char_text.len().min(48);
            let slice: String = char_text[..len].iter().collect();
            (
                format!("{}{}", slice, if char_text.len() > 48 { "…" } else { "" }),
                String::new(),
                String::new(),
            )
        };

        SearchHit {
            id: self.id,
            book_id: self.book_id,
            book_title: self.book_title,
            book_author: self.book_author,
            cover_color: self.cover_color.unwrap_or_else(|| "#1e293b".into()),
            chapter_index: self.chapter_index,
            chapter_title: self.chapter_title,
            paragraph_index: self.paragraph_index,
            char_offset: self.char_offset + (char_match_pos.unwrap_or(0) as i64),
            match_offset_in_para: char_match_pos.unwrap_or(0),
            match_count: count_in_para,
            snippet_before,
            match_text,
            snippet_after,
            full_paragraph: self.content,
        }
    }
}

pub(super) fn diversify_across_books(
    candidates: Vec<RawParagraph>,
    limit: usize,
) -> Vec<RawParagraph> {
    if candidates.len() <= limit {
        return candidates;
    }
    let mut by_book: HashMap<String, Vec<RawParagraph>> = HashMap::new();
    let mut book_order: Vec<String> = Vec::new();
    for p in candidates {
        if !by_book.contains_key(&p.book_id) {
            book_order.push(p.book_id.clone());
        }
        by_book.entry(p.book_id.clone()).or_default().push(p);
    }
    if book_order.len() <= 1 {
        return by_book
            .into_values()
            .next()
            .unwrap_or_default()
            .into_iter()
            .take(limit)
            .collect();
    }
    let mut indices: HashMap<String, usize> = book_order.iter().map(|b| (b.clone(), 0)).collect();
    let mut out = Vec::with_capacity(limit);
    while out.len() < limit {
        let mut added_any = false;
        for bid in &book_order {
            if out.len() >= limit {
                break;
            }
            if let Some(list) = by_book.get(bid) {
                let idx = indices.get(bid).copied().unwrap_or(0);
                if idx < list.len() {
                    out.push(list[idx].clone());
                    indices.insert(bid.clone(), idx + 1);
                    added_any = true;
                }
            }
        }
        if !added_any {
            break;
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_escape_sql_like() {
        assert_eq!(escape_sql_like("100%_test\\a"), "100\\%\\_test\\\\a");
    }

    #[test]
    fn test_utf8_snippet_and_diversify() {
        let p1 = RawParagraph {
            id: "1".into(),
            book_id: "b1".into(),
            book_title: "明朝那些事儿".into(),
            book_author: "当年明月".into(),
            cover_color: Some("#000".into()),
            chapter_index: 0,
            chapter_title: "第一章".into(),
            paragraph_index: 2,
            char_offset: 100,
            content: "前缀文字在这里，朱元璋建立明朝，后面的文字继续延伸用来测试UTF8多字节截断安全性。".into(),
        };
        let p2 = RawParagraph {
            id: "2".into(),
            book_id: "b1".into(),
            book_title: "明朝那些事儿".into(),
            book_author: "当年明月".into(),
            cover_color: Some("#000".into()),
            chapter_index: 1,
            chapter_title: "第二章".into(),
            paragraph_index: 0,
            char_offset: 200,
            content: "朱元璋再次出现。".into(),
        };
        let p3 = RawParagraph {
            id: "3".into(),
            book_id: "b2".into(),
            book_title: "诡秘之主".into(),
            book_author: "爱潜水的乌贼".into(),
            cover_color: Some("#111".into()),
            chapter_index: 0,
            chapter_title: "第一章".into(),
            paragraph_index: 0,
            char_offset: 0,
            content: "克莱恩与朱元璋的跨书检索测试。".into(),
        };

        let hit = p1.into_search_hit("朱元璋", &["朱元璋".into()], &["朱元璋".into()]);
        assert_eq!(hit.match_text, "朱元璋");
        assert_eq!(hit.match_count, 1);
        assert_eq!(hit.match_offset_in_para, 8);
        assert!(hit.full_paragraph.contains("朱元璋"));
        assert!(hit.snippet_before.contains("前缀文字"));

        let diversified = diversify_across_books(vec![p2, p3], 2);
        assert_eq!(diversified.len(), 2);
        assert_eq!(diversified[0].book_id, "b1");
        assert_eq!(diversified[1].book_id, "b2");
    }
}
