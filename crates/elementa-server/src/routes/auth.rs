use crate::auth::{hash_password, issue_jwt, verify_password, AuthUser};
use crate::error::{AppError, AppResult};
use crate::models::{PublicUser, UserRecord, UserRole};
use crate::state::AppState;
use axum::extract::State;
use axum::http::StatusCode;
use axum::Json;
use chrono::Utc;
use serde::{Deserialize, Serialize};

#[derive(Debug, Deserialize)]
pub struct RegisterRequest {
    pub email: String,
    pub password: String,
    pub display_name: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct LoginRequest {
    pub email: String,
    pub password: String,
}

#[derive(Debug, Serialize)]
pub struct AuthResponse {
    pub token: String,
    pub user: PublicUser,
}

#[derive(Debug, Serialize)]
pub struct MeResponse {
    pub user: PublicUser,
}

pub async fn register(
    State(state): State<AppState>,
    Json(req): Json<RegisterRequest>,
) -> AppResult<(StatusCode, Json<AuthResponse>)> {
    let email = req.email.trim().to_lowercase();
    if !email.contains('@') || email.len() < 5 || email.len() > 160 {
        return Err(AppError::bad_request_code(
            "INVALID_EMAIL",
            "Please provide a valid email address",
        ));
    }
    if req.password.len() < 6 || req.password.len() > 128 {
        return Err(AppError::bad_request_code(
            "INVALID_PASSWORD",
            "Password must be between 6 and 128 characters",
        ));
    }
    let display_name = req
        .display_name
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(ToOwned::to_owned)
        .unwrap_or_else(|| {
            email
                .split('@')
                .next()
                .unwrap_or("Chemist")
                .to_string()
        });
    if display_name.len() > 48 {
        return Err(AppError::bad_request("Display name must be <= 48 characters"));
    }

    let password_hash = hash_password(&req.password)?;
    let user = UserRecord::new_player(email, display_name, password_hash, UserRole::User);
    state.store.create_user(&user).await?;

    let token = issue_jwt(&user, &state.config.jwt_secret, state.config.jwt_ttl_hours)?;
    state.cache.invalidate_leaderboard().await;

    Ok((
        StatusCode::CREATED,
        Json(AuthResponse {
            token,
            user: user.to_public(),
        }),
    ))
}

pub async fn login(
    State(state): State<AppState>,
    Json(req): Json<LoginRequest>,
) -> AppResult<Json<AuthResponse>> {
    let email = req.email.trim().to_lowercase();
    let mut user = state
        .store
        .get_user_by_email(&email)
        .await?
        .ok_or_else(|| AppError::unauthorized("Invalid email or password"))?;

    if !verify_password(&req.password, &user.password_hash) {
        return Err(AppError::unauthorized("Invalid email or password"));
    }
    if user.banned {
        return Err(AppError::forbidden_code(
            "ACCOUNT_BANNED",
            user.ban_reason
                .clone()
                .unwrap_or_else(|| "Account has been banned".to_string()),
        ));
    }

    if user.migrate_tutorial_if_needed() {
        let _ = state.store.update_user(&user).await;
    }

    let token = issue_jwt(&user, &state.config.jwt_secret, state.config.jwt_ttl_hours)?;
    Ok(Json(AuthResponse {
        token,
        user: user.to_public(),
    }))
}

pub async fn me(
    State(state): State<AppState>,
    AuthUser(mut user): AuthUser,
) -> AppResult<Json<MeResponse>> {
    if user.migrate_tutorial_if_needed() {
        let _ = state.store.update_user(&user).await;
    }
    Ok(Json(MeResponse {
        user: user.to_public(),
    }))
}

/// `PATCH /api/users/me/tutorial-complete`
/// Marks the authenticated user's onboarding tutorial as permanently completed in MongoDB/MemoryStore.
pub async fn complete_tutorial(
    State(state): State<AppState>,
    AuthUser(mut user): AuthUser,
) -> AppResult<Json<MeResponse>> {
    let now = Utc::now();
    user.tutorial_completed = Some(true);
    if user.tutorial_completed_at.is_none() {
        user.tutorial_completed_at = Some(now);
    }
    user.updated_at = now;
    state.store.update_user(&user).await?;
    Ok(Json(MeResponse {
        user: user.to_public(),
    }))
}
