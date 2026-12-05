use std::net::{IpAddr, ToSocketAddrs};
use std::sync::OnceLock;
use std::time::Duration;

pub const DEFAULT_BROWSER_UA: &str =
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";

static SHARED_HTTP_CLIENT: OnceLock<reqwest::Client> = OnceLock::new();

#[derive(Debug, Clone)]
pub struct HttpClientOptions<'a> {
    pub timeout_secs: u64,
    pub connect_timeout_secs: u64,
    pub proxy_url: Option<&'a str>,
    pub no_proxy: bool,
    pub user_agent: Option<&'a str>,
    pub pool_max_idle_per_host: Option<usize>,
}

impl Default for HttpClientOptions<'_> {
    fn default() -> Self {
        Self {
            timeout_secs: 60,
            connect_timeout_secs: 6,
            proxy_url: None,
            no_proxy: false,
            user_agent: Some(DEFAULT_BROWSER_UA),
            pool_max_idle_per_host: Some(32),
        }
    }
}

/// Shared pooled HTTP client for standard direct requests without custom proxy overrides.
pub fn shared_client() -> &'static reqwest::Client {
    SHARED_HTTP_CLIENT.get_or_init(|| {
        build_client(HttpClientOptions::default()).unwrap_or_default()
    })
}

/// Canonical `reqwest::Client` factory used across AI, TTS, Discovery, and Export services.
fn is_safe_ip(ip: IpAddr) -> bool {
    match ip {
        IpAddr::V4(v4) => {
            let o = v4.octets();
            let is_cgnat = o[0] == 100 && (o[1] & 0xc0) == 64;
            !(v4.is_loopback()
                || v4.is_private()
                || v4.is_link_local()
                || v4.is_broadcast()
                || v4.is_unspecified()
                || v4.is_multicast()
                || o[0] == 0
                || is_cgnat)
        }
        IpAddr::V6(v6) => {
            if let Some(mapped) = v6.to_ipv4_mapped() {
                return is_safe_ip(IpAddr::V4(mapped));
            }
            !(v6.is_loopback()
                || v6.is_unspecified()
                || v6.is_multicast()
                || (v6.segments()[0] & 0xfe00) == 0xfc00
                || (v6.segments()[0] & 0xffc0) == 0xfe80)
        }
    }
}

fn extract_url_host_port(raw_url: &str) -> Option<(String, u16)> {
    let u = raw_url.trim().to_ascii_lowercase();
    let default_port = if u.starts_with("https://") {
        443
    } else if u.starts_with("http://") {
        80
    } else {
        return None;
    };
    let after_scheme = u.split("://").nth(1)?;
    let authority = after_scheme.split(['/', '?', '#']).next()?;
    let host_port = authority.rsplit('@').next().unwrap_or(authority);
    if host_port.starts_with('[') {
        let end = host_port.find(']')?;
        let host = &host_port[1..end];
        let port = host_port[end + 1..]
            .strip_prefix(':')
            .and_then(|p| p.parse::<u16>().ok())
            .unwrap_or(default_port);
        Some((host.to_string(), port))
    } else if let Some((h, p)) = host_port.rsplit_once(':') {
        let port = p.parse::<u16>().ok()?;
        Some((h.to_string(), port))
    } else {
        Some((host_port.to_string(), default_port))
    }
}

fn looks_like_nonstandard_ipv4(host: &str) -> bool {
    // Reject decimal/hex/octal/shorthand numeric IPv4 encodings (e.g. 2130706433, 0x7f000001, 0177.0.0.1, 127.1)
    let parts: Vec<&str> = host.split('.').collect();
    !parts.is_empty()
        && parts.len() <= 4
        && parts.iter().all(|p| {
            !p.is_empty()
                && (p.chars().all(|c| c.is_ascii_digit())
                    || p.strip_prefix("0x").map(|h| !h.is_empty() && h.chars().all(|c| c.is_ascii_hexdigit())).unwrap_or(false))
        })
}

pub fn is_safe_external_url(raw_url: &str) -> bool {
    let Some((host, _)) = extract_url_host_port(raw_url) else {
        return false;
    };
    if host.is_empty()
        || host == "localhost"
        || host.ends_with(".localhost")
        || host.ends_with(".local")
        || host.ends_with(".internal")
        || host.ends_with(".lan")
    {
        return false;
    }
    if let Ok(ip) = host.parse::<IpAddr>() {
        return is_safe_ip(ip);
    }
    if looks_like_nonstandard_ipv4(&host) {
        return false;
    }
    true
}

/// Validates URL syntax plus resolved DNS IPs to block private/loopback targets.
/// shortcut: sync DNS check before request, upgrade to custom reqwest::dns::Resolve to close DNS rebinding window
pub fn is_safe_resolved_url(raw_url: &str) -> bool {
    if !is_safe_external_url(raw_url) {
        return false;
    }
    let Some((host, port)) = extract_url_host_port(raw_url) else {
        return false;
    };
    if host.parse::<IpAddr>().is_ok() {
        return true;
    }
    if let Ok(addrs) = (host.as_str(), port).to_socket_addrs() {
        let mut saw_any = false;
        for addr in addrs {
            saw_any = true;
            if !is_safe_ip(addr.ip()) {
                return false;
            }
        }
        if saw_any {
            return true;
        }
    }
    true
}

pub fn build_client(opts: HttpClientOptions<'_>) -> Option<reqwest::Client> {
    let mut builder = reqwest::Client::builder()
        .timeout(Duration::from_secs(opts.timeout_secs.max(1)))
        .connect_timeout(Duration::from_secs(opts.connect_timeout_secs.max(1)))
        .pool_idle_timeout(Duration::from_secs(90))
        .tcp_nodelay(true)
        .redirect(reqwest::redirect::Policy::custom(|attempt| {
            if attempt.previous().len() >= 10 {
                attempt.error("too many redirects")
            } else if is_safe_resolved_url(attempt.url().as_str()) {
                attempt.follow()
            } else {
                attempt.error("unsafe redirect target")
            }
        }));

    if let Some(max_idle) = opts.pool_max_idle_per_host {
        builder = builder.pool_max_idle_per_host(max_idle);
    }
    if let Some(ua) = opts.user_agent {
        builder = builder.user_agent(ua);
    }
    if opts.no_proxy {
        builder = builder.no_proxy();
    } else if let Some(proxy) = opts.proxy_url.map(str::trim).filter(|p| !p.is_empty()) {
        if let Ok(p) = reqwest::Proxy::all(proxy) {
            builder = builder.proxy(p);
        }
    }

    builder.build().ok()
}

/// Returns the shared client when `proxy` is empty and timeout matches defaults;
/// otherwise builds a dedicated client configured with the requested proxy/timeouts.
pub fn client_for_proxy(proxy: &str, timeout_secs: u64, connect_timeout_secs: u64) -> Option<reqwest::Client> {
    let clean = proxy.trim();
    if clean.is_empty() && timeout_secs == 60 && connect_timeout_secs <= 6 {
        return Some(shared_client().clone());
    }
    build_client(HttpClientOptions {
        timeout_secs,
        connect_timeout_secs,
        proxy_url: if clean.is_empty() { None } else { Some(clean) },
        ..HttpClientOptions::default()
    })
}

/// Streams a response body into memory while enforcing a hard upper byte limit.
pub async fn stream_response_capped(
    mut resp: reqwest::Response,
    max_bytes: usize,
) -> Option<Vec<u8>> {
    let mut buf = Vec::new();
    while let Ok(Some(chunk)) = resp.chunk().await {
        if buf.len() + chunk.len() > max_bytes {
            return None;
        }
        buf.extend_from_slice(&chunk);
    }
    if buf.is_empty() {
        None
    } else {
        Some(buf)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_build_default_client_succeeds() {
        assert!(build_client(HttpClientOptions::default()).is_some());
        assert!(client_for_proxy("", 60, 6).is_some());
        assert!(client_for_proxy("http://127.0.0.1:7890", 15, 3).is_some());
    }
}
