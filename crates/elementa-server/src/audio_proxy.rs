use crate::error::{AppError, AppResult};
use axum::body::Body;
use axum::extract::Query;
use axum::http::header::{CACHE_CONTROL, CONTENT_LENGTH, CONTENT_TYPE};
use axum::http::HeaderValue;
use axum::response::Response;
use futures_util::StreamExt;
use serde::Deserialize;
use std::net::{IpAddr, Ipv4Addr, Ipv6Addr, SocketAddr};
use std::time::Duration;
use url::{Host, Url};

pub const MAX_AUDIO_PROXY_BYTES: usize = 15 * 1024 * 1024; // 15 MiB

#[derive(Debug, Deserialize)]
pub struct AudioProxyQuery {
    pub url: String,
}

/// Returns `true` if `ip` is loopback, private RFC1918, link-local / cloud metadata,
/// CGNAT, multicast, broadcast, unspecified, reserved, or IPv4-mapped private IPv6.
pub fn is_forbidden_ip(ip: IpAddr) -> bool {
    match ip {
        IpAddr::V4(v4) => is_forbidden_ipv4(v4),
        IpAddr::V6(v6) => is_forbidden_ipv6(v6),
    }
}

fn is_forbidden_ipv4(ip: Ipv4Addr) -> bool {
    let o = ip.octets();
    ip.is_loopback()
        || ip.is_private()
        || ip.is_link_local()
        || ip.is_unspecified()
        || ip.is_broadcast()
        || ip.is_multicast()
        || o[0] == 0
        || (o[0] == 100 && (o[1] & 0xc0) == 64)
        || (o[0] == 192 && o[1] == 0 && (o[2] == 0 || o[2] == 2))
        || (o[0] == 198 && (o[1] == 18 || o[1] == 19))
        || (o[0] == 198 && o[1] == 51 && o[2] == 100)
        || (o[0] == 203 && o[1] == 0 && o[2] == 113)
        || o[0] >= 240
}

fn is_forbidden_ipv6(ip: Ipv6Addr) -> bool {
    if let Some(v4) = ip.to_ipv4_mapped() {
        return is_forbidden_ipv4(v4);
    }
    if let Some(v4) = ip.to_ipv4() {
        return is_forbidden_ipv4(v4);
    }
    let seg = ip.segments();
    ip.is_loopback()
        || ip.is_unspecified()
        || ip.is_multicast()
        || (seg[0] & 0xfe00) == 0xfc00
        || (seg[0] & 0xffc0) == 0xfe80
        || (seg[0] & 0xffc0) == 0xfec0
        || (seg[0] == 0x2001 && seg[1] == 0x0db8)
}

/// Strictly validate an external audio URL against SSRF, resolving DNS and verifying every IP.
pub async fn validate_audio_proxy_target(raw_url: &str) -> AppResult<(Url, String, Vec<SocketAddr>)> {
    let trimmed = raw_url.trim();
    if trimmed.is_empty() || trimmed.len() > 2048 {
        return Err(AppError::bad_request_code(
            "INVALID_URL",
            "Audio proxy URL is empty or too long",
        ));
    }

    let parsed = Url::parse(trimmed)
        .map_err(|_| AppError::bad_request_code("INVALID_URL", "Malformed URL"))?;

    if parsed.scheme() != "https" {
        return Err(AppError::forbidden_code(
            "SSRF_SCHEME_BLOCKED",
            "Audio proxy strictly permits only https:// URLs",
        ));
    }

    if !parsed.username().is_empty() || parsed.password().is_some() {
        return Err(AppError::forbidden_code(
            "SSRF_CREDENTIALS_BLOCKED",
            "Embedded credentials in proxy URLs are not allowed",
        ));
    }

    let port = parsed.port_or_known_default().unwrap_or(443);
    if port != 443 {
        return Err(AppError::forbidden_code(
            "SSRF_PORT_BLOCKED",
            "Audio proxy only allows standard HTTPS port 443",
        ));
    }

    let host = parsed
        .host()
        .ok_or_else(|| AppError::bad_request_code("INVALID_URL", "URL missing host"))?;

    let host_str = match host {
        Host::Ipv4(v4) => {
            if is_forbidden_ipv4(v4) {
                return Err(AppError::forbidden_code(
                    "SSRF_IP_BLOCKED",
                    "Access to loopback, private, link-local, or reserved IPv4 addresses is blocked",
                ));
            }
            return Ok((
                parsed.clone(),
                v4.to_string(),
                vec![SocketAddr::new(IpAddr::V4(v4), port)],
            ));
        }
        Host::Ipv6(v6) => {
            if is_forbidden_ipv6(v6) {
                return Err(AppError::forbidden_code(
                    "SSRF_IP_BLOCKED",
                    "Access to loopback, unique-local, link-local, or reserved IPv6 addresses is blocked",
                ));
            }
            return Ok((
                parsed.clone(),
                v6.to_string(),
                vec![SocketAddr::new(IpAddr::V6(v6), port)],
            ));
        }
        Host::Domain(domain) => {
            let lower = domain.trim_end_matches('.').to_ascii_lowercase();
            if lower.is_empty()
                || lower == "localhost"
                || lower.ends_with(".localhost")
                || lower.ends_with(".local")
                || lower.ends_with(".internal")
                || lower.ends_with(".localdomain")
                || lower == "metadata"
                || lower == "metadata.google.internal"
                || lower == "instance-data"
            {
                return Err(AppError::forbidden_code(
                    "SSRF_HOST_BLOCKED",
                    "Localhost, internal, and cloud metadata hostnames are blocked",
                ));
            }
            if let Ok(ip) = lower.parse::<IpAddr>() {
                if is_forbidden_ip(ip) {
                    return Err(AppError::forbidden_code(
                        "SSRF_IP_BLOCKED",
                        "Forbidden IP address blocked",
                    ));
                }
            }
            lower
        }
    };

    let addrs: Vec<SocketAddr> = tokio::net::lookup_host((host_str.as_str(), port))
        .await
        .map_err(|_| {
            AppError::bad_gateway("AUDIO_DNS_FAILED", "Failed to resolve remote audio host")
        })?
        .collect();

    if addrs.is_empty() {
        return Err(AppError::bad_gateway(
            "AUDIO_DNS_EMPTY",
            "Remote audio host resolved to no addresses",
        ));
    }

    for addr in &addrs {
        if is_forbidden_ip(addr.ip()) {
            return Err(AppError::forbidden_code(
                "SSRF_RESOLVED_IP_BLOCKED",
                "Remote host resolved to a private, loopback, or metadata IP address",
            ));
        }
    }

    Ok((parsed, host_str, addrs))
}

pub async fn audio_proxy_handler(Query(query): Query<AudioProxyQuery>) -> AppResult<Response> {
    let (parsed, host_str, resolved_addrs) = validate_audio_proxy_target(&query.url).await?;

    let pinned_client = reqwest::Client::builder()
        .redirect(reqwest::redirect::Policy::none())
        .timeout(Duration::from_secs(20))
        .connect_timeout(Duration::from_secs(8))
        .resolve_to_addrs(&host_str, &resolved_addrs)
        .build()
        .map_err(|e| AppError::Internal(format!("Audio proxy client build failed: {e}")))?;

    let upstream = pinned_client
        .get(parsed.as_str())
        .header("User-Agent", "ELEMENTA-AudioProxy/4.0")
        .send()
        .await
        .map_err(|e| {
            AppError::bad_gateway("AUDIO_UPSTREAM_ERROR", format!("Upstream fetch failed: {e}"))
        })?;

    if !upstream.status().is_success() {
        return Err(AppError::bad_gateway(
            "AUDIO_UPSTREAM_STATUS",
            format!("Upstream returned HTTP {}", upstream.status()),
        ));
    }

    let content_type = upstream
        .headers()
        .get(CONTENT_TYPE)
        .and_then(|v| v.to_str().ok())
        .unwrap_or("")
        .to_ascii_lowercase();

    let is_valid_audio =
        content_type.starts_with("audio/") || content_type.starts_with("application/ogg");
    if !is_valid_audio {
        return Err(AppError::bad_request_code(
            "INVALID_AUDIO_CONTENT_TYPE",
            format!("Upstream Content-Type '{content_type}' is not a valid audio stream"),
        ));
    }

    if let Some(len) = upstream.content_length() {
        if len as usize > MAX_AUDIO_PROXY_BYTES {
            return Err(AppError::bad_request_code(
                "AUDIO_TOO_LARGE",
                "Audio resource exceeds maximum allowed size of 15 MB",
            ));
        }
    }

    let mut buffer = Vec::new();
    let mut stream = upstream.bytes_stream();
    while let Some(chunk_res) = stream.next().await {
        let chunk = chunk_res.map_err(|e| {
            AppError::bad_gateway("AUDIO_STREAM_ERROR", format!("Failed reading stream: {e}"))
        })?;
        if buffer.len().saturating_add(chunk.len()) > MAX_AUDIO_PROXY_BYTES {
            return Err(AppError::bad_request_code(
                "AUDIO_TOO_LARGE",
                "Audio resource exceeded maximum allowed size of 15 MB during download",
            ));
        }
        buffer.extend_from_slice(&chunk);
    }

    let ct_header = HeaderValue::from_str(&content_type)
        .unwrap_or_else(|_| HeaderValue::from_static("audio/mpeg"));

    Response::builder()
        .header(CONTENT_TYPE, ct_header)
        .header(CONTENT_LENGTH, buffer.len().to_string())
        .header(CACHE_CONTROL, "public, max-age=3600")
        .body(Body::from(buffer))
        .map_err(|e| AppError::Internal(format!("Audio proxy response build failed: {e}")))
}
