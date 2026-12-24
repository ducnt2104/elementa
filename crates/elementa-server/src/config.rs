use std::path::PathBuf;

/// Runtime configuration loaded from environment variables (12-factor / cloud-ready).
/// NEVER hardcodes admin passwords or production secrets.
#[derive(Debug, Clone)]
pub struct ServerConfig {
    pub port: u16,
    pub static_dir: PathBuf,
    pub mongodb_uri: Option<String>,
    pub mongodb_db: String,
    pub mongodb_required: bool,
    pub mongodb_connect_timeout_secs: u64,
    pub jwt_secret: String,
    pub jwt_ttl_hours: i64,
    pub admin_bootstrap_email: Option<String>,
    pub admin_bootstrap_password: Option<String>,
    pub admin_bootstrap_name: String,
    pub gemini_api_keys: Vec<String>,
    pub gemini_model: String,
    pub rate_limit_rpm: u32,
    pub ws_reconnect_grace_secs: u64,
}

impl ServerConfig {
    /// Load configuration from process environment (after optional `.env` loading).
    pub fn from_env() -> Self {
        let port = std::env::var("PORT")
            .ok()
            .and_then(|s| s.trim().parse::<u16>().ok())
            .unwrap_or(8080);

        let static_dir = std::env::var("STATIC_DIR")
            .ok()
            .filter(|s| !s.trim().is_empty())
            .map(PathBuf::from)
            .unwrap_or_else(|| PathBuf::from("dist"));

        let mongodb_uri = std::env::var("MONGODB_URI")
            .ok()
            .and_then(|s| sanitize_env_uri(&s));

        let mongodb_db = std::env::var("MONGODB_DB")
            .ok()
            .map(|s| s.trim().trim_matches(|c| c == '"' || c == '\'').to_string())
            .filter(|s| !s.is_empty())
            .unwrap_or_else(|| "elementa_v4".to_string());

        let mongodb_required = std::env::var("MONGODB_REQUIRED")
            .ok()
            .map(|s| parse_env_bool(&s))
            .unwrap_or(false);

        let mongodb_connect_timeout_secs = std::env::var("MONGODB_CONNECT_TIMEOUT_SECS")
            .ok()
            .and_then(|s| s.trim().parse::<u64>().ok())
            .map(|v| v.clamp(1, 60))
            .unwrap_or(10);

        let jwt_secret = std::env::var("JWT_SECRET")
            .ok()
            .map(|s| s.trim().to_string())
            .filter(|s| s.len() >= 16)
            .unwrap_or_else(|| {
                tracing::warn!(
                    "JWT_SECRET not set (or <16 chars); generating ephemeral per-process secret"
                );
                format!(
                    "ephemeral-{}-{}",
                    uuid::Uuid::new_v4(),
                    uuid::Uuid::new_v4()
                )
            });

        let jwt_ttl_hours = std::env::var("JWT_TTL_HOURS")
            .ok()
            .and_then(|s| s.trim().parse::<i64>().ok())
            .filter(|&v| v > 0)
            .unwrap_or(168);

        let admin_bootstrap_email = std::env::var("ADMIN_BOOTSTRAP_EMAIL")
            .ok()
            .map(|s| s.trim().to_lowercase())
            .filter(|s| !s.is_empty());

        let admin_bootstrap_password = std::env::var("ADMIN_BOOTSTRAP_PASSWORD")
            .ok()
            .filter(|s| !s.is_empty());

        let admin_bootstrap_name = std::env::var("ADMIN_BOOTSTRAP_NAME")
            .ok()
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty())
            .unwrap_or_else(|| "ELEMENTA Super Admin".to_string());

        let gemini_api_keys = std::env::var("GEMINI_API_KEYS")
            .ok()
            .map(|raw| {
                raw.split(';')
                    .map(|k| k.trim().to_string())
                    .filter(|k| !k.is_empty())
                    .collect::<Vec<_>>()
            })
            .unwrap_or_default();

        let gemini_model = std::env::var("GEMINI_MODEL")
            .ok()
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty())
            .unwrap_or_else(|| "gemini-2.0-flash".to_string());

        let rate_limit_rpm = std::env::var("RATE_LIMIT_RPM")
            .ok()
            .and_then(|s| s.trim().parse::<u32>().ok())
            .filter(|&v| v > 0)
            .unwrap_or(300);

        let ws_reconnect_grace_secs = std::env::var("WS_RECONNECT_GRACE_SECS")
            .ok()
            .and_then(|s| s.trim().parse::<u64>().ok())
            .filter(|&v| v > 0)
            .unwrap_or(30);

        Self {
            port,
            static_dir,
            mongodb_uri,
            mongodb_db,
            mongodb_required,
            mongodb_connect_timeout_secs,
            jwt_secret,
            jwt_ttl_hours,
            admin_bootstrap_email,
            admin_bootstrap_password,
            admin_bootstrap_name,
            gemini_api_keys,
            gemini_model,
            rate_limit_rpm,
            ws_reconnect_grace_secs,
        }
    }

    /// Construct a deterministic test configuration with in-memory storage and no hardcoded secrets.
    pub fn for_testing(
        jwt_secret: impl Into<String>,
        admin_email: Option<String>,
        admin_password: Option<String>,
        static_dir: PathBuf,
    ) -> Self {
        Self {
            port: 0,
            static_dir,
            mongodb_uri: None,
            mongodb_db: "elementa_v4_test".to_string(),
            mongodb_required: false,
            mongodb_connect_timeout_secs: 5,
            jwt_secret: jwt_secret.into(),
            jwt_ttl_hours: 24,
            admin_bootstrap_email: admin_email,
            admin_bootstrap_password: admin_password,
            admin_bootstrap_name: "Test Super Admin".to_string(),
            gemini_api_keys: Vec::new(),
            gemini_model: "gemini-2.0-flash".to_string(),
            rate_limit_rpm: 10_000,
            ws_reconnect_grace_secs: 30,
        }
    }
}

/// Trim whitespace and accidental outer quotes when copying connection URIs into cloud dashboards.
pub fn sanitize_env_uri(raw: &str) -> Option<String> {
    let trimmed = raw.trim();
    let unquoted = trimmed
        .strip_prefix('"')
        .and_then(|s| s.strip_suffix('"'))
        .or_else(|| {
            trimmed
                .strip_prefix('\'')
                .and_then(|s| s.strip_suffix('\''))
        })
        .unwrap_or(trimmed)
        .trim();
    if unquoted.is_empty() {
        None
    } else {
        Some(unquoted.to_string())
    }
}

/// Parse common boolean environment variable representations (`true`/`1`/`yes`/`on`).
pub fn parse_env_bool(raw: &str) -> bool {
    matches!(
        raw.trim()
            .trim_matches(|c| c == '"' || c == '\'')
            .to_ascii_lowercase()
            .as_str(),
        "1" | "true" | "yes" | "on"
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_sanitize_env_uri_and_parse_bool() {
        assert_eq!(
            sanitize_env_uri("  \"mongodb+srv://u:p@cluster.mongodb.net/?retryWrites=true\"  "),
            Some("mongodb+srv://u:p@cluster.mongodb.net/?retryWrites=true".to_string())
        );
        assert_eq!(
            sanitize_env_uri("'mongodb://127.0.0.1:27017'"),
            Some("mongodb://127.0.0.1:27017".to_string())
        );
        assert_eq!(sanitize_env_uri("   \"\"   "), None);

        assert!(parse_env_bool("true"));
        assert!(parse_env_bool("TRUE"));
        assert!(parse_env_bool("1"));
        assert!(parse_env_bool(" yes "));
        assert!(!parse_env_bool("false"));
        assert!(!parse_env_bool("0"));
        assert!(!parse_env_bool(""));
    }
}
