pub mod admin;
pub mod auth;
pub mod catalog;
pub mod economy;
pub mod inbox_giftcode;
pub mod progression;
pub mod synergy;

use crate::ai_proxy::{audio_proxy_handler, hero_forge_handler};
use crate::rate_limit::rate_limit_middleware;
use crate::state::AppState;
use crate::ws::ws_upgrade_handler;
use axum::extract::{Request, State};
use axum::http::header::{CACHE_CONTROL, HeaderValue};
use axum::middleware::{self, Next};
use axum::response::Response;
use axum::routing::{get, patch, post};
use axum::{Json, Router};
use chrono::Utc;
use elementa_core::catalog_summary;
use serde_json::{json, Value};
use tower_http::compression::CompressionLayer;
use tower_http::cors::CorsLayer;
use tower_http::limit::RequestBodyLimitLayer;
use tower_http::services::{ServeDir, ServeFile};
use tower_http::trace::TraceLayer;

async fn healthz(State(state): State<AppState>) -> Json<Value> {
    let uptime_secs = (Utc::now() - state.started_at).num_seconds().max(0);
    let storage_health = state.store.storage_health();
    Json(json!({
        "status": "ok",
        "service": "elementa-server",
        "version": elementa_core::ENGINE_VERSION,
        "storage": state.store.backend_name(),
        "storage_health": storage_health,
        "uptime_secs": uptime_secs,
        "catalog": catalog_summary(),
    }))
}

async fn static_cache_headers_middleware(req: Request, next: Next) -> Response {
    let path = req.uri().path().to_string();
    let mut resp = next.run(req).await;

    if path.starts_with("/api/") || path == "/ws" || path == "/healthz" {
        return resp;
    }

    let is_immutable_asset = path.starts_with("/assets/")
        || path.ends_with(".wasm")
        || path.ends_with(".js")
        || path.ends_with(".css");

    if is_immutable_asset {
        resp.headers_mut().insert(
            CACHE_CONTROL,
            HeaderValue::from_static("public, max-age=31536000, immutable"),
        );
    } else if path == "/" || path.ends_with(".html") || !path.contains('.') {
        resp.headers_mut()
            .insert(CACHE_CONTROL, HeaderValue::from_static("no-cache"));
    }

    resp
}

/// Assemble the complete production Axum router including API v4, Admin Governance,
/// WebSocket Hub, SSRF-hardened Audio Proxy, Static SPA hosting, Compression, CORS, and Rate Limiting.
pub fn build_router(state: AppState) -> Router {
    let api_routes = Router::new()
        // Auth
        .route("/api/v4/auth/register", post(auth::register))
        .route("/api/v4/auth/login", post(auth::login))
        .route("/api/v4/auth/me", get(auth::me))
        // Catalog & Search (Moka Cached)
        .route("/api/v4/catalog/summary", get(catalog::get_summary))
        .route("/api/v4/catalog/elements", get(catalog::get_elements))
        .route("/api/v4/catalog/cards", get(catalog::get_cards))
        .route("/api/v4/catalog/reactions", get(catalog::get_reactions))
        .route("/api/v4/catalog/shop", get(catalog::get_shop))
        .route("/api/v4/catalog/decks/presets", get(catalog::get_preset_decks))
        .route("/api/v4/catalog/search", get(catalog::search_catalog))
        // Authoritative Economy, Shop, Ownership Lock, Crafting, Decks & Leaderboard
        .route("/api/v4/shop/buy", post(economy::shop_buy))
        .route("/api/v4/shop/open-pack", post(economy::open_pack))
        .route("/api/v4/shop/equip", post(economy::shop_equip))
        .route("/api/v4/cards/craft", post(economy::craft_card))
        .route("/api/v4/cards/disenchant", post(economy::disenchant_card))
        .route("/api/v4/decks/save", post(economy::save_deck))
        .route("/api/v4/decks", get(economy::get_decks))
        .route("/api/v4/leaderboard", get(economy::get_leaderboard))
        // 10 Income Sources Progression Endpoints
        .route("/api/v4/progression/checkin", post(progression::checkin))
        .route("/api/v4/progression/quests", get(progression::get_quests))
        .route("/api/v4/progression/quests/claim", post(progression::claim_quest))
        .route("/api/v4/progression/quests/claim-all", post(progression::claim_all_quests))
        .route("/api/v4/progression/spin", post(progression::daily_spin))
        .route("/api/v4/progression/flash-lab/start", get(progression::flash_lab_start))
        .route("/api/v4/progression/flash-lab/submit", post(progression::flash_lab_submit))
        .route("/api/v4/progression/dex/claim", post(progression::dex_claim))
        .route("/api/v4/progression/tower/start", post(progression::tower_start))
        .route("/api/v4/progression/tower/action", post(progression::tower_action))
        .route("/api/v4/progression/tower/pick-reward", post(progression::tower_pick_reward))
        .route("/api/v4/progression/match-reward", post(progression::match_reward))
        // Inbox & Giftcodes
        .route("/api/v4/inbox", get(inbox_giftcode::get_inbox))
        .route("/api/v4/inbox/claim-all", post(inbox_giftcode::claim_all_mails))
        .route("/api/v4/inbox/:id/claim", post(inbox_giftcode::claim_mail))
        .route("/api/v4/giftcodes/redeem", post(inbox_giftcode::redeem_giftcode))
        // Cross-Mode v4.5 Unified Vault & Skill Forge Loadouts
        .route("/api/v4/loadouts", get(synergy::get_loadouts).post(synergy::save_loadout))
        .route("/api/v4/v45/skill-loadouts", get(synergy::get_loadouts).post(synergy::save_loadout))
        .route("/api/v4/vault", get(synergy::get_vault))
        .route("/api/v4/v45/element-vault", get(synergy::get_vault))
        // Admin Governance Panel API
        .route("/api/v4/admin/overview", get(admin::admin_overview))
        .route("/api/v4/admin/users", get(admin::admin_list_users).post(admin::admin_create_user))
        .route("/api/v4/admin/users/:id", patch(admin::admin_patch_user))
        .route("/api/v4/admin/users/:id/currency", post(admin::admin_adjust_currency))
        .route("/api/v4/admin/users/:id/grant", post(admin::admin_grant_revoke))
        .route("/api/v4/admin/mail/send", post(admin::admin_send_mail))
        .route("/api/v4/admin/giftcodes", get(admin::admin_list_giftcodes).post(admin::admin_create_giftcodes))
        .route("/api/v4/admin/giftcodes/:code", patch(admin::admin_patch_giftcode))
        .route("/api/v4/admin/config", get(admin::admin_get_config).patch(admin::admin_patch_config))
        .route("/api/v4/admin/audit-logs", get(admin::admin_list_audit_logs))
        // Hero Forge AI & SSRF-Hardened Audio Proxy
        .route("/api/v4/ai/hero-forge", post(hero_forge_handler))
        .route("/api/v4/audio/proxy", get(audio_proxy_handler))
        // Unified Real-time WebSocket Hub
        .route("/ws", get(ws_upgrade_handler))
        // Health check
        .route("/healthz", get(healthz));

    let static_dir = state.config.static_dir.clone();
    let index_html = static_dir.join("index.html");
    let static_service = ServeDir::new(static_dir).fallback(ServeFile::new(index_html));

    let rate_limiter = state.rate_limiter.clone();

    api_routes
        .fallback_service(static_service)
        .layer(middleware::from_fn(static_cache_headers_middleware))
        .layer(middleware::from_fn_with_state(
            rate_limiter,
            rate_limit_middleware,
        ))
        .layer(RequestBodyLimitLayer::new(2 * 1024 * 1024))
        .layer(CompressionLayer::new().br(true).gzip(true))
        .layer(CorsLayer::permissive())
        .layer(TraceLayer::new_for_http())
        .with_state(state)
}
