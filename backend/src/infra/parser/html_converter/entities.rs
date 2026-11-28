pub fn decode_html_entities(input: &str) -> String {
    let replaced = input
        .replace("&nbsp;", " ")
        .replace("&#160;", " ")
        .replace("&lt;", "<")
        .replace("&gt;", ">")
        .replace("&amp;", "&")
        .replace("&quot;", "\"")
        .replace("&#39;", "'")
        .replace("&apos;", "'")
        .replace("&ldquo;", "“")
        .replace("&rdquo;", "”")
        .replace("&lsquo;", "‘")
        .replace("&rsquo;", "’")
        .replace("&mdash;&mdash;", "——")
        .replace("&mdash;", "—")
        .replace("&ndash;", "–")
        .replace("&hellip;", "…")
        .replace("&copy;", "©")
        .replace("&reg;", "®")
        .replace("&trade;", "™");

    decode_numeric_entities(&replaced)
}

fn decode_numeric_entities(input: &str) -> String {
    if !input.contains("&#") {
        return input.to_string();
    }
    let mut out = String::with_capacity(input.len());
    let mut rest = input;
    while let Some(start) = rest.find("&#") {
        out.push_str(&rest[..start]);
        let after = &rest[start + 2..];
        if let Some(semi) = after.find(';') {
            if semi > 0 && semi <= 8 {
                let token = &after[..semi];
                let parsed = if let Some(hex) =
                    token.strip_prefix('x').or_else(|| token.strip_prefix('X'))
                {
                    u32::from_str_radix(hex, 16).ok()
                } else {
                    token.parse::<u32>().ok()
                };
                if let Some(code) = parsed.and_then(char::from_u32) {
                    out.push(code);
                    rest = &after[semi + 1..];
                    continue;
                }
            }
        }
        out.push_str("&#");
        rest = after;
    }
    out.push_str(rest);
    out
}

pub fn cleanup_reader_paragraphs(raw: &str) -> String {
    let mut cleaned_paras = Vec::new();
    let mut in_code_fence = false;
    let mut code_buf = Vec::new();

    for p in raw.split("\n\n") {
        let trimmed = p.trim();
        if trimmed.is_empty() && !in_code_fence {
            continue;
        }

        if in_code_fence {
            code_buf.push(p.trim_end());
            if trimmed.ends_with("```") {
                cleaned_paras.push(code_buf.join("\n"));
                code_buf.clear();
                in_code_fence = false;
            }
            continue;
        }

        if trimmed.starts_with("```") {
            let fence_count = trimmed.matches("```").count();
            if fence_count >= 2 && trimmed.ends_with("```") {
                let preserved = p
                    .trim_matches('\n')
                    .lines()
                    .map(|l| l.trim_end())
                    .collect::<Vec<_>>()
                    .join("\n");
                cleaned_paras.push(preserved);
            } else {
                in_code_fence = true;
                code_buf.push(p.trim_matches('\n'));
            }
            continue;
        }

        let single_line = trimmed
            .lines()
            .map(str::trim)
            .filter(|l| !l.is_empty())
            .collect::<Vec<_>>()
            .join("\n");
        if !single_line.is_empty() {
            cleaned_paras.push(single_line);
        }
    }

    if !code_buf.is_empty() {
        let mut last_code = code_buf.join("\n");
        if !last_code.trim_end().ends_with("```") {
            last_code.push_str("\n```");
        }
        cleaned_paras.push(last_code);
    }

    cleaned_paras.join("\n\n")
}
