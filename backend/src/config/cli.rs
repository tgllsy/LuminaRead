use std::path::PathBuf;

use super::models::AppConfig;
use super::parser::{normalize_api_prefix, parse_bool};

pub enum CliActionResult {
    Continue { explicit_config: Option<PathBuf>, print_config_only: bool },
    ExitSuccess,
    ExitError(String),
}

pub fn print_help() {
    println!(
        "LuminaRead v{}\nUsage: luminaread [-c FILE] [-H HOST] [-p PORT] [-b HOST:PORT] [-d DATA_DIR] [--db-path FILE] [--dist-dir DIR] [--proxy URL] [--init-config [FILE]] [--print-config] [--clean-cache] [--reset-db] [-h|--help] [-V|--version]",
        env!("CARGO_PKG_VERSION")
    );
}

pub fn handle_early_cli_flags(args: &[String], cfg: &AppConfig) -> Option<CliActionResult> {
    let (mut i, mut explicit_config, mut init_target, mut print_config_only) = (1, None, None, false);
    while i < args.len() {
        let arg = args[i].as_str();
        match arg {
            "-h" | "--help" => { print_help(); return Some(CliActionResult::ExitSuccess); }
            "-V" | "--version" => { println!("LuminaRead v{}", env!("CARGO_PKG_VERSION")); return Some(CliActionResult::ExitSuccess); }
            "--print-config" => print_config_only = true,
            "--init-config" => {
                if i + 1 < args.len() && !args[i + 1].starts_with('-') { init_target = Some(PathBuf::from(&args[i + 1])); i += 1; }
                else { init_target = Some(PathBuf::from("config.toml")); }
            }
            "-c" | "--config" if i + 1 < args.len() => { explicit_config = Some(PathBuf::from(&args[i + 1])); i += 1; }
            _ if arg.starts_with("--config=") => explicit_config = Some(PathBuf::from(arg.trim_start_matches("--config="))),
            _ if arg.starts_with("--init-config=") => init_target = Some(PathBuf::from(arg.trim_start_matches("--init-config="))),
            _ => {}
        }
        i += 1;
    }
    if let Some(target) = init_target {
        return match super::serializer::save_to_toml(cfg, &target) {
            Ok(_) => { println!("已生成默认配置文件: {}", target.display()); Some(CliActionResult::ExitSuccess) }
            Err(e) => Some(CliActionResult::ExitError(format!("生成配置文件失败 ({}): {}", target.display(), e))),
        };
    }
    Some(CliActionResult::Continue { explicit_config, print_config_only })
}

pub fn apply_cli_overrides(
    cfg: &mut AppConfig,
    args: &[String],
    custom_data: &mut Option<PathBuf>,
    custom_dist: &mut Option<PathBuf>,
    custom_db: &mut Option<PathBuf>,
) {
    let mut j = 1;
    while j < args.len() {
        let (key, val_opt) = match args[j].split_once('=') {
            Some((k, v)) => (k, Some(v.to_string())),
            None => (args[j].as_str(), None),
        };
        let mut take_val = || val_opt.clone().or_else(|| {
            if j + 1 < args.len() { j += 1; Some(args[j].clone()) } else { None }
        });
        match key {
            "-H" | "--host" => { if let Some(v) = take_val() { cfg.host = v; } }
            "-p" | "--port" => { if let Some(p) = take_val().and_then(|v| v.parse().ok()) { cfg.port = p; } }
            "-b" | "--bind" => {
                if let Some(v) = take_val() {
                    if let Some((h, p)) = v.rsplit_once(':') {
                        if !h.is_empty() { cfg.host = h.to_string(); }
                        if let Ok(port) = p.parse() { cfg.port = port; }
                    } else if let Ok(port) = v.parse() { cfg.port = port; } else { cfg.host = v; }
                }
            }
            "--api-prefix" => { if let Some(v) = take_val() { cfg.api_prefix = normalize_api_prefix(&v); } }
            "--api-base-url" => { if let Some(v) = take_val() { cfg.api_base_url = v.trim_end_matches('/').to_string(); } }
            "-d" | "--data-dir" => { if let Some(v) = take_val() { *custom_data = Some(PathBuf::from(v)); } }
            "--db-path" => { if let Some(v) = take_val() { *custom_db = Some(PathBuf::from(v)); } }
            "--dist-dir" => { if let Some(v) = take_val() { *custom_dist = Some(PathBuf::from(v)); cfg.prefer_external_dist = true; } }
            "--prefer-external-dist" => cfg.prefer_external_dist = val_opt.as_deref().map(parse_bool).unwrap_or(true),
            "--proxy" | "--proxy-url" => {
                if let Some(v) = take_val() {
                    cfg.proxy_url = if v.eq_ignore_ascii_case("none") || v.eq_ignore_ascii_case("off") { String::new() } else { v };
                }
            }
            "--google-translate-url" | "--translate-endpoint" => { if let Some(v) = take_val() { cfg.endpoints.google_translate_url = v; } }
            "--mymemory-translate-url" => { if let Some(v) = take_val() { cfg.endpoints.mymemory_translate_url = v; } }
            "--youdao-translate-url" => { if let Some(v) = take_val() { cfg.endpoints.youdao_translate_url = v; } }
            "--edge-tts-url" => { if let Some(v) = take_val() { cfg.endpoints.edge_tts_ws_url = v; } }
            "--google-tts-url" => { if let Some(v) = take_val() { cfg.endpoints.google_tts_url = v; } }
            "--baidu-tts-url" => { if let Some(v) = take_val() { cfg.endpoints.baidu_tts_url = v; } }
            "--youdao-tts-url" => { if let Some(v) = take_val() { cfg.endpoints.youdao_tts_url = v; } }
            "--tts-endpoint" | "--custom-tts-url" => { if let Some(v) = take_val() { cfg.endpoints.custom_tts_url = v; } }
            "--default-voice" => { if let Some(v) = take_val() { cfg.endpoints.default_tts_voice = v; } }
            "--lifeos-endpoint" | "--lifeos-api-url" => { if let Some(v) = take_val() { cfg.endpoints.lifeos_api_url = v; } }
            "--zlib-url" => { if let Some(v) = take_val() { cfg.endpoints.zlib_url = v; } }
            "--annas-url" => { if let Some(v) = take_val() { cfg.endpoints.annas_archive_url = v; } }
            "--gutenberg-url" => { if let Some(v) = take_val() { cfg.endpoints.gutenberg_url = v; } }
            "--openlibrary-url" => { if let Some(v) = take_val() { cfg.endpoints.openlibrary_url = v; } }
            "--archive-url" => { if let Some(v) = take_val() { cfg.endpoints.archive_org_url = v; } }
            "--max-upload-mb" => { if let Some(mb) = take_val().and_then(|v| v.parse::<usize>().ok()) { cfg.max_upload_mb = mb.max(1); } }
            "--log-level" => { if let Some(v) = take_val() { cfg.log_level = v; } }
            "--clean-cache" | "--clear-cache" => cfg.clean_cache_on_start = true,
            "--reset-db" | "--clean-db" => cfg.reset_db_on_start = true,
            _ => {}
        }
        j += 1;
    }
}
