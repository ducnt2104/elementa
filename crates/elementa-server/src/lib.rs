pub mod audio_proxy;
pub mod auth;
pub mod cache;
pub mod config;
pub mod error;
pub mod models;
pub mod rate_limit;
pub mod routes;
pub mod state;
pub mod storage;
pub mod ws;

use crate::auth::{bootstrap_super_admin, purge_legacy_demo_accounts};
use crate::config::ServerConfig;
use crate::error::AppResult;
use crate::routes::build_router;
use crate::state::AppState;
use crate::storage::memory::MemoryStore;
use crate::storage::mongo::{
    diagnose_mongo_error, is_likely_non_transient_startup_error, MongoStore,
};
use crate::storage::resilient::{spawn_mongo_reconnect_loop, SwitchableStore};
use crate::storage::StorageBackend;
use axum::Router;
use std::sync::Arc;
use std::time::Duration;

/// Ensure rustls has a default crypto provider installed (idempotent across calls/tests).
pub fn init_tls_provider() {
    let _ = rustls::crypto::aws_lc_rs::default_provider().install_default();
}

async fn try_connect_mongo_startup(
    uri: &str,
    db_name: &str,
    timeout_secs: u64,
) -> AppResult<MongoStore> {
    let connect_timeout = Duration::from_secs(timeout_secs.clamp(1, 60).min(8));
    let server_selection_timeout = Duration::from_secs(timeout_secs.clamp(1, 60));

    match MongoStore::connect_with_timeouts(uri, db_name, connect_timeout, server_selection_timeout)
        .await
    {
        Ok(store) => Ok(store),
        Err(first_err) => {
            let msg = first_err.to_string();
            if is_likely_non_transient_startup_error(&msg) {
                return Err(first_err);
            }
            tracing::warn!(
                db = %db_name,
                error = %msg,
                "Initial MongoDB connection attempt failed; retrying once before fallback"
            );
            tokio::time::sleep(Duration::from_millis(1500)).await;
            MongoStore::connect_with_timeouts(
                uri,
                db_name,
                connect_timeout,
                server_selection_timeout,
            )
            .await
        }
    }
}

/// Initialize the appropriate `StorageBackend` (`MongoStore` if `MONGODB_URI` is set,
/// otherwise ACID `MemoryStore`), bootstrap the Super Admin account, warm search index,
/// and return the ready `(Router, AppState)`.
///
/// When `MONGODB_URI` is configured but MongoDB Atlas is temporarily unreachable (for example,
/// Atlas Network Access IP Allowlist missing `0.0.0.0/0` causing TLS fatal alert `InternalError`),
/// the server boots cleanly in `memory_fallback` degraded mode unless `MONGODB_REQUIRED=true`
/// and automatically hot-swaps to live MongoDB Atlas via a background reconnection supervisor.
pub async fn build_app(config: ServerConfig) -> AppResult<(Router, AppState)> {
    init_tls_provider();
    let _ = elementa_core::search::warm_search_index();

    let mut pending_reconnect: Option<Arc<SwitchableStore>> = None;

    let store: Arc<dyn StorageBackend> = match config.mongodb_uri.as_deref() {
        Some(uri) => {
            tracing::info!(
                db = %config.mongodb_db,
                timeout_secs = config.mongodb_connect_timeout_secs,
                required = config.mongodb_required,
                "Connecting to MongoDB backend"
            );
            match try_connect_mongo_startup(
                uri,
                &config.mongodb_db,
                config.mongodb_connect_timeout_secs,
            )
            .await
            {
                Ok(mongo) => {
                    tracing::info!(db = %config.mongodb_db, "Connected to MongoDB backend successfully");
                    Arc::new(SwitchableStore::connected_mongo(mongo))
                }
                Err(err) => {
                    let err_msg = err.to_string();
                    let hint = diagnose_mongo_error(&err_msg);
                    tracing::error!(
                        db = %config.mongodb_db,
                        hint = hint.unwrap_or("Verify MONGODB_URI and MongoDB Atlas Network Access (0.0.0.0/0)"),
                        error = %err_msg,
                        "MongoDB startup connection failed"
                    );
                    if config.mongodb_required {
                        return Err(err);
                    }
                    tracing::warn!(
                        db = %config.mongodb_db,
                        "Starting ELEMENTA server in resilient degraded mode (memory_fallback); background MongoDB Atlas auto-reconnect is active"
                    );
                    let switchable = Arc::new(SwitchableStore::degraded_fallback(
                        MemoryStore::new(),
                        err_msg,
                        hint.map(ToOwned::to_owned),
                    ));
                    pending_reconnect = Some(switchable.clone());
                    switchable
                }
            }
        }
        None => {
            tracing::info!("MONGODB_URI not set; using ACID in-memory MemoryStore backend");
            let mem = Arc::new(MemoryStore::new());
            mem.ensure_indexes().await?;
            mem
        }
    };

    purge_legacy_demo_accounts(store.as_ref()).await?;
    bootstrap_super_admin(store.as_ref(), &config).await?;

    let state = AppState::new(config, store);
    if let Some(switchable) = pending_reconnect {
        spawn_mongo_reconnect_loop(
            Arc::downgrade(&switchable),
            state.config.clone(),
            state.cache.clone(),
        );
    }

    let router = build_router(state.clone());
    Ok((router, state))
}
