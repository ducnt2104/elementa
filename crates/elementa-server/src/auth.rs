use crate::config::ServerConfig;
use crate::error::{AppError, AppResult};
use crate::models::{UserRecord, UserRole};
use crate::state::AppState;
use crate::storage::StorageBackend;
use argon2::password_hash::rand_core::OsRng;
use argon2::password_hash::{PasswordHash, PasswordHasher, PasswordVerifier, SaltString};
use argon2::Argon2;
use axum::async_trait;
use axum::extract::FromRequestParts;
use axum::http::header::AUTHORIZATION;
use axum::http::request::Parts;
use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use base64::Engine;
use chrono::{Duration, Utc};
use hmac::{Hmac, Mac};
use serde::{Deserialize, Serialize};
use sha2::Sha256;
use subtle::ConstantTimeEq;

type HmacSha256 = Hmac<Sha256>;

/// Hash a plaintext password with pure-Rust Argon2id + random cryptographic salt.
pub fn hash_password(password: &str) -> AppResult<String> {
    let salt = SaltString::generate(&mut OsRng);
    Argon2::default()
        .hash_password(password.as_bytes(), &salt)
        .map(|h| h.to_string())
        .map_err(|e| AppError::Internal(format!("Argon2id hashing failed: {e}")))
}

/// Verify a plaintext password against an Argon2id PHC hash in constant time.
pub fn verify_password(password: &str, phc_hash: &str) -> bool {
    let Ok(parsed) = PasswordHash::new(phc_hash) else {
        return false;
    };
    Argon2::default()
        .verify_password(password.as_bytes(), &parsed)
        .is_ok()
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct JwtHeader {
    alg: String,
    typ: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct JwtClaims {
    pub sub: String,
    pub email: String,
    pub role: UserRole,
    pub iat: i64,
    pub exp: i64,
}

/// Issue a pure-Rust HS256 JWT (zero C/ring dependencies).
pub fn issue_jwt(user: &UserRecord, secret: &str, ttl_hours: i64) -> AppResult<String> {
    let now = Utc::now();
    let claims = JwtClaims {
        sub: user.id.clone(),
        email: user.email.clone(),
        role: user.role,
        iat: now.timestamp(),
        exp: (now + Duration::hours(ttl_hours)).timestamp(),
    };
    let header = JwtHeader {
        alg: "HS256".to_string(),
        typ: "JWT".to_string(),
    };
    let header_b64 = URL_SAFE_NO_PAD.encode(
        serde_json::to_vec(&header)
            .map_err(|e| AppError::Internal(format!("JWT header encode failed: {e}")))?,
    );
    let claims_b64 = URL_SAFE_NO_PAD.encode(
        serde_json::to_vec(&claims)
            .map_err(|e| AppError::Internal(format!("JWT claims encode failed: {e}")))?,
    );
    let signing_input = format!("{header_b64}.{claims_b64}");

    let mut mac = HmacSha256::new_from_slice(secret.as_bytes())
        .map_err(|e| AppError::Internal(format!("HMAC init failed: {e}")))?;
    mac.update(signing_input.as_bytes());
    let sig_b64 = URL_SAFE_NO_PAD.encode(mac.finalize().into_bytes());

    Ok(format!("{signing_input}.{sig_b64}"))
}

/// Verify an HS256 JWT using constant-time MAC equality and expiry enforcement.
pub fn verify_jwt(token: &str, secret: &str) -> AppResult<JwtClaims> {
    let parts: Vec<&str> = token.split('.').collect();
    if parts.len() != 3 {
        return Err(AppError::unauthorized("Malformed bearer token"));
    }
    let header_bytes = URL_SAFE_NO_PAD
        .decode(parts[0])
        .map_err(|_| AppError::unauthorized("Invalid token header encoding"))?;
    let header: JwtHeader = serde_json::from_slice(&header_bytes)
        .map_err(|_| AppError::unauthorized("Invalid token header"))?;
    if header.alg != "HS256" {
        return Err(AppError::unauthorized("Unsupported JWT algorithm"));
    }

    let provided_sig = URL_SAFE_NO_PAD
        .decode(parts[2])
        .map_err(|_| AppError::unauthorized("Invalid token signature encoding"))?;

    let signing_input = format!("{}.{}", parts[0], parts[1]);
    let mut mac = HmacSha256::new_from_slice(secret.as_bytes())
        .map_err(|e| AppError::Internal(format!("HMAC init failed: {e}")))?;
    mac.update(signing_input.as_bytes());
    let expected_sig = mac.finalize().into_bytes();

    if provided_sig.len() != expected_sig.len()
        || !bool::from(provided_sig.as_slice().ct_eq(expected_sig.as_slice()))
    {
        return Err(AppError::unauthorized("Invalid token signature"));
    }

    let claims_bytes = URL_SAFE_NO_PAD
        .decode(parts[1])
        .map_err(|_| AppError::unauthorized("Invalid token payload encoding"))?;
    let claims: JwtClaims = serde_json::from_slice(&claims_bytes)
        .map_err(|_| AppError::unauthorized("Invalid token claims"))?;

    if claims.exp <= Utc::now().timestamp() {
        return Err(AppError::unauthorized("Token has expired"));
    }

    Ok(claims)
}

/// Authenticate a bearer token and load the live user record from storage, checking bans.
pub async fn authenticate_token(state: &AppState, token: &str) -> AppResult<UserRecord> {
    let claims = verify_jwt(token, &state.config.jwt_secret)?;
    let user = state
        .store
        .get_user_by_id(&claims.sub)
        .await?
        .ok_or_else(|| AppError::unauthorized("User account no longer exists"))?;
    if user.banned {
        return Err(AppError::forbidden_code(
            "ACCOUNT_BANNED",
            user.ban_reason
                .unwrap_or_else(|| "Account has been banned by an administrator".to_string()),
        ));
    }
    Ok(user)
}

/// Axum extractor for any authenticated non-banned user.
#[derive(Debug, Clone)]
pub struct AuthUser(pub UserRecord);

#[async_trait]
impl FromRequestParts<AppState> for AuthUser {
    type Rejection = AppError;

    async fn from_request_parts(
        parts: &mut Parts,
        state: &AppState,
    ) -> Result<Self, Self::Rejection> {
        let auth_header = parts
            .headers
            .get(AUTHORIZATION)
            .and_then(|v| v.to_str().ok())
            .ok_or_else(|| AppError::unauthorized("Missing Authorization header"))?;

        let token = auth_header
            .strip_prefix("Bearer ")
            .or_else(|| auth_header.strip_prefix("bearer "))
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .ok_or_else(|| AppError::unauthorized("Expected Bearer token"))?;

        let user = authenticate_token(state, token).await?;
        Ok(AuthUser(user))
    }
}

/// Axum extractor requiring `admin` or `super_admin` role.
#[derive(Debug, Clone)]
pub struct AdminUser(pub UserRecord);

#[async_trait]
impl FromRequestParts<AppState> for AdminUser {
    type Rejection = AppError;

    async fn from_request_parts(
        parts: &mut Parts,
        state: &AppState,
    ) -> Result<Self, Self::Rejection> {
        let AuthUser(user) = AuthUser::from_request_parts(parts, state).await?;
        if !user.role.is_admin() {
            return Err(AppError::forbidden_code(
                "ADMIN_REQUIRED",
                "Administrator privileges required",
            ));
        }
        Ok(AdminUser(user))
    }
}

const PURGED_LEGACY_DEMO_EMAILS: [&str; 2] = ["admin@example", "admin@example.com"];

/// Idempotent startup cleanup removing forbidden legacy demo accounts (`admin@example`, `admin@example.com`).
pub async fn purge_legacy_demo_accounts(store: &dyn StorageBackend) -> AppResult<u64> {
    let mut removed = 0u64;
    for email in PURGED_LEGACY_DEMO_EMAILS {
        if store.delete_user_by_email(email).await? {
            removed += 1;
            tracing::warn!(email = %email, "Purged legacy demo account from users collection");
        }
    }
    Ok(removed)
}

/// Super Admin Bootstrap on server startup:
/// Reads `ADMIN_BOOTSTRAP_EMAIL`, `ADMIN_BOOTSTRAP_PASSWORD`, `ADMIN_BOOTSTRAP_NAME`.
/// - Refuses forbidden placeholder/demo emails (`admin@example`, `admin@example.com`).
/// - If user does not exist -> creates with `role: super_admin` + Argon2id password hash.
/// - If user exists -> guarantees `role == super_admin`.
///
/// Never hardcodes any password in source code.
pub async fn bootstrap_super_admin(
    store: &dyn StorageBackend,
    config: &ServerConfig,
) -> AppResult<()> {
    let Some(email) = config.admin_bootstrap_email.as_deref() else {
        return Ok(());
    };
    let email = email.trim().to_lowercase();
    if email.is_empty() || PURGED_LEGACY_DEMO_EMAILS.contains(&email.as_str()) {
        if !email.is_empty() {
            tracing::warn!(email = %email, "Refusing to bootstrap forbidden demo email");
        }
        return Ok(());
    }

    match store.get_user_by_email(&email).await? {
        Some(mut existing) => {
            let mut changed = false;
            if existing.role != UserRole::SuperAdmin {
                existing.role = UserRole::SuperAdmin;
                existing.banned = false;
                changed = true;
            }
            if existing.tutorial_completed != Some(true) {
                existing.tutorial_completed = Some(true);
                existing.tutorial_completed_at.get_or_insert_with(Utc::now);
                changed = true;
            }
            if changed {
                existing.updated_at = Utc::now();
                store.update_user(&existing).await?;
                tracing::info!(email = %email, "Ensured bootstrap account is super_admin with tutorialCompleted=true");
            }
        }
        None => {
            let Some(password) = config.admin_bootstrap_password.as_deref() else {
                tracing::warn!(
                    email = %email,
                    "ADMIN_BOOTSTRAP_EMAIL set without ADMIN_BOOTSTRAP_PASSWORD; skipping creation"
                );
                return Ok(());
            };
            if password.len() < 8 {
                tracing::warn!(
                    email = %email,
                    "ADMIN_BOOTSTRAP_PASSWORD must be >= 8 characters; skipping bootstrap creation"
                );
                return Ok(());
            }
            let hash = hash_password(password)?;
            let mut admin = UserRecord::new_player(
                email.clone(),
                config.admin_bootstrap_name.clone(),
                hash,
                UserRole::SuperAdmin,
            );
            admin.elc = 100_000;
            admin.atm = 25_000;
            admin.atom_dust = 10_000;
            admin.tutorial_completed = Some(true);
            admin.tutorial_completed_at = Some(Utc::now());
            store.create_user(&admin).await?;
            tracing::info!(email = %email, "Bootstrapped initial super_admin account");
        }
    }

    Ok(())
}
