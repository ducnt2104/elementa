use crate::auth::AuthUser;
use crate::error::{AppError, AppResult};
use crate::state::AppState;
use axum::extract::{Path, State};
use axum::Json;
use serde::Deserialize;
use serde_json::{json, Value};

pub async fn get_inbox(
    State(state): State<AppState>,
    AuthUser(user): AuthUser,
) -> AppResult<Json<Value>> {
    let items = state.store.list_inbox_for_user(&user.id).await?;
    let unclaimed_count = items.iter().filter(|m| !m.claimed).count();
    Ok(Json(json!({
        "count": items.len(),
        "unclaimed_count": unclaimed_count,
        "items": items,
    })))
}

#[derive(Debug, Default, Deserialize)]
pub struct ClaimMailRequest {
    pub idempotency_key: Option<String>,
}

pub async fn claim_mail(
    State(state): State<AppState>,
    AuthUser(user): AuthUser,
    Path(mail_id): Path<String>,
    body: Option<Json<ClaimMailRequest>>,
) -> AppResult<Json<Value>> {
    let runtime_cfg = state.get_runtime_config().await?;
    let idem = body
        .and_then(|Json(b)| b.idempotency_key)
        .filter(|s| !s.trim().is_empty())
        .unwrap_or_else(|| format!("mail_claim:{}:{}:{}", user.id, mail_id, uuid::Uuid::new_v4()));

    let res = state
        .store
        .claim_mail_atomic(
            &user.id,
            &mail_id,
            &idem,
            runtime_cfg.reward_multiplier(),
        )
        .await?;

    Ok(Json(json!({
        "mail_id": res.mail_id,
        "is_global": res.is_global,
        "rewards_applied": res.rewards_applied,
        "transaction": res.transaction,
        "user": res.user.to_public(),
    })))
}

pub async fn claim_all_mails(
    State(state): State<AppState>,
    AuthUser(user): AuthUser,
) -> AppResult<Json<Value>> {
    let runtime_cfg = state.get_runtime_config().await?;
    let res = state
        .store
        .claim_all_mails_atomic(&user.id, runtime_cfg.reward_multiplier())
        .await?;

    Ok(Json(json!({
        "claimed_count": res.claimed_count,
        "claimed_mail_ids": res.claimed_mail_ids,
        "total_rewards": res.total_rewards,
        "user": res.user.to_public(),
    })))
}

#[derive(Debug, Deserialize)]
pub struct RedeemGiftcodeRequest {
    pub code: String,
}

pub async fn redeem_giftcode(
    State(state): State<AppState>,
    AuthUser(user): AuthUser,
    Json(req): Json<RedeemGiftcodeRequest>,
) -> AppResult<Json<Value>> {
    let code = req.code.trim().to_uppercase();
    if code.is_empty() || code.len() > 64 {
        return Err(AppError::bad_request_code(
            "INVALID_GIFTCODE",
            "Please provide a valid giftcode",
        ));
    }

    let runtime_cfg = state.get_runtime_config().await?;
    let res = state
        .store
        .redeem_giftcode_atomic(&user.id, &code, runtime_cfg.reward_multiplier())
        .await?;

    Ok(Json(json!({
        "code": res.code,
        "title": res.title,
        "rewards_applied": res.rewards_applied,
        "transaction": res.transaction,
        "user": res.user.to_public(),
    })))
}
