use crate::models::ServerRuntimeConfig;
use moka::future::Cache;
use serde_json::Value;
use std::time::Duration;

/// Pure-Rust async in-memory cache (`moka::future::Cache`) for catalog endpoints,
/// fuzzy search queries, paginated leaderboards, and hot runtime config.
#[derive(Clone)]
pub struct AppCache {
    pub catalog: Cache<String, Value>,
    pub leaderboard: Cache<String, Value>,
    pub runtime_config: Cache<String, ServerRuntimeConfig>,
}

impl Default for AppCache {
    fn default() -> Self {
        Self::new()
    }
}

impl AppCache {
    pub fn new() -> Self {
        let catalog = Cache::builder()
            .max_capacity(512)
            .time_to_live(Duration::from_secs(600))
            .build();
        let leaderboard = Cache::builder()
            .max_capacity(128)
            .time_to_live(Duration::from_secs(30))
            .build();
        let runtime_config = Cache::builder()
            .max_capacity(8)
            .time_to_live(Duration::from_secs(60))
            .build();

        Self {
            catalog,
            leaderboard,
            runtime_config,
        }
    }

    /// Invalidate cached shop catalog and runtime config when an admin updates server config.
    pub async fn invalidate_config_and_shop(&self) {
        self.runtime_config.invalidate_all();
        self.catalog.invalidate_all();
        self.catalog.run_pending_tasks().await;
        self.runtime_config.run_pending_tasks().await;
    }

    /// Invalidate all live-ops content & catalog caches immediately without redeploy.
    pub async fn invalidate_all_content(&self) {
        self.invalidate_config_and_shop().await;
    }

    /// Invalidate leaderboard cache after MMR/match changes.
    pub async fn invalidate_leaderboard(&self) {
        self.leaderboard.invalidate_all();
        self.leaderboard.run_pending_tasks().await;
    }
}
