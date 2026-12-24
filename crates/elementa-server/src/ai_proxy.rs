use crate::auth::AuthUser;
use crate::error::{AppError, AppResult};
use crate::state::AppState;
use axum::body::Body;
use axum::extract::{Query, State};
use axum::http::header::{CACHE_CONTROL, CONTENT_LENGTH, CONTENT_TYPE};
use axum::http::HeaderValue;
use axum::response::Response;
use axum::Json;
use elementa_core::moba::{validate_hero_forge_blueprint, HeroForgeBlueprint};
use futures_util::StreamExt;
use serde::{Deserialize, Serialize};
use std::net::{IpAddr, Ipv4Addr, Ipv6Addr, SocketAddr};
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::Mutex;
use std::time::{Duration, Instant};
use url::{Host, Url};

pub const MAX_AUDIO_PROXY_BYTES: usize = 15 * 1024 * 1024; // 15 MiB

#[derive(Debug)]
struct KeySlot {
    key: String,
    masked: String,
    consecutive_failures: u32,
    backoff_until: Option<Instant>,
    total_requests: u64,
    total_errors: u64,
    last_error: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GeminiKeySlotStatus {
    pub index: usize,
    pub masked_key: String,
    pub healthy: bool,
    pub consecutive_failures: u32,
    pub backoff_remaining_secs: u64,
    pub total_requests: u64,
    pub total_errors: u64,
    pub last_error: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GeminiPoolHealth {
    pub configured: bool,
    pub total_keys: usize,
    pub healthy_keys: usize,
    pub backing_off_keys: usize,
    pub slots: Vec<GeminiKeySlotStatus>,
}

/// Round-robin Gemini API key pool with automatic failure backoff & health tracking.
pub struct GeminiKeyPool {
    slots: Mutex<Vec<KeySlot>>,
    cursor: AtomicUsize,
}

impl GeminiKeyPool {
    pub fn new(keys: Vec<String>) -> Self {
        let slots = keys
            .into_iter()
            .filter(|k| !k.trim().is_empty())
            .map(|k| {
                let masked = mask_api_key(&k);
                KeySlot {
                    key: k,
                    masked,
                    consecutive_failures: 0,
                    backoff_until: None,
                    total_requests: 0,
                    total_errors: 0,
                    last_error: None,
                }
            })
            .collect();
        Self {
            slots: Mutex::new(slots),
            cursor: AtomicUsize::new(0),
        }
    }

    pub fn is_empty(&self) -> bool {
        self.slots
            .lock()
            .map(|s| s.is_empty())
            .unwrap_or(true)
    }

    pub fn len(&self) -> usize {
        self.slots.lock().map(|s| s.len()).unwrap_or(0)
    }

    pub fn pick_next_key(&self) -> Option<(usize, String)> {
        let mut slots = self.slots.lock().ok()?;
        let n = slots.len();
        if n == 0 {
            return None;
        }
        let now = Instant::now();
        let start = self.cursor.fetch_add(1, Ordering::Relaxed) % n;

        // First pass: find a key not currently in backoff
        for offset in 0..n {
            let idx = (start + offset) % n;
            let ready = slots[idx]
                .backoff_until
                .is_none_or(|until| now >= until);
            if ready {
                slots[idx].backoff_until = None;
                slots[idx].total_requests += 1;
                return Some((idx, slots[idx].key.clone()));
            }
        }

        // All keys are backing off: pick the one with shortest remaining backoff
        let best_idx = (0..n)
            .min_by_key(|&i| slots[i].backoff_until.unwrap_or(now))
            .unwrap_or(start);
        slots[best_idx].total_requests += 1;
        Some((best_idx, slots[best_idx].key.clone()))
    }

    pub fn report_success(&self, idx: usize) {
        if let Ok(mut slots) = self.slots.lock() {
            if let Some(slot) = slots.get_mut(idx) {
                slot.consecutive_failures = 0;
                slot.backoff_until = None;
                slot.last_error = None;
            }
        }
    }

    pub fn report_failure(&self, idx: usize, err: String) {
        if let Ok(mut slots) = self.slots.lock() {
            if let Some(slot) = slots.get_mut(idx) {
                slot.consecutive_failures = slot.consecutive_failures.saturating_add(1);
                slot.total_errors += 1;
                let backoff_secs = 5u64
                    .saturating_mul(1u64 << slot.consecutive_failures.min(6))
                    .min(300);
                slot.backoff_until = Some(Instant::now() + Duration::from_secs(backoff_secs));
                slot.last_error = Some(err);
            }
        }
    }

    pub fn health_snapshot(&self) -> GeminiPoolHealth {
        let now = Instant::now();
        let slots_guard = self.slots.lock();
        let Ok(slots) = slots_guard else {
            return GeminiPoolHealth {
                configured: false,
                total_keys: 0,
                healthy_keys: 0,
                backing_off_keys: 0,
                slots: Vec::new(),
            };
        };

        let mut healthy_keys = 0usize;
        let mut backing_off_keys = 0usize;
        let mut statuses = Vec::with_capacity(slots.len());

        for (index, s) in slots.iter().enumerate() {
            let rem = s
                .backoff_until
                .and_then(|until| until.checked_duration_since(now))
                .map_or(0, |d| d.as_secs());
            let healthy = rem == 0;
            if healthy {
                healthy_keys += 1;
            } else {
                backing_off_keys += 1;
            }
            statuses.push(GeminiKeySlotStatus {
                index,
                masked_key: s.masked.clone(),
                healthy,
                consecutive_failures: s.consecutive_failures,
                backoff_remaining_secs: rem,
                total_requests: s.total_requests,
                total_errors: s.total_errors,
                last_error: s.last_error.clone(),
            });
        }

        GeminiPoolHealth {
            configured: !slots.is_empty(),
            total_keys: slots.len(),
            healthy_keys,
            backing_off_keys,
            slots: statuses,
        }
    }
}

fn mask_api_key(key: &str) -> String {
    let chars: Vec<char> = key.chars().collect();
    if chars.len() <= 8 {
        return "***".to_string();
    }
    let head: String = chars[..4].iter().collect();
    let tail: String = chars[chars.len() - 4..].iter().collect();
    format!("{head}...{tail}")
}

// ============================================================================
// HERO FORGE AI ENDPOINT
// ============================================================================

#[derive(Debug, Deserialize)]
pub struct HeroForgeRequest {
    pub prompt: String,
    pub preferred_element: Option<String>,
    pub preferred_role: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct HeroForgeResponse {
    pub blueprint: HeroForgeBlueprint,
    pub validated: bool,
    pub model: String,
}

pub async fn hero_forge_handler(
    State(state): State<AppState>,
    AuthUser(_user): AuthUser,
    Json(req): Json<HeroForgeRequest>,
) -> AppResult<Json<HeroForgeResponse>> {
    let prompt = req.prompt.trim();
    if prompt.is_empty() || prompt.len() > 500 {
        return Err(AppError::bad_request(
            "Hero Forge prompt must be between 1 and 500 characters",
        ));
    }

    if state.gemini_pool.is_empty() {
        return Err(AppError::service_unavailable(
            "HERO_FORGE_UNAVAILABLE",
            "Hero Forge AI is temporarily unavailable because GEMINI_API_KEYS is not configured on the server.",
        ));
    }

    let system_prompt = format!(
        "You are ELEMENTA v4.0 Hero Forge Architect. Generate a strictly balanced MOBA 2.5D Elemental Champion JSON object matching this exact schema (no markdown fences, pure JSON):\n\
        {{\n\
          \"name\": \"string (2..48 chars)\",\n\
          \"element_symbol\": \"valid IUPAC symbol e.g. Na, Fe, Au, Pt, U\",\n\
          \"role\": \"Tank\"|\"Fighter\"|\"Mage\"|\"Marksman\"|\"Assassin\"|\"Support\",\n\
          \"max_hp\": 480..960,\n\
          \"max_mana\": 200..550,\n\
          \"attack_damage\": 38..78,\n\
          \"ability_power\": 0..60,\n\
          \"armor\": 16..52,\n\
          \"magic_resist\": 20..48,\n\
          \"move_speed\": 315..375,\n\
          \"attack_range\": 115..600,\n\
          \"skill_q_damage\": 40..125,\n\
          \"skill_q_cooldown\": 3..16,\n\
          \"skill_r_damage\": 120..310,\n\
          \"skill_r_cooldown\": 35..140,\n\
          \"lore\": \"Vietnamese chemistry lore <= 300 chars\"\n\
        }}\n\
        Keep total combat power budget balanced (do not max all stats). User request: {prompt}. Preferred element: {:?}. Preferred role: {:?}.",
        req.preferred_element, req.preferred_role
    );

    let payload = serde_json::json!({
        "contents": [{ "parts": [{ "text": system_prompt }] }],
        "generationConfig": {
            "temperature": 0.6,
            "responseMimeType": "application/json"
        }
    });

    let attempts = state.gemini_pool.len().clamp(1, 3);
    let mut last_err = String::from("No Gemini keys succeeded");

    for _ in 0..attempts {
        let Some((idx, api_key)) = state.gemini_pool.pick_next_key() else {
            break;
        };

        let url = format!(
            "https://generativelanguage.googleapis.com/v1beta/models/{}:generateContent?key={}",
            state.config.gemini_model, api_key
        );

        let resp = state.http_client.post(&url).json(&payload).send().await;
        match resp {
            Ok(r) if r.status().is_success() => {
                let body: serde_json::Value = r.json().await.map_err(|e| {
                    state
                        .gemini_pool
                        .report_failure(idx, format!("JSON decode failed: {e}"));
                    AppError::bad_gateway("HERO_FORGE_BAD_RESPONSE", "Invalid response from Gemini")
                })?;

                let text = body["candidates"][0]["content"]["parts"][0]["text"]
                    .as_str()
                    .unwrap_or_default()
                    .trim();
                let cleaned = strip_markdown_json_fences(text);

                let blueprint: HeroForgeBlueprint =
                    serde_json::from_str(cleaned).map_err(|e| {
                        AppError::bad_gateway(
                            "HERO_FORGE_PARSE_ERROR",
                            format!("AI output did not match HeroForgeBlueprint schema: {e}"),
                        )
                    })?;

                validate_hero_forge_blueprint(&blueprint).map_err(|ve| {
                    AppError::bad_request_code(
                        "HERO_FORGE_VALIDATION_FAILED",
                        format!("Generated hero failed fairness/safety validation: {ve}"),
                    )
                })?;

                state.gemini_pool.report_success(idx);
                return Ok(Json(HeroForgeResponse {
                    blueprint,
                    validated: true,
                    model: state.config.gemini_model.clone(),
                }));
            }
            Ok(r) => {
                let status = r.status();
                last_err = format!("Gemini HTTP {status}");
                state.gemini_pool.report_failure(idx, last_err.clone());
            }
            Err(e) => {
                last_err = format!("Gemini network error: {e}");
                state.gemini_pool.report_failure(idx, last_err.clone());
            }
        }
    }

    Err(AppError::service_unavailable(
        "HERO_FORGE_UPSTREAM_FAILED",
        format!("All Gemini API keys failed or are rate-limited: {last_err}"),
    ))
}

fn strip_markdown_json_fences(input: &str) -> &str {
    let trimmed = input.trim();
    let without_open = trimmed
        .strip_prefix("```json")
        .or_else(|| trimmed.strip_prefix("```"))
        .unwrap_or(trimmed)
        .trim();
    without_open
        .strip_suffix("```")
        .unwrap_or(without_open)
        .trim()
}

// ============================================================================
// SSRF-HARDENED AUDIO PROXY
// ============================================================================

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
    ip.is_loopback()                    // 127.0.0.0/8
        || ip.is_private()              // 10/8, 172.16/12, 192.168/16
        || ip.is_link_local()           // 169.254.0.0/16 (AWS/GCP/Azure metadata 169.254.169.254)
        || ip.is_unspecified()          // 0.0.0.0
        || ip.is_broadcast()            // 255.255.255.255
        || ip.is_multicast()            // 224.0.0.0/4
        || o[0] == 0                    // 0.0.0.0/8 ("this network")
        || (o[0] == 100 && (o[1] & 0xc0) == 64) // 100.64.0.0/10 (CGNAT / Tailscale)
        || (o[0] == 192 && o[1] == 0 && (o[2] == 0 || o[2] == 2)) // IETF protocol / TEST-NET-1
        || (o[0] == 198 && (o[1] == 18 || o[1] == 19)) // 198.18.0.0/15 benchmarking
        || (o[0] == 198 && o[1] == 51 && o[2] == 100)  // TEST-NET-2
        || (o[0] == 203 && o[1] == 0 && o[2] == 113)   // TEST-NET-3
        || o[0] >= 240                  // 240.0.0.0/4 reserved
}

fn is_forbidden_ipv6(ip: Ipv6Addr) -> bool {
    if let Some(v4) = ip.to_ipv4_mapped() {
        return is_forbidden_ipv4(v4);
    }
    if let Some(v4) = ip.to_ipv4() {
        return is_forbidden_ipv4(v4);
    }
    let seg = ip.segments();
    ip.is_loopback()                            // ::1
        || ip.is_unspecified()                  // ::
        || ip.is_multicast()                    // ff00::/8
        || (seg[0] & 0xfe00) == 0xfc00          // fc00::/7 Unique Local
        || (seg[0] & 0xffc0) == 0xfe80          // fe80::/10 Link-Local
        || (seg[0] & 0xffc0) == 0xfec0          // fec0::/10 Deprecated Site-Local
        || (seg[0] == 0x2001 && seg[1] == 0x0db8) // 2001:db8::/32 Documentation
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
            return Ok((parsed.clone(), v4.to_string(), vec![SocketAddr::new(IpAddr::V4(v4), port)]));
        }
        Host::Ipv6(v6) => {
            if is_forbidden_ipv6(v6) {
                return Err(AppError::forbidden_code(
                    "SSRF_IP_BLOCKED",
                    "Access to loopback, unique-local, link-local, or reserved IPv6 addresses is blocked",
                ));
            }
            return Ok((parsed.clone(), v6.to_string(), vec![SocketAddr::new(IpAddr::V6(v6), port)]));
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
            // Reject numeric IP obfuscations if parsed as domain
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

    // Resolve DNS and inspect ALL returned addresses before making any outbound connection
    let addrs: Vec<SocketAddr> = tokio::net::lookup_host((host_str.as_str(), port))
        .await
        .map_err(|_| {
            AppError::bad_gateway(
                "AUDIO_DNS_FAILED",
                "Failed to resolve remote audio host",
            )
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

pub async fn audio_proxy_handler(
    Query(query): Query<AudioProxyQuery>,
) -> AppResult<Response> {
    let (parsed, host_str, resolved_addrs) = validate_audio_proxy_target(&query.url).await?;

    // Build pinned client with zero redirects so DNS rebinding & 302-to-metadata are impossible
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

    let is_valid_audio = content_type.starts_with("audio/")
        || content_type.starts_with("application/ogg");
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

    let response = Response::builder()
        .status(axum::http::StatusCode::OK)
        .header(CONTENT_TYPE, ct_header)
        .header(CONTENT_LENGTH, buffer.len())
        .header(CACHE_CONTROL, "public, max-age=3600")
        .body(Body::from(buffer))
        .map_err(|e| AppError::Internal(format!("Failed building audio response: {e}")))?;

    Ok(response)
}
