use crate::error::{AppError, AppResult};
use crate::models::{
    AdminAuditLog, EconomyStats, EconomyTransaction, GiftcodeRecord, GiftcodeRedemption,
    GlobalMail, InboxItemView, LiveCardRecord, LiveDeckRecord, LiveHeroRecord, LiveShopItemRecord,
    MatchHistoryRecord, MatchReplayRecord, MatchSnapshotRecord, PersonalMail, RewardBundle,
    ServerRuntimeConfig, UserMailClaim, UserRecord,
};
use crate::storage::{
    validate_and_apply_mutation, ClaimAllResult, EconomyMutationRequest, EconomyMutationResult,
    GiftcodeRedeemResult, MailClaimResult, StorageBackend, UserListFilter,
};
use async_trait::async_trait;
use bson::{doc, Document};
use chrono::{DateTime, Utc};
use futures_util::TryStreamExt;
use mongodb::options::{ClientOptions, IndexOptions, ReturnDocument};
use mongodb::{Client, ClientSession, Collection, Database, IndexModel};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::time::Duration;

const CONFIG_DOC_ID: &str = "singleton_runtime_config";

/// Classify common MongoDB Atlas / driver connection failures into concrete remediation advice.
pub fn diagnose_mongo_error(error_msg: &str) -> Option<&'static str> {
    let lower = error_msg.to_ascii_lowercase();
    if lower.contains("received fatal alert: internalerror")
        || lower.contains("tlsv1 alert internal error")
        || lower.contains("alert number 80")
    {
        return Some(
            "MongoDB Atlas rejected the TLS handshake (fatal alert: InternalError). Add 0.0.0.0/0 (or Render static outbound IPs) to MongoDB Atlas -> Security -> Network Access -> IP Access List.",
        );
    }
    if lower.contains("authenticationfailed")
        || lower.contains("bad auth")
        || lower.contains("auth failed")
    {
        return Some(
            "MongoDB Atlas authentication failed. Verify the database username, URL-encoded password, and readWrite permissions in MONGODB_URI.",
        );
    }
    if lower.contains("invalid mongodb_uri") || lower.contains("invalid connection string") {
        return Some(
            "MONGODB_URI format is invalid. Copy the exact mongodb+srv:// URI from MongoDB Atlas without extra quotes or spaces.",
        );
    }
    if lower.contains("dnsresolve") || lower.contains("no records found") {
        return Some(
            "MongoDB SRV DNS resolution failed. Verify the cluster hostname in MONGODB_URI.",
        );
    }
    if lower.contains("server selection timeout") || lower.contains("no available servers") {
        return Some(
            "MongoDB server selection timed out. Check that the Atlas cluster is active (not paused) and that 0.0.0.0/0 is allowlisted in MongoDB Atlas -> Security -> Network Access.",
        );
    }
    None
}

/// Returns `true` for errors that will not resolve by retrying 1-2s later during startup
/// (e.g. Atlas IP allowlist TLS rejection, wrong credentials, or malformed URI).
pub fn is_likely_non_transient_startup_error(error_msg: &str) -> bool {
    let lower = error_msg.to_ascii_lowercase();
    lower.contains("received fatal alert: internalerror")
        || lower.contains("tlsv1 alert internal error")
        || lower.contains("authenticationfailed")
        || lower.contains("bad auth")
        || lower.contains("invalid mongodb_uri")
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct StoredRuntimeConfig {
    #[serde(rename = "_id")]
    id: String,
    config: ServerRuntimeConfig,
}

/// Real MongoDB Atlas production backend supporting:
/// - Auto-created unique & compound indexes on startup
/// - Multi-Document ACID Transactions (`ClientSession::start_transaction`) on Replica Sets / Atlas
/// - Automatic fallback to atomic `find_one_and_update` preconditions + unique index guards on standalone MongoDB
#[derive(Clone)]
pub struct MongoStore {
    client: Client,
    db: Database,
}

impl MongoStore {
    pub async fn connect(uri: &str, db_name: &str) -> AppResult<Self> {
        Self::connect_with_timeouts(
            uri,
            db_name,
            Duration::from_secs(10),
            Duration::from_secs(12),
        )
        .await
    }

    pub async fn connect_with_timeouts(
        uri: &str,
        db_name: &str,
        connect_timeout: Duration,
        server_selection_timeout: Duration,
    ) -> AppResult<Self> {
        let mut opts = ClientOptions::parse(uri)
            .await
            .map_err(|e| AppError::Internal(format!("Invalid MONGODB_URI: {e}")))?;
        opts.app_name = Some("elementa-v4-server".to_string());
        opts.connect_timeout.get_or_insert(connect_timeout);
        opts.server_selection_timeout
            .get_or_insert(server_selection_timeout);
        let client = Client::with_options(opts)
            .map_err(|e| AppError::Internal(format!("MongoDB client init failed: {e}")))?;
        let db = client.database(db_name);
        // Verify connectivity
        db.run_command(doc! { "ping": 1 }).await.map_err(|e| {
            let base = format!("MongoDB ping failed: {e}");
            if let Some(hint) = diagnose_mongo_error(&base) {
                AppError::Internal(format!("{base} | Hint: {hint}"))
            } else {
                AppError::Internal(base)
            }
        })?;

        let store = Self { client, db };
        store.ensure_indexes().await?;
        Ok(store)
    }

    fn users(&self) -> Collection<UserRecord> {
        self.db.collection("users")
    }

    fn transactions(&self) -> Collection<EconomyTransaction> {
        self.db.collection("economy_transactions")
    }

    fn personal_mails(&self) -> Collection<PersonalMail> {
        self.db.collection("personal_mails")
    }

    fn global_mails(&self) -> Collection<GlobalMail> {
        self.db.collection("global_mails")
    }

    fn user_mail_claims(&self) -> Collection<UserMailClaim> {
        self.db.collection("user_mail_claims")
    }

    fn giftcodes(&self) -> Collection<GiftcodeRecord> {
        self.db.collection("giftcodes")
    }

    fn giftcode_redemptions(&self) -> Collection<GiftcodeRedemption> {
        self.db.collection("giftcode_redemptions")
    }

    fn audit_logs(&self) -> Collection<AdminAuditLog> {
        self.db.collection("audit_logs")
    }

    fn cards_col(&self) -> Collection<LiveCardRecord> {
        self.db.collection("cards")
    }

    fn decks_col(&self) -> Collection<LiveDeckRecord> {
        self.db.collection("decks")
    }

    fn moba_heroes_col(&self) -> Collection<LiveHeroRecord> {
        self.db.collection("moba_heroes")
    }

    fn shop_items_col(&self) -> Collection<LiveShopItemRecord> {
        self.db.collection("shop_items")
    }

    fn matches_col(&self) -> Collection<MatchHistoryRecord> {
        self.db.collection("matches")
    }

    fn match_snapshots_col(&self) -> Collection<MatchSnapshotRecord> {
        self.db.collection("match_snapshots")
    }

    fn match_replays_col(&self) -> Collection<MatchReplayRecord> {
        self.db.collection("match_replays")
    }

    fn runtime_config_col(&self) -> Collection<StoredRuntimeConfig> {
        self.db.collection("server_config")
    }

    /// Detect whether a MongoDB error indicates duplicate key (E11000).
    fn is_duplicate_key_error(err: &mongodb::error::Error) -> bool {
        let msg = err.to_string();
        msg.contains("E11000") || msg.contains("duplicate key")
    }

    /// Detect whether a MongoDB server is standalone (no replica set -> transactions unsupported).
    fn is_txn_unsupported(err: &mongodb::error::Error) -> bool {
        let msg = err.to_string();
        msg.contains("Transaction numbers are only allowed on a replica set")
            || msg.contains("IllegalOperation")
            || msg.contains("code 20")
    }

    async fn try_start_txn(&self) -> AppResult<Option<ClientSession>> {
        let mut session = self
            .client
            .start_session()
            .await
            .map_err(|e| AppError::Internal(format!("MongoDB start_session failed: {e}")))?;
        match session.start_transaction().await {
            Ok(()) => Ok(Some(session)),
            Err(e) if Self::is_txn_unsupported(&e) => Ok(None),
            Err(e) => Err(AppError::Internal(format!(
                "MongoDB start_transaction failed: {e}"
            ))),
        }
    }

    async fn apply_economy_mutation_standalone(
        &self,
        req: EconomyMutationRequest,
    ) -> AppResult<EconomyMutationResult> {
        if let Some(existing_tx) = self
            .transactions()
            .find_one(doc! { "idempotency_key": &req.idempotency_key })
            .await
            .map_err(|e| AppError::Internal(format!("MongoDB lookup failed: {e}")))?
        {
            let user = self
                .get_user_by_id(&req.user_id)
                .await?
                .ok_or_else(|| AppError::not_found("User not found"))?;
            return Ok(EconomyMutationResult {
                user,
                transaction: existing_tx,
                idempotent_replay: true,
            });
        }

        // Atomic precondition guard on negative currency deltas
        let mut filter = doc! { "id": &req.user_id };
        if req.delta_elc < 0 {
            filter.insert("elc", doc! { "$gte": -req.delta_elc });
        }
        if req.delta_atm < 0 {
            filter.insert("atm", doc! { "$gte": -req.delta_atm });
        }
        if req.delta_dust < 0 {
            filter.insert("atom_dust", doc! { "$gte": -req.delta_dust });
        }

        let current = self
            .get_user_by_id(&req.user_id)
            .await?
            .ok_or_else(|| AppError::not_found("User not found"))?;
        let mut mutated = current.clone();
        validate_and_apply_mutation(&mut mutated, &req)?;

        let mutated_doc = bson::to_document(&mutated)
            .map_err(|e| AppError::Internal(format!("BSON encode error: {e}")))?;
        let updated = self
            .users()
            .find_one_and_update(filter, doc! { "$set": mutated_doc })
            .return_document(ReturnDocument::After)
            .await
            .map_err(|e| AppError::Internal(format!("MongoDB atomic update failed: {e}")))?
            .ok_or_else(|| {
                AppError::bad_request_code(
                    "INSUFFICIENT_BALANCE",
                    "Concurrent balance guard prevented negative balance",
                )
            })?;

        let tx = EconomyTransaction {
            id: uuid::Uuid::new_v4().to_string(),
            user_id: updated.id.clone(),
            idempotency_key: req.idempotency_key,
            kind: req.kind,
            delta_elc: req.delta_elc,
            delta_atm: req.delta_atm,
            delta_dust: req.delta_dust,
            balance_elc: updated.elc,
            balance_atm: updated.atm,
            balance_dust: updated.atom_dust,
            ref_id: req.ref_id,
            note: req.note,
            created_at: Utc::now(),
        };

        if let Err(e) = self.transactions().insert_one(&tx).await {
            if Self::is_duplicate_key_error(&e) {
                return Err(AppError::conflict(
                    "IDEMPOTENCY_CONFLICT",
                    "Duplicate idempotency key",
                ));
            }
            return Err(AppError::Internal(format!("MongoDB ledger write failed: {e}")));
        }

        Ok(EconomyMutationResult {
            user: updated,
            transaction: tx,
            idempotent_replay: false,
        })
    }
}

#[async_trait]
impl StorageBackend for MongoStore {
    fn backend_name(&self) -> &'static str {
        "mongodb"
    }

    async fn ensure_indexes(&self) -> AppResult<()> {
        let unique = IndexOptions::builder().unique(true).build();

        self.users()
            .create_indexes([
                IndexModel::builder()
                    .keys(doc! { "email": 1 })
                    .options(unique.clone())
                    .build(),
                IndexModel::builder()
                    .keys(doc! { "id": 1 })
                    .options(unique.clone())
                    .build(),
                IndexModel::builder()
                    .keys(doc! { "rank_mmr": -1, "wins": -1 })
                    .build(),
                IndexModel::builder()
                    .keys(doc! { "role": 1, "banned": 1, "created_at": -1 })
                    .build(),
            ])
            .await
            .map_err(|e| AppError::Internal(format!("Failed creating users indexes: {e}")))?;

        self.cards_col()
            .create_indexes([
                IndexModel::builder()
                    .keys(doc! { "id": 1 })
                    .options(unique.clone())
                    .build(),
                IndexModel::builder()
                    .keys(doc! { "kind": 1, "rarity": 1, "updated_at": -1 })
                    .build(),
            ])
            .await
            .map_err(|e| AppError::Internal(format!("Failed creating cards indexes: {e}")))?;

        self.decks_col()
            .create_indexes([
                IndexModel::builder()
                    .keys(doc! { "id": 1 })
                    .options(unique.clone())
                    .build(),
                IndexModel::builder()
                    .keys(doc! { "owner_id": 1, "updated_at": -1 })
                    .build(),
            ])
            .await
            .map_err(|e| AppError::Internal(format!("Failed creating decks indexes: {e}")))?;

        self.moba_heroes_col()
            .create_indexes([
                IndexModel::builder()
                    .keys(doc! { "id": 1 })
                    .options(unique.clone())
                    .build(),
                IndexModel::builder()
                    .keys(doc! { "role": 1, "active": 1 })
                    .build(),
            ])
            .await
            .map_err(|e| AppError::Internal(format!("Failed creating moba_heroes indexes: {e}")))?;

        self.shop_items_col()
            .create_indexes([
                IndexModel::builder()
                    .keys(doc! { "id": 1 })
                    .options(unique.clone())
                    .build(),
                IndexModel::builder()
                    .keys(doc! { "category": 1, "active": 1, "price": 1 })
                    .build(),
            ])
            .await
            .map_err(|e| AppError::Internal(format!("Failed creating shop_items indexes: {e}")))?;

        self.matches_col()
            .create_indexes([
                IndexModel::builder()
                    .keys(doc! { "match_id": 1 })
                    .options(unique.clone())
                    .build(),
                IndexModel::builder()
                    .keys(doc! { "player_ids": 1, "ended_at": -1 })
                    .build(),
                IndexModel::builder()
                    .keys(doc! { "mode": 1, "ended_at": -1 })
                    .build(),
            ])
            .await
            .map_err(|e| AppError::Internal(format!("Failed creating matches indexes: {e}")))?;

        self.match_snapshots_col()
            .create_indexes([
                IndexModel::builder()
                    .keys(doc! { "user_id": 1, "mode": 1 })
                    .options(unique.clone())
                    .build(),
                IndexModel::builder()
                    .keys(doc! { "updated_at": -1 })
                    .build(),
            ])
            .await
            .map_err(|e| {
                AppError::Internal(format!("Failed creating match_snapshots indexes: {e}"))
            })?;

        self.match_replays_col()
            .create_indexes([
                IndexModel::builder()
                    .keys(doc! { "id": 1 })
                    .options(unique.clone())
                    .build(),
                IndexModel::builder()
                    .keys(doc! { "user_id": 1, "created_at": -1 })
                    .build(),
                IndexModel::builder()
                    .keys(doc! { "mode": 1, "created_at": -1 })
                    .build(),
            ])
            .await
            .map_err(|e| {
                AppError::Internal(format!("Failed creating match_replays indexes: {e}"))
            })?;

        self.transactions()
            .create_indexes([
                IndexModel::builder()
                    .keys(doc! { "idempotency_key": 1 })
                    .options(unique.clone())
                    .build(),
                IndexModel::builder()
                    .keys(doc! { "user_id": 1, "created_at": -1 })
                    .build(),
            ])
            .await
            .map_err(|e| {
                AppError::Internal(format!("Failed creating economy_transactions indexes: {e}"))
            })?;

        self.personal_mails()
            .create_indexes([
                IndexModel::builder()
                    .keys(doc! { "id": 1 })
                    .options(unique.clone())
                    .build(),
                IndexModel::builder()
                    .keys(doc! { "user_id": 1, "created_at": -1 })
                    .build(),
            ])
            .await
            .map_err(|e| {
                AppError::Internal(format!("Failed creating personal_mails indexes: {e}"))
            })?;

        self.global_mails()
            .create_indexes([
                IndexModel::builder()
                    .keys(doc! { "id": 1 })
                    .options(unique.clone())
                    .build(),
                IndexModel::builder()
                    .keys(doc! { "created_at": -1 })
                    .build(),
            ])
            .await
            .map_err(|e| AppError::Internal(format!("Failed creating global_mails indexes: {e}")))?;

        self.user_mail_claims()
            .create_index(
                IndexModel::builder()
                    .keys(doc! { "user_id": 1, "mail_id": 1 })
                    .options(unique.clone())
                    .build(),
            )
            .await
            .map_err(|e| {
                AppError::Internal(format!("Failed creating user_mail_claims index: {e}"))
            })?;

        self.giftcodes()
            .create_indexes([
                IndexModel::builder()
                    .keys(doc! { "code": 1 })
                    .options(unique.clone())
                    .build(),
                IndexModel::builder()
                    .keys(doc! { "active": 1, "expires_at": 1 })
                    .build(),
            ])
            .await
            .map_err(|e| AppError::Internal(format!("Failed creating giftcodes indexes: {e}")))?;

        self.giftcode_redemptions()
            .create_indexes([
                IndexModel::builder()
                    .keys(doc! { "code": 1, "user_id": 1, "redemption_seq": 1 })
                    .options(unique)
                    .build(),
                IndexModel::builder()
                    .keys(doc! { "code": 1, "redeemed_at": -1 })
                    .build(),
            ])
            .await
            .map_err(|e| {
                AppError::Internal(format!("Failed creating giftcode_redemptions indexes: {e}"))
            })?;

        self.audit_logs()
            .create_indexes([
                IndexModel::builder().keys(doc! { "created_at": -1 }).build(),
                IndexModel::builder()
                    .keys(doc! { "actor_id": 1, "created_at": -1 })
                    .build(),
                IndexModel::builder()
                    .keys(doc! { "action": 1, "created_at": -1 })
                    .build(),
            ])
            .await
            .map_err(|e| AppError::Internal(format!("Failed creating audit_logs indexes: {e}")))?;

        Ok(())
    }

    async fn create_user(&self, user: &UserRecord) -> AppResult<()> {
        let mut record = user.clone();
        record.email = record.email.trim().to_lowercase();
        self.users().insert_one(&record).await.map_err(|e| {
            if Self::is_duplicate_key_error(&e) {
                AppError::conflict("EMAIL_EXISTS", "An account with this email already exists")
            } else {
                AppError::Internal(format!("MongoDB create_user failed: {e}"))
            }
        })?;
        Ok(())
    }

    async fn get_user_by_id(&self, user_id: &str) -> AppResult<Option<UserRecord>> {
        self.users()
            .find_one(doc! { "id": user_id })
            .await
            .map_err(|e| AppError::Internal(format!("MongoDB get_user_by_id failed: {e}")))
    }

    async fn get_user_by_email(&self, email: &str) -> AppResult<Option<UserRecord>> {
        self.users()
            .find_one(doc! { "email": email.trim().to_lowercase() })
            .await
            .map_err(|e| AppError::Internal(format!("MongoDB get_user_by_email failed: {e}")))
    }

    async fn delete_user_by_email(&self, email: &str) -> AppResult<bool> {
        let normalized = email.trim().to_lowercase();
        let res = self
            .users()
            .delete_many(doc! { "email": normalized })
            .await
            .map_err(|e| AppError::Internal(format!("MongoDB delete_user_by_email failed: {e}")))?;
        Ok(res.deleted_count > 0)
    }

    async fn update_user(&self, user: &UserRecord) -> AppResult<()> {
        let mut updated = user.clone();
        updated.email = updated.email.trim().to_lowercase();
        updated.updated_at = Utc::now();
        let res = self
            .users()
            .replace_one(doc! { "id": &updated.id }, &updated)
            .await
            .map_err(|e| {
                if Self::is_duplicate_key_error(&e) {
                    AppError::conflict("EMAIL_EXISTS", "Email already in use")
                } else {
                    AppError::Internal(format!("MongoDB update_user failed: {e}"))
                }
            })?;
        if res.matched_count == 0 {
            return Err(AppError::not_found("User not found"));
        }
        Ok(())
    }

    async fn list_users(&self, filter: &UserListFilter) -> AppResult<(Vec<UserRecord>, u64)> {
        let mut query = Document::new();
        if let Some(role) = filter.role {
            query.insert("role", role.as_str());
        }
        if let Some(banned) = filter.banned {
            query.insert("banned", banned);
        }
        if let Some(ref s) = filter.search {
            let trimmed = s.trim();
            if !trimmed.is_empty() {
                let escaped = regex_escape(trimmed);
                query.insert(
                    "$or",
                    vec![
                        doc! { "email": { "$regex": &escaped, "$options": "i" } },
                        doc! { "display_name": { "$regex": &escaped, "$options": "i" } },
                        doc! { "id": { "$regex": &escaped, "$options": "i" } },
                    ],
                );
            }
        }

        let total = self
            .users()
            .count_documents(query.clone())
            .await
            .map_err(|e| AppError::Internal(format!("MongoDB count_documents failed: {e}")))?;

        let limit = filter.limit.clamp(1, 100);
        let skip = filter.page.max(1).saturating_sub(1).saturating_mul(limit);

        let cursor = self
            .users()
            .find(query)
            .sort(doc! { "created_at": -1 })
            .skip(skip)
            .limit(limit as i64)
            .await
            .map_err(|e| AppError::Internal(format!("MongoDB list_users failed: {e}")))?;

        let rows: Vec<UserRecord> = cursor
            .try_collect()
            .await
            .map_err(|e| AppError::Internal(format!("MongoDB cursor collect failed: {e}")))?;

        Ok((rows, total))
    }

    async fn top_leaderboard(&self, page: u64, limit: u64) -> AppResult<(Vec<UserRecord>, u64)> {
        let query = doc! { "banned": false };
        let total = self
            .users()
            .count_documents(query.clone())
            .await
            .map_err(|e| AppError::Internal(format!("MongoDB count leaderboard failed: {e}")))?;
        let lim = limit.clamp(1, 100);
        let skip = page.max(1).saturating_sub(1).saturating_mul(lim);

        let cursor = self
            .users()
            .find(query)
            .sort(doc! { "rank_mmr": -1, "wins": -1, "created_at": 1 })
            .skip(skip)
            .limit(lim as i64)
            .await
            .map_err(|e| AppError::Internal(format!("MongoDB leaderboard query failed: {e}")))?;

        let rows: Vec<UserRecord> = cursor
            .try_collect()
            .await
            .map_err(|e| AppError::Internal(format!("MongoDB cursor error: {e}")))?;
        Ok((rows, total))
    }

    async fn apply_economy_mutation(
        &self,
        req: EconomyMutationRequest,
    ) -> AppResult<EconomyMutationResult> {
        let Some(mut session) = self.try_start_txn().await? else {
            return self.apply_economy_mutation_standalone(req).await;
        };

        let existing_tx = self
            .transactions()
            .find_one(doc! { "idempotency_key": &req.idempotency_key })
            .session(&mut session)
            .await
            .map_err(|e| AppError::Internal(format!("MongoDB txn idempotency check failed: {e}")))?;

        if let Some(tx) = existing_tx {
            let _ = session.abort_transaction().await;
            let user = self
                .get_user_by_id(&req.user_id)
                .await?
                .ok_or_else(|| AppError::not_found("User not found"))?;
            return Ok(EconomyMutationResult {
                user,
                transaction: tx,
                idempotent_replay: true,
            });
        }

        let mut user = self
            .users()
            .find_one(doc! { "id": &req.user_id })
            .session(&mut session)
            .await
            .map_err(|e| AppError::Internal(format!("MongoDB txn user lookup failed: {e}")))?
            .ok_or_else(|| AppError::not_found("User not found"))?;

        if let Err(err) = validate_and_apply_mutation(&mut user, &req) {
            let _ = session.abort_transaction().await;
            return Err(err);
        }

        let tx = EconomyTransaction {
            id: uuid::Uuid::new_v4().to_string(),
            user_id: user.id.clone(),
            idempotency_key: req.idempotency_key.clone(),
            kind: req.kind.clone(),
            delta_elc: req.delta_elc,
            delta_atm: req.delta_atm,
            delta_dust: req.delta_dust,
            balance_elc: user.elc,
            balance_atm: user.atm,
            balance_dust: user.atom_dust,
            ref_id: req.ref_id.clone(),
            note: req.note.clone(),
            created_at: Utc::now(),
        };

        let replace_res = self
            .users()
            .replace_one(doc! { "id": &user.id }, &user)
            .session(&mut session)
            .await;

        if let Err(e) = replace_res {
            let _ = session.abort_transaction().await;
            if Self::is_txn_unsupported(&e) {
                return self.apply_economy_mutation_standalone(req).await;
            }
            return Err(AppError::Internal(format!("MongoDB txn user update failed: {e}")));
        }

        if let Err(e) = self
            .transactions()
            .insert_one(&tx)
            .session(&mut session)
            .await
        {
            let _ = session.abort_transaction().await;
            if Self::is_duplicate_key_error(&e) {
                return Err(AppError::conflict(
                    "IDEMPOTENCY_CONFLICT",
                    "Duplicate idempotency key",
                ));
            }
            return Err(AppError::Internal(format!("MongoDB txn ledger insert failed: {e}")));
        }

        session
            .commit_transaction()
            .await
            .map_err(|e| AppError::Internal(format!("MongoDB txn commit failed: {e}")))?;

        Ok(EconomyMutationResult {
            user,
            transaction: tx,
            idempotent_replay: false,
        })
    }

    async fn create_personal_mails(&self, mails: Vec<PersonalMail>) -> AppResult<()> {
        if mails.is_empty() {
            return Ok(());
        }
        self.personal_mails()
            .insert_many(mails)
            .await
            .map_err(|e| AppError::Internal(format!("MongoDB create_personal_mails failed: {e}")))?;
        Ok(())
    }

    async fn create_global_mail(&self, mail: GlobalMail) -> AppResult<()> {
        self.global_mails()
            .insert_one(mail)
            .await
            .map_err(|e| AppError::Internal(format!("MongoDB create_global_mail failed: {e}")))?;
        Ok(())
    }

    async fn list_inbox_for_user(&self, user_id: &str) -> AppResult<Vec<InboxItemView>> {
        let now = Utc::now();
        let personal: Vec<PersonalMail> = self
            .personal_mails()
            .find(doc! { "user_id": user_id })
            .sort(doc! { "created_at": -1 })
            .await
            .map_err(|e| AppError::Internal(format!("MongoDB list personal_mails failed: {e}")))?
            .try_collect()
            .await
            .map_err(|e| AppError::Internal(format!("MongoDB cursor error: {e}")))?;

        let global: Vec<GlobalMail> = self
            .global_mails()
            .find(doc! {})
            .sort(doc! { "created_at": -1 })
            .await
            .map_err(|e| AppError::Internal(format!("MongoDB list global_mails failed: {e}")))?
            .try_collect()
            .await
            .map_err(|e| AppError::Internal(format!("MongoDB cursor error: {e}")))?;

        let claims: Vec<UserMailClaim> = self
            .user_mail_claims()
            .find(doc! { "user_id": user_id })
            .await
            .map_err(|e| AppError::Internal(format!("MongoDB list user_mail_claims failed: {e}")))?
            .try_collect()
            .await
            .map_err(|e| AppError::Internal(format!("MongoDB cursor error: {e}")))?;

        let claim_map: HashMap<String, DateTime<Utc>> = claims
            .into_iter()
            .map(|c| (c.mail_id, c.claimed_at))
            .collect();

        let mut items = Vec::new();
        for m in personal {
            if m.expires_at.is_some_and(|exp| exp < now && !m.claimed) {
                continue;
            }
            items.push(InboxItemView {
                id: m.id,
                is_global: false,
                title: m.title,
                body: m.body,
                sender_name: m.sender_name,
                rewards: m.rewards,
                claimed: m.claimed,
                claimed_at: m.claimed_at,
                created_at: m.created_at,
                expires_at: m.expires_at,
            });
        }
        for gm in global {
            let claimed_at = claim_map.get(&gm.id).copied();
            if gm.expires_at.is_some_and(|exp| exp < now && claimed_at.is_none()) {
                continue;
            }
            items.push(InboxItemView {
                id: gm.id,
                is_global: true,
                title: gm.title,
                body: gm.body,
                sender_name: gm.sender_name,
                rewards: gm.rewards,
                claimed: claimed_at.is_some(),
                claimed_at,
                created_at: gm.created_at,
                expires_at: gm.expires_at,
            });
        }
        items.sort_by_key(|a| std::cmp::Reverse(a.created_at));
        Ok(items)
    }

    async fn claim_mail_atomic(
        &self,
        user_id: &str,
        mail_id: &str,
        idempotency_key: &str,
        multiplier: u32,
    ) -> AppResult<MailClaimResult> {
        let now = Utc::now();

        // Personal mail atomic claim via find_one_and_update { id, user_id, claimed: false }
        if let Some(pm) = self
            .personal_mails()
            .find_one(doc! { "id": mail_id, "user_id": user_id })
            .await
            .map_err(|e| AppError::Internal(format!("MongoDB personal mail lookup failed: {e}")))?
        {
            if pm.claimed {
                return Err(AppError::conflict(
                    "MAIL_ALREADY_CLAIMED",
                    "Mail reward has already been claimed",
                ));
            }
            if pm.expires_at.is_some_and(|exp| exp < now) {
                return Err(AppError::bad_request_code(
                    "MAIL_EXPIRED",
                    "Mail has expired",
                ));
            }

            let claimed_doc = self
                .personal_mails()
                .find_one_and_update(
                    doc! { "id": mail_id, "user_id": user_id, "claimed": false },
                    doc! { "$set": { "claimed": true, "claimed_at": bson::DateTime::from_chrono(now) } },
                )
                .await
                .map_err(|e| AppError::Internal(format!("MongoDB claim personal mail failed: {e}")))?;

            if claimed_doc.is_none() {
                return Err(AppError::conflict(
                    "MAIL_ALREADY_CLAIMED",
                    "Mail reward has already been claimed",
                ));
            }

            let rewards_applied = pm.rewards.scaled(multiplier);
            let res = self
                .apply_economy_mutation(EconomyMutationRequest {
                    user_id: user_id.to_string(),
                    idempotency_key: idempotency_key.to_string(),
                    kind: "inbox_claim_personal".to_string(),
                    delta_elc: rewards_applied.elc,
                    delta_atm: rewards_applied.atm,
                    delta_dust: rewards_applied.atom_dust,
                    add_cards: rewards_applied
                        .cards
                        .iter()
                        .map(|c| (c.clone(), 1))
                        .collect(),
                    remove_cards: Vec::new(),
                    add_items: rewards_applied.items.clone(),
                    remove_items: Vec::new(),
                    set_pity_counter: None,
                    set_pack_pity: None,
                    add_xp: 0,
                    ref_id: Some(mail_id.to_string()),
                    note: format!("Claimed personal mail: {}", pm.title),
                })
                .await?;

            return Ok(MailClaimResult {
                mail_id: mail_id.to_string(),
                is_global: false,
                rewards_applied,
                user: res.user,
                transaction: res.transaction,
            });
        }

        // Global broadcast mail atomic claim protected by unique index (user_id, mail_id)
        let gm = self
            .global_mails()
            .find_one(doc! { "id": mail_id })
            .await
            .map_err(|e| AppError::Internal(format!("MongoDB global mail lookup failed: {e}")))?
            .ok_or_else(|| AppError::not_found("Mail not found"))?;

        if gm.expires_at.is_some_and(|exp| exp < now) {
            return Err(AppError::bad_request_code(
                "MAIL_EXPIRED",
                "Global mail has expired",
            ));
        }

        let claim = UserMailClaim {
            id: uuid::Uuid::new_v4().to_string(),
            user_id: user_id.to_string(),
            mail_id: mail_id.to_string(),
            claimed_at: now,
        };
        self.user_mail_claims()
            .insert_one(&claim)
            .await
            .map_err(|e| {
                if Self::is_duplicate_key_error(&e) {
                    AppError::conflict(
                        "MAIL_ALREADY_CLAIMED",
                        "Global broadcast mail has already been claimed by this user",
                    )
                } else {
                    AppError::Internal(format!("MongoDB user_mail_claims insert failed: {e}"))
                }
            })?;

        let rewards_applied = gm.rewards.scaled(multiplier);
        let res = self
            .apply_economy_mutation(EconomyMutationRequest {
                user_id: user_id.to_string(),
                idempotency_key: idempotency_key.to_string(),
                kind: "inbox_claim_global".to_string(),
                delta_elc: rewards_applied.elc,
                delta_atm: rewards_applied.atm,
                delta_dust: rewards_applied.atom_dust,
                add_cards: rewards_applied
                    .cards
                    .iter()
                    .map(|c| (c.clone(), 1))
                    .collect(),
                remove_cards: Vec::new(),
                add_items: rewards_applied.items.clone(),
                remove_items: Vec::new(),
                set_pity_counter: None,
                set_pack_pity: None,
                add_xp: 0,
                ref_id: Some(mail_id.to_string()),
                note: format!("Claimed global mail: {}", gm.title),
            })
            .await?;

        Ok(MailClaimResult {
            mail_id: mail_id.to_string(),
            is_global: true,
            rewards_applied,
            user: res.user,
            transaction: res.transaction,
        })
    }

    async fn claim_all_mails_atomic(
        &self,
        user_id: &str,
        multiplier: u32,
    ) -> AppResult<ClaimAllResult> {
        let inbox = self.list_inbox_for_user(user_id).await?;
        let mut claimed_ids = Vec::new();
        let mut total_rewards = RewardBundle::default();

        for item in inbox.into_iter().filter(|m| !m.claimed) {
            let idem = format!("claim_all:{user_id}:{}", item.id);
            if let Ok(res) = self
                .claim_mail_atomic(user_id, &item.id, &idem, multiplier)
                .await
            {
                total_rewards.elc += res.rewards_applied.elc;
                total_rewards.atm += res.rewards_applied.atm;
                total_rewards.atom_dust += res.rewards_applied.atom_dust;
                total_rewards.cards.extend(res.rewards_applied.cards);
                total_rewards.items.extend(res.rewards_applied.items);
                claimed_ids.push(res.mail_id);
            }
        }

        let user = self
            .get_user_by_id(user_id)
            .await?
            .ok_or_else(|| AppError::not_found("User not found"))?;

        Ok(ClaimAllResult {
            claimed_count: claimed_ids.len(),
            claimed_mail_ids: claimed_ids,
            total_rewards,
            user,
        })
    }

    async fn create_giftcodes(&self, mut codes: Vec<GiftcodeRecord>) -> AppResult<()> {
        if codes.is_empty() {
            return Ok(());
        }
        for c in &mut codes {
            c.code = c.code.trim().to_uppercase();
        }
        self.giftcodes()
            .insert_many(codes)
            .await
            .map_err(|e| {
                if Self::is_duplicate_key_error(&e) {
                    AppError::conflict("GIFTCODE_EXISTS", "One or more giftcodes already exist")
                } else {
                    AppError::Internal(format!("MongoDB create_giftcodes failed: {e}"))
                }
            })?;
        Ok(())
    }

    async fn list_giftcodes(&self, page: u64, limit: u64) -> AppResult<(Vec<GiftcodeRecord>, u64)> {
        let total = self
            .giftcodes()
            .count_documents(doc! {})
            .await
            .map_err(|e| AppError::Internal(format!("MongoDB count giftcodes failed: {e}")))?;
        let lim = limit.clamp(1, 500);
        let skip = page.max(1).saturating_sub(1).saturating_mul(lim);
        let rows: Vec<GiftcodeRecord> = self
            .giftcodes()
            .find(doc! {})
            .sort(doc! { "created_at": -1 })
            .skip(skip)
            .limit(lim as i64)
            .await
            .map_err(|e| AppError::Internal(format!("MongoDB list giftcodes failed: {e}")))?
            .try_collect()
            .await
            .map_err(|e| AppError::Internal(format!("MongoDB cursor error: {e}")))?;
        Ok((rows, total))
    }

    async fn update_giftcode(
        &self,
        code: &str,
        active: Option<bool>,
        max_uses: Option<u32>,
        expires_at: Option<Option<DateTime<Utc>>>,
    ) -> AppResult<GiftcodeRecord> {
        let norm = code.trim().to_uppercase();
        let mut set_doc = Document::new();
        if let Some(a) = active {
            set_doc.insert("active", a);
        }
        if let Some(m) = max_uses {
            set_doc.insert("max_uses", m as i64);
        }
        if let Some(exp) = expires_at {
            match exp {
                Some(dt) => set_doc.insert("expires_at", bson::DateTime::from_chrono(dt)),
                None => set_doc.insert("expires_at", bson::Bson::Null),
            };
        }

        let updated = self
            .giftcodes()
            .find_one_and_update(doc! { "code": &norm }, doc! { "$set": set_doc })
            .return_document(ReturnDocument::After)
            .await
            .map_err(|e| AppError::Internal(format!("MongoDB update_giftcode failed: {e}")))?
            .ok_or_else(|| AppError::not_found(format!("Giftcode '{norm}' not found")))?;
        Ok(updated)
    }

    async fn redeem_giftcode_atomic(
        &self,
        user_id: &str,
        code: &str,
        multiplier: u32,
    ) -> AppResult<GiftcodeRedeemResult> {
        let now = Utc::now();
        let norm = code.trim().to_uppercase();

        let gc = self
            .giftcodes()
            .find_one(doc! { "code": &norm })
            .await
            .map_err(|e| AppError::Internal(format!("MongoDB giftcode lookup failed: {e}")))?
            .ok_or_else(|| AppError::not_found("Giftcode not found"))?;

        if !gc.active {
            return Err(AppError::bad_request_code(
                "GIFTCODE_INACTIVE",
                "This giftcode is disabled",
            ));
        }
        if gc.expires_at.is_some_and(|exp| exp < now) {
            return Err(AppError::bad_request_code(
                "GIFTCODE_EXPIRED",
                "This giftcode has expired",
            ));
        }

        let per_user_cap = gc.per_user_limit.max(1);
        let existing_count = self
            .giftcode_redemptions()
            .count_documents(doc! { "code": &norm, "user_id": user_id })
            .await
            .map_err(|e| AppError::Internal(format!("MongoDB count redemptions failed: {e}")))?
            as u32;
        if existing_count >= per_user_cap {
            return Err(AppError::conflict(
                "GIFTCODE_ALREADY_REDEEMED",
                "You have already reached the redemption limit for this giftcode",
            ));
        }
        let next_seq = existing_count + 1;

        let target_user = self
            .get_user_by_id(user_id)
            .await?
            .ok_or_else(|| AppError::not_found("User not found"))?;

        // First guard unique (code, user_id, redemption_seq) redemption
        let redemption = GiftcodeRedemption {
            id: uuid::Uuid::new_v4().to_string(),
            code: norm.clone(),
            user_id: user_id.to_string(),
            redemption_seq: next_seq,
            user_email: target_user.email.clone(),
            display_name: target_user.display_name.clone(),
            redeemed_at: now,
        };
        self.giftcode_redemptions()
            .insert_one(&redemption)
            .await
            .map_err(|e| {
                if Self::is_duplicate_key_error(&e) {
                    AppError::conflict(
                        "GIFTCODE_ALREADY_REDEEMED",
                        "You have already redeemed this giftcode",
                    )
                } else {
                    AppError::Internal(format!("MongoDB redemption insert failed: {e}"))
                }
            })?;

        // Atomic capacity guard: used_count < max_uses
        let incremented = self
            .giftcodes()
            .find_one_and_update(
                doc! {
                    "code": &norm,
                    "active": true,
                    "$expr": { "$lt": ["$used_count", "$max_uses"] }
                },
                doc! { "$inc": { "used_count": 1 } },
            )
            .return_document(ReturnDocument::After)
            .await
            .map_err(|e| AppError::Internal(format!("MongoDB giftcode increment failed: {e}")))?;

        if incremented.is_none() {
            let _ = self
                .giftcode_redemptions()
                .delete_one(doc! { "id": &redemption.id })
                .await;
            return Err(AppError::conflict(
                "GIFTCODE_EXHAUSTED",
                "This giftcode has reached its maximum redemption limit",
            ));
        }

        let rewards_applied = gc.rewards.scaled(multiplier);
        let idem = format!("giftcode:{norm}:{user_id}:{next_seq}");
        let res = self
            .apply_economy_mutation(EconomyMutationRequest {
                user_id: user_id.to_string(),
                idempotency_key: idem,
                kind: "giftcode_redeem".to_string(),
                delta_elc: rewards_applied.elc,
                delta_atm: rewards_applied.atm,
                delta_dust: rewards_applied.atom_dust,
                add_cards: rewards_applied
                    .cards
                    .iter()
                    .map(|c| (c.clone(), 1))
                    .collect(),
                remove_cards: Vec::new(),
                add_items: rewards_applied.items.clone(),
                remove_items: Vec::new(),
                set_pity_counter: None,
                set_pack_pity: None,
                add_xp: 0,
                ref_id: Some(norm.clone()),
                note: format!("Redeemed giftcode {norm}"),
            })
            .await?;

        Ok(GiftcodeRedeemResult {
            code: norm,
            title: gc.title,
            rewards_applied,
            user: res.user,
            transaction: res.transaction,
        })
    }

    async fn list_giftcode_redemptions(
        &self,
        code: &str,
        page: u64,
        limit: u64,
    ) -> AppResult<(Vec<GiftcodeRedemption>, u64)> {
        let norm = code.trim().to_uppercase();
        let filter = doc! { "code": &norm };
        let total = self
            .giftcode_redemptions()
            .count_documents(filter.clone())
            .await
            .map_err(|e| AppError::Internal(format!("MongoDB count redemptions failed: {e}")))?;
        let lim = limit.clamp(1, 500);
        let skip = page.max(1).saturating_sub(1).saturating_mul(lim);
        let rows: Vec<GiftcodeRedemption> = self
            .giftcode_redemptions()
            .find(filter)
            .sort(doc! { "redeemed_at": -1 })
            .skip(skip)
            .limit(lim as i64)
            .await
            .map_err(|e| AppError::Internal(format!("MongoDB list redemptions failed: {e}")))?
            .try_collect()
            .await
            .map_err(|e| AppError::Internal(format!("MongoDB cursor error: {e}")))?;
        Ok((rows, total))
    }

    async fn list_user_transactions(
        &self,
        user_id: &str,
        limit: u64,
    ) -> AppResult<Vec<EconomyTransaction>> {
        let rows: Vec<EconomyTransaction> = self
            .transactions()
            .find(doc! { "user_id": user_id })
            .sort(doc! { "created_at": -1 })
            .limit(limit.clamp(1, 200) as i64)
            .await
            .map_err(|e| AppError::Internal(format!("MongoDB list_user_transactions failed: {e}")))?
            .try_collect()
            .await
            .map_err(|e| AppError::Internal(format!("MongoDB cursor error: {e}")))?;
        Ok(rows)
    }

    async fn list_users_in_mmr_range(
        &self,
        min_mmr: u32,
        max_mmr: Option<u32>,
    ) -> AppResult<Vec<UserRecord>> {
        let mmr_cond = match max_mmr {
            Some(mx) => doc! { "$gte": min_mmr as i64, "$lt": mx as i64 },
            None => doc! { "$gte": min_mmr as i64 },
        };
        let rows: Vec<UserRecord> = self
            .users()
            .find(doc! { "banned": false, "rank_mmr": mmr_cond })
            .await
            .map_err(|e| AppError::Internal(format!("MongoDB list_users_in_mmr_range failed: {e}")))?
            .try_collect()
            .await
            .map_err(|e| AppError::Internal(format!("MongoDB cursor error: {e}")))?;
        Ok(rows)
    }

    async fn save_match_snapshot(
        &self,
        snapshot: MatchSnapshotRecord,
    ) -> AppResult<MatchSnapshotRecord> {
        self.match_snapshots_col()
            .replace_one(
                doc! { "user_id": &snapshot.user_id, "mode": &snapshot.mode },
                &snapshot,
            )
            .upsert(true)
            .await
            .map_err(|e| AppError::Internal(format!("MongoDB save_match_snapshot failed: {e}")))?;
        Ok(snapshot)
    }

    async fn get_match_snapshot(
        &self,
        user_id: &str,
        mode: Option<&str>,
    ) -> AppResult<Option<MatchSnapshotRecord>> {
        if let Some(m) = mode {
            return self
                .match_snapshots_col()
                .find_one(doc! { "user_id": user_id, "mode": m })
                .await
                .map_err(|e| AppError::Internal(format!("MongoDB get_match_snapshot failed: {e}")));
        }
        let rows: Vec<MatchSnapshotRecord> = self
            .match_snapshots_col()
            .find(doc! { "user_id": user_id })
            .sort(doc! { "updated_at": -1 })
            .limit(1)
            .await
            .map_err(|e| AppError::Internal(format!("MongoDB get_match_snapshot failed: {e}")))?
            .try_collect()
            .await
            .map_err(|e| AppError::Internal(format!("MongoDB cursor error: {e}")))?;
        Ok(rows.into_iter().next())
    }

    async fn delete_match_snapshot(&self, user_id: &str, mode: Option<&str>) -> AppResult<u64> {
        let filter = match mode {
            Some(m) => doc! { "user_id": user_id, "mode": m },
            None => doc! { "user_id": user_id },
        };
        let res = self
            .match_snapshots_col()
            .delete_many(filter)
            .await
            .map_err(|e| AppError::Internal(format!("MongoDB delete_match_snapshot failed: {e}")))?;
        Ok(res.deleted_count)
    }

    async fn save_match_replay(
        &self,
        replay: MatchReplayRecord,
    ) -> AppResult<MatchReplayRecord> {
        self.match_replays_col()
            .replace_one(doc! { "id": &replay.id }, &replay)
            .upsert(true)
            .await
            .map_err(|e| AppError::Internal(format!("MongoDB save_match_replay failed: {e}")))?;
        Ok(replay)
    }

    async fn list_match_replays(
        &self,
        user_id: Option<&str>,
        mode: Option<&str>,
        page: u64,
        limit: u64,
    ) -> AppResult<(Vec<MatchReplayRecord>, u64)> {
        let mut filter = Document::new();
        if let Some(uid) = user_id {
            filter.insert("user_id", uid);
        }
        if let Some(m) = mode {
            filter.insert("mode", m);
        }
        let total = self
            .match_replays_col()
            .count_documents(filter.clone())
            .await
            .map_err(|e| AppError::Internal(format!("MongoDB count replays failed: {e}")))?;
        let lim = limit.clamp(1, 100);
        let skip = page.max(1).saturating_sub(1).saturating_mul(lim);
        let rows: Vec<MatchReplayRecord> = self
            .match_replays_col()
            .find(filter)
            .sort(doc! { "created_at": -1 })
            .skip(skip)
            .limit(lim as i64)
            .await
            .map_err(|e| AppError::Internal(format!("MongoDB list replays failed: {e}")))?
            .try_collect()
            .await
            .map_err(|e| AppError::Internal(format!("MongoDB cursor error: {e}")))?;
        Ok((rows, total))
    }

    async fn get_match_replay(&self, replay_id: &str) -> AppResult<Option<MatchReplayRecord>> {
        self.match_replays_col()
            .find_one(doc! { "id": replay_id })
            .await
            .map_err(|e| AppError::Internal(format!("MongoDB get_match_replay failed: {e}")))
    }

    async fn delete_match_replay(&self, replay_id: &str, user_id: &str) -> AppResult<bool> {
        let Some(existing) = self.get_match_replay(replay_id).await? else {
            return Ok(false);
        };
        if existing.user_id != user_id {
            return Err(AppError::forbidden("Cannot delete another player's replay"));
        }
        let res = self
            .match_replays_col()
            .delete_one(doc! { "id": replay_id })
            .await
            .map_err(|e| AppError::Internal(format!("MongoDB delete_match_replay failed: {e}")))?;
        Ok(res.deleted_count > 0)
    }

    async fn record_match_history(&self, record: MatchHistoryRecord) -> AppResult<()> {
        self.matches_col()
            .replace_one(doc! { "match_id": &record.match_id }, &record)
            .upsert(true)
            .await
            .map_err(|e| AppError::Internal(format!("MongoDB record_match_history failed: {e}")))?;
        Ok(())
    }

    async fn list_match_history(
        &self,
        user_id: &str,
        limit: u64,
    ) -> AppResult<Vec<MatchHistoryRecord>> {
        let rows: Vec<MatchHistoryRecord> = self
            .matches_col()
            .find(doc! { "player_ids": user_id })
            .sort(doc! { "ended_at": -1 })
            .limit(limit.clamp(1, 100) as i64)
            .await
            .map_err(|e| AppError::Internal(format!("MongoDB list_match_history failed: {e}")))?
            .try_collect()
            .await
            .map_err(|e| AppError::Internal(format!("MongoDB cursor error: {e}")))?;
        Ok(rows)
    }

    async fn list_live_cards(&self) -> AppResult<Vec<LiveCardRecord>> {
        let rows: Vec<LiveCardRecord> = self
            .cards_col()
            .find(doc! {})
            .sort(doc! { "id": 1 })
            .await
            .map_err(|e| AppError::Internal(format!("MongoDB list_live_cards failed: {e}")))?
            .try_collect()
            .await
            .map_err(|e| AppError::Internal(format!("MongoDB cursor error: {e}")))?;
        Ok(rows)
    }

    async fn upsert_live_card(&self, card: LiveCardRecord) -> AppResult<LiveCardRecord> {
        self.cards_col()
            .replace_one(doc! { "id": &card.id }, &card)
            .upsert(true)
            .await
            .map_err(|e| AppError::Internal(format!("MongoDB upsert_live_card failed: {e}")))?;
        Ok(card)
    }

    async fn delete_live_card(&self, card_id: &str) -> AppResult<bool> {
        let res = self
            .cards_col()
            .delete_one(doc! { "id": card_id })
            .await
            .map_err(|e| AppError::Internal(format!("MongoDB delete_live_card failed: {e}")))?;
        Ok(res.deleted_count > 0)
    }

    async fn list_live_decks(&self) -> AppResult<Vec<LiveDeckRecord>> {
        let rows: Vec<LiveDeckRecord> = self
            .decks_col()
            .find(doc! {})
            .sort(doc! { "id": 1 })
            .await
            .map_err(|e| AppError::Internal(format!("MongoDB list_live_decks failed: {e}")))?
            .try_collect()
            .await
            .map_err(|e| AppError::Internal(format!("MongoDB cursor error: {e}")))?;
        Ok(rows)
    }

    async fn upsert_live_deck(&self, deck: LiveDeckRecord) -> AppResult<LiveDeckRecord> {
        self.decks_col()
            .replace_one(doc! { "id": &deck.id }, &deck)
            .upsert(true)
            .await
            .map_err(|e| AppError::Internal(format!("MongoDB upsert_live_deck failed: {e}")))?;
        Ok(deck)
    }

    async fn delete_live_deck(&self, deck_id: &str) -> AppResult<bool> {
        let res = self
            .decks_col()
            .delete_one(doc! { "id": deck_id })
            .await
            .map_err(|e| AppError::Internal(format!("MongoDB delete_live_deck failed: {e}")))?;
        Ok(res.deleted_count > 0)
    }

    async fn list_live_heroes(&self) -> AppResult<Vec<LiveHeroRecord>> {
        let rows: Vec<LiveHeroRecord> = self
            .moba_heroes_col()
            .find(doc! {})
            .sort(doc! { "id": 1 })
            .await
            .map_err(|e| AppError::Internal(format!("MongoDB list_live_heroes failed: {e}")))?
            .try_collect()
            .await
            .map_err(|e| AppError::Internal(format!("MongoDB cursor error: {e}")))?;
        Ok(rows)
    }

    async fn upsert_live_hero(&self, hero: LiveHeroRecord) -> AppResult<LiveHeroRecord> {
        self.moba_heroes_col()
            .replace_one(doc! { "id": &hero.id }, &hero)
            .upsert(true)
            .await
            .map_err(|e| AppError::Internal(format!("MongoDB upsert_live_hero failed: {e}")))?;
        Ok(hero)
    }

    async fn delete_live_hero(&self, hero_id: &str) -> AppResult<bool> {
        let res = self
            .moba_heroes_col()
            .delete_one(doc! { "id": hero_id })
            .await
            .map_err(|e| AppError::Internal(format!("MongoDB delete_live_hero failed: {e}")))?;
        Ok(res.deleted_count > 0)
    }

    async fn list_live_shop_items(&self) -> AppResult<Vec<LiveShopItemRecord>> {
        let rows: Vec<LiveShopItemRecord> = self
            .shop_items_col()
            .find(doc! {})
            .sort(doc! { "id": 1 })
            .await
            .map_err(|e| AppError::Internal(format!("MongoDB list_live_shop_items failed: {e}")))?
            .try_collect()
            .await
            .map_err(|e| AppError::Internal(format!("MongoDB cursor error: {e}")))?;
        Ok(rows)
    }

    async fn upsert_live_shop_item(&self, item: LiveShopItemRecord) -> AppResult<LiveShopItemRecord> {
        self.shop_items_col()
            .replace_one(doc! { "id": &item.id }, &item)
            .upsert(true)
            .await
            .map_err(|e| AppError::Internal(format!("MongoDB upsert_live_shop_item failed: {e}")))?;
        Ok(item)
    }

    async fn delete_live_shop_item(&self, item_id: &str) -> AppResult<bool> {
        let res = self
            .shop_items_col()
            .delete_one(doc! { "id": item_id })
            .await
            .map_err(|e| AppError::Internal(format!("MongoDB delete_live_shop_item failed: {e}")))?;
        Ok(res.deleted_count > 0)
    }

    async fn append_audit_log(&self, log: AdminAuditLog) -> AppResult<()> {
        self.audit_logs()
            .insert_one(log)
            .await
            .map_err(|e| AppError::Internal(format!("MongoDB audit log insert failed: {e}")))?;
        Ok(())
    }

    async fn list_audit_logs(&self, page: u64, limit: u64) -> AppResult<(Vec<AdminAuditLog>, u64)> {
        self.list_audit_logs_filtered(None, None, page, limit).await
    }

    async fn list_audit_logs_filtered(
        &self,
        action_filter: Option<&str>,
        actor_filter: Option<&str>,
        page: u64,
        limit: u64,
    ) -> AppResult<(Vec<AdminAuditLog>, u64)> {
        let mut query = Document::new();
        if let Some(a) = action_filter.map(str::trim).filter(|s| !s.is_empty()) {
            query.insert("action", doc! { "$regex": regex_escape(a), "$options": "i" });
        }
        if let Some(actor) = actor_filter.map(str::trim).filter(|s| !s.is_empty()) {
            let esc = regex_escape(actor);
            query.insert(
                "$or",
                vec![
                    doc! { "actor_email": { "$regex": &esc, "$options": "i" } },
                    doc! { "actor_id": { "$regex": &esc, "$options": "i" } },
                ],
            );
        }
        let total = self
            .audit_logs()
            .count_documents(query.clone())
            .await
            .map_err(|e| AppError::Internal(format!("MongoDB count audit_logs failed: {e}")))?;
        let lim = limit.clamp(1, 200);
        let skip = page.max(1).saturating_sub(1).saturating_mul(lim);
        let rows: Vec<AdminAuditLog> = self
            .audit_logs()
            .find(query)
            .sort(doc! { "created_at": -1 })
            .skip(skip)
            .limit(lim as i64)
            .await
            .map_err(|e| AppError::Internal(format!("MongoDB list audit_logs failed: {e}")))?
            .try_collect()
            .await
            .map_err(|e| AppError::Internal(format!("MongoDB cursor error: {e}")))?;
        Ok((rows, total))
    }

    async fn get_runtime_config(&self) -> AppResult<ServerRuntimeConfig> {
        match self
            .runtime_config_col()
            .find_one(doc! { "_id": CONFIG_DOC_ID })
            .await
            .map_err(|e| AppError::Internal(format!("MongoDB get_runtime_config failed: {e}")))?
        {
            Some(stored) => Ok(stored.config),
            None => Ok(ServerRuntimeConfig::default()),
        }
    }

    async fn save_runtime_config(&self, cfg: &ServerRuntimeConfig) -> AppResult<()> {
        let stored = StoredRuntimeConfig {
            id: CONFIG_DOC_ID.to_string(),
            config: cfg.clone(),
        };
        self.runtime_config_col()
            .replace_one(doc! { "_id": CONFIG_DOC_ID }, &stored)
            .upsert(true)
            .await
            .map_err(|e| AppError::Internal(format!("MongoDB save_runtime_config failed: {e}")))?;
        Ok(())
    }

    async fn economy_stats(&self) -> AppResult<EconomyStats> {
        let total_users = self
            .users()
            .count_documents(doc! {})
            .await
            .map_err(|e| AppError::Internal(format!("MongoDB count users failed: {e}")))?;
        let banned_users = self
            .users()
            .count_documents(doc! { "banned": true })
            .await
            .map_err(|e| AppError::Internal(format!("MongoDB count banned failed: {e}")))?;
        let total_transactions = self
            .transactions()
            .count_documents(doc! {})
            .await
            .map_err(|e| AppError::Internal(format!("MongoDB count tx failed: {e}")))?;
        let total_giftcodes = self
            .giftcodes()
            .count_documents(doc! {})
            .await
            .map_err(|e| AppError::Internal(format!("MongoDB count giftcodes failed: {e}")))?;
        let total_global_mails = self
            .global_mails()
            .count_documents(doc! {})
            .await
            .map_err(|e| AppError::Internal(format!("MongoDB count global_mails failed: {e}")))?;

        let mut agg = self
            .users()
            .aggregate([doc! {
                "$group": {
                    "_id": bson::Bson::Null,
                    "elc": { "$sum": "$elc" },
                    "atm": { "$sum": "$atm" },
                    "dust": { "$sum": "$atom_dust" }
                }
            }])
            .await
            .map_err(|e| AppError::Internal(format!("MongoDB aggregate economy failed: {e}")))?;

        let (mut elc_sum, mut atm_sum, mut dust_sum) = (0i64, 0i64, 0i64);
        if let Some(doc) = agg
            .try_next()
            .await
            .map_err(|e| AppError::Internal(format!("MongoDB agg next failed: {e}")))?
        {
            elc_sum = doc.get_i64("elc").unwrap_or(0);
            atm_sum = doc.get_i64("atm").unwrap_or(0);
            dust_sum = doc.get_i64("dust").unwrap_or(0);
        }

        Ok(EconomyStats {
            total_users,
            banned_users,
            total_elc_circulation: elc_sum,
            total_atm_circulation: atm_sum,
            total_dust_circulation: dust_sum,
            total_transactions,
            total_giftcodes,
            total_global_mails,
        })
    }
}

fn regex_escape(input: &str) -> String {
    let mut out = String::with_capacity(input.len() + 8);
    for ch in input.chars() {
        if matches!(
            ch,
            '\\' | '.' | '+' | '*' | '?' | '(' | ')' | '|' | '[' | ']' | '{' | '}' | '^' | '$'
        ) {
            out.push('\\');
        }
        out.push(ch);
    }
    out
}
