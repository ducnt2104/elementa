pub mod admin;
pub mod auth;
pub mod catalog;
pub mod economy;
pub mod inbox_giftcode;
pub mod matches;
pub mod progression;
pub mod synergy;

use crate::audio_proxy::audio_proxy_handler;
use crate::rate_limit::rate_limit_middleware;
use crate::state::AppState;
use crate::ws::ws_upgrade_handler;
use axum::extract::{Request, State};
use axum::http::header::{HeaderValue, CACHE_CONTROL, CONTENT_TYPE, X_CONTENT_TYPE_OPTIONS};
use axum::http::StatusCode;
use axum::middleware::{self, Next};
use axum::response::{IntoResponse, Response};
use axum::routing::{get, patch, post, put};
use axum::{Json, Router};
use chrono::Utc;
use elementa_core::catalog_summary;
use serde_json::{json, Value};
use std::time::Instant;
use tower_http::compression::CompressionLayer;
use tower_http::cors::CorsLayer;
use tower_http::limit::RequestBodyLimitLayer;
use tower_http::services::{ServeDir, ServeFile};
use tower_http::trace::TraceLayer;

async fn healthz(State(state): State<AppState>) -> Json<Value> {
    let uptime_secs = (Utc::now() - state.started_at).num_seconds().max(0);
    let storage_health = state.store.storage_health();
    let online_ccu = state.ws_hub.online_ccu().await;
    let active_rooms = state.ws_hub.active_rooms_count().await;
    let active_matches = state.ws_hub.active_matches_count().await;

    Json(json!({
        "status": "ok",
        "service": "elementa-server",
        "version": elementa_core::ENGINE_VERSION,
        "storage": state.store.backend_name(),
        "storage_health": storage_health,
        "ccu": online_ccu,
        "online_ccu": online_ccu,
        "active_rooms": active_rooms,
        "active_matches": active_matches,
        "api_avg_latency_ms": state.metrics.api_avg_latency_ms(),
        "ws_avg_latency_ms": state.metrics.ws_avg_latency_ms(),
        "total_api_requests": state.metrics.api_request_count(),
        "uptime_secs": uptime_secs,
        "catalog": catalog_summary(),
    }))
}

async fn api_latency_middleware(State(state): State<AppState>, req: Request, next: Next) -> Response {
    let is_api = req.uri().path().starts_with("/api/");
    let started = Instant::now();
    let resp = next.run(req).await;
    if is_api {
        state.metrics.record_api_latency(started.elapsed());
    }
    resp
}

async fn static_cache_headers_middleware(req: Request, next: Next) -> Response {
    let path = req.uri().path().to_string();
    let mut resp = next.run(req).await;

    if path.starts_with("/api/") || path == "/ws" || path == "/healthz" {
        return resp;
    }

    resp.headers_mut().insert(
        X_CONTENT_TYPE_OPTIONS,
        HeaderValue::from_static("nosniff"),
    );

    let content_type = resp
        .headers()
        .get(CONTENT_TYPE)
        .and_then(|v| v.to_str().ok())
        .unwrap_or("")
        .to_ascii_lowercase();

    // Hard guard: never serve text/html (SPA fallback) for missing CSS/JS/WASM/source-map assets.
    let expects_non_html_asset = path.ends_with(".css")
        || path.ends_with(".js")
        || path.ends_with(".mjs")
        || path.ends_with(".wasm")
        || path.ends_with(".map");
    if expects_non_html_asset && content_type.contains("text/html") {
        let mut not_found = (StatusCode::NOT_FOUND, "Asset not found").into_response();
        not_found.headers_mut().insert(
            CACHE_CONTROL,
            HeaderValue::from_static("no-store"),
        );
        not_found.headers_mut().insert(
            X_CONTENT_TYPE_OPTIONS,
            HeaderValue::from_static("nosniff"),
        );
        return not_found;
    }

    if path == "/sw.js" {
        resp.headers_mut().insert(
            CACHE_CONTROL,
            HeaderValue::from_static("no-cache, no-store, must-revalidate"),
        );
        return resp;
    }

    if content_type == "text/html" {
        resp.headers_mut().insert(
            CONTENT_TYPE,
            HeaderValue::from_static("text/html; charset=utf-8"),
        );
    } else if content_type == "text/css" {
        resp.headers_mut().insert(
            CONTENT_TYPE,
            HeaderValue::from_static("text/css; charset=utf-8"),
        );
    }

    let is_immutable_asset = resp.status().is_success()
        && !content_type.contains("text/html")
        && (path.starts_with("/assets/")
            || path.ends_with(".wasm")
            || path.ends_with(".js")
            || path.ends_with(".css"));

    if is_immutable_asset {
        resp.headers_mut().insert(
            CACHE_CONTROL,
            HeaderValue::from_static("public, max-age=31536000, immutable"),
        );
    } else if path == "/"
        || path.ends_with(".html")
        || !path.contains('.')
        || content_type.contains("text/html")
    {
        resp.headers_mut().insert(
            CACHE_CONTROL,
            HeaderValue::from_static("no-cache, no-store, must-revalidate"),
        );
    }

    resp
}

/// Assemble the complete production Axum router including REST API, Matchmaking/Snapshots/Replays,
/// Cross-Mode Synergy, Authoritative Shop/Gacha, Full RBAC Admin Suite, WebSocket Hub,
/// SSRF-hardened Audio Proxy, Static SPA hosting, Compression, CORS, Latency Telemetry, and Rate Limiting.
pub fn build_router(state: AppState) -> Router {
    let api_routes = Router::new()
        // Auth & User Onboarding
        .route("/api/v4/auth/register", post(auth::register))
        .route("/api/v4/auth/login", post(auth::login))
        .route("/api/v4/auth/me", get(auth::me))
        .route("/api/users/me/tutorial-complete", patch(auth::complete_tutorial))
        .route("/api/v4/users/me/tutorial-complete", patch(auth::complete_tutorial))
        // Catalog & Search (Moka Cached + Live-Ops Merged)
        .route("/api/v4/catalog/summary", get(catalog::get_summary))
        .route("/api/v4/catalog/elements", get(catalog::get_elements))
        .route("/api/v4/catalog/cards", get(catalog::get_cards))
        .route("/api/v4/catalog/heroes", get(catalog::get_heroes))
        .route("/api/v4/catalog/reactions", get(catalog::get_reactions))
        .route("/api/v4/catalog/shop", get(catalog::get_shop))
        .route("/api/v4/catalog/decks/presets", get(catalog::get_preset_decks))
        .route("/api/v4/catalog/search", get(catalog::search_catalog))
        // Authoritative Economy, Shop, Gacha Pity, Ownership Lock, Crafting, Decks & Leaderboard
        .route("/api/v4/shop/buy", post(economy::shop_buy))
        .route("/api/v4/shop/open-pack", post(economy::open_pack))
        .route("/api/v4/shop/pity", get(economy::get_pity_status))
        .route("/api/v4/shop/equip", post(economy::shop_equip))
        .route("/api/v4/cards/craft", post(economy::craft_card))
        .route("/api/v4/cards/disenchant", post(economy::disenchant_card))
        .route("/api/v4/decks/save", post(economy::save_deck))
        .route("/api/v4/decks", get(economy::get_decks))
        .route("/api/v4/leaderboard", get(economy::get_leaderboard))
        // Progression Endpoints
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
        // Matchmaking, Custom Rooms, Snapshots (Auto-Reconnect), Replays & Broadcast
        .route(
            "/api/matches/snapshot",
            get(matches::get_snapshot)
                .post(matches::save_snapshot)
                .put(matches::save_snapshot)
                .delete(matches::clear_snapshot),
        )
        .route(
            "/api/v4/matches/snapshot",
            get(matches::get_snapshot)
                .post(matches::save_snapshot)
                .put(matches::save_snapshot)
                .delete(matches::clear_snapshot),
        )
        .route(
            "/api/matches/replays",
            get(matches::list_replays).post(matches::save_replay),
        )
        .route(
            "/api/v4/matches/replays",
            get(matches::list_replays).post(matches::save_replay),
        )
        .route(
            "/api/matches/replays/:id",
            get(matches::get_replay).delete(matches::delete_replay),
        )
        .route(
            "/api/v4/matches/replays/:id",
            get(matches::get_replay).delete(matches::delete_replay),
        )
        .route("/api/matches/matchmaking/start", post(matches::start_matchmaking))
        .route("/api/v4/matches/matchmaking/start", post(matches::start_matchmaking))
        .route("/api/matches/rooms", post(matches::create_room_rest))
        .route("/api/v4/matches/rooms", post(matches::create_room_rest))
        .route("/api/matches/rooms/:code", get(matches::get_room_rest))
        .route("/api/v4/matches/rooms/:code", get(matches::get_room_rest))
        .route("/api/matches/rooms/:code/join", post(matches::join_room_rest))
        .route("/api/v4/matches/rooms/:code/join", post(matches::join_room_rest))
        .route("/api/matches/history", get(matches::get_match_history))
        .route("/api/v4/matches/history", get(matches::get_match_history))
        .route("/api/matches/record", post(matches::record_match_history))
        .route("/api/v4/matches/record", post(matches::record_match_history))
        .route("/api/broadcast/active", get(matches::get_active_broadcast))
        .route("/api/v4/broadcast/active", get(matches::get_active_broadcast))
        // Cross-Mode Synergy (TCG <-> MOBA)
        .route("/api/synergy/status", get(synergy::get_synergy_status))
        .route("/api/v4/synergy/status", get(synergy::get_synergy_status))
        .route("/api/synergy/sync", post(synergy::sync_synergy))
        .route("/api/v4/synergy/sync", post(synergy::sync_synergy))
        .route("/api/v4/vault", get(synergy::get_vault))
        // Full RBAC Admin Management Suite (`/api/admin/**` & `/api/v4/admin/**`)
        .route("/api/admin/overview", get(admin::admin_overview))
        .route("/api/v4/admin/overview", get(admin::admin_overview))
        .route("/api/admin/metrics", get(admin::admin_metrics))
        .route("/api/v4/admin/metrics", get(admin::admin_metrics))
        .route("/api/admin/broadcast", post(admin::admin_broadcast))
        .route("/api/v4/admin/broadcast", post(admin::admin_broadcast))
        .route(
            "/api/admin/users",
            get(admin::admin_list_users).post(admin::admin_create_user),
        )
        .route(
            "/api/v4/admin/users",
            get(admin::admin_list_users).post(admin::admin_create_user),
        )
        .route(
            "/api/admin/users/:id",
            get(admin::admin_inspect_user).patch(admin::admin_patch_user),
        )
        .route(
            "/api/v4/admin/users/:id",
            get(admin::admin_inspect_user).patch(admin::admin_patch_user),
        )
        .route("/api/admin/users/:id/warn", post(admin::admin_warn_user))
        .route("/api/v4/admin/users/:id/warn", post(admin::admin_warn_user))
        .route("/api/admin/users/:id/currency", post(admin::admin_adjust_currency))
        .route("/api/v4/admin/users/:id/currency", post(admin::admin_adjust_currency))
        .route("/api/admin/users/:id/grant", post(admin::admin_grant_revoke))
        .route("/api/v4/admin/users/:id/grant", post(admin::admin_grant_revoke))
        .route("/api/admin/mail/send", post(admin::admin_send_mail))
        .route("/api/v4/admin/mail/send", post(admin::admin_send_mail))
        .route(
            "/api/admin/giftcodes",
            get(admin::admin_list_giftcodes).post(admin::admin_create_giftcodes),
        )
        .route(
            "/api/v4/admin/giftcodes",
            get(admin::admin_list_giftcodes).post(admin::admin_create_giftcodes),
        )
        .route("/api/admin/giftcodes/:code", patch(admin::admin_patch_giftcode))
        .route("/api/v4/admin/giftcodes/:code", patch(admin::admin_patch_giftcode))
        .route(
            "/api/admin/giftcodes/:code/redemptions",
            get(admin::admin_giftcode_redemptions),
        )
        .route(
            "/api/v4/admin/giftcodes/:code/redemptions",
            get(admin::admin_giftcode_redemptions),
        )
        // Live-Ops Content & Balance CRUD
        .route(
            "/api/admin/content/cards",
            get(admin::admin_list_live_cards).post(admin::admin_upsert_live_card),
        )
        .route(
            "/api/v4/admin/content/cards",
            get(admin::admin_list_live_cards).post(admin::admin_upsert_live_card),
        )
        .route(
            "/api/admin/content/cards/:id",
            put(admin::admin_upsert_live_card).delete(admin::admin_delete_live_card),
        )
        .route(
            "/api/v4/admin/content/cards/:id",
            put(admin::admin_upsert_live_card).delete(admin::admin_delete_live_card),
        )
        .route(
            "/api/admin/content/decks",
            get(admin::admin_list_live_decks).post(admin::admin_upsert_live_deck),
        )
        .route(
            "/api/v4/admin/content/decks",
            get(admin::admin_list_live_decks).post(admin::admin_upsert_live_deck),
        )
        .route(
            "/api/admin/content/decks/:id",
            put(admin::admin_upsert_live_deck).delete(admin::admin_delete_live_deck),
        )
        .route(
            "/api/v4/admin/content/decks/:id",
            put(admin::admin_upsert_live_deck).delete(admin::admin_delete_live_deck),
        )
        .route(
            "/api/admin/content/heroes",
            get(admin::admin_list_live_heroes).post(admin::admin_upsert_live_hero),
        )
        .route(
            "/api/v4/admin/content/heroes",
            get(admin::admin_list_live_heroes).post(admin::admin_upsert_live_hero),
        )
        .route(
            "/api/admin/content/heroes/:id",
            put(admin::admin_upsert_live_hero).delete(admin::admin_delete_live_hero),
        )
        .route(
            "/api/v4/admin/content/heroes/:id",
            put(admin::admin_upsert_live_hero).delete(admin::admin_delete_live_hero),
        )
        .route(
            "/api/admin/content/shop-items",
            get(admin::admin_list_live_shop_items).post(admin::admin_upsert_live_shop_item),
        )
        .route(
            "/api/v4/admin/content/shop-items",
            get(admin::admin_list_live_shop_items).post(admin::admin_upsert_live_shop_item),
        )
        .route(
            "/api/admin/content/shop-items/:id",
            put(admin::admin_upsert_live_shop_item).delete(admin::admin_delete_live_shop_item),
        )
        .route(
            "/api/v4/admin/content/shop-items/:id",
            put(admin::admin_upsert_live_shop_item).delete(admin::admin_delete_live_shop_item),
        )
        .route(
            "/api/admin/balance",
            get(admin::admin_get_balance).patch(admin::admin_patch_balance),
        )
        .route(
            "/api/v4/admin/balance",
            get(admin::admin_get_balance).patch(admin::admin_patch_balance),
        )
        .route(
            "/api/admin/config",
            get(admin::admin_get_config).patch(admin::admin_patch_config),
        )
        .route(
            "/api/v4/admin/config",
            get(admin::admin_get_config).patch(admin::admin_patch_config),
        )
        .route("/api/admin/audit-logs", get(admin::admin_list_audit_logs))
        .route("/api/v4/admin/audit-logs", get(admin::admin_list_audit_logs))
        // SSRF-Hardened Audio Proxy (zero AI/Gemini forging)
        .route("/api/v4/audio/proxy", get(audio_proxy_handler))
        // Unified Real-time WebSocket Hub
        .route("/ws", get(ws_upgrade_handler))
        // Health check (with DB status, CCU, active rooms, latency)
        .route("/healthz", get(healthz));

    let static_dir = state.config.static_dir.clone();
    let assets_dir = static_dir.join("assets");
    let index_html = static_dir.join("index.html");
    let assets_service = ServeDir::new(assets_dir);
    let static_service = ServeDir::new(static_dir).fallback(ServeFile::new(index_html));

    let rate_limiter = state.rate_limiter.clone();
    let latency_state = state.clone();

    api_routes
        .nest_service("/assets", assets_service)
        .fallback_service(static_service)
        .layer(middleware::from_fn_with_state(
            latency_state,
            api_latency_middleware,
        ))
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
