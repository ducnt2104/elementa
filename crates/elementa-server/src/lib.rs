pub mod ai_proxy;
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

use crate::auth::bootstrap_super_admin;
use crate::config::ServerConfig;
use crate::error::AppResult;
use crate::routes::build_router;
use crate::state::AppState;
use crate::storage::memory::MemoryStore;
use crate::storage::mongo::MongoStore;
use crate::storage::StorageBackend;
use axum::Router;
use std::sync::Arc;

/// Ensure rustls has a default crypto provider installed (idempotent across calls/tests).
pub fn init_tls_provider() {
    let _ = rustls::crypto::aws_lc_rs::default_provider().install_default();
}

/// Initialize the appropriate `StorageBackend` (`MongoStore` if `MONGODB_URI` is set,
/// otherwise ACID `MemoryStore`), bootstrap the Super Admin account, warm search index,
/// and return the ready `(Router, AppState)`.
pub async fn build_app(config: ServerConfig) -> AppResult<(Router, AppState)> {
    init_tls_provider();
    let _ = elementa_core::search::warm_search_index();

    let store: Arc<dyn StorageBackend> = match config.mongodb_uri.as_deref() {
        Some(uri) => {
            tracing::info!(db = %config.mongodb_db, "Connecting to MongoDB backend");
            Arc::new(MongoStore::connect(uri, &config.mongodb_db).await?)
        }
        None => {
            tracing::info!("MONGODB_URI not set; using ACID in-memory MemoryStore backend");
            Arc::new(MemoryStore::new())
        }
    };

    store.ensure_indexes().await?;
    bootstrap_super_admin(store.as_ref(), &config).await?;

    let state = AppState::new(config, store);
    let router = build_router(state.clone());
    Ok((router, state))
}
