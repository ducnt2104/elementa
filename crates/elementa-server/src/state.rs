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
use moka::future::Cache;
use std::collections::HashMap;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Arc;
use std::time::Duration;
use tokio::sync::{Mutex, OwnedMutexGuard, RwLock};

/// Lock-free API & WebSocket latency/throughput telemetry tracker for `/healthz` and `/api/admin/metrics`.
#[derive(Default)]
pub struct MetricsTracker {
    api_requests: AtomicU64,
    api_total_us: AtomicU64,
    ws_messages: AtomicU64,
    ws_total_us: AtomicU64,
}

impl MetricsTracker {
    pub fn record_api_latency(&self, duration: Duration) {
        self.api_requests.fetch_add(1, Ordering::Relaxed);
        self.api_total_us
            .fetch_add(duration.as_micros().min(u128::from(u64::MAX)) as u64, Ordering::Relaxed);
    }

    pub fn record_ws_latency(&self, duration: Duration) {
        self.ws_messages.fetch_add(1, Ordering::Relaxed);
        self.ws_total_us
            .fetch_add(duration.as_micros().min(u128::from(u64::MAX)) as u64, Ordering::Relaxed);
    }

    pub fn api_request_count(&self) -> u64 {
        self.api_requests.load(Ordering::Relaxed)
    }

    pub fn ws_message_count(&self) -> u64 {
        self.ws_messages.load(Ordering::Relaxed)
    }

    pub fn api_avg_latency_ms(&self) -> f64 {
        let count = self.api_requests.load(Ordering::Relaxed);
        if count == 0 {
            return 0.0;
        }
        let us = self.api_total_us.load(Ordering::Relaxed);
        ((us as f64) / (count as f64) / 1000.0 * 100.0).round() / 100.0
    }

    pub fn ws_avg_latency_ms(&self) -> f64 {
        let count = self.ws_messages.load(Ordering::Relaxed);
        if count == 0 {
            return 0.0;
        }
        let us = self.ws_total_us.load(Ordering::Relaxed);
        ((us as f64) / (count as f64) / 1000.0 * 100.0).round() / 100.0
    }
}

#[derive(Clone)]
pub struct AppState {
    pub config: Arc<ServerConfig>,
    pub store: Arc<dyn StorageBackend>,
    pub cache: AppCache,
    pub rate_limiter: RateLimiter,
    pub ws_hub: Arc<WsHub>,
    pub metrics: Arc<MetricsTracker>,
    /// Per-user economy mutex cache preventing concurrent double-spend / pity race conditions.
    pub user_economy_locks: Cache<String, Arc<Mutex<()>>>,
    pub flash_lab_sessions: Arc<RwLock<HashMap<String, FlashLabSession>>>,
    pub tower_sessions: Arc<RwLock<HashMap<String, TowerActiveSession>>>,
    pub started_at: DateTime<Utc>,
}

impl AppState {
    pub fn new(config: ServerConfig, store: Arc<dyn StorageBackend>) -> Self {
        let rate_limiter = RateLimiter::new(config.rate_limit_rpm);
        let ws_hub = Arc::new(WsHub::new(config.ws_reconnect_grace_secs));
        let user_economy_locks = Cache::builder()
            .max_capacity(100_000)
            .time_to_idle(Duration::from_secs(600))
            .build();

        Self {
            config: Arc::new(config),
            store,
            cache: AppCache::new(),
            rate_limiter,
            ws_hub,
            metrics: Arc::new(MetricsTracker::default()),
            user_economy_locks,
            flash_lab_sessions: Arc::new(RwLock::new(HashMap::new())),
            tower_sessions: Arc::new(RwLock::new(HashMap::new())),
            started_at: Utc::now(),
        }
    }

    /// Acquire a per-user async lock guarding authoritative Shop, Gacha, Crafting, and Synergy mutations.
    pub async fn acquire_user_economy_lock(&self, user_id: &str) -> OwnedMutexGuard<()> {
        let lock = self
            .user_economy_locks
            .get_with(user_id.to_string(), async { Arc::new(Mutex::new(())) })
            .await;
        lock.lock_owned().await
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
