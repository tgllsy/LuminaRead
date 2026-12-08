use serde_json::Value;
use sha2::{Digest, Sha256};
use std::collections::HashMap;
use std::sync::OnceLock;

const SIMP_TRAD_STR: &str = "泽澤东東选選资資论論红紅楼樓梦夢体體鲁魯独獨类類简簡儿兒鉴鑑邓鄧时時国國传傳与與万萬历曆围圍枪槍炮砲钢鋼铁鐵苏蘇乱亂爱愛边邊见見记記华華马馬战戰争爭书書馆館辞辭经經济濟学學会會册冊节節义義党黨军軍语語录錄诗詩词詞话話说說读讀写寫译譯编編辑輯续續长長汉漢晋晉游遊浒滸斋齋异異厢廂庄莊孙孫黄黃内內纲綱开開笔筆谈談观觀间間乌烏众眾乡鄉欧歐电電呐吶骆駱驼駝倾傾恋戀缘緣兰蘭尘塵额額尔爾纳納许許卖賣丰豐劳勞软軟显顯镜鏡庆慶余餘诛誅盗盜灯燈龙龍雕鵰侠俠侣侶连連诀訣飞飛剑劍沧滄昆崑仑崙灵靈图圖亚亞罗羅维維萨薩凯凱卢盧韦韋荣榮费費达達顿頓麦麥冯馮诺諾农農乔喬奥奧缪繆诃訶伦倫杰傑汤湯纪紀莱萊弥彌岛島树樹钱錢钟鍾吕呂陈陳顾顧颉頡刚剛适適启啟实實从從张張萧蕭闻聞遥遙贾賈残殘来來迟遲毕畢刘劉云雲严嚴忆憶韩韓阎閻当當欢歡温溫晖暉杨楊蒋蔣宾賓";

fn char_maps() -> &'static (HashMap<char, char>, HashMap<char, char>) {
    static MAPS: OnceLock<(HashMap<char, char>, HashMap<char, char>)> = OnceLock::new();
    MAPS.get_or_init(|| {
        let chars: Vec<char> = SIMP_TRAD_STR.chars().collect();
        let mut s2t = HashMap::with_capacity(chars.len() / 2);
        let mut t2s = HashMap::with_capacity(chars.len() / 2);
        for pair in chars.chunks_exact(2) {
            s2t.insert(pair[0], pair[1]);
            t2s.insert(pair[1], pair[0]);
        }
        (s2t, t2s)
    })
}

pub fn to_simplified_chinese(s: &str) -> String {
    let (_, t2s) = char_maps();
    s.chars().map(|c| *t2s.get(&c).unwrap_or(&c)).collect()
}

pub fn to_traditional_chinese(s: &str) -> String {
    let (s2t, _) = char_maps();
    s.chars().map(|c| *s2t.get(&c).unwrap_or(&c)).collect()
}

pub fn normalize_for_match(s: &str) -> String {
    let simp = to_simplified_chinese(s).to_lowercase();
    simp.chars()
        .filter(|c| c.is_alphanumeric() || ('\u{4e00}'..='\u{9fff}').contains(c))
        .collect()
}

pub fn strip_promotional_parentheticals(raw_title: &str) -> String {
    let mut out = String::new();
    let mut depth = 0i32;
    let mut group = String::new();

    for ch in raw_title.chars() {
        if matches!(ch, '（' | '(' | '【') {
            if depth == 0 { group.clear(); }
            depth += 1;
            group.push(ch);
        } else if matches!(ch, '）' | ')' | '】') {
            if depth > 0 {
                group.push(ch);
                depth -= 1;
                if depth == 0 {
                    let inner_len = group.chars().count();
                    let lower_g = group.to_lowercase();
                    let is_promo = inner_len >= 12
                        || lower_g.contains("z-lib")
                        || lower_g.contains("1lib")
                        || lower_g.contains("力荐")
                        || lower_g.contains("得主");
                    if !is_promo {
                        out.push_str(&group);
                    }
                    group.clear();
                }
            } else {
                out.push(ch);
            }
        } else if depth > 0 {
            group.push(ch);
        } else {
            out.push(ch);
        }
    }
    let res = out.trim().to_string();
    if res.is_empty() {
        raw_title.trim().to_string()
    } else {
        res
    }
}

pub fn strip_xml_tags(s: &str) -> String {
    let without_cdata = s.replace("<![CDATA[", "").replace("]]>", "");
    let mut out = String::with_capacity(without_cdata.len());
    let mut in_tag = false;
    for ch in without_cdata.chars() {
        match ch {
            '<' => { in_tag = true; out.push(' '); }
            '>' => { in_tag = false; out.push(' '); }
            _ if !in_tag => out.push(ch),
            _ => {}
        }
    }
    out.replace("&nbsp;", " ")
        .replace("&amp;", "&")
        .replace("&lt;", "<")
        .replace("&gt;", ">")
        .replace("&quot;", "\"")
        .replace("&#39;", "'")
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
}

pub fn pick_cover_color(seed: &str) -> &'static str {
    const PALETTE: &[&str] = &[
        "#1e3a8a", "#0f4c5c", "#7c2d12", "#14532d",
        "#312e81", "#4c1d95", "#831843", "#1e293b",
    ];
    let mut hash: u32 = 0;
    for b in seed.bytes() {
        hash = hash.wrapping_mul(31).wrapping_add(b as u32);
    }
    PALETTE[(hash as usize) % PALETTE.len()]
}

pub fn format_bytes(bytes: u64) -> String {
    if bytes == 0 {
        return "1.2 MB".to_string();
    }
    if bytes < 1024 {
        format!("{} B", bytes)
    } else if bytes < 1024 * 1024 {
        format!("{} KB", bytes / 1024)
    } else {
        format!("{:.2} MB", bytes as f64 / (1024.0 * 1024.0))
    }
}

pub fn matches_language_filter(item_lang: &str, filter_lang: &str) -> bool {
    let fl = filter_lang.trim().to_lowercase();
    if fl.is_empty() || fl == "all" {
        return true;
    }
    let il = item_lang.trim().to_lowercase();
    if fl == "zh" || fl == "zh-cn" {
        return il.starts_with("zh") || il.contains("chi") || il.contains("zho") || il.contains("chinese");
    }
    if fl == "en" {
        return il.starts_with("en") || il.contains("eng") || il.contains("english");
    }
    il.starts_with(&fl)
}

pub fn score_book_relevance(item: &Value, raw_query: &str) -> i64 {
    let norm_q = normalize_for_match(raw_query);
    if norm_q.is_empty() {
        return 500;
    }

    let raw_title = item.get("title").and_then(|v| v.as_str()).unwrap_or("");
    let raw_author = item.get("author").and_then(|v| v.as_str()).unwrap_or("");
    let stripped_title = strip_promotional_parentheticals(raw_title);
    let main_part = stripped_title
        .split(|c| matches!(c, ':' | '：' | '·' | '—' | '-' | '（' | '('))
        .next()
        .unwrap_or(&stripped_title);
    let core_main_title = normalize_for_match(main_part);
    let full_norm_title = normalize_for_match(&stripped_title);
    let norm_author = normalize_for_match(raw_author);

    let mut score: i64 = 0;
    if full_norm_title == norm_q {
        score += 1000;
    } else if core_main_title == norm_q {
        score += 860;
    } else if core_main_title.starts_with(&norm_q) {
        score += 720;
    } else if full_norm_title.starts_with(&norm_q) {
        score += 640;
    } else if core_main_title.contains(&norm_q) {
        score += 500;
    } else if full_norm_title.contains(&norm_q) {
        score += 360;
    } else if norm_author == norm_q || norm_author.contains(&norm_q) {
        score += 420;
    } else {
        score += 150;
    }

    let derivative_keywords = [
        "中的", "解读", "导读", "研究", "简介", "概说", "词典", "辞典",
        "选读", "论文", "资料", "对比", "讲义", "札记", "考证", "鉴赏",
        "之谜", "带着", "开局", "穿越", "重生", "系统", "同人", "硬钢",
        "我是崩坏", "让你", "短视频", "直播",
    ];
    if derivative_keywords.iter().any(|kw| stripped_title.contains(kw) && !raw_query.contains(kw)) {
        score -= 300;
    }

    let ia_id = item.get("ia_identifier").and_then(|v| v.as_str()).unwrap_or("");
    if ia_id.starts_with("fanqienovel-") {
        score -= 220;
    }

    let fmt = item.get("format").and_then(|v| v.as_str()).unwrap_or("").to_lowercase();
    match fmt.as_str() {
        "epub" => score += 90,
        "txt" => score += 70,
        "pdf" => score += 55,
        "mobi" => score += 45,
        _ => {}
    }

    let has_direct = item.get("libgen_md5").and_then(|v| v.as_str()).map(|s| !s.is_empty()).unwrap_or(false)
        || !ia_id.is_empty()
        || item.get("download_url").and_then(|v| v.as_str()).map(|s| !s.is_empty()).unwrap_or(false);
    if has_direct {
        score += 45;
    }

    score
}

pub fn sha256_short(input: &str) -> String {
    let mut h = Sha256::new();
    h.update(input.as_bytes());
    hex::encode(h.finalize())[..32].to_string()
}

pub fn url_encode(input: &str) -> String {
    let mut out = String::with_capacity(input.len() * 3);
    for b in input.as_bytes() {
        if b.is_ascii_alphanumeric() || matches!(*b, b'-' | b'_' | b'.' | b'~') {
            out.push(*b as char);
        } else {
            out.push_str(&format!("%{:02X}", b));
        }
    }
    out
}

pub use crate::infra::http::is_safe_external_url;

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_is_safe_external_url() {
        assert!(is_safe_external_url("https://www.gutenberg.org/ebooks/123.epub"));
        assert!(is_safe_external_url("http://example.com/book.epub"));

        // Loopback & local
        assert!(!is_safe_external_url("http://127.0.0.1/admin"));
        assert!(!is_safe_external_url("http://localhost:8080"));
        assert!(!is_safe_external_url("http://user:pass@127.0.0.1:8080/secret"));
        assert!(!is_safe_external_url("http://[::1]:8080"));

        // Private LAN
        assert!(!is_safe_external_url("http://192.168.1.1/"));
        assert!(!is_safe_external_url("http://10.0.0.1:3000/"));
        assert!(!is_safe_external_url("http://172.16.0.1/"));
        assert!(!is_safe_external_url("http://169.254.169.254/latest/meta-data/"));
        assert!(!is_safe_external_url("http://server.local/"));
        assert!(!is_safe_external_url("http://nas.internal/"));
        assert!(!is_safe_external_url("http://[::ffff:127.0.0.1]:8080/"));
        assert!(!is_safe_external_url("http://2130706433/"));
        assert!(!is_safe_external_url("http://0x7f000001/"));
        assert!(!is_safe_external_url("http://127.1/"));
    }
}
