use crate::auth::{hash_password, AdminUser};
use crate::error::{AppError, AppResult};
use crate::models::{
    GiftcodeRecord, GlobalMail, PersonalMail, RewardBundle, UserRecord, UserRole,
};
use crate::state::AppState;
use crate::storage::{EconomyMutationRequest, UserListFilter};
use axum::extract::{Path, Query, State};
use axum::http::{header::CONTENT_TYPE, StatusCode};
use axum::response::{IntoResponse, Response};
use axum::Json;
use chrono::{DateTime, Duration, Utc};
use elementa_core::economy::BoosterDropRates;
use rand::distributions::Alphanumeric;
use rand::Rng;
use serde::Deserialize;
use serde_json::{json, Value};
use std::collections::HashMap;

// ============================================================================
// 1. ADMIN OVERVIEW DASHBOARD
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
    let gemini_health = state.gemini_pool.health_snapshot();
    let uptime_secs = (Utc::now() - state.started_at).num_seconds().max(0);

    Ok(Json(json!({
        "storage_backend": state.store.backend_name(),
        "storage_health": state.store.storage_health(),
        "uptime_secs": uptime_secs,
        "online_ccu": online_ccu,
        "active_matches": active_matches,
        "active_rooms": active_rooms,
        "gemini_pool": gemini_health,
        "x2_reward_event": runtime_cfg.x2_reward_event,
        "x2_event_label": runtime_cfg.x2_event_label,
        "economy": stats,
    })))
}

// ============================================================================
// 2. ADMIN USER MANAGEMENT (LIST, CREATE, EDIT, BAN, MUTE, PASSWORD RESET)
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
                "muted_until": target.muted_until,
                "password_reset": password_reset,
            }),
        )
        .await?;

    Ok(Json(json!({ "user": target.to_public() })))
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
            let z: u8 = tid
                .parse()
                .map_err(|_| AppError::bad_request("element target_id must be atomic number 1..=118"))?;
            if !(1..=118).contains(&z) {
                return Err(AppError::bad_request("Atomic number must be 1..=118"));
            }
            if !target.unlocked_elements.contains(&z) {
                target.unlocked_elements.push(z);
            }
        }
        ("revoke", "element") => {
            let z: u8 = tid
                .parse()
                .map_err(|_| AppError::bad_request("element target_id must be atomic number 1..=118"))?;
            target.unlocked_elements.retain(|&x| x != z);
        }
        ("grant", "hero" | "skin" | "theme" | "avatar_frame" | "item") => {
            if !target.owned_items.contains(&tid) {
                target.owned_items.push(tid.clone());
            }
        }
        ("revoke", "hero" | "skin" | "theme" | "avatar_frame" | "item") => {
            target.owned_items.retain(|x| x != &tid);
            // Reset equipped slot if revoked item was equipped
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
            if target.equipped.moba_skin == tid {
                target.equipped.moba_skin = "skin_default".to_string();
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
// 5. ADMIN MAIL SEND (PERSONAL 1..N OR GLOBAL BROADCAST + WS BADGE PUSH)
// ============================================================================

#[derive(Debug, Deserialize)]
pub struct AdminSendMailRequest {
    #[serde(default)]
    pub is_global: bool,
    pub user_ids: Option<Vec<String>>,
    pub title: String,
    pub body: String,
    pub rewards: Option<RewardBundle>,
    pub expires_in_hours: Option<i64>,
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

    if req.is_global {
        // Store strictly ONE GlobalMail record in `global_mails`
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
        // Push real-time WebSocket inbox badge notification to ALL online players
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
                "mail_id": mail_id,
                "mail": gm,
            })),
        ));
    }

    let recipients = req.user_ids.unwrap_or_default();
    if recipients.is_empty() {
        return Err(AppError::bad_request(
            "Provide non-empty user_ids for personal mail or set is_global: true",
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
            "admin.mail.personal_send",
            Some(first_id),
            json!({
                "recipient_count": recipients.len(),
                "recipients": recipients,
                "title": title,
                "rewards": rewards,
            }),
        )
        .await?;

    Ok((
        StatusCode::CREATED,
        Json(json!({
            "is_global": false,
            "sent_count": mails.len(),
            "mails": mails,
        })),
    ))
}

// ============================================================================
// 6. ADMIN GIFTCODES (LIST, CREATE MANUAL OR BATCH 10..500 + CSV EXPORT, PATCH)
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
    pub batch_count: Option<u32>,
    pub prefix: Option<String>,
    pub title: Option<String>,
    pub rewards: RewardBundle,
    pub max_uses: Option<u32>,
    pub expires_at: Option<DateTime<Utc>>,
    pub expires_in_hours: Option<i64>,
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
    let title = req
        .title
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .unwrap_or("ELEMENTA Giftcode")
        .to_string();

    let records: Vec<GiftcodeRecord> = if let Some(count) = req.batch_count {
        if !(10..=500).contains(&count) {
            return Err(AppError::bad_request(
                "batch_count must be between 10 and 500",
            ));
        }
        let prefix = req
            .prefix
            .as_deref()
            .map(|s| s.trim().to_uppercase())
            .filter(|s| !s.is_empty())
            .unwrap_or_else(|| "ELM".to_string());

        let mut rng = rand::thread_rng();
        let mut out = Vec::with_capacity(count as usize);
        for _ in 0..count {
            let suffix: String = (&mut rng)
                .sample_iter(&Alphanumeric)
                .take(8)
                .map(char::from)
                .collect::<String>()
                .to_uppercase();
            out.push(GiftcodeRecord {
                code: format!("{prefix}-{suffix}"),
                title: title.clone(),
                rewards: req.rewards.clone(),
                max_uses,
                used_count: 0,
                active: true,
                expires_at,
                created_by: admin.email.clone(),
                created_at: now,
            });
        }
        out
    } else {
        let code = req
            .code
            .as_deref()
            .map(|s| s.trim().to_uppercase())
            .filter(|s| s.len() >= 3 && s.len() <= 64)
            .ok_or_else(|| {
                AppError::bad_request("Provide 'code' (3..=64 chars) or 'batch_count' (10..=500)")
            })?;
        vec![GiftcodeRecord {
            code,
            title,
            rewards: req.rewards.clone(),
            max_uses,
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
        let exp = r
            .expires_at
            .map(|d| d.to_rfc3339())
            .unwrap_or_default();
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
                "rewards": req.rewards,
            }),
        )
        .await?;

    if q.format.as_deref().is_some_and(|f| f.eq_ignore_ascii_case("csv")) {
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

// ============================================================================
// 7. ADMIN HOT CONFIG & MOKA CACHE INVALIDATION
// ============================================================================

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
    if let Some(notice) = req.maintenance_notice {
        cfg.maintenance_notice = notice;
    }
    cfg.updated_at = Utc::now();

    state.store.save_runtime_config(&cfg).await?;
    // Immediately invalidate Moka cache so /catalog/shop and reward multipliers reflect new config!
    state.cache.invalidate_config_and_shop().await;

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
// 8. ADMIN AUDIT LOGS
// ============================================================================

pub async fn admin_list_audit_logs(
    State(state): State<AppState>,
    AdminUser(_admin): AdminUser,
    Query(q): Query<AdminPaginationQuery>,
) -> AppResult<Json<Value>> {
    let page = q.page.unwrap_or(1).max(1);
    let limit = q.limit.unwrap_or(50).clamp(1, 200);
    let (logs, total) = state.store.list_audit_logs(page, limit).await?;
    Ok(Json(json!({
        "page": page,
        "limit": limit,
        "total": total,
        "logs": logs,
    })))
}
