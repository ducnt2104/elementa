use crate::ai_proxy::GeminiKeyPool;
use crate::cache::AppCache;
use crate::config::ServerConfig;
use crate::error::AppResult;
use crate::models::{
    AdminAuditLog, FlashLabSession, ServerRuntimeConfig, TowerActiveSession, UserRecord,
};
use crate::rate_limit::RateLimiter;
use crate::storage::StorageBackend;
use crate::ws::WsHub;
use chrono::{DateTime, Utc};
use std::collections::HashMap;
use std::sync::Arc;
use std::time::Duration;
use tokio::sync::RwLock;

#[derive(Clone)]
pub struct AppState {
    pub config: Arc<ServerConfig>,
    pub store: Arc<dyn StorageBackend>,
    pub cache: AppCache,
    pub rate_limiter: RateLimiter,
    pub gemini_pool: Arc<GeminiKeyPool>,
    pub http_client: reqwest::Client,
    pub ws_hub: Arc<WsHub>,
    pub flash_lab_sessions: Arc<RwLock<HashMap<String, FlashLabSession>>>,
    pub tower_sessions: Arc<RwLock<HashMap<String, TowerActiveSession>>>,
    pub started_at: DateTime<Utc>,
}

impl AppState {
    pub fn new(config: ServerConfig, store: Arc<dyn StorageBackend>) -> Self {
        let rate_limiter = RateLimiter::new(config.rate_limit_rpm);
        let gemini_pool = Arc::new(GeminiKeyPool::new(config.gemini_api_keys.clone()));
        let ws_hub = Arc::new(WsHub::new(config.ws_reconnect_grace_secs));
        let http_client = reqwest::Client::builder()
            .timeout(Duration::from_secs(25))
            .connect_timeout(Duration::from_secs(10))
            .build()
            .unwrap_or_else(|_| reqwest::Client::new());

        Self {
            config: Arc::new(config),
            store,
            cache: AppCache::new(),
            rate_limiter,
            gemini_pool,
            http_client,
            ws_hub,
            flash_lab_sessions: Arc::new(RwLock::new(HashMap::new())),
            tower_sessions: Arc::new(RwLock::new(HashMap::new())),
            started_at: Utc::now(),
        }
    }

    pub async fn get_runtime_config(&self) -> AppResult<ServerRuntimeConfig> {
        if let Some(cached) = self.cache.runtime_config.get("current").await {
            return Ok(cached);
        }
        let cfg = self.store.get_runtime_config().await?;
        self.cache
            .runtime_config
            .insert("current".to_string(), cfg.clone())
            .await;
        Ok(cfg)
    }

    pub async fn record_audit(
        &self,
        actor: &UserRecord,
        action: impl Into<String>,
        target_id: Option<String>,
        details: serde_json::Value,
    ) -> AppResult<()> {
        let log = AdminAuditLog {
            id: uuid::Uuid::new_v4().to_string(),
            actor_id: actor.id.clone(),
            actor_email: actor.email.clone(),
            actor_role: actor.role,
            action: action.into(),
            target_id,
            details,
            created_at: Utc::now(),
        };
        self.store.append_audit_log(log).await
    }
}
