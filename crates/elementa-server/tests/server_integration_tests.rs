use axum::body::Body;
use axum::http::{header, Method, Request, StatusCode};
use elementa_core::cards::preset_decks;
use elementa_core::economy::flash_lab_quiz_bank;
use elementa_core::elements::elements_by_family;
use elementa_core::elements::ElementFamily;
use elementa_core::tcg::TcgAction;
use elementa_server::auth::bootstrap_super_admin;
use elementa_server::build_app;
use elementa_server::config::ServerConfig;
use elementa_server::models::UserRole;
use futures_util::future::join_all;
use futures_util::{SinkExt, StreamExt};
use http_body_util::BodyExt;
use serde_json::{json, Value};
use std::net::SocketAddr;
use std::path::PathBuf;
use std::time::Duration;
use tokio_tungstenite::tungstenite::Message as WsMessage;
use tower::ServiceExt;

fn create_temp_dist() -> PathBuf {
    let dir = std::env::temp_dir().join(format!("elementa_dist_{}", uuid::Uuid::new_v4()));
    let assets = dir.join("assets");
    std::fs::create_dir_all(&assets).expect("create temp dist/assets");
    std::fs::write(
        dir.join("index.html"),
        "<!doctype html><html><body><div id='root'>ELEMENTA v4</div></body></html>",
    )
    .expect("write index.html");
    std::fs::write(assets.join("app-deadbeef.js"), "console.log('elementa');")
        .expect("write asset js");
    dir
}

async fn setup_test_app(
    admin_email: Option<&str>,
    admin_password: Option<&str>,
) -> (axum::Router, elementa_server::state::AppState, PathBuf) {
    let dist = create_temp_dist();
    let cfg = ServerConfig::for_testing(
        "test-jwt-secret-key-at-least-32-bytes-long",
        admin_email.map(ToOwned::to_owned),
        admin_password.map(ToOwned::to_owned),
        dist.clone(),
    );
    let (router, state) = build_app(cfg).await.expect("build_app should succeed");
    (router, state, dist)
}

async fn send_json(
    app: &axum::Router,
    method: Method,
    uri: &str,
    token: Option<&str>,
    body: Option<Value>,
) -> (StatusCode, Value) {
    let mut builder = Request::builder().method(method).uri(uri);
    if let Some(tok) = token {
        builder = builder.header(header::AUTHORIZATION, format!("Bearer {tok}"));
    }
    let req = if let Some(b) = body {
        builder
            .header(header::CONTENT_TYPE, "application/json")
            .body(Body::from(b.to_string()))
            .unwrap()
    } else {
        builder.body(Body::empty()).unwrap()
    };

    let resp = app.clone().oneshot(req).await.expect("oneshot request");
    let status = resp.status();
    let bytes = resp.into_body().collect().await.unwrap().to_bytes();
    let val = serde_json::from_slice::<Value>(&bytes).unwrap_or_else(|_| {
        json!({ "raw": String::from_utf8_lossy(&bytes).to_string() })
    });
    (status, val)
}

async fn register_user(app: &axum::Router, email: &str, password: &str, name: &str) -> (String, String) {
    let (status, body) = send_json(
        app,
        Method::POST,
        "/api/v4/auth/register",
        None,
        Some(json!({
            "email": email,
            "password": password,
            "display_name": name,
        })),
    )
    .await;
    assert_eq!(status, StatusCode::CREATED, "register failed: {body}");
    let token = body["token"].as_str().unwrap().to_string();
    let user_id = body["user"]["id"].as_str().unwrap().to_string();
    (token, user_id)
}

async fn login_user(app: &axum::Router, email: &str, password: &str) -> (StatusCode, Value) {
    send_json(
        app,
        Method::POST,
        "/api/v4/auth/login",
        None,
        Some(json!({ "email": email, "password": password })),
    )
    .await
}

async fn spawn_live_server(app: axum::Router) -> SocketAddr {
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0")
        .await
        .expect("bind ephemeral port");
    let addr = listener.local_addr().unwrap();
    tokio::spawn(async move {
        axum::serve(
            listener,
            app.into_make_service_with_connect_info::<SocketAddr>(),
        )
        .await
        .ok();
    });
    addr
}

async fn ws_next_json<S>(stream: &mut S) -> Value
where
    S: StreamExt<Item = Result<WsMessage, tokio_tungstenite::tungstenite::Error>> + Unpin,
{
    let deadline = tokio::time::timeout(Duration::from_secs(5), async {
        while let Some(Ok(msg)) = stream.next().await {
            if let WsMessage::Text(txt) = msg {
                return serde_json::from_str::<Value>(&txt).expect("valid ws json");
            }
        }
        panic!("WebSocket closed before receiving expected JSON frame");
    })
    .await
    .expect("Timed out waiting for WS JSON frame");
    deadline
}

async fn ws_wait_for_type<S>(stream: &mut S, expected_type: &str) -> Value
where
    S: StreamExt<Item = Result<WsMessage, tokio_tungstenite::tungstenite::Error>> + Unpin,
{
    let deadline = tokio::time::timeout(Duration::from_secs(5), async {
        loop {
            let msg = ws_next_json(stream).await;
            if msg["type"].as_str() == Some(expected_type) {
                return msg;
            }
        }
    })
    .await
    .unwrap_or_else(|_| panic!("Timed out waiting for WS message type '{expected_type}'"));
    deadline
}

// ============================================================================
// 1. HEALTHZ, MOKA CATALOG CACHE, FUZZY SEARCH & STATIC SPA CACHE HEADERS
// ============================================================================

#[tokio::test]
async fn test_healthz_moka_cache_and_static_spa_headers() {
    let (app, _state, dist) = setup_test_app(None, None).await;

    // Healthz
    let (status, health) = send_json(&app, Method::GET, "/healthz", None, None).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(health["status"], "ok");
    assert_eq!(health["storage"], "memory");
    assert_eq!(health["catalog"]["elements_count"], 118);
    assert!(health["catalog"]["cards_count"].as_u64().unwrap() >= 235);
    assert!(health["catalog"]["reactions_count"].as_u64().unwrap() >= 165);

    // Moka cached catalog endpoints (hit twice to verify cache path)
    for _ in 0..2 {
        let (s1, summary) = send_json(&app, Method::GET, "/api/v4/catalog/summary", None, None).await;
        assert_eq!(s1, StatusCode::OK);
        assert_eq!(summary["summary"]["elements_count"], 118);

        let (s2, elems) = send_json(&app, Method::GET, "/api/v4/catalog/elements", None, None).await;
        assert_eq!(s2, StatusCode::OK);
        assert_eq!(elems["count"], 118);

        let (s3, cards) = send_json(&app, Method::GET, "/api/v4/catalog/cards", None, None).await;
        assert_eq!(s3, StatusCode::OK);
        assert!(cards["count"].as_u64().unwrap() >= 235);

        let (s4, rx) = send_json(&app, Method::GET, "/api/v4/catalog/reactions", None, None).await;
        assert_eq!(s4, StatusCode::OK);
        assert!(rx["count"].as_u64().unwrap() >= 165);

        let (s5, shop) = send_json(&app, Method::GET, "/api/v4/catalog/shop", None, None).await;
        assert_eq!(s5, StatusCode::OK);
        assert!(shop["count"].as_u64().unwrap() >= 20);

        let (s6, presets) =
            send_json(&app, Method::GET, "/api/v4/catalog/decks/presets", None, None).await;
        assert_eq!(s6, StatusCode::OK);
        assert_eq!(presets["count"], 4);

        let (s7, search) =
            send_json(&app, Method::GET, "/api/v4/catalog/search?q=natri", None, None).await;
        assert_eq!(s7, StatusCode::OK);
        assert!(search["count"].as_u64().unwrap() >= 1);
    }

    // Static asset Cache-Control: immutable
    let asset_resp = app
        .clone()
        .oneshot(
            Request::builder()
                .uri("/assets/app-deadbeef.js")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(asset_resp.status(), StatusCode::OK);
    assert_eq!(
        asset_resp
            .headers()
            .get(header::CACHE_CONTROL)
            .and_then(|v| v.to_str().ok()),
        Some("public, max-age=31536000, immutable")
    );

    // SPA fallback returns index.html with no-cache
    let spa_resp = app
        .clone()
        .oneshot(
            Request::builder()
                .uri("/periodic-codex/elements/11")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(spa_resp.status(), StatusCode::OK);
    assert!(
        spa_resp
            .headers()
            .get(header::CACHE_CONTROL)
            .and_then(|v| v.to_str().ok())
            .is_some_and(|v| v.contains("no-cache"))
    );
    let body_bytes = spa_resp.into_body().collect().await.unwrap().to_bytes();
    assert!(String::from_utf8_lossy(&body_bytes).contains("ELEMENTA v4"));

    let _ = std::fs::remove_dir_all(dist);
}

// ============================================================================
// 2. SUPER ADMIN BOOTSTRAP, ARGON2ID AUTH & RBAC 403 ENFORCEMENT
// ============================================================================

#[tokio::test]
async fn test_admin_bootstrap_and_rbac_403() {
    let admin_email = "boss@elementa.lab";
    let admin_pass = "SuperSecret!2026";
    let (app, state, dist) = setup_test_app(Some(admin_email), Some(admin_pass)).await;

    // Bootstrapped Super Admin can login and access /auth/me + /admin/overview
    let (st, login_body) = login_user(&app, admin_email, admin_pass).await;
    assert_eq!(st, StatusCode::OK);
    assert_eq!(login_body["user"]["role"], "super_admin");
    let admin_token = login_body["token"].as_str().unwrap().to_string();

    let (st_me, me_body) = send_json(&app, Method::GET, "/api/v4/auth/me", Some(&admin_token), None).await;
    assert_eq!(st_me, StatusCode::OK);
    assert_eq!(me_body["user"]["role"], "super_admin");

    let (st_ov, ov_body) = send_json(
        &app,
        Method::GET,
        "/api/v4/admin/overview",
        Some(&admin_token),
        None,
    )
    .await;
    assert_eq!(st_ov, StatusCode::OK);
    assert_eq!(ov_body["storage_backend"], "memory");

    // Wrong password rejected with 401
    let (st_bad, _) = login_user(&app, admin_email, "wrong-password").await;
    assert_eq!(st_bad, StatusCode::UNAUTHORIZED);

    // Unauthenticated rejected with 401
    let (st_unauth, _) = send_json(&app, Method::GET, "/api/v4/admin/overview", None, None).await;
    assert_eq!(st_unauth, StatusCode::UNAUTHORIZED);

    // Normal registered player gets 403 Forbidden on ALL admin endpoints
    let (user_token, user_id) =
        register_user(&app, "player1@elementa.lab", "PlayerPass123", "Player One").await;

    for (method, path, body) in [
        (Method::GET, "/api/v4/admin/overview", None),
        (Method::GET, "/api/v4/admin/users", None),
        (Method::GET, "/api/v4/admin/audit-logs", None),
        (Method::GET, "/api/v4/admin/config", None),
        (
            Method::PATCH,
            "/api/v4/admin/config",
            Some(json!({ "x2_reward_event": true })),
        ),
        (
            Method::POST,
            "/api/v4/admin/mail/send",
            Some(json!({ "is_global": true, "title": "Hack", "body": "Nope" })),
        ),
    ] {
        let (code, err_body) = send_json(&app, method, path, Some(&user_token), body).await;
        assert_eq!(
            code,
            StatusCode::FORBIDDEN,
            "Expected 403 for normal user on {path}, got {code}: {err_body}"
        );
    }

    // Re-running bootstrap on an existing normal user promotes them to super_admin
    let promote_cfg = ServerConfig::for_testing(
        "test-jwt-secret-key-at-least-32-bytes-long",
        Some("player1@elementa.lab".to_string()),
        None,
        dist.clone(),
    );
    bootstrap_super_admin(state.store.as_ref(), &promote_cfg)
        .await
        .expect("bootstrap promotion succeeds");
    let promoted = state.store.get_user_by_id(&user_id).await.unwrap().unwrap();
    assert_eq!(promoted.role, UserRole::SuperAdmin);

    let _ = std::fs::remove_dir_all(dist);
}

// ============================================================================
// 3. SHOP OWNERSHIP LOCK (403), IDEMPOTENT BUY + EQUIP, 10-PACK PITY, CRAFTING
// ============================================================================

#[tokio::test]
async fn test_shop_ownership_lock_buy_equip_10_pack_pity_and_craft() {
    let (app, _state, dist) =
        setup_test_app(Some("admin@elementa.lab"), Some("AdminPass!999")).await;
    let (_, admin_login) = login_user(&app, "admin@elementa.lab", "AdminPass!999").await;
    let admin_token = admin_login["token"].as_str().unwrap().to_string();

    let (user_token, user_id) =
        register_user(&app, "shopper@elementa.lab", "ShopPass123", "Shopper").await;

    // 1. STRICT 100% OWNERSHIP LOCK: equipping unowned theme or frame MUST return 403 Forbidden
    let (st_lock1, lock_body1) = send_json(
        &app,
        Method::POST,
        "/api/v4/shop/equip",
        Some(&user_token),
        Some(json!({ "slot": "theme", "item_id": "theme_quantum_obsidian" })),
    )
    .await;
    assert_eq!(st_lock1, StatusCode::FORBIDDEN);
    assert_eq!(lock_body1["code"], "ITEM_NOT_OWNED");

    let (st_lock2, _) = send_json(
        &app,
        Method::POST,
        "/api/v4/shop/equip",
        Some(&user_token),
        Some(json!({ "slot": "avatar_frame", "item_id": "frame_dragon_spine" })),
    )
    .await;
    assert_eq!(st_lock2, StatusCode::FORBIDDEN);

    // Default free starter item CAN be equipped
    let (st_free, _) = send_json(
        &app,
        Method::POST,
        "/api/v4/shop/equip",
        Some(&user_token),
        Some(json!({ "slot": "theme", "item_id": "theme_default" })),
    )
    .await;
    assert_eq!(st_free, StatusCode::OK);

    // 2. Negative balance protection: starting ELC is 500, theme costs 600 -> rejected!
    let (st_poor, poor_body) = send_json(
        &app,
        Method::POST,
        "/api/v4/shop/buy",
        Some(&user_token),
        Some(json!({
            "item_id": "theme_quantum_obsidian",
            "idempotency_key": "buy-too-poor"
        })),
    )
    .await;
    assert_eq!(st_poor, StatusCode::BAD_REQUEST);
    assert_eq!(poor_body["code"], "INSUFFICIENT_ELC");

    // Admin grants user ELC + Dust so they can purchase theme + 10 booster packs + craft a Legendary
    let (st_cur, _) = send_json(
        &app,
        Method::POST,
        &format!("/api/v4/admin/users/{user_id}/currency"),
        Some(&admin_token),
        Some(json!({ "mode": "add", "elc": 3000, "atm": 500, "atom_dust": 2000 })),
    )
    .await;
    assert_eq!(st_cur, StatusCode::OK);

    // 3. Buy theme with explicit idempotency key
    let (st_buy, buy_body) = send_json(
        &app,
        Method::POST,
        "/api/v4/shop/buy",
        Some(&user_token),
        Some(json!({
            "item_id": "theme_quantum_obsidian",
            "idempotency_key": "idem-buy-theme-001"
        })),
    )
    .await;
    assert_eq!(st_buy, StatusCode::OK);
    let elc_after_buy = buy_body["user"]["elc"].as_i64().unwrap();
    assert_eq!(elc_after_buy, 3500 - 600);

    // Now equipping owned theme SUCCEEDS!
    let (st_eq, eq_body) = send_json(
        &app,
        Method::POST,
        "/api/v4/shop/equip",
        Some(&user_token),
        Some(json!({ "slot": "theme", "item_id": "theme_quantum_obsidian" })),
    )
    .await;
    assert_eq!(st_eq, StatusCode::OK);
    assert_eq!(eq_body["equipped"]["theme"], "theme_quantum_obsidian");

    // 4. 10-PACK LEGENDARY PITY GUARANTEE
    let (st_pack, pack_body) = send_json(
        &app,
        Method::POST,
        "/api/v4/shop/open-pack",
        Some(&user_token),
        Some(json!({
            "pack_id": "pack_periodic_standard",
            "count": 10,
            "idempotency_key": "idem-open-10-packs"
        })),
    )
    .await;
    assert_eq!(st_pack, StatusCode::OK, "open-pack failed: {pack_body}");
    let packs = pack_body["packs"].as_array().unwrap();
    assert_eq!(packs.len(), 10);
    let has_legendary_or_mythic = packs.iter().any(|p| {
        p["rarities"].as_array().unwrap().iter().any(|r| {
            let s = r.as_str().unwrap_or("");
            s == "Legendary" || s == "MythicIsotope"
        })
    });
    assert!(
        has_legendary_or_mythic,
        "10-pack pity MUST guarantee at least 1 Legendary or MythicIsotope card"
    );

    // Replay same open-pack idempotency key -> balance NOT deducted twice!
    let elc_after_packs = pack_body["user"]["elc"].as_i64().unwrap();
    let (st_replay, replay_body) = send_json(
        &app,
        Method::POST,
        "/api/v4/shop/open-pack",
        Some(&user_token),
        Some(json!({
            "pack_id": "pack_periodic_standard",
            "count": 10,
            "idempotency_key": "idem-open-10-packs"
        })),
    )
    .await;
    assert_eq!(st_replay, StatusCode::OK);
    assert_eq!(replay_body["idempotent_replay"], true);
    assert_eq!(replay_body["user"]["elc"].as_i64().unwrap(), elc_after_packs);

    // 5. Craft & Disenchant cards with Atom Dust
    let (st_craft, craft_body) = send_json(
        &app,
        Method::POST,
        "/api/v4/cards/craft",
        Some(&user_token),
        Some(json!({ "card_id": "elem_079_au" })),
    )
    .await;
    assert_eq!(st_craft, StatusCode::OK, "craft failed: {craft_body}");
    assert!(craft_body["dust_spent"].as_i64().unwrap() > 0);

    let (st_dis, dis_body) = send_json(
        &app,
        Method::POST,
        "/api/v4/cards/disenchant",
        Some(&user_token),
        Some(json!({ "card_id": "elem_079_au", "quantity": 1 })),
    )
    .await;
    assert_eq!(st_dis, StatusCode::OK, "disenchant failed: {dis_body}");
    assert!(dis_body["dust_gained"].as_i64().unwrap() > 0);

    // 6. Save & Get Decks + Leaderboard
    let starter_cards = preset_decks()[0].card_ids.clone();
    let (st_deck, deck_body) = send_json(
        &app,
        Method::POST,
        "/api/v4/decks/save",
        Some(&user_token),
        Some(json!({
            "name": "My Alkali Deck",
            "card_ids": starter_cards
        })),
    )
    .await;
    assert_eq!(st_deck, StatusCode::OK, "save deck failed: {deck_body}");

    let (st_decks, decks_body) =
        send_json(&app, Method::GET, "/api/v4/decks", Some(&user_token), None).await;
    assert_eq!(st_decks, StatusCode::OK);
    assert!(decks_body["decks"].as_array().unwrap().len() >= 2);

    let (st_lb, lb_body) =
        send_json(&app, Method::GET, "/api/v4/leaderboard?page=1&limit=10", None, None).await;
    assert_eq!(st_lb, StatusCode::OK);
    assert!(lb_body["total"].as_u64().unwrap() >= 1);

    let _ = std::fs::remove_dir_all(dist);
}

// ============================================================================
// 4. 20 CONCURRENT GIFTCODE RACE-CONDITION TESTS (STRICTLY 1 SUCCEEDS)
// ============================================================================

#[tokio::test]
async fn test_20_concurrent_giftcode_race_conditions() {
    let (app, _state, dist) =
        setup_test_app(Some("admin@elementa.lab"), Some("AdminPass!999")).await;
    let (_, admin_login) = login_user(&app, "admin@elementa.lab", "AdminPass!999").await;
    let admin_token = admin_login["token"].as_str().unwrap().to_string();

    // Case A: Same user fires 20 concurrent redemptions for a giftcode
    let (alice_token, _) =
        register_user(&app, "alice_race@elementa.lab", "RacePass123", "Alice").await;

    let (st_gc1, _) = send_json(
        &app,
        Method::POST,
        "/api/v4/admin/giftcodes",
        Some(&admin_token),
        Some(json!({
            "code": "RACE-ALICE-1",
            "title": "Race Test Single User",
            "max_uses": 5,
            "rewards": { "elc": 777, "atm": 55, "atom_dust": 88 }
        })),
    )
    .await;
    assert_eq!(st_gc1, StatusCode::CREATED);

    let futs_a = (0..20).map(|_| {
        let app_c = app.clone();
        let tok = alice_token.clone();
        async move {
            send_json(
                &app_c,
                Method::POST,
                "/api/v4/giftcodes/redeem",
                Some(&tok),
                Some(json!({ "code": "RACE-ALICE-1" })),
            )
            .await
        }
    });
    let results_a = join_all(futs_a).await;
    let ok_a = results_a.iter().filter(|(s, _)| *s == StatusCode::OK).count();
    let conflict_a = results_a
        .iter()
        .filter(|(s, _)| *s == StatusCode::CONFLICT)
        .count();
    assert_eq!(ok_a, 1, "STRICTLY 1 of 20 concurrent same-user redemptions must succeed");
    assert_eq!(conflict_a, 19, "Remaining 19 must fail with 409 Conflict");

    let (_, me_a) = send_json(&app, Method::GET, "/api/v4/auth/me", Some(&alice_token), None).await;
    assert_eq!(me_a["user"]["elc"], 500 + 777);
    assert_eq!(me_a["user"]["atm"], 100 + 55);
    assert_eq!(me_a["user"]["atom_dust"], 120 + 88);

    // Case B: 20 DIFFERENT users race for a max_uses=1 giftcode!
    let (st_gc2, _) = send_json(
        &app,
        Method::POST,
        "/api/v4/admin/giftcodes",
        Some(&admin_token),
        Some(json!({
            "code": "RACE-20-USERS-ONE-WINNER",
            "title": "First Come First Served",
            "max_uses": 1,
            "rewards": { "elc": 1000, "atm": 100, "atom_dust": 0 }
        })),
    )
    .await;
    assert_eq!(st_gc2, StatusCode::CREATED);

    let mut tokens = Vec::with_capacity(20);
    for i in 0..20 {
        let (tok, _) = register_user(
            &app,
            &format!("racer{i}@elementa.lab"),
            "RacePass123",
            &format!("Racer {i}"),
        )
        .await;
        tokens.push(tok);
    }

    let futs_b = tokens.into_iter().map(|tok| {
        let app_c = app.clone();
        async move {
            send_json(
                &app_c,
                Method::POST,
                "/api/v4/giftcodes/redeem",
                Some(&tok),
                Some(json!({ "code": "RACE-20-USERS-ONE-WINNER" })),
            )
            .await
        }
    });
    let results_b = join_all(futs_b).await;
    let ok_b = results_b.iter().filter(|(s, _)| *s == StatusCode::OK).count();
    let conflict_b = results_b
        .iter()
        .filter(|(s, _)| *s == StatusCode::CONFLICT)
        .count();
    assert_eq!(ok_b, 1, "STRICTLY 1 of 20 distinct users must claim max_uses=1 code");
    assert_eq!(conflict_b, 19);

    let _ = std::fs::remove_dir_all(dist);
}

// ============================================================================
// 5. 20 CONCURRENT INBOX CLAIM RACE + GLOBAL BROADCAST MAIL + WS BADGE PUSH
// ============================================================================

#[tokio::test]
async fn test_20_concurrent_inbox_claim_and_global_broadcast() {
    let (app, _state, dist) =
        setup_test_app(Some("admin@elementa.lab"), Some("AdminPass!999")).await;
    let (_, admin_login) = login_user(&app, "admin@elementa.lab", "AdminPass!999").await;
    let admin_token = admin_login["token"].as_str().unwrap().to_string();

    let (alice_token, alice_id) =
        register_user(&app, "alice_mail@elementa.lab", "MailPass123", "Alice").await;
    let (bob_token, _) =
        register_user(&app, "bob_mail@elementa.lab", "MailPass123", "Bob").await;

    // Spin up live TCP server so Alice listens on /ws for real-time inbox badge push
    let addr = spawn_live_server(app.clone()).await;
    let (mut ws_alice, _) = tokio_tungstenite::connect_async(format!(
        "ws://{addr}/ws?token={alice_token}"
    ))
    .await
    .expect("Alice connects to WS");
    let auth_frame = ws_wait_for_type(&mut ws_alice, "auth_ok").await;
    assert_eq!(auth_frame["user_id"], alice_id);

    // Admin sends 1 Global Broadcast Mail
    let (st_send, send_body) = send_json(
        &app,
        Method::POST,
        "/api/v4/admin/mail/send",
        Some(&admin_token),
        Some(json!({
            "is_global": true,
            "title": "Server Launch Compensation",
            "body": "Thank you for testing ELEMENTA v4.0!",
            "rewards": { "elc": 400, "atm": 30, "atom_dust": 60 }
        })),
    )
    .await;
    assert_eq!(st_send, StatusCode::CREATED);
    let global_mail_id = send_body["mail_id"].as_str().unwrap().to_string();

    // Verify Alice received real-time WebSocket inbox_badge notification!
    let badge = ws_wait_for_type(&mut ws_alice, "inbox_badge").await;
    assert_eq!(badge["is_global"], true);
    assert_eq!(badge["mail_id"], global_mail_id);

    // Both Alice and Bob see the global mail in GET /api/v4/inbox
    let (st_in_a, in_a) = send_json(&app, Method::GET, "/api/v4/inbox", Some(&alice_token), None).await;
    assert_eq!(st_in_a, StatusCode::OK);
    assert_eq!(in_a["unclaimed_count"], 1);
    assert_eq!(in_a["items"][0]["is_global"], true);

    let (st_in_b, in_b) = send_json(&app, Method::GET, "/api/v4/inbox", Some(&bob_token), None).await;
    assert_eq!(st_in_b, StatusCode::OK);
    assert_eq!(in_b["unclaimed_count"], 1);

    // Alice fires 20 CONCURRENT claim requests for the same global broadcast mail!
    let futs = (0..20).map(|i| {
        let app_c = app.clone();
        let tok = alice_token.clone();
        let mid = global_mail_id.clone();
        async move {
            send_json(
                &app_c,
                Method::POST,
                &format!("/api/v4/inbox/{mid}/claim"),
                Some(&tok),
                Some(json!({ "idempotency_key": format!("race-claim-alice-{i}") })),
            )
            .await
        }
    });
    let results = join_all(futs).await;
    let ok_count = results.iter().filter(|(s, _)| *s == StatusCode::OK).count();
    let conflict_count = results
        .iter()
        .filter(|(s, _)| *s == StatusCode::CONFLICT)
        .count();
    assert_eq!(ok_count, 1, "STRICTLY 1 of 20 concurrent inbox claims must succeed");
    assert_eq!(conflict_count, 19);

    // Verify Alice's balance was credited strictly ONCE (no doubling!)
    let (_, me_a) = send_json(&app, Method::GET, "/api/v4/auth/me", Some(&alice_token), None).await;
    assert_eq!(me_a["user"]["elc"], 500 + 400);
    assert_eq!(me_a["user"]["atm"], 100 + 30);
    assert_eq!(me_a["user"]["atom_dust"], 120 + 60);

    // Bob can independently claim the same global mail ONCE via user_mail_claims(bob, mail_id)
    let (st_bob1, _) = send_json(
        &app,
        Method::POST,
        &format!("/api/v4/inbox/{global_mail_id}/claim"),
        Some(&bob_token),
        None,
    )
    .await;
    assert_eq!(st_bob1, StatusCode::OK);
    let (st_bob2, _) = send_json(
        &app,
        Method::POST,
        &format!("/api/v4/inbox/{global_mail_id}/claim"),
        Some(&bob_token),
        None,
    )
    .await;
    assert_eq!(st_bob2, StatusCode::CONFLICT);

    // Admin sends personal mail to Alice -> test claim-all
    let (st_pm, _) = send_json(
        &app,
        Method::POST,
        "/api/v4/admin/mail/send",
        Some(&admin_token),
        Some(json!({
            "is_global": false,
            "user_ids": [alice_id],
            "title": "Personal VIP Bonus",
            "body": "Enjoy!",
            "rewards": { "elc": 250, "atm": 10, "atom_dust": 0 }
        })),
    )
    .await;
    assert_eq!(st_pm, StatusCode::CREATED);

    let (st_all, all_body) = send_json(
        &app,
        Method::POST,
        "/api/v4/inbox/claim-all",
        Some(&alice_token),
        None,
    )
    .await;
    assert_eq!(st_all, StatusCode::OK);
    assert_eq!(all_body["claimed_count"], 1);
    assert_eq!(all_body["user"]["elc"], 500 + 400 + 250);

    let _ = ws_alice.close(None).await;
    let _ = std::fs::remove_dir_all(dist);
}

// ============================================================================
// 6. ADMIN CRUD, BATCH CSV GIFTCODES, HOT CONFIG + MOKA INVALIDATION, AUDIT LOGS
// ============================================================================

#[tokio::test]
async fn test_admin_crud_batch_csv_giftcodes_config_and_audit_logs() {
    let (app, _state, dist) =
        setup_test_app(Some("super@elementa.lab"), Some("SuperPass!2026")).await;
    let (_, admin_login) = login_user(&app, "super@elementa.lab", "SuperPass!2026").await;
    let admin_token = admin_login["token"].as_str().unwrap().to_string();

    // 1. Admin creates user
    let (st_cr, cr_body) = send_json(
        &app,
        Method::POST,
        "/api/v4/admin/users",
        Some(&admin_token),
        Some(json!({
            "email": "managed@elementa.lab",
            "password": "InitPassword1",
            "display_name": "Managed Chemist",
            "role": "moderator",
            "elc": 1000
        })),
    )
    .await;
    assert_eq!(st_cr, StatusCode::CREATED);
    let uid = cr_body["user"]["id"].as_str().unwrap().to_string();

    // 2. Search/filter users
    let (st_ls, ls_body) = send_json(
        &app,
        Method::GET,
        "/api/v4/admin/users?search=managed&role=moderator",
        Some(&admin_token),
        None,
    )
    .await;
    assert_eq!(st_ls, StatusCode::OK);
    assert_eq!(ls_body["total"], 1);

    // 3. Patch user: ban + reset password -> login rejected with 403
    let (st_ban, _) = send_json(
        &app,
        Method::PATCH,
        &format!("/api/v4/admin/users/{uid}"),
        Some(&admin_token),
        Some(json!({
            "banned": true,
            "ban_reason": "Testing ban enforcement",
            "reset_password": "NewResetPassword2"
        })),
    )
    .await;
    assert_eq!(st_ban, StatusCode::OK);

    let (st_banned_login, _) = login_user(&app, "managed@elementa.lab", "NewResetPassword2").await;
    assert_eq!(st_banned_login, StatusCode::FORBIDDEN);

    // Unban -> login succeeds with new password!
    let (st_unban, _) = send_json(
        &app,
        Method::PATCH,
        &format!("/api/v4/admin/users/{uid}"),
        Some(&admin_token),
        Some(json!({ "banned": false })),
    )
    .await;
    assert_eq!(st_unban, StatusCode::OK);

    let (st_ok_login, _) = login_user(&app, "managed@elementa.lab", "NewResetPassword2").await;
    assert_eq!(st_ok_login, StatusCode::OK);

    // 4. Grant & Revoke cosmetic
    let (st_grant, grant_body) = send_json(
        &app,
        Method::POST,
        &format!("/api/v4/admin/users/{uid}/grant"),
        Some(&admin_token),
        Some(json!({
            "action": "grant",
            "target_type": "theme",
            "target_id": "theme_alchemist_gold"
        })),
    )
    .await;
    assert_eq!(st_grant, StatusCode::OK);
    assert!(grant_body["user"]["owned_items"]
        .as_array()
        .unwrap()
        .iter()
        .any(|v| v == "theme_alchemist_gold"));

    let (st_rev, rev_body) = send_json(
        &app,
        Method::POST,
        &format!("/api/v4/admin/users/{uid}/grant"),
        Some(&admin_token),
        Some(json!({
            "action": "revoke",
            "target_type": "theme",
            "target_id": "theme_alchemist_gold"
        })),
    )
    .await;
    assert_eq!(st_rev, StatusCode::OK);
    assert!(!rev_body["user"]["owned_items"]
        .as_array()
        .unwrap()
        .iter()
        .any(|v| v == "theme_alchemist_gold"));

    // 5. Batch 15 Giftcodes + CSV export
    let (st_batch, batch_body) = send_json(
        &app,
        Method::POST,
        "/api/v4/admin/giftcodes",
        Some(&admin_token),
        Some(json!({
            "batch_count": 15,
            "prefix": "CHEM26",
            "title": "Batch Event",
            "max_uses": 1,
            "rewards": { "elc": 200, "atm": 10, "atom_dust": 20 }
        })),
    )
    .await;
    assert_eq!(st_batch, StatusCode::CREATED);
    assert_eq!(batch_body["count"], 15);
    let csv_str = batch_body["csv"].as_str().unwrap();
    assert!(csv_str.starts_with("code,title,max_uses,elc,atm,atom_dust,expires_at\n"));
    assert_eq!(csv_str.lines().count(), 16); // header + 15 codes

    // Direct CSV response format
    let csv_req = Request::builder()
        .method(Method::POST)
        .uri("/api/v4/admin/giftcodes?format=csv")
        .header(header::AUTHORIZATION, format!("Bearer {admin_token}"))
        .header(header::CONTENT_TYPE, "application/json")
        .body(Body::from(
            json!({
                "batch_count": 10,
                "prefix": "CSV",
                "rewards": { "elc": 100 }
            })
            .to_string(),
        ))
        .unwrap();
    let csv_resp = app.clone().oneshot(csv_req).await.unwrap();
    assert_eq!(csv_resp.status(), StatusCode::CREATED);
    assert!(csv_resp
        .headers()
        .get(header::CONTENT_TYPE)
        .unwrap()
        .to_str()
        .unwrap()
        .starts_with("text/csv"));

    // Disable first code via PATCH
    let first_code = batch_body["giftcodes"][0]["code"].as_str().unwrap();
    let (st_patch_gc, patch_gc_body) = send_json(
        &app,
        Method::PATCH,
        &format!("/api/v4/admin/giftcodes/{first_code}"),
        Some(&admin_token),
        Some(json!({ "active": false })),
    )
    .await;
    assert_eq!(st_patch_gc, StatusCode::OK);
    assert_eq!(patch_gc_body["giftcode"]["active"], false);

    // 6. Hot config update invalidates Moka shop cache immediately!
    let (_, shop_before) = send_json(&app, Method::GET, "/api/v4/catalog/shop", None, None).await;
    assert_eq!(shop_before["x2_reward_event"], false);

    let (st_cfg, _) = send_json(
        &app,
        Method::PATCH,
        "/api/v4/admin/config",
        Some(&admin_token),
        Some(json!({
            "x2_reward_event": true,
            "x2_event_label": "Weekend Double Atoms",
            "shop_price_overrides": { "theme_quantum_obsidian": 300 }
        })),
    )
    .await;
    assert_eq!(st_cfg, StatusCode::OK);

    let (_, shop_after) = send_json(&app, Method::GET, "/api/v4/catalog/shop", None, None).await;
    assert_eq!(shop_after["x2_reward_event"], true);
    let discounted_theme = shop_after["items"]
        .as_array()
        .unwrap()
        .iter()
        .find(|i| i["id"] == "theme_quantum_obsidian")
        .unwrap();
    assert_eq!(discounted_theme["price"], 300);

    // 7. Audit logs captured all admin mutations
    let (st_logs, logs_body) = send_json(
        &app,
        Method::GET,
        "/api/v4/admin/audit-logs?page=1&limit=50",
        Some(&admin_token),
        None,
    )
    .await;
    assert_eq!(st_logs, StatusCode::OK);
    assert!(
        logs_body["total"].as_u64().unwrap() >= 7,
        "Expected >= 7 audit log entries, got {}",
        logs_body["total"]
    );

    let _ = std::fs::remove_dir_all(dist);
}

// ============================================================================
// 7. 10 INCOME SOURCES PROGRESSION ENDPOINTS
// ============================================================================

#[tokio::test]
async fn test_progression_income_sources_flow() {
    let (app, _state, dist) =
        setup_test_app(Some("admin@elementa.lab"), Some("AdminPass!999")).await;
    let (_, admin_login) = login_user(&app, "admin@elementa.lab", "AdminPass!999").await;
    let admin_token = admin_login["token"].as_str().unwrap().to_string();

    let (user_token, user_id) =
        register_user(&app, "prog@elementa.lab", "ProgPass123", "Chemist Prog").await;

    // Daily Check-in (once per day)
    let (st_ci1, ci1) = send_json(
        &app,
        Method::POST,
        "/api/v4/progression/checkin",
        Some(&user_token),
        None,
    )
    .await;
    assert_eq!(st_ci1, StatusCode::OK);
    assert_eq!(ci1["streak"], 1);
    let (st_ci2, _) = send_json(
        &app,
        Method::POST,
        "/api/v4/progression/checkin",
        Some(&user_token),
        None,
    )
    .await;
    assert_eq!(st_ci2, StatusCode::CONFLICT);

    // Daily Lucky Spin (once per day)
    let (st_sp1, _) = send_json(
        &app,
        Method::POST,
        "/api/v4/progression/spin",
        Some(&user_token),
        None,
    )
    .await;
    assert_eq!(st_sp1, StatusCode::OK);
    let (st_sp2, _) = send_json(
        &app,
        Method::POST,
        "/api/v4/progression/spin",
        Some(&user_token),
        None,
    )
    .await;
    assert_eq!(st_sp2, StatusCode::CONFLICT);

    // Flash Lab 30s quiz: start (no correct_index leaked!) -> submit (graded server-side)
    let (st_fl_start, fl_start) = send_json(
        &app,
        Method::GET,
        "/api/v4/progression/flash-lab/start",
        Some(&user_token),
        None,
    )
    .await;
    assert_eq!(st_fl_start, StatusCode::OK);
    let session_id = fl_start["session_id"].as_str().unwrap().to_string();
    let qs = fl_start["questions"].as_array().unwrap();
    assert_eq!(qs.len(), 8);
    assert!(qs[0].get("correct_index").is_none(), "correct_index must NOT be leaked to client");

    let bank = flash_lab_quiz_bank();
    let answers: Vec<Value> = qs
        .iter()
        .map(|q| {
            let qid = q["id"].as_str().unwrap();
            let correct_idx = bank.iter().find(|b| b.id == qid).unwrap().correct_index;
            json!({ "question_id": qid, "choice_index": correct_idx })
        })
        .collect();
    let (st_fl_sub, fl_sub) = send_json(
        &app,
        Method::POST,
        "/api/v4/progression/flash-lab/submit",
        Some(&user_token),
        Some(json!({ "session_id": session_id, "answers": answers })),
    )
    .await;
    assert_eq!(st_fl_sub, StatusCode::OK);
    assert_eq!(fl_sub["correct_count"], 8);
    assert_eq!(fl_sub["rewards"]["elc"], 200);

    // Match rewards advance daily quests (reactions + tcg wins + valence boosts)
    for i in 0..2 {
        let (st_mr, _) = send_json(
            &app,
            Method::POST,
            "/api/v4/progression/match-reward",
            Some(&user_token),
            Some(json!({
                "mode": "tcg",
                "won": true,
                "reactions_triggered": 5,
                "valence_boosts": 3,
                "idempotency_key": format!("match-idem-{i}")
            })),
        )
        .await;
        assert_eq!(st_mr, StatusCode::OK);
    }

    // Quests list & claim-all (including milestone chests >= 25%!)
    let (st_q, q_body) = send_json(
        &app,
        Method::GET,
        "/api/v4/progression/quests",
        Some(&user_token),
        None,
    )
    .await;
    assert_eq!(st_q, StatusCode::OK);
    assert!(q_body["completion_pct"].as_u64().unwrap() >= 25);

    let (st_qa, qa_body) = send_json(
        &app,
        Method::POST,
        "/api/v4/progression/quests/claim-all",
        Some(&user_token),
        None,
    )
    .await;
    assert_eq!(st_qa, StatusCode::OK);
    assert!(!qa_body["claimed_quests"].as_array().unwrap().is_empty());
    assert!(!qa_body["claimed_milestones"].as_array().unwrap().is_empty());

    // Periodic Dex group claim (unlock all Noble Gases via admin grant then claim!)
    for elem in elements_by_family(ElementFamily::NobleGas) {
        let (st_g, _) = send_json(
            &app,
            Method::POST,
            &format!("/api/v4/admin/users/{user_id}/grant"),
            Some(&admin_token),
            Some(json!({
                "action": "grant",
                "target_type": "element",
                "target_id": elem.atomic_number.to_string()
            })),
        )
        .await;
        assert_eq!(st_g, StatusCode::OK);
    }
    let (st_dex, dex_body) = send_json(
        &app,
        Method::POST,
        "/api/v4/progression/dex/claim",
        Some(&user_token),
        Some(json!({ "family": "NobleGas" })),
    )
    .await;
    assert_eq!(st_dex, StatusCode::OK);
    assert!(dex_body["rewards"]["atm"].as_i64().unwrap() >= 50);

    // Roguelike Lab Tower: start + take valid action (EndTurn -> AI boss responds)
    let (st_tw, tw_body) = send_json(
        &app,
        Method::POST,
        "/api/v4/progression/tower/start",
        Some(&user_token),
        Some(json!({ "seed": 4242 })),
    )
    .await;
    assert_eq!(st_tw, StatusCode::OK);
    assert_eq!(tw_body["run"]["current_floor"], 1);

    let (st_ta, ta_body) = send_json(
        &app,
        Method::POST,
        "/api/v4/progression/tower/action",
        Some(&user_token),
        Some(json!({ "action": TcgAction::EndTurn })),
    )
    .await;
    assert_eq!(st_ta, StatusCode::OK, "tower action failed: {ta_body}");
    assert!(ta_body["match_state"]["turn"].as_u64().unwrap() >= 2);

    let _ = std::fs::remove_dir_all(dist);
}

// ============================================================================
// 8. AI FORGE REMOVED & AUDIO PROXY SSRF BLOCKING
// ============================================================================

#[tokio::test]
async fn test_ai_forge_removed_and_audio_proxy_ssrf_blocks() {
    let (app, _state, dist) = setup_test_app(None, None).await;
    let (user_token, _) =
        register_user(&app, "audio_sec@elementa.lab", "AudioPass123", "Tester").await;

    // 1. AI Hero Forge route is completely purged (must NOT return 200 or HERO_FORGE_UNAVAILABLE)
    let (st_hf, hf_body) = send_json(
        &app,
        Method::POST,
        "/api/v4/ai/hero-forge",
        Some(&user_token),
        Some(json!({
            "prompt": "Create a Titanium Tank champion",
            "preferred_element": "Ti",
            "preferred_role": "Tank"
        })),
    )
    .await;
    assert_ne!(st_hf, StatusCode::OK);
    assert_ne!(hf_body["code"], "HERO_FORGE_UNAVAILABLE");

    // 2. SSRF Audio Proxy blocks ALL dangerous targets
    let ssrf_targets = [
        "https://127.0.0.1/secret.mp3",
        "https://169.254.169.254/latest/meta-data/iam/security-credentials/",
        "https://localhost/internal.mp3",
        "file:///etc/passwd",
        "http://example.com/non-https.mp3",
        "https://10.0.0.5/private.mp3",
        "https://172.16.0.10/private.mp3",
        "https://192.168.1.1/private.mp3",
        "https://[::1]/ipv6-loopback.mp3",
        "https://[fc00::1]/ipv6-ula.mp3",
        "https://[::ffff:127.0.0.1]/ipv4-mapped.mp3",
        "https://metadata.google.internal/computeMetadata/v1/",
    ];

    for bad_url in ssrf_targets {
        let encoded = bad_url
            .replace(':', "%3A")
            .replace('/', "%2F")
            .replace('[', "%5B")
            .replace(']', "%5D");
        let (st, body) = send_json(
            &app,
            Method::GET,
            &format!("/api/v4/audio/proxy?url={encoded}"),
            None,
            None,
        )
        .await;
        assert_eq!(
            st,
            StatusCode::FORBIDDEN,
            "SSRF target '{bad_url}' MUST be blocked with 403 Forbidden, got {st}: {body}"
        );
    }

    let _ = std::fs::remove_dir_all(dist);
}

// ============================================================================
// 9. REAL WEBSOCKET /ws TCG PVP: H2O+Na CHAIN, INVALID_MOVE ANTI-CHEAT,
//    DISCONNECT + RECONNECT STATE RESTORE, AND MUTED CHAT ENFORCEMENT
// ============================================================================

#[tokio::test]
async fn test_ws_tcg_pvp_h2o_na_reaction_anticheat_reconnect_and_mute() {
    let (app, _state, dist) =
        setup_test_app(Some("admin@elementa.lab"), Some("AdminPass!999")).await;
    let (_, admin_login) = login_user(&app, "admin@elementa.lab", "AdminPass!999").await;
    let admin_token = admin_login["token"].as_str().unwrap().to_string();

    let (p0_token, p0_id) =
        register_user(&app, "p0_duel@elementa.lab", "DuelPass123", "Alchemist P0").await;
    let (p1_token, p1_id) =
        register_user(&app, "p1_duel@elementa.lab", "DuelPass123", "Alchemist P1").await;

    let addr = spawn_live_server(app.clone()).await;

    // P0 authenticates via query param ?token=
    let (mut ws0, _) = tokio_tungstenite::connect_async(format!("ws://{addr}/ws?token={p0_token}"))
        .await
        .expect("P0 WS connect");
    let a0 = ws_wait_for_type(&mut ws0, "auth_ok").await;
    assert_eq!(a0["user_id"], p0_id);

    // P1 authenticates via first-frame {"type":"auth","token":...}
    let (mut ws1, _) = tokio_tungstenite::connect_async(format!("ws://{addr}/ws"))
        .await
        .expect("P1 WS connect");
    ws1.send(WsMessage::Text(
        json!({ "type": "auth", "token": p1_token }).to_string(),
    ))
    .await
    .unwrap();
    let a1 = ws_wait_for_type(&mut ws1, "auth_ok").await;
    assert_eq!(a1["user_id"], p1_id);

    // Build custom decks guaranteeing:
    // - P0 opening hand has `spell_h2o` (cost 1)
    // - P1 opening hand has `elem_011_na` (Na, cost 2)
    let p0_deck: Vec<String> = vec!["spell_h2o".to_string(); 10];
    let p1_deck: Vec<String> = vec!["elem_011_na".to_string(); 10];

    // P0 creates custom TCG room
    ws0.send(WsMessage::Text(
        json!({
            "type": "create_room",
            "game_mode": "tcg",
            "custom_mode": true,
            "seed": 1337,
            "deck_card_ids": p0_deck
        })
        .to_string(),
    ))
    .await
    .unwrap();
    let created = ws_wait_for_type(&mut ws0, "room_created").await;
    let room_code = created["room_code"].as_str().unwrap().to_string();

    // P1 joins room
    ws1.send(WsMessage::Text(
        json!({
            "type": "join_room",
            "room_code": room_code,
            "deck_card_ids": p1_deck
        })
        .to_string(),
    ))
    .await
    .unwrap();
    let _ = ws_wait_for_type(&mut ws0, "room_joined").await;
    let _ = ws_wait_for_type(&mut ws1, "room_joined").await;

    // P0 starts room -> authoritative TCG match starts!
    ws0.send(WsMessage::Text(
        json!({ "type": "start_room", "room_code": room_code }).to_string(),
    ))
    .await
    .unwrap();
    let start0 = ws_wait_for_type(&mut ws0, "match_started").await;
    let start1 = ws_wait_for_type(&mut ws1, "match_started").await;
    let match_id = start0["match_id"].as_str().unwrap().to_string();
    assert_eq!(start0["your_seat"], 0);
    assert_eq!(start1["your_seat"], 1);

    // 1. ANTI-CHEAT: P1 tries to move out-of-turn -> rejected with INVALID_MOVE
    ws1.send(WsMessage::Text(
        json!({
            "type": "tcg_action",
            "match_id": match_id,
            "action": TcgAction::EndTurn
        })
        .to_string(),
    ))
    .await
    .unwrap();
    let cheat_err1 = ws_wait_for_type(&mut ws1, "error").await;
    assert_eq!(cheat_err1["code"], "INVALID_MOVE");

    // ANTI-CHEAT: P0 tries to summon a forged card NOT in hand -> rejected with INVALID_MOVE
    ws0.send(WsMessage::Text(
        json!({
            "type": "tcg_action",
            "match_id": match_id,
            "action": TcgAction::PlayUnit {
                card_id: "elem_092_u".to_string(),
                slot: 0
            }
        })
        .to_string(),
    ))
    .await
    .unwrap();
    let cheat_err0 = ws_wait_for_type(&mut ws0, "error").await;
    assert_eq!(cheat_err0["code"], "INVALID_MOVE");

    // 2. ADVANCE TURNS SO P1 HAS >= 4 ELECTRONS TO SUMMON `Na` (`elem_011_na`, Legendary cost 4)
    //    AND P0 CASTS `H2O` (`spell_h2o`, cost 1) ON IT!
    // Advance turns until P1 has >= 4 electrons on P1's turn
    loop {
        // P0 ends turn -> P1 turn
        ws0.send(WsMessage::Text(
            json!({ "type": "tcg_action", "match_id": match_id, "action": TcgAction::EndTurn })
                .to_string(),
        ))
        .await
        .unwrap();
        let _ = ws_wait_for_type(&mut ws0, "tcg_state_update").await;
        let p1_turn = ws_wait_for_type(&mut ws1, "tcg_state_update").await;
        assert_eq!(p1_turn["state"]["active_player"], 1);
        if p1_turn["state"]["players"][1]["electrons"].as_u64().unwrap() >= 4 {
            break;
        }
        // P1 ends turn -> back to P0
        ws1.send(WsMessage::Text(
            json!({ "type": "tcg_action", "match_id": match_id, "action": TcgAction::EndTurn })
                .to_string(),
        ))
        .await
        .unwrap();
        let _ = ws_wait_for_type(&mut ws0, "tcg_state_update").await;
        let _ = ws_wait_for_type(&mut ws1, "tcg_state_update").await;
    }

    // P1 summons Na (`elem_011_na`) into slot 0, then EndTurn -> P0 turn
    ws1.send(WsMessage::Text(
        json!({
            "type": "tcg_action",
            "match_id": match_id,
            "action": TcgAction::PlayUnit {
                card_id: "elem_011_na".to_string(),
                slot: 0
            }
        })
        .to_string(),
    ))
    .await
    .unwrap();
    let _ = ws_wait_for_type(&mut ws0, "tcg_state_update").await;
    let _ = ws_wait_for_type(&mut ws1, "tcg_state_update").await;

    ws1.send(WsMessage::Text(
        json!({ "type": "tcg_action", "match_id": match_id, "action": TcgAction::EndTurn })
            .to_string(),
    ))
    .await
    .unwrap();
    let _ = ws_wait_for_type(&mut ws0, "tcg_state_update").await;
    let _ = ws_wait_for_type(&mut ws1, "tcg_state_update").await;

    // P0 casts `spell_h2o` on enemy slot 0 (`Na`) -> TRIGGERS `2Na + 2H2O -> 2NaOH + H2` REACTION CHAIN!
    ws0.send(WsMessage::Text(
        json!({
            "type": "tcg_action",
            "match_id": match_id,
            "action": TcgAction::PlaySpell {
                card_id: "spell_h2o".to_string(),
                target_slot: Some(0),
                target_friendly: false
            }
        })
        .to_string(),
    ))
    .await
    .unwrap();
    let rx_upd0 = ws_wait_for_type(&mut ws0, "tcg_state_update").await;
    let _ = ws_wait_for_type(&mut ws1, "tcg_state_update").await;

    let reactions = rx_upd0["reactions"].as_array().unwrap();
    assert!(
        !reactions.is_empty(),
        "Casting H2O on Na MUST trigger authentic Alkali+Water reaction chain! Frame: {rx_upd0}"
    );
    let eq = reactions[0]["balanced_equation"].as_str().unwrap();
    assert!(
        eq.contains("Na") && eq.contains("H2O"),
        "Expected Na + H2O balanced equation, got '{eq}'"
    );
    let expected_state_before_dc = rx_upd0["state"].clone();

    // 3. DISCONNECT & RECONNECT GRACE PERIOD STATE RESTORE
    drop(ws0); // Simulate sudden network drop by P0!

    let dc_notice = ws_wait_for_type(&mut ws1, "opponent_disconnected").await;
    assert_eq!(dc_notice["match_id"], match_id);
    assert_eq!(dc_notice["grace_seconds"], 30);

    // P0 reconnects to /ws within grace period -> receives exact live match state!
    let (mut ws0_re, _) =
        tokio_tungstenite::connect_async(format!("ws://{addr}/ws?token={p0_token}"))
            .await
            .expect("P0 WS reconnect");
    let auth_re = ws_wait_for_type(&mut ws0_re, "auth_ok").await;
    assert_eq!(auth_re["active_match_id"], match_id);

    let reconnected = ws_wait_for_type(&mut ws0_re, "match_reconnected").await;
    assert_eq!(reconnected["match_id"], match_id);
    assert_eq!(reconnected["seat"], 0);
    assert_eq!(
        reconnected["state"], expected_state_before_dc,
        "Reconnected client MUST receive exact live match state!"
    );

    let opp_re = ws_wait_for_type(&mut ws1, "opponent_reconnected").await;
    assert_eq!(opp_re["match_id"], match_id);

    // 4. MUTED CHAT ENFORCEMENT
    let (st_mute, _) = send_json(
        &app,
        Method::PATCH,
        &format!("/api/v4/admin/users/{p1_id}"),
        Some(&admin_token),
        Some(json!({ "mute_minutes": 15 })),
    )
    .await;
    assert_eq!(st_mute, StatusCode::OK);

    ws1.send(WsMessage::Text(
        json!({ "type": "chat_send", "channel": "global", "message": "Should be blocked!" })
            .to_string(),
    ))
    .await
    .unwrap();
    let mute_err = ws_wait_for_type(&mut ws1, "error").await;
    assert_eq!(mute_err["code"], "MUTED");

    let _ = ws0_re.close(None).await;
    let _ = ws1.close(None).await;
    let _ = std::fs::remove_dir_all(dist);
}

// ============================================================================
// 10. GMT+7 DAILY (00:00 +07:00) & WEEKLY (MONDAY 00:00 +07:00) RESET BOUNDARIES
// ============================================================================

#[test]
fn test_gmt7_daily_and_weekly_reset_boundaries() {
    use chrono::TimeZone;
    use elementa_core::economy::QuestCadence;
    use elementa_server::models::{
        gmt7_day_key, gmt7_week_key, gmt7_yesterday_key, UserRecord, UserRole,
    };
    use elementa_server::routes::progression::maybe_reset_quests_at;

    // 2026-05-17 is Sunday.
    // 16:59:59 UTC == 23:59:59 GMT+7 (Sunday night before midnight GMT+7)
    let sun_2359_gmt7 = chrono::Utc
        .with_ymd_and_hms(2026, 5, 17, 16, 59, 59)
        .unwrap();
    // 17:00:00 UTC == 00:00:00 GMT+7 (Monday midnight GMT+7 -> BOTH daily and weekly reset!)
    let mon_0000_gmt7 = chrono::Utc
        .with_ymd_and_hms(2026, 5, 17, 17, 0, 0)
        .unwrap();
    // 2026-05-18 16:59:59 UTC == 2026-05-18 23:59:59 GMT+7 (Monday night)
    let mon_2359_gmt7 = chrono::Utc
        .with_ymd_and_hms(2026, 5, 18, 16, 59, 59)
        .unwrap();
    // 2026-05-18 17:00:00 UTC == 2026-05-19 00:00:00 GMT+7 (Tuesday midnight -> daily resets, weekly preserved!)
    let tue_0000_gmt7 = chrono::Utc
        .with_ymd_and_hms(2026, 5, 18, 17, 0, 0)
        .unwrap();

    // Verify GMT+7 day/yesterday/week keys across UTC vs GMT+7 boundary
    assert_eq!(gmt7_day_key(sun_2359_gmt7), "2026-05-17");
    assert_eq!(gmt7_day_key(mon_0000_gmt7), "2026-05-18");
    assert_eq!(gmt7_yesterday_key(mon_0000_gmt7), "2026-05-17");
    assert_ne!(gmt7_week_key(sun_2359_gmt7), gmt7_week_key(mon_0000_gmt7));
    assert_eq!(gmt7_week_key(mon_0000_gmt7), gmt7_week_key(tue_0000_gmt7));

    // Seed user at Monday 23:59:59 GMT+7 with completed daily & weekly progress
    let mut user = UserRecord::new_player(
        "tz@elementa.lab".to_string(),
        "TZ Tester".to_string(),
        "hash".to_string(),
        UserRole::User,
    );
    user.quest_reset_day = gmt7_day_key(mon_2359_gmt7);
    user.quest_reset_week = gmt7_week_key(mon_2359_gmt7);
    user.quest_milestones_claimed = vec![25, 50];
    for q in &mut user.quests {
        q.progress = q.target;
        q.claimed = true;
    }

    // Same GMT+7 day (16:59 UTC == 23:59 GMT+7): NO reset
    assert!(!maybe_reset_quests_at(&mut user, mon_2359_gmt7));

    // Cross Tuesday 00:00 GMT+7 (Monday 17:00 UTC): Daily quests & milestones reset, Weekly quests preserved!
    assert!(maybe_reset_quests_at(&mut user, tue_0000_gmt7));
    assert_eq!(user.quest_reset_day, "2026-05-19");
    assert!(user.quest_milestones_claimed.is_empty());
    for q in &user.quests {
        match q.cadence {
            QuestCadence::Daily => {
                assert_eq!(q.progress, 0, "Daily quest must reset at 00:00 GMT+7");
                assert!(!q.claimed);
            }
            QuestCadence::Weekly => {
                assert_eq!(
                    q.progress, q.target,
                    "Weekly quest must NOT reset on Tuesday 00:00 GMT+7"
                );
                assert!(q.claimed);
            }
        }
    }

    // Now seed Sunday 23:59:59 GMT+7 and cross Monday 00:00:00 GMT+7 -> BOTH daily and weekly reset!
    user.quest_reset_day = gmt7_day_key(sun_2359_gmt7);
    user.quest_reset_week = gmt7_week_key(sun_2359_gmt7);
    for q in &mut user.quests {
        q.progress = q.target;
        q.claimed = true;
    }
    assert!(maybe_reset_quests_at(&mut user, mon_0000_gmt7));
    assert_eq!(user.quest_reset_day, "2026-05-18");
    assert_eq!(user.quest_reset_week, gmt7_week_key(mon_0000_gmt7));
    for q in &user.quests {
        assert_eq!(
            q.progress, 0,
            "Both daily and weekly quests must reset on Monday 00:00 GMT+7"
        );
        assert!(!q.claimed);
    }
}

// ============================================================================
// 11. v4.5 UNIFIED ELEMENT VAULT, AUTO-UNLOCK HEROES, SKILL LOADOUTS (<=3 + 403)
//     & SHARED MASTERY XP FROM MATCH REWARDS
// ============================================================================

#[tokio::test]
async fn test_v45_vault_auto_unlock_loadouts_ownership_lock_and_mastery() {
    let (app, _state, dist) =
        setup_test_app(Some("admin@elementa.lab"), Some("AdminPass!999")).await;
    let (_, admin_login) = login_user(&app, "admin@elementa.lab", "AdminPass!999").await;
    let admin_token = admin_login["token"].as_str().unwrap().to_string();

    let (user_token, user_id) =
        register_user(&app, "v45_synergy@elementa.lab", "SynPass123", "Forge Master").await;

    // 1. Unified Element Vault starts with starter deck Element cards auto-unlocking matching heroes (e.g. Na -> hero_na_brawler)
    let (st_v1, v1) =
        send_json(&app, Method::GET, "/api/v4/vault", Some(&user_token), None).await;
    assert_eq!(st_v1, StatusCode::OK, "vault failed: {v1}");
    let heroes1 = v1["unlocked_heroes"].as_array().unwrap();
    assert!(
        heroes1.iter().any(|h| h == "hero_na_brawler"),
        "Starter Na card must auto-unlock hero_na_brawler: {heroes1:?}"
    );
    assert!(
        !heroes1.iter().any(|h| h == "hero_fe_warden"),
        "Fe hero should not be unlocked before acquiring elem_026_fe"
    );

    // 2. Acquiring Element cards via Craft, Giftcode, Mail, and Admin Grant auto-unlocks matching MOBA Heroes!
    // 2a. Admin grants elem_026_fe -> auto-unlocks hero_fe_warden
    let (st_ag, ag_body) = send_json(
        &app,
        Method::POST,
        &format!("/api/v4/admin/users/{user_id}/grant"),
        Some(&admin_token),
        Some(json!({
            "action": "grant",
            "target_type": "card",
            "target_id": "elem_026_fe",
            "quantity": 1
        })),
    )
    .await;
    assert_eq!(st_ag, StatusCode::OK);
    assert!(ag_body["user"]["unlocked_heroes"]
        .as_array()
        .unwrap()
        .iter()
        .any(|h| h == "hero_fe_warden"));

    // 2b. Giftcode granting elem_029_cu -> auto-unlocks hero_cu_striker
    let (st_gc, _) = send_json(
        &app,
        Method::POST,
        "/api/v4/admin/giftcodes",
        Some(&admin_token),
        Some(json!({
            "code": "UNLOCK-CU-HERO",
            "title": "Copper Hero Card",
            "max_uses": 5,
            "rewards": { "cards": ["elem_029_cu"] }
        })),
    )
    .await;
    assert_eq!(st_gc, StatusCode::CREATED);
    let (st_rd, rd_body) = send_json(
        &app,
        Method::POST,
        "/api/v4/giftcodes/redeem",
        Some(&user_token),
        Some(json!({ "code": "UNLOCK-CU-HERO" })),
    )
    .await;
    assert_eq!(st_rd, StatusCode::OK);
    assert!(rd_body["user"]["unlocked_heroes"]
        .as_array()
        .unwrap()
        .iter()
        .any(|h| h == "hero_cu_striker"));

    // 2c. Personal mail granting elem_013_al -> auto-unlocks hero_al_vanguard
    let (st_ml, ml_body) = send_json(
        &app,
        Method::POST,
        "/api/v4/admin/mail/send",
        Some(&admin_token),
        Some(json!({
            "is_global": false,
            "user_ids": [user_id],
            "title": "Aluminium Card",
            "body": "Auto unlocks Al hero",
            "rewards": { "cards": ["elem_013_al"] }
        })),
    )
    .await;
    assert_eq!(st_ml, StatusCode::CREATED);
    let pmail_id = ml_body["mails"][0]["id"].as_str().unwrap();
    let (st_clm, clm_body) = send_json(
        &app,
        Method::POST,
        &format!("/api/v4/inbox/{pmail_id}/claim"),
        Some(&user_token),
        None,
    )
    .await;
    assert_eq!(st_clm, StatusCode::OK);
    assert!(clm_body["user"]["unlocked_heroes"]
        .as_array()
        .unwrap()
        .iter()
        .any(|h| h == "hero_al_vanguard"));

    // 2d. Crafting elem_020_ca (Epic, 400 dust) -> auto-unlocks hero_ca_tank
    let _ = send_json(
        &app,
        Method::POST,
        &format!("/api/v4/admin/users/{user_id}/currency"),
        Some(&admin_token),
        Some(json!({ "mode": "add", "atom_dust": 1000, "elc": 1000 })),
    )
    .await;
    let (st_cr, cr_body) = send_json(
        &app,
        Method::POST,
        "/api/v4/cards/craft",
        Some(&user_token),
        Some(json!({ "card_id": "elem_020_ca" })),
    )
    .await;
    assert_eq!(st_cr, StatusCode::OK, "craft elem_020_ca failed: {cr_body}");
    assert!(cr_body["user"]["unlocked_heroes"]
        .as_array()
        .unwrap()
        .iter()
        .any(|h| h == "hero_ca_tank"));

    // 3. Cross-mode bidirectional synergy: owning 3 copies unlocks MOBA Skin, 2 copies unlocks Passive,
    //    and MOBA Mastery milestones award Rare TCG Cards + Signature FX!
    let _ = send_json(
        &app,
        Method::POST,
        &format!("/api/v4/admin/users/{user_id}/grant"),
        Some(&admin_token),
        Some(json!({
            "action": "grant",
            "target_type": "card",
            "target_id": "elem_011_na",
            "quantity": 3
        })),
    )
    .await;

    let (st_sync, sync_body) = send_json(
        &app,
        Method::POST,
        "/api/synergy/sync",
        Some(&user_token),
        Some(json!({
            "moba_mastery_gains": [
                { "hero_id": "hero_na_brawler", "xp": 1500 }
            ]
        })),
    )
    .await;
    assert_eq!(st_sync, StatusCode::OK, "synergy sync failed: {sync_body}");
    assert_eq!(sync_body["synced"], true);
    assert!(
        sync_body["status"]["unlocked_passives"]
            .as_array()
            .unwrap()
            .iter()
            .any(|p| p == "passive_elem_na"),
        "Expected passive_elem_na unlocked"
    );
    assert!(
        sync_body["status"]["unlocked_skins"]
            .as_array()
            .unwrap()
            .iter()
            .any(|s| s == "skin_na_molten_knight"),
        "Expected skin_na_molten_knight unlocked"
    );
    assert!(
        !sync_body["newly_granted_cards"].as_array().unwrap().is_empty(),
        "Expected Mastery Lv.5 to award Rare TCG card"
    );
    assert!(
        !sync_body["newly_granted_fx"].as_array().unwrap().is_empty(),
        "Expected Mastery Lv.3/5 to award Signature FX"
    );

    let (st_syn_get, syn_get_body) = send_json(
        &app,
        Method::GET,
        "/api/synergy/status",
        Some(&user_token),
        None,
    )
    .await;
    assert_eq!(st_syn_get, StatusCode::OK);
    assert_eq!(syn_get_body["source"], "server");

    // 5. Match rewards award Shared Mastery XP (Lv.1->Lv.2+ across Duel & MOBA) visible in /api/v4/vault
    for i in 0..2 {
        let (st_mr, mr_body) = send_json(
            &app,
            Method::POST,
            "/api/v4/progression/match-reward",
            Some(&user_token),
            Some(json!({
                "mode": if i == 0 { "duel" } else { "moba" },
                "won": true,
                "reactions_triggered": 4,
                "elements_used": ["Na", "Fe"],
                "hero_id": "hero_na_brawler",
                "idempotency_key": format!("v45-mastery-match-{i}")
            })),
        )
        .await;
        assert_eq!(st_mr, StatusCode::OK, "match reward failed: {mr_body}");
        assert!(!mr_body["mastery_updates"].as_array().unwrap().is_empty());
    }

    let (st_v2, v2) =
        send_json(&app, Method::GET, "/api/v4/vault", Some(&user_token), None).await;
    assert_eq!(st_v2, StatusCode::OK);
    let na_entry = v2["entries"]
        .as_array()
        .unwrap()
        .iter()
        .find(|e| e["symbol"] == "Na")
        .unwrap();
    assert!(
        na_entry["mastery_xp"].as_u64().unwrap() >= 200,
        "Expected Na Shared Mastery XP >= 200 after 2 wins, got {na_entry}"
    );
    assert!(na_entry["mastery_level"].as_u64().unwrap() >= 2);

    // 6. New v4.5 Shop items (`pack_nonmetal_reactions`, `theme_cryo_crystal`, `theme_oled_minimal`)
    let (st_shop, shop_body) =
        send_json(&app, Method::GET, "/api/v4/catalog/shop", None, None).await;
    assert_eq!(st_shop, StatusCode::OK);
    let shop_items = shop_body["items"].as_array().unwrap();
    for expected_id in [
        "pack_nonmetal_reactions",
        "theme_cryo_crystal",
        "theme_oled_minimal",
    ] {
        assert!(
            shop_items.iter().any(|it| it["id"] == expected_id),
            "Shop catalog must include {expected_id}"
        );
    }

    let (st_pnm, pnm_body) = send_json(
        &app,
        Method::POST,
        "/api/v4/shop/open-pack",
        Some(&user_token),
        Some(json!({ "pack_id": "pack_nonmetal_reactions", "count": 1 })),
    )
    .await;
    assert_eq!(st_pnm, StatusCode::OK, "open pack_nonmetal_reactions failed: {pnm_body}");

    let _ = std::fs::remove_dir_all(dist);
}

// ============================================================================
// 12. SERVER-AUTHORITATIVE v4.5 YU-GI-OH! DUEL PVP OVER /ws
//     (6-PHASE FSM, SUMMON, ANTI-CHEAT INVALID_MOVE, DISCONNECT + RECONNECT)
// ============================================================================

#[tokio::test]
async fn test_ws_v45_duel_pvp_anticheat_and_reconnect() {
    use elementa_core::duel::{duel_starter_decks, DuelAction, DuelMode};

    let (app, _state, dist) = setup_test_app(None, None).await;
    let (p0_token, p0_id) =
        register_user(&app, "duelist0@elementa.lab", "DuelPass123", "Yugi Na").await;
    let (p1_token, p1_id) =
        register_user(&app, "duelist1@elementa.lab", "DuelPass123", "Kaiba Fe").await;

    let addr = spawn_live_server(app.clone()).await;

    let (mut ws0, _) = tokio_tungstenite::connect_async(format!("ws://{addr}/ws?token={p0_token}"))
        .await
        .expect("P0 connect");
    assert_eq!(ws_wait_for_type(&mut ws0, "auth_ok").await["user_id"], p0_id);

    let (mut ws1, _) = tokio_tungstenite::connect_async(format!("ws://{addr}/ws?token={p1_token}"))
        .await
        .expect("P1 connect");
    assert_eq!(ws_wait_for_type(&mut ws1, "auth_ok").await["user_id"], p1_id);

    // Use official SpeedDuel starter deck (20 Main + 6 Extra, 4000 LP, 3 zones)
    let speed_starter = duel_starter_decks()
        .into_iter()
        .find(|d| d.mode == DuelMode::SpeedDuel)
        .expect("SpeedDuel starter deck exists");

    ws0.send(WsMessage::Text(
        json!({
            "type": "create_room",
            "game_mode": "duel",
            "duel_mode": "SpeedDuel",
            "auto_skip_empty_phases": true,
            "seed": 2026,
            "deck_card_ids": speed_starter.main_deck,
            "extra_deck_card_ids": speed_starter.extra_deck
        })
        .to_string(),
    ))
    .await
    .unwrap();
    let created = ws_wait_for_type(&mut ws0, "room_created").await;
    let room_code = created["room_code"].as_str().unwrap().to_string();

    ws1.send(WsMessage::Text(
        json!({
            "type": "join_room",
            "room_code": room_code,
            "deck_card_ids": speed_starter.main_deck,
            "extra_deck_card_ids": speed_starter.extra_deck
        })
        .to_string(),
    ))
    .await
    .unwrap();
    let _ = ws_wait_for_type(&mut ws0, "room_joined").await;
    let _ = ws_wait_for_type(&mut ws1, "room_joined").await;

    ws0.send(WsMessage::Text(
        json!({ "type": "start_room", "room_code": room_code }).to_string(),
    ))
    .await
    .unwrap();
    let start0 = ws_wait_for_type(&mut ws0, "duel_started").await;
    let start1 = ws_wait_for_type(&mut ws1, "duel_started").await;
    let match_id = start0["match_id"].as_str().unwrap().to_string();
    assert_eq!(start0["your_seat"], 0);
    assert_eq!(start1["your_seat"], 1);
    assert_eq!(start0["state"]["players"][0]["lp"], 4000);
    assert_eq!(start0["state"]["phase"], "MainPhase1");

    // 1. ANTI-CHEAT: P1 attempts to act on P0's turn -> INVALID_MOVE
    ws1.send(WsMessage::Text(
        json!({
            "type": "duel_action",
            "match_id": match_id,
            "action": DuelAction::AdvancePhase
        })
        .to_string(),
    ))
    .await
    .unwrap();
    let err_p1 = ws_wait_for_type(&mut ws1, "error").await;
    assert_eq!(err_p1["code"], "INVALID_MOVE");

    // 2. ANTI-CHEAT: P0 attempts to summon a card not in hand -> INVALID_MOVE
    ws0.send(WsMessage::Text(
        json!({
            "type": "duel_action",
            "match_id": match_id,
            "action": DuelAction::NormalSummonOrSet {
                card_id: "elem_118_og".to_string(),
                zone: 0,
                face_down_defense: false,
                tribute_zones: vec![]
            }
        })
        .to_string(),
    ))
    .await
    .unwrap();
    let err_p0 = ws_wait_for_type(&mut ws0, "error").await;
    assert_eq!(err_p0["code"], "INVALID_MOVE");

    // 3. P0 performs a legal Normal Summon + triggers a LIFO Chain Link resolution over /ws!
    let legal_hints = start0["legal_actions"].as_array().unwrap();
    let first_summon = legal_hints
        .iter()
        .find(|h| h["color"] == "SummonBlue")
        .map(|h| h["action"].clone())
        .unwrap_or_else(|| json!(DuelAction::AdvancePhase));

    ws0.send(WsMessage::Text(
        json!({
            "type": "duel_action",
            "match_id": match_id,
            "action": first_summon
        })
        .to_string(),
    ))
    .await
    .unwrap();
    let upd0 = ws_wait_for_type(&mut ws0, "duel_state_update").await;
    let _ = ws_wait_for_type(&mut ws1, "duel_state_update").await;

    // Activate a spell from hand (or advance/set) to exercise Chain Link resolution if spell available
    let hand0 = upd0["state"]["players"][0]["hand"].as_array().unwrap();
    let mut expected_state = upd0["state"].clone();
    if let Some(spell_card) = hand0.iter().find_map(|c| {
        let cid = c.as_str()?;
        if cid == "spell_h2o" || cid == "spell_neutralization" {
            Some(cid.to_string())
        } else {
            None
        }
    }) {
        ws0.send(WsMessage::Text(
            json!({
                "type": "duel_action",
                "match_id": match_id,
                "action": DuelAction::ActivateSpellFromHand {
                    card_id: spell_card,
                    target_player: Some(1),
                    target_zone: None
                }
            })
            .to_string(),
        ))
        .await
        .unwrap();
        let chain_upd0 = ws_wait_for_type(&mut ws0, "duel_state_update").await;
        let _ = ws_wait_for_type(&mut ws1, "duel_state_update").await;
        assert!(
            !chain_upd0["chain_resolutions"]
                .as_array()
                .unwrap()
                .is_empty()
                || !chain_upd0["state"]["chain_stack"]
                    .as_array()
                    .unwrap()
                    .is_empty(),
            "Activating a spell must build or resolve a Chain Link"
        );
        expected_state = chain_upd0["state"].clone();
    }

    // 4. DISCONNECT + RECONNECT GRACE PERIOD RESTORES EXACT LIVE YU-GI-OH! DUEL STATE
    drop(ws0);
    let dc = ws_wait_for_type(&mut ws1, "opponent_disconnected").await;
    assert_eq!(dc["engine"], "duel");
    assert_eq!(dc["match_id"], match_id);

    let (mut ws0_re, _) =
        tokio_tungstenite::connect_async(format!("ws://{addr}/ws?token={p0_token}"))
            .await
            .expect("P0 reconnect");
    let auth_re = ws_wait_for_type(&mut ws0_re, "auth_ok").await;
    assert_eq!(auth_re["active_match_id"], match_id);

    let reconnected = ws_wait_for_type(&mut ws0_re, "match_reconnected").await;
    assert_eq!(reconnected["engine"], "duel");
    assert_eq!(reconnected["match_id"], match_id);
    assert_eq!(reconnected["seat"], 0);
    assert_eq!(reconnected["state"], expected_state);
    assert!(reconnected["legal_actions"].is_array());

    let opp_re = ws_wait_for_type(&mut ws1, "opponent_reconnected").await;
    assert_eq!(opp_re["engine"], "duel");
    assert_eq!(opp_re["match_id"], match_id);

    let _ = ws0_re.close(None).await;
    let _ = ws1.close(None).await;
    let _ = std::fs::remove_dir_all(dist);
}

// ============================================================================
// RESILIENT MONGODB STARTUP FALLBACK, TELEMETRY & STRICT MODE
// ============================================================================

#[tokio::test]
async fn test_resilient_mongodb_fallback_and_strict_mode() {
    use elementa_server::storage::mongo::diagnose_mongo_error;

    // 1. Diagnostic classification catches Atlas TLS alert 80 / InternalError
    let atlas_err = "MongoDB ping failed: Kind: Server selection timeout: No available servers. Topology: { Servers: [ { Error: Kind: I/O error: received fatal alert: InternalError } ] }";
    let hint = diagnose_mongo_error(atlas_err).expect("must produce Atlas IP whitelist hint");
    assert!(hint.contains("0.0.0.0/0"));
    assert!(hint.contains("Network Access"));

    let auth_hint = diagnose_mongo_error("Command failed: AuthenticationFailed (bad auth)")
        .expect("must produce auth hint");
    assert!(auth_hint.contains("authentication"));

    // 2. Resilient mode (default: mongodb_required = false) degrades cleanly instead of crashing
    let dist_resilient = create_temp_dist();
    let mut cfg = ServerConfig::for_testing(
        "test-jwt-secret-key-at-least-32-bytes-long",
        Some("admin-fallback@elementa.test".to_string()),
        Some("AdminFallback123!".to_string()),
        dist_resilient.clone(),
    );
    cfg.mongodb_uri =
        Some("mongodb://127.0.0.1:1/?connectTimeoutMS=250&serverSelectionTimeoutMS=250".to_string());
    cfg.mongodb_required = false;
    cfg.mongodb_connect_timeout_secs = 1;

    let (app, _state) = build_app(cfg)
        .await
        .expect("resilient startup should fall back to memory_fallback instead of exiting");

    let (status, health) = send_json(&app, Method::GET, "/healthz", None, None).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(health["status"], "ok");
    assert_eq!(health["storage"], "memory_fallback");
    assert_eq!(health["storage_health"]["mongodb_configured"], true);
    assert_eq!(health["storage_health"]["mongodb_connected"], false);
    assert_eq!(health["storage_health"]["degraded"], true);
    assert!(health["storage_health"]["last_error"].is_string());

    // Super admin must still be bootstrapped & usable on fallback store
    let (login_status, login_body) =
        login_user(&app, "admin-fallback@elementa.test", "AdminFallback123!").await;
    assert_eq!(login_status, StatusCode::OK, "fallback admin login failed: {login_body}");

    let _ = std::fs::remove_dir_all(dist_resilient);

    // 3. Strict mode (mongodb_required = true) fails fast with error
    let dist_strict = create_temp_dist();
    let mut strict_cfg = ServerConfig::for_testing(
        "test-jwt-secret-key-at-least-32-bytes-long",
        None,
        None,
        dist_strict.clone(),
    );
    strict_cfg.mongodb_uri =
        Some("mongodb://127.0.0.1:1/?connectTimeoutMS=250&serverSelectionTimeoutMS=250".to_string());
    strict_cfg.mongodb_required = true;
    strict_cfg.mongodb_connect_timeout_secs = 1;

    let strict_err = match build_app(strict_cfg).await {
        Ok(_) => panic!("strict mode must return Err when MongoDB is unreachable"),
        Err(e) => e,
    };
    assert!(
        strict_err.to_string().contains("MongoDB ping failed"),
        "unexpected strict error: {strict_err}"
    );

    let _ = std::fs::remove_dir_all(dist_strict);
}

// ============================================================================
// 13. SNAPSHOTS, REPLAYS, MATCHMAKING, PITY, BROADCAST & FULL ADMIN LIVE-OPS
// ============================================================================

#[tokio::test]
async fn test_snapshots_replays_matchmaking_broadcast_and_admin_live_ops() {
    let (app, _state, dist) =
        setup_test_app(Some("super@elementa.lab"), Some("SuperPass!999")).await;
    let (_, admin_login) = login_user(&app, "super@elementa.lab", "SuperPass!999").await;
    let admin_token = admin_login["token"].as_str().unwrap().to_string();

    let (p1_token, p1_id) =
        register_user(&app, "player_liveops@elementa.lab", "PlayerPass123", "Khang").await;
    let (p2_token, _) =
        register_user(&app, "player_friend@elementa.lab", "PlayerPass123", "Minh").await;

    // 1. Match Snapshot Save -> Restore -> Clear
    let (st_sn, sn_body) = send_json(
        &app,
        Method::POST,
        "/api/matches/snapshot",
        Some(&p1_token),
        Some(json!({
            "match_id": "tcg_snap_01",
            "mode": "tcg",
            "turn_or_tick": 4,
            "state": { "lp": [6500, 5200], "phase": "Main1" }
        })),
    )
    .await;
    assert_eq!(st_sn, StatusCode::OK, "save snapshot failed: {sn_body}");
    let (st_gn, gn_body) = send_json(
        &app,
        Method::GET,
        "/api/matches/snapshot?mode=tcg",
        Some(&p1_token),
        None,
    )
    .await;
    assert_eq!(st_gn, StatusCode::OK);
    assert_eq!(gn_body["has_snapshot"], true);
    assert_eq!(gn_body["snapshot"]["match_id"], "tcg_snap_01");
    let (st_dn, _) = send_json(
        &app,
        Method::DELETE,
        "/api/matches/snapshot?mode=tcg",
        Some(&p1_token),
        None,
    )
    .await;
    assert_eq!(st_dn, StatusCode::OK);

    // 2. Match Replay Save -> List -> Get -> Delete
    let (st_rp, rp_body) = send_json(
        &app,
        Method::POST,
        "/api/matches/replays",
        Some(&p1_token),
        Some(json!({
            "mode": "tcg",
            "title": "Na + H2O Combo",
            "opponent_name": "Bot Viện Sĩ",
            "result": "win",
            "duration_secs": 185,
            "events": [{ "turn": 1, "action": "Summon Na" }]
        })),
    )
    .await;
    assert_eq!(st_rp, StatusCode::CREATED, "save replay failed: {rp_body}");
    let replay_id = rp_body["replay"]["id"].as_str().unwrap().to_string();
    let (st_rl, rl_body) =
        send_json(&app, Method::GET, "/api/matches/replays", Some(&p1_token), None).await;
    assert_eq!(st_rl, StatusCode::OK);
    assert_eq!(rl_body["total"], 1);
    let (st_rg, _) = send_json(
        &app,
        Method::GET,
        &format!("/api/matches/replays/{replay_id}"),
        Some(&p1_token),
        None,
    )
    .await;
    assert_eq!(st_rg, StatusCode::OK);
    let (st_rd, _) = send_json(
        &app,
        Method::DELETE,
        &format!("/api/matches/replays/{replay_id}"),
        Some(&p1_token),
        None,
    )
    .await;
    assert_eq!(st_rd, StatusCode::OK);

    // 3. Matchmaking REST: AI 4 levels (master) + Friend 6-char Custom Room
    let (st_ai, ai_body) = send_json(
        &app,
        Method::POST,
        "/api/matches/matchmaking/start",
        Some(&p1_token),
        Some(json!({ "game_mode": "tcg", "queue_type": "ai", "ai_difficulty": "master" })),
    )
    .await;
    assert_eq!(st_ai, StatusCode::OK, "AI matchmaking failed: {ai_body}");
    assert_eq!(ai_body["ai_level"], 4);

    let (st_rm, rm_body) = send_json(
        &app,
        Method::POST,
        "/api/matches/rooms",
        Some(&p1_token),
        Some(json!({ "game_mode": "tcg", "room_name": "Phòng Bạn Bè" })),
    )
    .await;
    assert_eq!(st_rm, StatusCode::CREATED);
    let room_code = rm_body["room_code"].as_str().unwrap().to_string();
    assert_eq!(room_code.len(), 6);
    let (st_jr, jr_body) = send_json(
        &app,
        Method::POST,
        &format!("/api/matches/rooms/{room_code}/join"),
        Some(&p2_token),
        None,
    )
    .await;
    assert_eq!(st_jr, StatusCode::OK);
    assert_eq!(jr_body["members"].as_array().unwrap().len(), 2);

    // 4. Transparent Pity Counter per pack
    let (st_pity, pity_body) =
        send_json(&app, Method::GET, "/api/v4/shop/pity", Some(&p1_token), None).await;
    assert_eq!(st_pity, StatusCode::OK);
    assert!(pity_body["packs"].as_array().unwrap().len() >= 3);

    // 5. Admin Live-Ops: Inspect Player, Warn, Auto Giftcode + Redemption Report
    let (st_insp, insp_body) = send_json(
        &app,
        Method::GET,
        &format!("/api/admin/users/{p1_id}"),
        Some(&admin_token),
        None,
    )
    .await;
    assert_eq!(st_insp, StatusCode::OK);
    assert_eq!(insp_body["user"]["id"], p1_id);

    let (st_warn, warn_body) = send_json(
        &app,
        Method::POST,
        &format!("/api/admin/users/{p1_id}/warn"),
        Some(&admin_token),
        Some(json!({ "reason": "Nhắc nhở tuân thủ quy tắc phòng đấu", "send_mail": true })),
    )
    .await;
    assert_eq!(st_warn, StatusCode::OK);
    assert_eq!(warn_body["user"]["warnings"].as_array().unwrap().len(), 1);

    let (st_gc, gc_body) = send_json(
        &app,
        Method::POST,
        "/api/admin/giftcodes",
        Some(&admin_token),
        Some(json!({
            "auto_generate": true,
            "code_length": 10,
            "title": "Code Tự Sinh 10 Ký Tự",
            "max_uses": 5,
            "per_user_limit": 1,
            "rewards": { "elc": 250, "atm": 20 }
        })),
    )
    .await;
    assert_eq!(st_gc, StatusCode::CREATED);
    let gen_code = gc_body["giftcodes"][0]["code"].as_str().unwrap().to_string();
    assert_eq!(gen_code.len(), 10);

    let (st_rd, _) = send_json(
        &app,
        Method::POST,
        "/api/v4/giftcodes/redeem",
        Some(&p1_token),
        Some(json!({ "code": gen_code })),
    )
    .await;
    assert_eq!(st_rd, StatusCode::OK);

    let (st_rep, rep_body) = send_json(
        &app,
        Method::GET,
        &format!("/api/admin/giftcodes/{gen_code}/redemptions"),
        Some(&admin_token),
        None,
    )
    .await;
    assert_eq!(st_rep, StatusCode::OK);
    assert_eq!(rep_body["total"], 1);
    assert_eq!(rep_body["redemptions"][0]["user_id"], p1_id);

    // 6. Live-Ops Content CRUD & Instant Balance Overrides (served with zero redeploy)
    let (st_bal, _) = send_json(
        &app,
        Method::PATCH,
        "/api/admin/balance",
        Some(&admin_token),
        Some(json!({
            "card_balance_overrides": { "elem_011_na": { "atk": 2200, "hp": 1500 } },
            "hero_balance_overrides": { "hero_na_brawler": { "max_hp": 888.0 } },
            "pack_rate_overrides": {
                "pack_periodic_standard": {
                    "common_bps": 4000,
                    "rare_bps": 3000,
                    "epic_bps": 2000,
                    "legendary_bps": 800,
                    "mythic_bps": 200
                }
            }
        })),
    )
    .await;
    assert_eq!(st_bal, StatusCode::OK);

    let (_, cards_body) = send_json(&app, Method::GET, "/api/v4/catalog/cards", None, None).await;
    let na_card = cards_body["cards"]
        .as_array()
        .unwrap()
        .iter()
        .find(|c| c["id"] == "elem_011_na")
        .unwrap();
    assert_eq!(na_card["atk"], 2200);

    let (_, heroes_body) = send_json(&app, Method::GET, "/api/v4/catalog/heroes", None, None).await;
    let na_hero = heroes_body["heroes"]
        .as_array()
        .unwrap()
        .iter()
        .find(|h| h["id"] == "hero_na_brawler")
        .unwrap();
    assert_eq!(na_hero["max_hp"], 888.0);

    // 7. Admin Metrics & Global Broadcast Banner pushed live over WebSocket
    let addr = spawn_live_server(app.clone()).await;
    let (mut ws, _) = tokio_tungstenite::connect_async(format!("ws://{addr}/ws?token={p1_token}"))
        .await
        .expect("WS connect for broadcast");
    let _ = ws_wait_for_type(&mut ws, "auth_ok").await;

    let (st_bc, bc_body) = send_json(
        &app,
        Method::POST,
        "/api/admin/broadcast",
        Some(&admin_token),
        Some(json!({
            "message": "Sự kiện X2 Nguyên Tử bắt đầu ngay bây giờ!",
            "severity": "event",
            "duration_secs": 3600
        })),
    )
    .await;
    assert_eq!(st_bc, StatusCode::OK);
    assert_eq!(bc_body["sent"], true);

    let ws_banner = ws_wait_for_type(&mut ws, "broadcast_banner").await;
    assert_eq!(
        ws_banner["message"],
        "Sự kiện X2 Nguyên Tử bắt đầu ngay bây giờ!"
    );

    let (st_met, met_body) =
        send_json(&app, Method::GET, "/api/admin/metrics", Some(&admin_token), None).await;
    assert_eq!(st_met, StatusCode::OK);
    assert!(met_body["online_ccu"].as_u64().unwrap() >= 1);
    assert!(met_body["api_avg_latency_ms"].is_number());

    // 8. Filtered immutable Audit Logs
    let (st_aud, aud_body) = send_json(
        &app,
        Method::GET,
        "/api/admin/audit-logs?action=broadcast",
        Some(&admin_token),
        None,
    )
    .await;
    assert_eq!(st_aud, StatusCode::OK);
    assert!(aud_body["total"].as_u64().unwrap() >= 1);

    // Non-admin strictly rejected with 403
    let (st_forbid, _) =
        send_json(&app, Method::GET, "/api/admin/metrics", Some(&p1_token), None).await;
    assert_eq!(st_forbid, StatusCode::FORBIDDEN);

    let _ = ws.close(None).await;
    let _ = std::fs::remove_dir_all(dist);
}

#[tokio::test]
async fn test_css_static_guard_and_one_time_tutorial_persistence() {
    let (app, state, dist) = setup_test_app(
        Some("admin@elementa.test"),
        Some("AdminPass123!"),
    )
    .await;

    // Seed a real CSS file inside dist/assets/
    std::fs::write(
        dist.join("assets").join("index-abc123.css"),
        "body{background:#020617;color:#f1f5f9;}",
    )
    .expect("write css asset");

    // 1. Existing CSS asset returns 200 OK with Content-Type: text/css + immutable + nosniff
    let css_ok = app
        .clone()
        .oneshot(
            Request::builder()
                .uri("/assets/index-abc123.css")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(css_ok.status(), StatusCode::OK);
    let ct = css_ok
        .headers()
        .get(header::CONTENT_TYPE)
        .unwrap()
        .to_str()
        .unwrap();
    assert!(ct.contains("text/css"), "expected text/css, got {ct}");
    assert_eq!(
        css_ok
            .headers()
            .get(header::CACHE_CONTROL)
            .unwrap()
            .to_str()
            .unwrap(),
        "public, max-age=31536000, immutable"
    );
    assert_eq!(
        css_ok
            .headers()
            .get(header::X_CONTENT_TYPE_OPTIONS)
            .unwrap()
            .to_str()
            .unwrap(),
        "nosniff"
    );

    // 2. Missing CSS asset under /assets/ MUST return 404 (never 200 text/html!)
    let css_missing = app
        .clone()
        .oneshot(
            Request::builder()
                .uri("/assets/old-deleted-hash.css")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(css_missing.status(), StatusCode::NOT_FOUND);

    // 3. Nested missing CSS asset (/play/assets/missing.css) MUST return 404 (never 200 text/html!)
    let css_nested_missing = app
        .clone()
        .oneshot(
            Request::builder()
                .uri("/play/assets/missing.css")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(css_nested_missing.status(), StatusCode::NOT_FOUND);

    // 4. SPA routes (/play, /deck, /rewards, /codex, /admin) serve index.html with no-cache
    for route in ["/play", "/deck", "/rewards", "/codex", "/admin"] {
        let spa = app
            .clone()
            .oneshot(Request::builder().uri(route).body(Body::empty()).unwrap())
            .await
            .unwrap();
        assert_eq!(spa.status(), StatusCode::OK, "SPA route {route} should return 200");
        let spa_cc = spa
            .headers()
            .get(header::CACHE_CONTROL)
            .unwrap()
            .to_str()
            .unwrap();
        assert!(
            spa_cc.contains("no-cache"),
            "SPA route {route} expected no-cache, got {spa_cc}"
        );
    }

    // 5. Bootstrapped admin automatically has tutorialCompleted == true on first login
    let (admin_st, admin_body) =
        login_user(&app, "admin@elementa.test", "AdminPass123!").await;
    assert_eq!(admin_st, StatusCode::OK);
    assert_eq!(admin_body["user"]["tutorialCompleted"], true);

    // 6. Brand-new registered player starts with tutorialCompleted == false
    let (token, user_id) = register_user(&app, "rookie@elementa.test", "secret123", "Tân Thủ").await;
    let (me_st_before, me_before) =
        send_json(&app, Method::GET, "/api/v4/auth/me", Some(&token), None).await;
    assert_eq!(me_st_before, StatusCode::OK);
    assert_eq!(me_before["user"]["tutorialCompleted"], false);

    // 7. PATCH /api/users/me/tutorial-complete marks completed permanently in DB
    let (patch_st, patch_body) = send_json(
        &app,
        Method::PATCH,
        "/api/users/me/tutorial-complete",
        Some(&token),
        None,
    )
    .await;
    assert_eq!(patch_st, StatusCode::OK);
    assert_eq!(patch_body["user"]["tutorialCompleted"], true);
    assert!(patch_body["user"]["tutorialCompletedAt"].is_string());

    // 8. Re-login & /me permanently keep tutorialCompleted == true
    let (relogin_st, relogin_body) =
        login_user(&app, "rookie@elementa.test", "secret123").await;
    assert_eq!(relogin_st, StatusCode::OK);
    assert_eq!(relogin_body["user"]["tutorialCompleted"], true);

    // 9. Smart migration: simulate legacy user with tutorial_completed = None -> auto-migrates to true
    let mut legacy_user = state
        .store
        .get_user_by_id(&user_id)
        .await
        .unwrap()
        .unwrap();
    legacy_user.tutorial_completed = None;
    legacy_user.tutorial_completed_at = None;
    state.store.update_user(&legacy_user).await.unwrap();

    let (mig_st, mig_body) = login_user(&app, "rookie@elementa.test", "secret123").await;
    assert_eq!(mig_st, StatusCode::OK);
    assert_eq!(mig_body["user"]["tutorialCompleted"], true);

    let _ = std::fs::remove_dir_all(dist);
}

#[tokio::test]
async fn test_purge_legacy_admin_example_and_extended_shop_purchases() {
    // 1. Even if ADMIN_BOOTSTRAP_EMAIL is set to admin@example.com, bootstrap refuses to create it
    let (app, state, dist) = setup_test_app(
        Some("admin@example.com"),
        Some("LegacyPass123!"),
    )
    .await;

    assert!(
        state
            .store
            .get_user_by_email("admin@example.com")
            .await
            .unwrap()
            .is_none(),
        "bootstrap must refuse to create admin@example.com"
    );

    // 2. If a legacy DB already has admin@example or admin@example.com, purge_legacy_demo_accounts deletes both
    let legacy_1 = elementa_server::models::UserRecord::new_player(
        "admin@example".to_string(),
        "Legacy Admin 1".to_string(),
        "hash".to_string(),
        elementa_server::models::UserRole::Admin,
    );
    state.store.create_user(&legacy_1).await.unwrap();

    let legacy_2 = elementa_server::models::UserRecord::new_player(
        "admin@example.com".to_string(),
        "Legacy Admin 2".to_string(),
        "hash".to_string(),
        elementa_server::models::UserRole::Admin,
    );
    state.store.create_user(&legacy_2).await.unwrap();

    let purged = elementa_server::auth::purge_legacy_demo_accounts(state.store.as_ref())
        .await
        .unwrap();
    assert_eq!(purged, 2, "must purge both admin@example and admin@example.com");
    assert!(state.store.get_user_by_email("admin@example").await.unwrap().is_none());
    assert!(state.store.get_user_by_email("admin@example.com").await.unwrap().is_none());

    // 3. Financial atomic integer integrity: user with 87,685 ELC buys Prebuilt Deck (850 ELC) & Skin (1,400 ELC)
    let (token, user_id) =
        register_user(&app, "alchemist87k@elementa.lab", "StrongPass123!", "Alchemist").await;
    let mut rich_user = state.store.get_user_by_id(&user_id).await.unwrap().unwrap();
    rich_user.elc = 87_685;
    rich_user.atm = 16_200;
    state.store.update_user(&rich_user).await.unwrap();

    let (deck_st, deck_body) = send_json(
        &app,
        Method::POST,
        "/api/v4/shop/buy",
        Some(&token),
        Some(json!({
            "item_id": "deck_kim_loai_kiem",
            "quantity": 1,
            "price": 850,
            "currency": "ELC",
            "name_vi": "Bộ Bài Kim Loại Kiềm Bùng Nổ"
        })),
    )
    .await;
    assert_eq!(deck_st, StatusCode::OK, "expected 200 buying deck, got {deck_body}");
    assert_eq!(deck_body["user"]["elc"], 86_835);
    let owned_after_deck = deck_body["user"]["owned_items"].as_array().unwrap();
    assert!(
        owned_after_deck.iter().any(|v| v == "deck_kim_loai_kiem"),
        "deck_kim_loai_kiem must be persisted in owned_items"
    );

    let (skin_st, skin_body) = send_json(
        &app,
        Method::POST,
        "/api/v4/shop/buy",
        Some(&token),
        Some(json!({
            "item_id": "skin_na_plasma",
            "quantity": 1,
            "price": 1400,
            "currency": "ELC",
            "name_vi": "Natri Lõi Plasma"
        })),
    )
    .await;
    assert_eq!(skin_st, StatusCode::OK, "expected 200 buying skin, got {skin_body}");
    assert_eq!(skin_body["user"]["elc"], 85_435);
    let owned_after_skin = skin_body["user"]["owned_items"].as_array().unwrap();
    assert!(
        owned_after_skin.iter().any(|v| v == "skin_na_plasma"),
        "skin_na_plasma must be persisted in owned_items"
    );

    let _ = std::fs::remove_dir_all(dist);
}
