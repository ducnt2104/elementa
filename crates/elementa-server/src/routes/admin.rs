use crate::auth::{hash_password, AdminUser};
use crate::error::{AppError, AppResult};
use crate::models::{
    BroadcastBanner, CardBalanceOverride, GiftcodeRecord, GlobalMail, HeroBalanceOverride,
    LiveCardRecord, LiveDeckRecord, LiveHeroRecord, LiveShopItemRecord, PersonalMail,
    RewardBundle, UserRecord, UserRole, UserWarning,
};
use crate::state::AppState;
use crate::storage::{EconomyMutationRequest, UserListFilter};
use axum::extract::{Path, Query, State};
use axum::http::{header::CONTENT_TYPE, StatusCode};
use axum::response::{IntoResponse, Response};
use axum::Json;
use chrono::{DateTime, Duration, Utc};
use elementa_core::economy::{rank_tiers, BoosterDropRates};
use rand::distributions::Alphanumeric;
use rand::Rng;
use serde::Deserialize;
use serde_json::{json, Value};
use std::collections::HashMap;

// ============================================================================
// 1. ADMIN OVERVIEW & REALTIME METRICS (`/overview`, `/metrics`, `/broadcast`)
// ============================================================================

pub async fn admin_overview(
    State(state): State<AppState>,
    AdminUser(_admin): AdminUser,
) -> AppResult<Json<Value>> {
    let stats = state.store.economy_stats().await?;
    let runtime_cfg = state.get_runtime_config().await?;
    let online_ccu = state.ws_hub.online_ccu().await;
    let active_matches = state.ws_hub.active_matches_count().await;
    let active_rooms = state.ws_hub.active_rooms_count().await;
    let uptime_secs = (Utc::now() - state.started_at).num_seconds().max(0);

    Ok(Json(json!({
        "storage_backend": state.store.backend_name(),
        "storage_health": state.store.storage_health(),
        "uptime_secs": uptime_secs,
        "online_ccu": online_ccu,
        "active_matches": active_matches,
        "active_rooms": active_rooms,
        "api_avg_latency_ms": state.metrics.api_avg_latency_ms(),
        "ws_avg_latency_ms": state.metrics.ws_avg_latency_ms(),
        "total_api_requests": state.metrics.api_request_count(),
        "total_ws_messages": state.metrics.ws_message_count(),
        "active_broadcast": runtime_cfg.active_broadcast,
        "x2_reward_event": runtime_cfg.x2_reward_event,
        "x2_event_label": runtime_cfg.x2_event_label,
        "economy": stats,
    })))
}

pub async fn admin_metrics(
    State(state): State<AppState>,
    AdminUser(_admin): AdminUser,
) -> AppResult<Json<Value>> {
    let stats = state.store.economy_stats().await?;
    let online_ccu = state.ws_hub.online_ccu().await;
    let active_matches = state.ws_hub.active_matches_count().await;
    let active_rooms = state.ws_hub.active_rooms_count().await;
    let uptime_secs = (Utc::now() - state.started_at).num_seconds().max(0);
    let runtime_cfg = state.get_runtime_config().await?;

    Ok(Json(json!({
        "timestamp": Utc::now().to_rfc3339(),
        "online_ccu": online_ccu,
        "ccu": online_ccu,
        "active_matches": active_matches,
        "active_rooms": active_rooms,
        "api_avg_latency_ms": state.metrics.api_avg_latency_ms(),
        "ws_avg_latency_ms": state.metrics.ws_avg_latency_ms(),
        "total_api_requests": state.metrics.api_request_count(),
        "total_ws_messages": state.metrics.ws_message_count(),
        "uptime_secs": uptime_secs,
        "storage_backend": state.store.backend_name(),
        "storage_health": state.store.storage_health(),
        "active_broadcast": runtime_cfg.active_broadcast,
        "economy": stats,
    })))
}

#[derive(Debug, Deserialize)]
pub struct AdminBroadcastRequest {
    pub message: Option<String>,
    pub severity: Option<String>, // "info" | "warning" | "event" | "maintenance"
    pub duration_secs: Option<i64>,
    #[serde(default)]
    pub clear: bool,
}

pub async fn admin_broadcast(
    State(state): State<AppState>,
    AdminUser(admin): AdminUser,
    Json(req): Json<AdminBroadcastRequest>,
) -> AppResult<Json<Value>> {
    let mut cfg = state.store.get_runtime_config().await?;
    let now = Utc::now();

    if req.clear {
        cfg.active_broadcast = None;
        cfg.updated_at = now;
        state.store.save_runtime_config(&cfg).await?;
        state.cache.invalidate_config_and_shop().await;
        state.ws_hub.clear_broadcast_banner().await;
        state
            .record_audit(
                &admin,
                "admin.broadcast.clear",
                Some("global_banner".to_string()),
                json!({ "cleared": true }),
            )
            .await?;
        return Ok(Json(json!({ "cleared": true, "banner": Value::Null })));
    }

    let message = req
        .message
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty() && s.len() <= 500)
        .ok_or_else(|| AppError::bad_request("Broadcast message must be 1..=500 characters"))?;

    let severity = match req
        .severity
        .as_deref()
        .unwrap_or("info")
        .trim()
        .to_ascii_lowercase()
        .as_str()
    {
        "warning" => "warning",
        "event" => "event",
        "maintenance" => "maintenance",
        _ => "info",
    }
    .to_string();

    let expires_at = req
        .duration_secs
        .filter(|&d| d > 0)
        .map(|d| now + Duration::seconds(d.min(86_400 * 7)));

    let banner = BroadcastBanner {
        id: format!("bcast_{}", uuid::Uuid::new_v4().simple()),
        message: message.to_string(),
        severity,
        created_by: admin.display_name.clone(),
        created_at: now,
        expires_at,
    };

    cfg.active_broadcast = Some(banner.clone());
    cfg.updated_at = now;
    state.store.save_runtime_config(&cfg).await?;
    state.cache.invalidate_config_and_shop().await;

    // Push immediately to all connected WebSocket players
    state.ws_hub.broadcast_banner(&banner).await;

    state
        .record_audit(
            &admin,
            "admin.broadcast.send",
            Some(banner.id.clone()),
            json!({
                "message": banner.message,
                "severity": banner.severity,
                "expires_at": banner.expires_at,
            }),
        )
        .await?;

    Ok(Json(json!({
        "sent": true,
        "online_ccu": state.ws_hub.online_ccu().await,
        "banner": banner,
    })))
}

// ============================================================================
// 2. ADMIN PLAYER MANAGEMENT (LIST, INSPECT, CREATE, EDIT, WARN, BAN, MUTE)
// ============================================================================

#[derive(Debug, Deserialize)]
pub struct AdminListUsersQuery {
    pub search: Option<String>,
    pub role: Option<String>,
    pub banned: Option<bool>,
    pub page: Option<u64>,
    pub limit: Option<u64>,
}

pub async fn admin_list_users(
    State(state): State<AppState>,
    AdminUser(_admin): AdminUser,
    Query(q): Query<AdminListUsersQuery>,
) -> AppResult<Json<Value>> {
    let role_filter = q.role.as_deref().and_then(UserRole::parse_str);
    let filter = UserListFilter {
        search: q.search,
        role: role_filter,
        banned: q.banned,
        page: q.page.unwrap_or(1).max(1),
        limit: q.limit.unwrap_or(20).clamp(1, 100),
    };

    let (users, total) = state.store.list_users(&filter).await?;
    let items: Vec<_> = users.into_iter().map(|u| u.to_public()).collect();

    Ok(Json(json!({
        "page": filter.page,
        "limit": filter.limit,
        "total": total,
        "users": items,
    })))
}

/// Inspect complete player profile, inventory, decks, transactions, and match history.
pub async fn admin_inspect_user(
    State(state): State<AppState>,
    AdminUser(_admin): AdminUser,
    Path(target_id): Path<String>,
) -> AppResult<Json<Value>> {
    let user = state
        .store
        .get_user_by_id(&target_id)
        .await?
        .ok_or_else(|| AppError::not_found("Target user not found"))?;
    let transactions = state.store.list_user_transactions(&user.id, 50).await?;
    let match_history = state.store.list_match_history(&user.id, 30).await?;
    let (replays, _) = state
        .store
        .list_match_replays(Some(&user.id), None, 1, 20)
        .await?;
    let active_snapshot = state.store.get_match_snapshot(&user.id, None).await?;

    Ok(Json(json!({
        "user": user.to_public(),
        "inventory": {
            "owned_cards": user.owned_cards,
            "owned_items": user.owned_items,
            "unlocked_heroes": user.unlocked_heroes,
            "unlocked_skins": user.unlocked_skins,
            "unlocked_passives": user.unlocked_passives,
            "unlocked_signature_fx": user.unlocked_signature_fx,
            "decks": user.decks,
        },
        "warnings": user.warnings,
        "recent_transactions": transactions,
        "match_history": match_history,
        "replays_count": replays.len(),
        "has_active_snapshot": active_snapshot.is_some(),
    })))
}

#[derive(Debug, Deserialize)]
pub struct AdminCreateUserRequest {
    pub email: String,
    pub password: String,
    pub display_name: String,
    pub role: Option<UserRole>,
    pub elc: Option<i64>,
    pub atm: Option<i64>,
    pub atom_dust: Option<i64>,
}

pub async fn admin_create_user(
    State(state): State<AppState>,
    AdminUser(admin): AdminUser,
    Json(req): Json<AdminCreateUserRequest>,
) -> AppResult<(StatusCode, Json<Value>)> {
    let target_role = req.role.unwrap_or(UserRole::User);
    if target_role == UserRole::SuperAdmin && admin.role != UserRole::SuperAdmin {
        return Err(AppError::forbidden(
            "Only super_admin can create another super_admin account",
        ));
    }
    if req.password.len() < 6 {
        return Err(AppError::bad_request("Password must be >= 6 characters"));
    }

    let hash = hash_password(&req.password)?;
    let mut user = UserRecord::new_player(
        req.email.trim().to_lowercase(),
        req.display_name.trim().to_string(),
        hash,
        target_role,
    );
    if let Some(elc) = req.elc {
        user.elc = elc.max(0);
    }
    if let Some(atm) = req.atm {
        user.atm = atm.max(0);
    }
    if let Some(dust) = req.atom_dust {
        user.atom_dust = dust.max(0);
    }

    state.store.create_user(&user).await?;
    state
        .record_audit(
            &admin,
            "admin.user.create",
            Some(user.id.clone()),
            json!({ "email": user.email, "role": user.role }),
        )
        .await?;

    Ok((
        StatusCode::CREATED,
        Json(json!({ "user": user.to_public() })),
    ))
}

#[derive(Debug, Deserialize)]
pub struct AdminPatchUserRequest {
    pub display_name: Option<String>,
    pub role: Option<UserRole>,
    pub reset_password: Option<String>,
    pub banned: Option<bool>,
    pub ban_reason: Option<String>,
    pub muted_until: Option<Option<DateTime<Utc>>>,
    pub mute_minutes: Option<i64>,
}

pub async fn admin_patch_user(
    State(state): State<AppState>,
    AdminUser(admin): AdminUser,
    Path(target_id): Path<String>,
    Json(req): Json<AdminPatchUserRequest>,
) -> AppResult<Json<Value>> {
    let mut target = state
        .store
        .get_user_by_id(&target_id)
        .await?
        .ok_or_else(|| AppError::not_found("Target user not found"))?;

    if target.role == UserRole::SuperAdmin && admin.role != UserRole::SuperAdmin {
        return Err(AppError::forbidden(
            "Cannot modify a super_admin account without super_admin privileges",
        ));
    }

    if let Some(new_role) = req.role {
        if new_role == UserRole::SuperAdmin && admin.role != UserRole::SuperAdmin {
            return Err(AppError::forbidden(
                "Only super_admin can assign super_admin role",
            ));
        }
        target.role = new_role;
    }

    if let Some(name) = req.display_name {
        let trimmed = name.trim();
        if !trimmed.is_empty() && trimmed.len() <= 48 {
            target.display_name = trimmed.to_string();
        }
    }

    let mut password_reset = false;
    if let Some(ref pw) = req.reset_password {
        if pw.len() < 6 {
            return Err(AppError::bad_request("Reset password must be >= 6 characters"));
        }
        target.password_hash = hash_password(pw)?;
        password_reset = true;
    }

    if let Some(banned) = req.banned {
        if target.id == admin.id && banned {
            return Err(AppError::bad_request("Cannot ban your own admin account"));
        }
        target.banned = banned;
        if !banned {
            target.ban_reason = None;
        }
    }
    if let Some(reason) = req.ban_reason {
        target.ban_reason = Some(reason);
    }

    if let Some(muted_opt) = req.muted_until {
        target.muted_until = muted_opt;
    } else if let Some(mins) = req.mute_minutes {
        target.muted_until = if mins <= 0 {
            None
        } else {
            Some(Utc::now() + Duration::minutes(mins))
        };
    }

    state.store.update_user(&target).await?;
    state
        .record_audit(
            &admin,
            "admin.user.update",
            Some(target.id.clone()),
            json!({
                "role": target.role,
                "banned": target.banned,
                "ban_reason": target.ban_reason,
                "muted_until": target.muted_until,
                "password_reset": password_reset,
            }),
        )
        .await?;

    Ok(Json(json!({ "user": target.to_public() })))
}

#[derive(Debug, Deserialize)]
pub struct AdminWarnUserRequest {
    pub reason: String,
    #[serde(default = "default_true_bool")]
    pub send_mail: bool,
}

fn default_true_bool() -> bool {
    true
}

/// Issue a formal warning to a player, optionally delivering an inbox notice + WS notification.
pub async fn admin_warn_user(
    State(state): State<AppState>,
    AdminUser(admin): AdminUser,
    Path(target_id): Path<String>,
    Json(req): Json<AdminWarnUserRequest>,
) -> AppResult<Json<Value>> {
    let reason = req.reason.trim();
    if reason.is_empty() || reason.len() > 500 {
        return Err(AppError::bad_request("Warning reason must be 1..=500 characters"));
    }

    let mut target = state
        .store
        .get_user_by_id(&target_id)
        .await?
        .ok_or_else(|| AppError::not_found("Target user not found"))?;

    let warning = UserWarning {
        id: format!("warn_{}", uuid::Uuid::new_v4().simple()),
        reason: reason.to_string(),
        issued_by: admin.email.clone(),
        created_at: Utc::now(),
    };
    target.warnings.push(warning.clone());
    state.store.update_user(&target).await?;

    if req.send_mail {
        let mail_id = format!("pmail_{}", uuid::Uuid::new_v4().simple());
        let mail = PersonalMail {
            id: mail_id.clone(),
            user_id: target.id.clone(),
            title: "Cảnh báo từ Quản trị viên ELEMENTA".to_string(),
            body: format!("Tài khoản của bạn vừa nhận một cảnh báo chính thức: {reason}"),
            sender_name: admin.display_name.clone(),
            rewards: RewardBundle::default(),
            claimed: false,
            claimed_at: None,
            created_at: Utc::now(),
            expires_at: None,
        };
        state.store.create_personal_mails(vec![mail]).await?;
        state
            .ws_hub
            .push_inbox_notification(
                Some(std::slice::from_ref(&target.id)),
                &mail_id,
                "Cảnh báo từ Quản trị viên ELEMENTA",
                false,
            )
            .await;
    }

    state
        .record_audit(
            &admin,
            "admin.user.warn",
            Some(target.id.clone()),
            json!({
                "warning_id": warning.id,
                "reason": reason,
                "total_warnings": target.warnings.len(),
            }),
        )
        .await?;

    Ok(Json(json!({
        "warning": warning,
        "user": target.to_public(),
    })))
}

// ============================================================================
// 3. ADMIN CURRENCY ADJUSTMENT (ADD / SUBTRACT / SET + LEDGER + AUDIT)
// ============================================================================

#[derive(Debug, Deserialize)]
pub struct AdminCurrencyRequest {
    pub mode: String, // "add" | "subtract" | "set"
    pub elc: Option<i64>,
    pub atm: Option<i64>,
    pub atom_dust: Option<i64>,
    pub note: Option<String>,
}

pub async fn admin_adjust_currency(
    State(state): State<AppState>,
    AdminUser(admin): AdminUser,
    Path(target_id): Path<String>,
    Json(req): Json<AdminCurrencyRequest>,
) -> AppResult<Json<Value>> {
    let _lock = state.acquire_user_economy_lock(&target_id).await;
    let target = state
        .store
        .get_user_by_id(&target_id)
        .await?
        .ok_or_else(|| AppError::not_found("Target user not found"))?;

    let mode = req.mode.trim().to_ascii_lowercase();
    let (delta_elc, delta_atm, delta_dust) = match mode.as_str() {
        "add" => (
            req.elc.unwrap_or(0).max(0),
            req.atm.unwrap_or(0).max(0),
            req.atom_dust.unwrap_or(0).max(0),
        ),
        "subtract" => (
            -req.elc.unwrap_or(0).max(0),
            -req.atm.unwrap_or(0).max(0),
            -req.atom_dust.unwrap_or(0).max(0),
        ),
        "set" => (
            req.elc.map(|v| v.max(0) - target.elc).unwrap_or(0),
            req.atm.map(|v| v.max(0) - target.atm).unwrap_or(0),
            req.atom_dust
                .map(|v| v.max(0) - target.atom_dust)
                .unwrap_or(0),
        ),
        _ => {
            return Err(AppError::bad_request(
                "mode must be 'add', 'subtract', or 'set'",
            ));
        }
    };

    let note = req
        .note
        .unwrap_or_else(|| format!("Admin currency adjustment ({mode}) by {}", admin.email));

    let res = state
        .store
        .apply_economy_mutation(EconomyMutationRequest {
            user_id: target.id.clone(),
            idempotency_key: format!("admin_cur:{}:{}:{}", admin.id, target.id, uuid::Uuid::new_v4()),
            kind: format!("admin_currency_{mode}"),
            delta_elc,
            delta_atm,
            delta_dust,
            add_cards: Vec::new(),
            remove_cards: Vec::new(),
            add_items: Vec::new(),
            remove_items: Vec::new(),
            set_pity_counter: None,
            set_pack_pity: None,
            add_xp: 0,
            ref_id: Some(admin.id.clone()),
            note: note.clone(),
        })
        .await?;

    state
        .record_audit(
            &admin,
            "admin.user.currency",
            Some(target.id),
            json!({
                "mode": mode,
                "delta_elc": delta_elc,
                "delta_atm": delta_atm,
                "delta_dust": delta_dust,
                "note": note,
            }),
        )
        .await?;

    Ok(Json(json!({
        "transaction": res.transaction,
        "user": res.user.to_public(),
    })))
}

// ============================================================================
// 4. ADMIN GRANT / REVOKE (CARD, HERO, SKIN, THEME, AVATAR FRAME, ITEM, ELEMENT)
// ============================================================================

#[derive(Debug, Deserialize)]
pub struct AdminGrantRequest {
    pub action: String,      // "grant" | "revoke"
    pub target_type: String, // "card" | "hero" | "skin" | "theme" | "avatar_frame" | "item" | "element"
    pub target_id: String,
    pub quantity: Option<u32>,
    pub note: Option<String>,
}

pub async fn admin_grant_revoke(
    State(state): State<AppState>,
    AdminUser(admin): AdminUser,
    Path(target_user_id): Path<String>,
    Json(req): Json<AdminGrantRequest>,
) -> AppResult<Json<Value>> {
    let mut target = state
        .store
        .get_user_by_id(&target_user_id)
        .await?
        .ok_or_else(|| AppError::not_found("Target user not found"))?;

    let action = req.action.trim().to_ascii_lowercase();
    let ttype = req.target_type.trim().to_ascii_lowercase();
    let tid = req.target_id.trim().to_string();
    let qty = req.quantity.unwrap_or(1).max(1);

    if tid.is_empty() {
        return Err(AppError::bad_request("target_id is required"));
    }

    match (action.as_str(), ttype.as_str()) {
        ("grant", "card") => {
            *target.owned_cards.entry(tid.clone()).or_insert(0) += qty;
            target.unlock_hero_for_card(&tid);
            if let Some(card) = elementa_core::cards::card_by_id(&tid) {
                if let Some(z) = card.atomic_number {
                    if !target.unlocked_elements.contains(&z) {
                        target.unlocked_elements.push(z);
                    }
                }
            }
        }
        ("revoke", "card") => {
            if let Some(c) = target.owned_cards.get_mut(&tid) {
                *c = c.saturating_sub(qty);
                if *c == 0 {
                    target.owned_cards.remove(&tid);
                }
            }
        }
        ("grant", "element") => {
            let z: u8 = tid.parse().map_err(|_| {
                AppError::bad_request("element target_id must be atomic number 1..=118")
            })?;
            if !(1..=118).contains(&z) {
                return Err(AppError::bad_request("Atomic number must be 1..=118"));
            }
            if !target.unlocked_elements.contains(&z) {
                target.unlocked_elements.push(z);
            }
        }
        ("revoke", "element") => {
            let z: u8 = tid.parse().map_err(|_| {
                AppError::bad_request("element target_id must be atomic number 1..=118")
            })?;
            target.unlocked_elements.retain(|&x| x != z);
        }
        ("grant", "hero") => {
            if !target.unlocked_heroes.contains(&tid) {
                target.unlocked_heroes.push(tid.clone());
                target.unlocked_heroes.sort();
            }
            if !target.owned_items.contains(&tid) {
                target.owned_items.push(tid.clone());
            }
        }
        ("revoke", "hero") => {
            target.unlocked_heroes.retain(|x| x != &tid);
            target.owned_items.retain(|x| x != &tid);
        }
        ("grant", "skin") => {
            if !target.unlocked_skins.contains(&tid) {
                target.unlocked_skins.push(tid.clone());
                target.unlocked_skins.sort();
            }
            if !target.owned_items.contains(&tid) {
                target.owned_items.push(tid.clone());
            }
        }
        ("revoke", "skin") => {
            target.unlocked_skins.retain(|x| x != &tid);
            target.owned_items.retain(|x| x != &tid);
            if target.equipped.moba_skin == tid {
                target.equipped.moba_skin = "skin_default".to_string();
            }
        }
        ("grant", "theme" | "avatar_frame" | "item") => {
            if !target.owned_items.contains(&tid) {
                target.owned_items.push(tid.clone());
            }
        }
        ("revoke", "theme" | "avatar_frame" | "item") => {
            target.owned_items.retain(|x| x != &tid);
            if target.equipped.theme == tid {
                target.equipped.theme = "theme_default".to_string();
            }
            if target.equipped.playmat == tid {
                target.equipped.playmat = "playmat_default".to_string();
            }
            if target.equipped.card_back == tid {
                target.equipped.card_back = "cardback_default".to_string();
            }
            if target.equipped.avatar_frame == tid {
                target.equipped.avatar_frame = "frame_default".to_string();
            }
            if target.equipped.title == tid {
                target.equipped.title = "title_default".to_string();
            }
        }
        _ => {
            return Err(AppError::bad_request(
                "Invalid action ('grant'|'revoke') or target_type ('card'|'hero'|'skin'|'theme'|'avatar_frame'|'item'|'element')",
            ));
        }
    }

    state.store.update_user(&target).await?;
    state
        .record_audit(
            &admin,
            &format!("admin.user.{action}"),
            Some(target.id.clone()),
            json!({
                "target_type": ttype,
                "target_id": tid,
                "quantity": qty,
                "note": req.note,
            }),
        )
        .await?;

    Ok(Json(json!({ "user": target.to_public() })))
}

// ============================================================================
// 5. ADMIN MAIL SEND (1..N USERS, RANK TIER GROUP, OR ALL SERVER + WS BADGE)
// ============================================================================

#[derive(Debug, Deserialize)]
pub struct AdminSendMailRequest {
    #[serde(default)]
    pub is_global: bool,
    /// Optional explicit targeting mode: `"user"` | `"rank_tier"` | `"all"`
    pub target_type: Option<String>,
    pub user_ids: Option<Vec<String>>,
    /// Rank tier name (Vietnamese or English) when `target_type == "rank_tier"`.
    pub rank_tier: Option<String>,
    pub min_mmr: Option<u32>,
    pub max_mmr: Option<u32>,
    pub title: String,
    pub body: String,
    pub rewards: Option<RewardBundle>,
    pub expires_in_hours: Option<i64>,
}

fn resolve_rank_tier_mmr_bounds(tier_name: &str) -> Option<(u32, Option<u32>)> {
    let needle = tier_name.trim().to_ascii_lowercase();
    let tiers = rank_tiers();
    let idx = tiers.iter().position(|t| {
        t.name_vi.to_ascii_lowercase() == needle
            || t.name_vi.to_ascii_lowercase().contains(&needle)
            || format!("{:?}", t.tier).to_ascii_lowercase() == needle
    })?;
    let min_elo = tiers[idx].min_elo;
    let max_elo = tiers.get(idx + 1).map(|next| next.min_elo);
    Some((min_elo, max_elo))
}

pub async fn admin_send_mail(
    State(state): State<AppState>,
    AdminUser(admin): AdminUser,
    Json(req): Json<AdminSendMailRequest>,
) -> AppResult<(StatusCode, Json<Value>)> {
    let title = req.title.trim();
    let body = req.body.trim();
    if title.is_empty() || body.is_empty() {
        return Err(AppError::bad_request("Mail title and body are required"));
    }

    let now = Utc::now();
    let expires_at = req
        .expires_in_hours
        .filter(|&h| h > 0)
        .map(|h| now + Duration::hours(h));
    let rewards = req.rewards.unwrap_or_default();

    let mode = req
        .target_type
        .as_deref()
        .map(|s| s.trim().to_ascii_lowercase())
        .unwrap_or_else(|| {
            if req.is_global {
                "all".to_string()
            } else if req.rank_tier.is_some() || req.min_mmr.is_some() {
                "rank_tier".to_string()
            } else {
                "user".to_string()
            }
        });

    if mode == "all" || mode == "global" || req.is_global {
        let mail_id = format!("gmail_{}", uuid::Uuid::new_v4().simple());
        let gm = GlobalMail {
            id: mail_id.clone(),
            title: title.to_string(),
            body: body.to_string(),
            sender_name: admin.display_name.clone(),
            rewards: rewards.clone(),
            created_at: now,
            expires_at,
        };
        state.store.create_global_mail(gm.clone()).await?;
        state
            .ws_hub
            .push_inbox_notification(None, &mail_id, title, true)
            .await;

        state
            .record_audit(
                &admin,
                "admin.mail.global_broadcast",
                Some(mail_id.clone()),
                json!({ "title": title, "rewards": rewards }),
            )
            .await?;

        return Ok((
            StatusCode::CREATED,
            Json(json!({
                "is_global": true,
                "target_type": "all",
                "mail_id": mail_id,
                "mail": gm,
            })),
        ));
    }

    let recipients: Vec<String> = if mode == "rank_tier" {
        let (min_mmr, max_mmr) = if let Some(ref tier) = req.rank_tier {
            resolve_rank_tier_mmr_bounds(tier).ok_or_else(|| {
                AppError::bad_request(format!("Unknown rank_tier '{tier}'"))
            })?
        } else {
            (req.min_mmr.unwrap_or(0), req.max_mmr)
        };
        let matched = state
            .store
            .list_users_in_mmr_range(min_mmr, max_mmr)
            .await?;
        matched.into_iter().map(|u| u.id).collect()
    } else {
        req.user_ids.unwrap_or_default()
    };

    if recipients.is_empty() {
        return Err(AppError::bad_request(
            "No matching recipients found; provide user_ids, a populated rank_tier, or target_type='all'",
        ));
    }

    let mut mails = Vec::with_capacity(recipients.len());
    for uid in &recipients {
        mails.push(PersonalMail {
            id: format!("pmail_{}", uuid::Uuid::new_v4().simple()),
            user_id: uid.clone(),
            title: title.to_string(),
            body: body.to_string(),
            sender_name: admin.display_name.clone(),
            rewards: rewards.clone(),
            claimed: false,
            claimed_at: None,
            created_at: now,
            expires_at,
        });
    }

    let first_id = mails[0].id.clone();
    state.store.create_personal_mails(mails.clone()).await?;
    state
        .ws_hub
        .push_inbox_notification(Some(&recipients), &first_id, title, false)
        .await;

    state
        .record_audit(
            &admin,
            if mode == "rank_tier" {
                "admin.mail.rank_tier_send"
            } else {
                "admin.mail.personal_send"
            },
            Some(first_id),
            json!({
                "target_type": mode,
                "rank_tier": req.rank_tier,
                "recipient_count": recipients.len(),
                "title": title,
                "rewards": rewards,
            }),
        )
        .await?;

    Ok((
        StatusCode::CREATED,
        Json(json!({
            "is_global": false,
            "target_type": mode,
            "sent_count": mails.len(),
            "mails": mails,
        })),
    ))
}

// ============================================================================
// 6. ADVANCED GIFTCODES (AUTO 8–12 CHAR OR CUSTOM, LIMITS, TOGGLE, REDEMPTION REPORT)
// ============================================================================

#[derive(Debug, Deserialize)]
pub struct AdminPaginationQuery {
    pub page: Option<u64>,
    pub limit: Option<u64>,
}

pub async fn admin_list_giftcodes(
    State(state): State<AppState>,
    AdminUser(_admin): AdminUser,
    Query(q): Query<AdminPaginationQuery>,
) -> AppResult<Json<Value>> {
    let page = q.page.unwrap_or(1).max(1);
    let limit = q.limit.unwrap_or(50).clamp(1, 500);
    let (codes, total) = state.store.list_giftcodes(page, limit).await?;
    Ok(Json(json!({
        "page": page,
        "limit": limit,
        "total": total,
        "giftcodes": codes,
    })))
}

#[derive(Debug, Deserialize)]
pub struct AdminCreateGiftcodeQuery {
    pub format: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct AdminCreateGiftcodeRequest {
    pub code: Option<String>,
    #[serde(default)]
    pub auto_generate: bool,
    /// Auto-generated code length (clamped `8..=12`, default `10`).
    pub code_length: Option<usize>,
    pub batch_count: Option<u32>,
    pub prefix: Option<String>,
    pub title: Option<String>,
    pub rewards: RewardBundle,
    pub max_uses: Option<u32>,
    pub per_user_limit: Option<u32>,
    pub expires_at: Option<DateTime<Utc>>,
    pub expires_in_hours: Option<i64>,
}

fn generate_random_giftcode(prefix: Option<&str>, target_len: usize) -> String {
    let len = target_len.clamp(8, 12);
    let mut rng = rand::thread_rng();
    let clean_prefix = prefix
        .map(|p| {
            p.trim()
                .chars()
                .filter(|c| c.is_ascii_alphanumeric())
                .collect::<String>()
                .to_uppercase()
        })
        .filter(|p| !p.is_empty());

    if let Some(pref) = clean_prefix {
        let prefix_part: String = pref.chars().take(len.saturating_sub(4).max(2)).collect();
        let rem = len.saturating_sub(prefix_part.len()).max(4);
        let suffix: String = (&mut rng)
            .sample_iter(&Alphanumeric)
            .take(rem)
            .map(char::from)
            .collect::<String>()
            .to_uppercase();
        format!("{prefix_part}{suffix}")
    } else {
        (&mut rng)
            .sample_iter(&Alphanumeric)
            .take(len)
            .map(char::from)
            .collect::<String>()
            .to_uppercase()
    }
}

pub async fn admin_create_giftcodes(
    State(state): State<AppState>,
    AdminUser(admin): AdminUser,
    Query(q): Query<AdminCreateGiftcodeQuery>,
    Json(req): Json<AdminCreateGiftcodeRequest>,
) -> AppResult<Response> {
    let now = Utc::now();
    let expires_at = req.expires_at.or_else(|| {
        req.expires_in_hours
            .filter(|&h| h > 0)
            .map(|h| now + Duration::hours(h))
    });
    let max_uses = req.max_uses.unwrap_or(1).max(1);
    let per_user_limit = req.per_user_limit.unwrap_or(1).max(1).min(max_uses);
    let code_length = req.code_length.unwrap_or(10).clamp(8, 12);
    let title = req
        .title
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .unwrap_or("ELEMENTA Giftcode")
        .to_string();

    let records: Vec<GiftcodeRecord> = if let Some(count) = req.batch_count {
        if !(1..=500).contains(&count) {
            return Err(AppError::bad_request(
                "batch_count must be between 1 and 500",
            ));
        }
        let mut out = Vec::with_capacity(count as usize);
        for _ in 0..count {
            let generated = generate_random_giftcode(req.prefix.as_deref(), code_length);
            out.push(GiftcodeRecord {
                code: generated,
                title: title.clone(),
                rewards: req.rewards.clone(),
                max_uses,
                per_user_limit,
                used_count: 0,
                active: true,
                expires_at,
                created_by: admin.email.clone(),
                created_at: now,
            });
        }
        out
    } else if req.auto_generate || req.code.as_deref().is_none_or(|s| s.trim().is_empty()) {
        let generated = generate_random_giftcode(req.prefix.as_deref(), code_length);
        vec![GiftcodeRecord {
            code: generated,
            title,
            rewards: req.rewards.clone(),
            max_uses,
            per_user_limit,
            used_count: 0,
            active: true,
            expires_at,
            created_by: admin.email.clone(),
            created_at: now,
        }]
    } else {
        let code = req
            .code
            .as_deref()
            .map(|s| s.trim().to_uppercase())
            .filter(|s| s.len() >= 3 && s.len() <= 64)
            .ok_or_else(|| {
                AppError::bad_request("Provide 'code' (3..=64 chars), 'auto_generate: true', or 'batch_count'")
            })?;
        vec![GiftcodeRecord {
            code,
            title,
            rewards: req.rewards.clone(),
            max_uses,
            per_user_limit,
            used_count: 0,
            active: true,
            expires_at,
            created_by: admin.email.clone(),
            created_at: now,
        }]
    };

    state.store.create_giftcodes(records.clone()).await?;

    let mut csv = String::from("code,title,max_uses,elc,atm,atom_dust,expires_at\n");
    for r in &records {
        let exp = r.expires_at.map(|d| d.to_rfc3339()).unwrap_or_default();
        csv.push_str(&format!(
            "{},\"{}\",{},{},{},{},{}\n",
            r.code,
            r.title.replace('"', "\"\""),
            r.max_uses,
            r.rewards.elc,
            r.rewards.atm,
            r.rewards.atom_dust,
            exp
        ));
    }

    state
        .record_audit(
            &admin,
            "admin.giftcodes.create",
            records.first().map(|r| r.code.clone()),
            json!({
                "count": records.len(),
                "max_uses": max_uses,
                "per_user_limit": per_user_limit,
                "rewards": req.rewards,
            }),
        )
        .await?;

    if q.format
        .as_deref()
        .is_some_and(|f| f.eq_ignore_ascii_case("csv"))
    {
        return Ok((
            StatusCode::CREATED,
            [(CONTENT_TYPE, "text/csv; charset=utf-8")],
            csv,
        )
            .into_response());
    }

    Ok((
        StatusCode::CREATED,
        Json(json!({
            "count": records.len(),
            "giftcodes": records,
            "csv": csv,
        })),
    )
        .into_response())
}

#[derive(Debug, Deserialize)]
pub struct AdminPatchGiftcodeRequest {
    pub active: Option<bool>,
    pub max_uses: Option<u32>,
    pub expires_at: Option<Option<DateTime<Utc>>>,
}

pub async fn admin_patch_giftcode(
    State(state): State<AppState>,
    AdminUser(admin): AdminUser,
    Path(code): Path<String>,
    Json(req): Json<AdminPatchGiftcodeRequest>,
) -> AppResult<Json<Value>> {
    let updated = state
        .store
        .update_giftcode(&code, req.active, req.max_uses, req.expires_at)
        .await?;

    state
        .record_audit(
            &admin,
            "admin.giftcodes.update",
            Some(updated.code.clone()),
            json!({
                "active": updated.active,
                "max_uses": updated.max_uses,
                "expires_at": updated.expires_at,
            }),
        )
        .await?;

    Ok(Json(json!({ "giftcode": updated })))
}

/// Redemption report showing every player who redeemed a given giftcode + timestamp.
pub async fn admin_giftcode_redemptions(
    State(state): State<AppState>,
    AdminUser(_admin): AdminUser,
    Path(code): Path<String>,
    Query(q): Query<AdminPaginationQuery>,
) -> AppResult<Json<Value>> {
    let norm = code.trim().to_uppercase();
    let page = q.page.unwrap_or(1).max(1);
    let limit = q.limit.unwrap_or(50).clamp(1, 500);
    let (redemptions, total) = state
        .store
        .list_giftcode_redemptions(&norm, page, limit)
        .await?;

    Ok(Json(json!({
        "code": norm,
        "page": page,
        "limit": limit,
        "total": total,
        "redemptions": redemptions,
    })))
}

// ============================================================================
// 7. LIVE-OPS CONTENT CRUD (CARDS, ARCHETYPE DECKS, MOBA HEROES, SHOP ITEMS)
// ============================================================================

pub async fn admin_list_live_cards(
    State(state): State<AppState>,
    AdminUser(_admin): AdminUser,
) -> AppResult<Json<Value>> {
    let cards = state.store.list_live_cards().await?;
    Ok(Json(json!({ "count": cards.len(), "cards": cards })))
}

pub async fn admin_upsert_live_card(
    State(state): State<AppState>,
    AdminUser(admin): AdminUser,
    Json(mut card): Json<LiveCardRecord>,
) -> AppResult<Json<Value>> {
    card.id = card.id.trim().to_string();
    if card.id.is_empty() || card.name_vi.trim().is_empty() {
        return Err(AppError::bad_request("card id and name_vi are required"));
    }
    card.updated_at = Utc::now();
    let saved = state.store.upsert_live_card(card).await?;
    state.cache.invalidate_all_content().await;
    state
        .record_audit(
            &admin,
            "admin.content.card.upsert",
            Some(saved.id.clone()),
            json!({ "name_vi": saved.name_vi, "atk": saved.atk, "hp": saved.hp }),
        )
        .await?;
    Ok(Json(json!({ "card": saved })))
}

pub async fn admin_delete_live_card(
    State(state): State<AppState>,
    AdminUser(admin): AdminUser,
    Path(card_id): Path<String>,
) -> AppResult<Json<Value>> {
    let deleted = state.store.delete_live_card(&card_id).await?;
    state.cache.invalidate_all_content().await;
    state
        .record_audit(
            &admin,
            "admin.content.card.delete",
            Some(card_id.clone()),
            json!({ "deleted": deleted }),
        )
        .await?;
    Ok(Json(json!({ "deleted": deleted, "id": card_id })))
}

pub async fn admin_list_live_decks(
    State(state): State<AppState>,
    AdminUser(_admin): AdminUser,
) -> AppResult<Json<Value>> {
    let decks = state.store.list_live_decks().await?;
    Ok(Json(json!({ "count": decks.len(), "decks": decks })))
}

pub async fn admin_upsert_live_deck(
    State(state): State<AppState>,
    AdminUser(admin): AdminUser,
    Json(mut deck): Json<LiveDeckRecord>,
) -> AppResult<Json<Value>> {
    deck.id = deck.id.trim().to_string();
    if deck.id.is_empty() || deck.name_vi.trim().is_empty() {
        return Err(AppError::bad_request("deck id and name_vi are required"));
    }
    deck.updated_at = Utc::now();
    let saved = state.store.upsert_live_deck(deck).await?;
    state.cache.invalidate_all_content().await;
    state
        .record_audit(
            &admin,
            "admin.content.deck.upsert",
            Some(saved.id.clone()),
            json!({ "name_vi": saved.name_vi, "card_count": saved.card_ids.len() }),
        )
        .await?;
    Ok(Json(json!({ "deck": saved })))
}

pub async fn admin_delete_live_deck(
    State(state): State<AppState>,
    AdminUser(admin): AdminUser,
    Path(deck_id): Path<String>,
) -> AppResult<Json<Value>> {
    let deleted = state.store.delete_live_deck(&deck_id).await?;
    state.cache.invalidate_all_content().await;
    state
        .record_audit(
            &admin,
            "admin.content.deck.delete",
            Some(deck_id.clone()),
            json!({ "deleted": deleted }),
        )
        .await?;
    Ok(Json(json!({ "deleted": deleted, "id": deck_id })))
}

pub async fn admin_list_live_heroes(
    State(state): State<AppState>,
    AdminUser(_admin): AdminUser,
) -> AppResult<Json<Value>> {
    let heroes = state.store.list_live_heroes().await?;
    Ok(Json(json!({ "count": heroes.len(), "heroes": heroes })))
}

pub async fn admin_upsert_live_hero(
    State(state): State<AppState>,
    AdminUser(admin): AdminUser,
    Json(mut hero): Json<LiveHeroRecord>,
) -> AppResult<Json<Value>> {
    hero.id = hero.id.trim().to_string();
    if hero.id.is_empty() || hero.name_vi.trim().is_empty() {
        return Err(AppError::bad_request("hero id and name_vi are required"));
    }
    hero.updated_at = Utc::now();
    let saved = state.store.upsert_live_hero(hero).await?;
    state.cache.invalidate_all_content().await;
    state
        .record_audit(
            &admin,
            "admin.content.hero.upsert",
            Some(saved.id.clone()),
            json!({ "name_vi": saved.name_vi, "max_hp": saved.max_hp }),
        )
        .await?;
    Ok(Json(json!({ "hero": saved })))
}

pub async fn admin_delete_live_hero(
    State(state): State<AppState>,
    AdminUser(admin): AdminUser,
    Path(hero_id): Path<String>,
) -> AppResult<Json<Value>> {
    let deleted = state.store.delete_live_hero(&hero_id).await?;
    state.cache.invalidate_all_content().await;
    state
        .record_audit(
            &admin,
            "admin.content.hero.delete",
            Some(hero_id.clone()),
            json!({ "deleted": deleted }),
        )
        .await?;
    Ok(Json(json!({ "deleted": deleted, "id": hero_id })))
}

pub async fn admin_list_live_shop_items(
    State(state): State<AppState>,
    AdminUser(_admin): AdminUser,
) -> AppResult<Json<Value>> {
    let items = state.store.list_live_shop_items().await?;
    Ok(Json(json!({ "count": items.len(), "items": items })))
}

pub async fn admin_upsert_live_shop_item(
    State(state): State<AppState>,
    AdminUser(admin): AdminUser,
    Json(mut item): Json<LiveShopItemRecord>,
) -> AppResult<Json<Value>> {
    item.id = item.id.trim().to_string();
    if item.id.is_empty() || item.name_vi.trim().is_empty() {
        return Err(AppError::bad_request("shop item id and name_vi are required"));
    }
    item.updated_at = Utc::now();
    let saved = state.store.upsert_live_shop_item(item).await?;
    state.cache.invalidate_all_content().await;
    state
        .record_audit(
            &admin,
            "admin.content.shop_item.upsert",
            Some(saved.id.clone()),
            json!({ "name_vi": saved.name_vi, "price": saved.price, "currency": saved.currency }),
        )
        .await?;
    Ok(Json(json!({ "item": saved })))
}

pub async fn admin_delete_live_shop_item(
    State(state): State<AppState>,
    AdminUser(admin): AdminUser,
    Path(item_id): Path<String>,
) -> AppResult<Json<Value>> {
    let deleted = state.store.delete_live_shop_item(&item_id).await?;
    state.cache.invalidate_all_content().await;
    state
        .record_audit(
            &admin,
            "admin.content.shop_item.delete",
            Some(item_id.clone()),
            json!({ "deleted": deleted }),
        )
        .await?;
    Ok(Json(json!({ "deleted": deleted, "id": item_id })))
}

// ============================================================================
// 8. LIVE BALANCE OVERRIDES & HOT CONFIG (ZERO REDEPLOY)
// ============================================================================

pub async fn admin_get_balance(
    State(state): State<AppState>,
    AdminUser(_admin): AdminUser,
) -> AppResult<Json<Value>> {
    let cfg = state.get_runtime_config().await?;
    Ok(Json(json!({
        "card_balance_overrides": cfg.card_balance_overrides,
        "hero_balance_overrides": cfg.hero_balance_overrides,
        "pack_rate_overrides": cfg.pack_rate_overrides,
        "booster_rate_override": cfg.booster_rate_override,
        "shop_price_overrides": cfg.shop_price_overrides,
        "updated_at": cfg.updated_at,
    })))
}

#[derive(Debug, Deserialize)]
pub struct AdminPatchBalanceRequest {
    pub card_balance_overrides: Option<HashMap<String, CardBalanceOverride>>,
    pub hero_balance_overrides: Option<HashMap<String, HeroBalanceOverride>>,
    pub pack_rate_overrides: Option<HashMap<String, BoosterDropRates>>,
    pub booster_rate_override: Option<Option<BoosterDropRates>>,
    pub shop_price_overrides: Option<HashMap<String, u32>>,
}

pub async fn admin_patch_balance(
    State(state): State<AppState>,
    AdminUser(admin): AdminUser,
    Json(req): Json<AdminPatchBalanceRequest>,
) -> AppResult<Json<Value>> {
    let mut cfg = state.store.get_runtime_config().await?;

    if let Some(cards) = req.card_balance_overrides {
        cfg.card_balance_overrides = cards;
    }
    if let Some(heroes) = req.hero_balance_overrides {
        cfg.hero_balance_overrides = heroes;
    }
    if let Some(pack_rates) = req.pack_rate_overrides {
        for (pid, rates) in &pack_rates {
            if rates.total_bps() != 10_000 {
                return Err(AppError::bad_request(format!(
                    "pack_rate_overrides['{pid}'] bps weights must sum to exactly 10000"
                )));
            }
        }
        cfg.pack_rate_overrides = pack_rates;
    }
    if let Some(rates_opt) = req.booster_rate_override {
        if let Some(rates) = rates_opt {
            if rates.total_bps() != 10_000 {
                return Err(AppError::bad_request(
                    "booster_rate_override bps weights must sum to exactly 10000",
                ));
            }
        }
        cfg.booster_rate_override = rates_opt;
    }
    if let Some(prices) = req.shop_price_overrides {
        cfg.shop_price_overrides = prices;
    }
    cfg.updated_at = Utc::now();

    state.store.save_runtime_config(&cfg).await?;
    state.cache.invalidate_all_content().await;

    state
        .record_audit(
            &admin,
            "admin.balance.update",
            Some("live_balance".to_string()),
            json!({
                "card_overrides_count": cfg.card_balance_overrides.len(),
                "hero_overrides_count": cfg.hero_balance_overrides.len(),
                "pack_rate_overrides": cfg.pack_rate_overrides,
            }),
        )
        .await?;

    Ok(Json(json!({
        "card_balance_overrides": cfg.card_balance_overrides,
        "hero_balance_overrides": cfg.hero_balance_overrides,
        "pack_rate_overrides": cfg.pack_rate_overrides,
        "booster_rate_override": cfg.booster_rate_override,
        "shop_price_overrides": cfg.shop_price_overrides,
        "updated_at": cfg.updated_at,
    })))
}

pub async fn admin_get_config(
    State(state): State<AppState>,
    AdminUser(_admin): AdminUser,
) -> AppResult<Json<Value>> {
    let cfg = state.get_runtime_config().await?;
    Ok(Json(json!({ "config": cfg })))
}

#[derive(Debug, Deserialize)]
pub struct AdminPatchConfigRequest {
    pub x2_reward_event: Option<bool>,
    pub x2_event_label: Option<String>,
    pub shop_price_overrides: Option<HashMap<String, u32>>,
    pub booster_rate_override: Option<Option<BoosterDropRates>>,
    pub pack_rate_overrides: Option<HashMap<String, BoosterDropRates>>,
    pub card_balance_overrides: Option<HashMap<String, CardBalanceOverride>>,
    pub hero_balance_overrides: Option<HashMap<String, HeroBalanceOverride>>,
    pub maintenance_notice: Option<Option<String>>,
}

pub async fn admin_patch_config(
    State(state): State<AppState>,
    AdminUser(admin): AdminUser,
    Json(req): Json<AdminPatchConfigRequest>,
) -> AppResult<Json<Value>> {
    let mut cfg = state.store.get_runtime_config().await?;

    if let Some(x2) = req.x2_reward_event {
        cfg.x2_reward_event = x2;
    }
    if let Some(label) = req.x2_event_label {
        cfg.x2_event_label = label;
    }
    if let Some(overrides) = req.shop_price_overrides {
        cfg.shop_price_overrides = overrides;
    }
    if let Some(rates_opt) = req.booster_rate_override {
        if let Some(rates) = rates_opt {
            if rates.total_bps() != 10_000 {
                return Err(AppError::bad_request(
                    "booster_rate_override bps weights must sum to exactly 10000",
                ));
            }
        }
        cfg.booster_rate_override = rates_opt;
    }
    if let Some(pack_rates) = req.pack_rate_overrides {
        for (pid, rates) in &pack_rates {
            if rates.total_bps() != 10_000 {
                return Err(AppError::bad_request(format!(
                    "pack_rate_overrides['{pid}'] bps weights must sum to exactly 10000"
                )));
            }
        }
        cfg.pack_rate_overrides = pack_rates;
    }
    if let Some(cards) = req.card_balance_overrides {
        cfg.card_balance_overrides = cards;
    }
    if let Some(heroes) = req.hero_balance_overrides {
        cfg.hero_balance_overrides = heroes;
    }
    if let Some(notice) = req.maintenance_notice {
        cfg.maintenance_notice = notice;
    }
    cfg.updated_at = Utc::now();

    state.store.save_runtime_config(&cfg).await?;
    state.cache.invalidate_all_content().await;

    state
        .record_audit(
            &admin,
            "admin.config.update",
            Some("runtime_config".to_string()),
            json!({
                "x2_reward_event": cfg.x2_reward_event,
                "shop_price_overrides": cfg.shop_price_overrides,
                "booster_rate_override": cfg.booster_rate_override,
            }),
        )
        .await?;

    Ok(Json(json!({ "config": cfg })))
}

// ============================================================================
// 9. IMMUTABLE ADMIN AUDIT LOGS (FILTERABLE)
// ============================================================================

#[derive(Debug, Deserialize)]
pub struct AdminAuditQuery {
    pub page: Option<u64>,
    pub limit: Option<u64>,
    pub action: Option<String>,
    pub actor: Option<String>,
}

pub async fn admin_list_audit_logs(
    State(state): State<AppState>,
    AdminUser(_admin): AdminUser,
    Query(q): Query<AdminAuditQuery>,
) -> AppResult<Json<Value>> {
    let page = q.page.unwrap_or(1).max(1);
    let limit = q.limit.unwrap_or(50).clamp(1, 200);
    let (logs, total) = state
        .store
        .list_audit_logs_filtered(q.action.as_deref(), q.actor.as_deref(), page, limit)
        .await?;
    Ok(Json(json!({
        "page": page,
        "limit": limit,
        "total": total,
        "logs": logs,
    })))
}
