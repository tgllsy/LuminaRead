use serde_json::Value;
use std::path::{Path, PathBuf};

use super::models::AppConfig;
use super::parser::{escape_toml_str, normalize_api_prefix, parse_bool, parse_simple_toml};

fn env_non_empty(keys: &[&str]) -> Option<String> {
    keys.iter()
        .find_map(|k| std::env::var(k).ok().map(|v| v.trim().to_string()).filter(|v| !v.is_empty()))
}

pub fn apply_env_overrides(cfg: &mut AppConfig) {
    if let Some(h) = env_non_empty(&["HOST"]) { cfg.host = h; }
    if let Some(p) = env_non_empty(&["PORT"]).and_then(|v| v.parse().ok()) { cfg.port = p; }
    if let Some(ap) = env_non_empty(&["API_PREFIX"]) { cfg.api_prefix = normalize_api_prefix(&ap); }
    if let Ok(ab) = std::env::var("API_BASE_URL") { cfg.api_base_url = ab.trim_end_matches('/').to_string(); }
    if let Some(d) = env_non_empty(&["DATA_DIR"]) { cfg.data_dir = PathBuf::from(d); }
    if let Some(db) = env_non_empty(&["DB_PATH"]) { cfg.db_path = PathBuf::from(db); }
    if let Some(dist) = env_non_empty(&["DIST_DIR"]) { cfg.dist_dir = PathBuf::from(dist); cfg.prefer_external_dist = true; }
    if let Some(proxy) = env_non_empty(&["HTTPS_PROXY", "HTTP_PROXY", "https_proxy", "http_proxy"]) { cfg.proxy_url = proxy; }
    if let Some(lifeos) = env_non_empty(&["LIFEOS_API_BASE"]) { cfg.endpoints.lifeos_api_url = lifeos; }
    if let Some(mb) = env_non_empty(&["MAX_UPLOAD_MB"]).and_then(|v| v.parse::<usize>().ok()) { cfg.max_upload_mb = mb.max(1); }
    if let Ok(token) = std::env::var("ADMIN_TOKEN") { cfg.admin_token = token.trim().to_string(); }
}

fn patch_endpoints_from_map(cfg: &mut AppConfig, get_str: impl Fn(&str) -> Option<String>) {
    if let Ok(Value::Object(mut ep_map)) = serde_json::to_value(&cfg.endpoints) {
        let mut changed = false;
        for (k, v) in ep_map.iter_mut() {
            if let Some(new_val) = get_str(k) {
                *v = Value::String(new_val);
                changed = true;
            }
        }
        if changed {
            if let Ok(updated) = serde_json::from_value(Value::Object(ep_map)) {
                cfg.endpoints = updated;
            }
        }
    }
}

pub fn apply_file_content(cfg: &mut AppConfig, content: &str) {
    let trimmed = content.trim();
    if trimmed.is_empty() { return; }
    if trimmed.starts_with('{') {
        if let Ok(val) = serde_json::from_str::<Value>(trimmed) {
            apply_json_patch(cfg, &val);
            return;
        }
    }
    let kv = parse_simple_toml(trimmed);
    let mut explicit_db: Option<PathBuf> = None;

    for (k, v) in &kv {
        match k.as_str() {
            "host" | "server.host" => cfg.host = v.clone(),
            "port" | "server.port" => { if let Ok(p) = v.parse() { cfg.port = p; } }
            "api_prefix" | "server.api_prefix" => cfg.api_prefix = normalize_api_prefix(v),
            "api_base_url" | "server.api_base_url" => cfg.api_base_url = v.trim_end_matches('/').to_string(),
            "log_level" | "server.log_level" => cfg.log_level = v.clone(),
            "max_upload_mb" | "server.max_upload_mb" => { if let Ok(mb) = v.parse::<usize>() { cfg.max_upload_mb = mb.max(1); } }
            "prefer_external_dist" | "server.prefer_external_dist" => cfg.prefer_external_dist = parse_bool(v),
            "data_dir" | "storage.data_dir" if !v.is_empty() => {
                let p = PathBuf::from(v);
                cfg.data_dir = if p.is_absolute() || cfg.root_dir == Path::new(".") { p } else { cfg.root_dir.join(p) };
            }
            "db_path" | "storage.db_path" if !v.is_empty() => explicit_db = Some(PathBuf::from(v)),
            "dist_dir" | "storage.dist_dir" if !v.is_empty() => cfg.dist_dir = PathBuf::from(v),
            "proxy_url" | "network.proxy_url" => cfg.proxy_url = v.clone(),
            "connect_timeout_secs" | "network.connect_timeout_secs" => { if let Ok(s) = v.parse::<u64>() { cfg.connect_timeout_secs = s.max(1); } }
            "request_timeout_secs" | "network.request_timeout_secs" => { if let Ok(s) = v.parse::<u64>() { cfg.request_timeout_secs = s.max(1); } }
            "ai_api_key" | "ai.api_key" => cfg.ai.api_key = v.clone(),
            "ai_base_url" | "ai.api_base_url" => cfg.ai.api_base_url = v.trim_end_matches('/').to_string(),
            "ai_model" | "ai.model" => cfg.ai.model = v.clone(),
            "ai_temperature" | "ai.temperature" => { if let Ok(t) = v.parse() { cfg.ai.temperature = t; } }
            "ai_max_tokens" | "ai.max_tokens" => { if let Ok(tok) = v.parse() { cfg.ai.max_tokens = tok; } }
            _ => {}
        }
    }
    patch_endpoints_from_map(cfg, |field| {
        kv.get(&format!("endpoints.{}", field)).or_else(|| kv.get(field)).cloned()
    });
    cfg.recompute_derived_paths(explicit_db);
}

pub fn apply_json_patch(cfg: &mut AppConfig, patch: &Value) {
    let get_str = |obj: &Value, key: &str| obj.get(key).and_then(|v| v.as_str()).map(|s| s.to_string());
    let get_u64 = |obj: &Value, key: &str| obj.get(key).and_then(|v| v.as_u64());

    let srv = patch.get("server").unwrap_or(patch);
    if let Some(v) = get_str(srv, "host") { cfg.host = v; }
    if let Some(v) = get_u64(srv, "port") { cfg.port = v as u16; }
    if let Some(v) = get_str(srv, "api_prefix") { cfg.api_prefix = normalize_api_prefix(&v); }
    if let Some(v) = get_str(srv, "api_base_url") { cfg.api_base_url = v.trim_end_matches('/').to_string(); }
    if let Some(v) = get_str(srv, "log_level") { cfg.log_level = v; }
    if let Some(v) = get_u64(srv, "max_upload_mb") { cfg.max_upload_mb = (v as usize).max(1); }

    let net = patch.get("network").unwrap_or(patch);
    if let Some(v) = get_str(net, "proxy_url") { cfg.proxy_url = v; }
    if let Some(v) = get_u64(net, "connect_timeout_secs") { cfg.connect_timeout_secs = v.max(1); }
    if let Some(v) = get_u64(net, "request_timeout_secs") { cfg.request_timeout_secs = v.max(1); }

    let ep = patch.get("endpoints").unwrap_or(patch);
    patch_endpoints_from_map(cfg, |field| get_str(ep, field));

    let ai = patch.get("ai").unwrap_or(patch);
    let new_key = get_str(ai, "api_key").filter(|v| v != "******");
    let base_changed = get_str(ai, "api_base_url").map(|v| {
        let next = v.trim_end_matches('/').to_string();
        let changed = next != cfg.ai.api_base_url;
        cfg.ai.api_base_url = next;
        changed
    }).unwrap_or(false);
    if let Some(v) = new_key { cfg.ai.api_key = v; } else if base_changed { cfg.ai.api_key.clear(); }
    if let Some(v) = get_str(ai, "model") { cfg.ai.model = v; }
    if let Some(v) = ai.get("temperature").and_then(|v| v.as_f64()) { cfg.ai.temperature = v as f32; }
    if let Some(v) = ai.get("max_tokens").and_then(|v| v.as_u64()) { cfg.ai.max_tokens = v as usize; }

    cfg.recompute_derived_paths(None);
}

pub fn to_toml_string(cfg: &AppConfig) -> String {
    let mut out = format!(
        "[server]\nhost = \"{}\"\nport = {}\napi_prefix = \"{}\"\napi_base_url = \"{}\"\nlog_level = \"{}\"\nmax_upload_mb = {}\nprefer_external_dist = {}\n\n[storage]\ndata_dir = \"{}\"\ndb_path = \"{}\"\ndist_dir = \"{}\"\n\n[network]\nproxy_url = \"{}\"\nconnect_timeout_secs = {}\nrequest_timeout_secs = {}\n\n[endpoints]\n",
        escape_toml_str(&cfg.host), cfg.port, escape_toml_str(&cfg.api_prefix),
        escape_toml_str(&cfg.api_base_url), escape_toml_str(&cfg.log_level),
        cfg.max_upload_mb, cfg.prefer_external_dist,
        escape_toml_str(&cfg.data_dir.to_string_lossy()),
        escape_toml_str(&cfg.db_path.to_string_lossy()),
        escape_toml_str(&cfg.dist_dir.to_string_lossy()),
        escape_toml_str(&cfg.proxy_url), cfg.connect_timeout_secs, cfg.request_timeout_secs,
    );
    if let Ok(Value::Object(ep_map)) = serde_json::to_value(&cfg.endpoints) {
        for (k, v) in ep_map {
            if let Some(s) = v.as_str() {
                out.push_str(&format!("{} = \"{}\"\n", k, escape_toml_str(s)));
            }
        }
    }
    out.push_str(&format!(
        "\n[ai]\napi_key = \"{}\"\napi_base_url = \"{}\"\nmodel = \"{}\"\ntemperature = {}\nmax_tokens = {}\n",
        escape_toml_str(&cfg.ai.api_key), escape_toml_str(&cfg.ai.api_base_url),
        escape_toml_str(&cfg.ai.model), cfg.ai.temperature, cfg.ai.max_tokens,
    ));
    out
}

pub fn save_to_toml(cfg: &AppConfig, path: &Path) -> std::io::Result<()> {
    if let Some(parent) = path.parent().filter(|p| !p.as_os_str().is_empty()) {
        let _ = std::fs::create_dir_all(parent);
    }
    std::fs::write(path, to_toml_string(cfg))
}
