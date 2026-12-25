use crate::auth::{bootstrap_super_admin, purge_legacy_demo_accounts};
use crate::cache::AppCache;
use crate::config::ServerConfig;
use crate::error::AppResult;
use crate::models::{
    AdminAuditLog, EconomyStats, EconomyTransaction, GiftcodeRecord, GiftcodeRedemption,
    GlobalMail, InboxItemView, LiveCardRecord, LiveDeckRecord, LiveHeroRecord, LiveShopItemRecord,
    MatchHistoryRecord, MatchReplayRecord, MatchSnapshotRecord, PersonalMail, ServerRuntimeConfig,
    UserRecord,
};
use crate::storage::memory::MemoryStore;
use crate::storage::mongo::{diagnose_mongo_error, MongoStore};
use crate::storage::{
    ClaimAllResult, EconomyMutationRequest, EconomyMutationResult, GiftcodeRedeemResult,
    MailClaimResult, StorageBackend, StorageHealth, UserListFilter,
};
use async_trait::async_trait;
use chrono::{DateTime, Utc};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, RwLock, Weak};
use std::time::Duration;

/// Hot-swappable `StorageBackend` wrapper enabling resilient cloud startup on Render/PaaS:
/// - Starts immediately on `MongoStore` when Atlas is reachable.
/// - If MongoDB Atlas is temporarily unreachable (e.g., Network Access IP allowlist missing
///   `0.0.0.0/0` -> TLS fatal alert `InternalError`, or Atlas failover), degrades gracefully to
///   an ACID in-memory `MemoryStore` (`memory_fallback`) while a background supervisor keeps
///   retrying and atomically promotes live traffic to `MongoStore` as soon as Atlas responds.
pub struct SwitchableStore {
    inner: RwLock<Arc<dyn StorageBackend>>,
    health: RwLock<StorageHealth>,
    mongo_connected: AtomicBool,
}

impl SwitchableStore {
    pub fn connected_mongo(store: MongoStore) -> Self {
        let backend_arc: Arc<dyn StorageBackend> = Arc::new(store);
        Self {
            inner: RwLock::new(backend_arc),
            health: RwLock::new(StorageHealth {
                backend: "mongodb".to_string(),
                mongodb_configured: true,
                mongodb_connected: true,
                degraded: false,
                reconnect_attempts: 0,
                last_error: None,
                hint: None,
            }),
            mongo_connected: AtomicBool::new(true),
        }
    }

    pub fn degraded_fallback(
        fallback: MemoryStore,
        last_error: String,
        hint: Option<String>,
    ) -> Self {
        let backend_arc: Arc<dyn StorageBackend> = Arc::new(fallback);
        Self {
            inner: RwLock::new(backend_arc),
            health: RwLock::new(StorageHealth {
                backend: "memory_fallback".to_string(),
                mongodb_configured: true,
                mongodb_connected: false,
                degraded: true,
                reconnect_attempts: 0,
                last_error: Some(last_error),
                hint,
            }),
            mongo_connected: AtomicBool::new(false),
        }
    }

    #[inline]
    fn active(&self) -> Arc<dyn StorageBackend> {
        self.inner
            .read()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
            .clone()
    }

    pub fn is_mongodb_connected(&self) -> bool {
        self.mongo_connected.load(Ordering::Acquire)
    }

    /// Atomically hot-swap the active backend to a newly connected persistent store.
    pub fn promote_store(&self, store: Arc<dyn StorageBackend>) {
        let name = store.backend_name();
        {
            let mut guard = self
                .inner
                .write()
                .unwrap_or_else(|poisoned| poisoned.into_inner());
            *guard = store;
        }
        self.mongo_connected.store(true, Ordering::Release);
        {
            let mut h = self
                .health
                .write()
                .unwrap_or_else(|poisoned| poisoned.into_inner());
            h.backend = name.to_string();
            h.mongodb_configured = true;
            h.mongodb_connected = true;
            h.degraded = false;
            h.last_error = None;
            h.hint = None;
        }
    }

    /// Record a failed background reconnect attempt for `/healthz` & admin telemetry.
    pub fn record_reconnect_failure(&self, err: String, hint: Option<String>) -> u64 {
        let mut h = self
            .health
            .write()
            .unwrap_or_else(|poisoned| poisoned.into_inner());
        h.reconnect_attempts = h.reconnect_attempts.saturating_add(1);
        h.last_error = Some(err);
        h.hint = hint;
        h.reconnect_attempts
    }
}

/// Spawn a non-blocking background supervisor that retries connecting to MongoDB Atlas
/// using capped exponential backoff (10s -> 15s -> 20s -> 30s) and hot-swaps the active
/// storage backend with zero downtime as soon as Atlas becomes reachable.
///
/// Uses `Weak<SwitchableStore>` so the task terminates cleanly if the server/test drops.
pub fn spawn_mongo_reconnect_loop(
    weak_store: Weak<SwitchableStore>,
    config: Arc<ServerConfig>,
    cache: AppCache,
) {
    let Some(uri) = config.mongodb_uri.clone() else {
        return;
    };

    tokio::spawn(async move {
        let backoff_schedule_secs: [u64; 4] = [10, 15, 20, 30];
        let mut step: usize = 0;

        loop {
            let delay_secs = backoff_schedule_secs[step.min(backoff_schedule_secs.len() - 1)];
            step = step.saturating_add(1);
            tokio::time::sleep(Duration::from_secs(delay_secs)).await;

            let Some(store) = weak_store.upgrade() else {
                tracing::debug!("Stopping MongoDB reconnect supervisor: server state dropped");
                break;
            };

            if store.is_mongodb_connected() {
                break;
            }

            let timeout_secs = config.mongodb_connect_timeout_secs.clamp(3, 30);
            let connect_timeout = Duration::from_secs(timeout_secs.min(8));
            let server_selection_timeout = Duration::from_secs(timeout_secs);

            match MongoStore::connect_with_timeouts(
                &uri,
                &config.mongodb_db,
                connect_timeout,
                server_selection_timeout,
            )
            .await
            {
                Ok(mongo) => {
                    let _ = purge_legacy_demo_accounts(&mongo).await;
                    if let Err(boot_err) = bootstrap_super_admin(&mongo, &config).await {
                        tracing::warn!(
                            error = %boot_err,
                            "MongoDB reconnected, but super admin bootstrap returned an error"
                        );
                    }
                    let attempts = store.storage_health().reconnect_attempts + 1;
                    store.promote_store(Arc::new(mongo));
                    cache.invalidate_config_and_shop().await;
                    cache.invalidate_leaderboard().await;
                    tracing::info!(
                        db = %config.mongodb_db,
                        attempts,
                        "MongoDB Atlas connection restored! Hot-swapped active storage backend from memory_fallback to mongodb"
                    );
                    break;
                }
                Err(err) => {
                    let err_msg = err.to_string();
                    let hint = diagnose_mongo_error(&err_msg).map(ToOwned::to_owned);
                    let attempt = store.record_reconnect_failure(err_msg.clone(), hint.clone());
                    if attempt <= 3 || attempt % 10 == 0 {
                        tracing::warn!(
                            db = %config.mongodb_db,
                            attempt,
                            next_retry_secs = backoff_schedule_secs[step.min(backoff_schedule_secs.len() - 1)],
                            hint = hint.as_deref().unwrap_or("Check MongoDB Atlas Network Access and MONGODB_URI"),
                            error = %err_msg,
                            "Background MongoDB reconnect attempt failed; still serving on memory_fallback"
                        );
                    }
                }
            }
        }
    });
}

#[async_trait]
impl StorageBackend for SwitchableStore {
    fn backend_name(&self) -> &'static str {
        if self.mongo_connected.load(Ordering::Acquire) {
            self.active().backend_name()
        } else {
            "memory_fallback"
        }
    }

    fn storage_health(&self) -> StorageHealth {
        self.health
            .read()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
            .clone()
    }

    async fn ensure_indexes(&self) -> AppResult<()> {
        self.active().ensure_indexes().await
    }

    async fn create_user(&self, user: &UserRecord) -> AppResult<()> {
        self.active().create_user(user).await
    }

    async fn get_user_by_id(&self, user_id: &str) -> AppResult<Option<UserRecord>> {
        self.active().get_user_by_id(user_id).await
    }

    async fn get_user_by_email(&self, email: &str) -> AppResult<Option<UserRecord>> {
        self.active().get_user_by_email(email).await
    }

    async fn delete_user_by_email(&self, email: &str) -> AppResult<bool> {
        self.active().delete_user_by_email(email).await
    }

    async fn update_user(&self, user: &UserRecord) -> AppResult<()> {
        self.active().update_user(user).await
    }

    async fn list_users(&self, filter: &UserListFilter) -> AppResult<(Vec<UserRecord>, u64)> {
        self.active().list_users(filter).await
    }

    async fn top_leaderboard(&self, page: u64, limit: u64) -> AppResult<(Vec<UserRecord>, u64)> {
        self.active().top_leaderboard(page, limit).await
    }

    async fn apply_economy_mutation(
        &self,
        req: EconomyMutationRequest,
    ) -> AppResult<EconomyMutationResult> {
        self.active().apply_economy_mutation(req).await
    }

    async fn create_personal_mails(&self, mails: Vec<PersonalMail>) -> AppResult<()> {
        self.active().create_personal_mails(mails).await
    }

    async fn create_global_mail(&self, mail: GlobalMail) -> AppResult<()> {
        self.active().create_global_mail(mail).await
    }

    async fn list_inbox_for_user(&self, user_id: &str) -> AppResult<Vec<InboxItemView>> {
        self.active().list_inbox_for_user(user_id).await
    }

    async fn claim_mail_atomic(
        &self,
        user_id: &str,
        mail_id: &str,
        idempotency_key: &str,
        multiplier: u32,
    ) -> AppResult<MailClaimResult> {
        self.active()
            .claim_mail_atomic(user_id, mail_id, idempotency_key, multiplier)
            .await
    }

    async fn claim_all_mails_atomic(
        &self,
        user_id: &str,
        multiplier: u32,
    ) -> AppResult<ClaimAllResult> {
        self.active()
            .claim_all_mails_atomic(user_id, multiplier)
            .await
    }

    async fn create_giftcodes(&self, codes: Vec<GiftcodeRecord>) -> AppResult<()> {
        self.active().create_giftcodes(codes).await
    }

    async fn list_giftcodes(&self, page: u64, limit: u64) -> AppResult<(Vec<GiftcodeRecord>, u64)> {
        self.active().list_giftcodes(page, limit).await
    }

    async fn update_giftcode(
        &self,
        code: &str,
        active: Option<bool>,
        max_uses: Option<u32>,
        expires_at: Option<Option<DateTime<Utc>>>,
    ) -> AppResult<GiftcodeRecord> {
        self.active()
            .update_giftcode(code, active, max_uses, expires_at)
            .await
    }

    async fn redeem_giftcode_atomic(
        &self,
        user_id: &str,
        code: &str,
        multiplier: u32,
    ) -> AppResult<GiftcodeRedeemResult> {
        self.active()
            .redeem_giftcode_atomic(user_id, code, multiplier)
            .await
    }

    async fn list_giftcode_redemptions(
        &self,
        code: &str,
        page: u64,
        limit: u64,
    ) -> AppResult<(Vec<GiftcodeRedemption>, u64)> {
        self.active()
            .list_giftcode_redemptions(code, page, limit)
            .await
    }

    async fn list_user_transactions(
        &self,
        user_id: &str,
        limit: u64,
    ) -> AppResult<Vec<EconomyTransaction>> {
        self.active().list_user_transactions(user_id, limit).await
    }

    async fn list_users_in_mmr_range(
        &self,
        min_mmr: u32,
        max_mmr: Option<u32>,
    ) -> AppResult<Vec<UserRecord>> {
        self.active().list_users_in_mmr_range(min_mmr, max_mmr).await
    }

    async fn save_match_snapshot(
        &self,
        snapshot: MatchSnapshotRecord,
    ) -> AppResult<MatchSnapshotRecord> {
        self.active().save_match_snapshot(snapshot).await
    }

    async fn get_match_snapshot(
        &self,
        user_id: &str,
        mode: Option<&str>,
    ) -> AppResult<Option<MatchSnapshotRecord>> {
        self.active().get_match_snapshot(user_id, mode).await
    }

    async fn delete_match_snapshot(&self, user_id: &str, mode: Option<&str>) -> AppResult<u64> {
        self.active().delete_match_snapshot(user_id, mode).await
    }

    async fn save_match_replay(
        &self,
        replay: MatchReplayRecord,
    ) -> AppResult<MatchReplayRecord> {
        self.active().save_match_replay(replay).await
    }

    async fn list_match_replays(
        &self,
        user_id: Option<&str>,
        mode: Option<&str>,
        page: u64,
        limit: u64,
    ) -> AppResult<(Vec<MatchReplayRecord>, u64)> {
        self.active()
            .list_match_replays(user_id, mode, page, limit)
            .await
    }

    async fn get_match_replay(&self, replay_id: &str) -> AppResult<Option<MatchReplayRecord>> {
        self.active().get_match_replay(replay_id).await
    }

    async fn delete_match_replay(&self, replay_id: &str, user_id: &str) -> AppResult<bool> {
        self.active().delete_match_replay(replay_id, user_id).await
    }

    async fn record_match_history(&self, record: MatchHistoryRecord) -> AppResult<()> {
        self.active().record_match_history(record).await
    }

    async fn list_match_history(
        &self,
        user_id: &str,
        limit: u64,
    ) -> AppResult<Vec<MatchHistoryRecord>> {
        self.active().list_match_history(user_id, limit).await
    }

    async fn list_live_cards(&self) -> AppResult<Vec<LiveCardRecord>> {
        self.active().list_live_cards().await
    }

    async fn upsert_live_card(&self, card: LiveCardRecord) -> AppResult<LiveCardRecord> {
        self.active().upsert_live_card(card).await
    }

    async fn delete_live_card(&self, card_id: &str) -> AppResult<bool> {
        self.active().delete_live_card(card_id).await
    }

    async fn list_live_decks(&self) -> AppResult<Vec<LiveDeckRecord>> {
        self.active().list_live_decks().await
    }

    async fn upsert_live_deck(&self, deck: LiveDeckRecord) -> AppResult<LiveDeckRecord> {
        self.active().upsert_live_deck(deck).await
    }

    async fn delete_live_deck(&self, deck_id: &str) -> AppResult<bool> {
        self.active().delete_live_deck(deck_id).await
    }

    async fn list_live_heroes(&self) -> AppResult<Vec<LiveHeroRecord>> {
        self.active().list_live_heroes().await
    }

    async fn upsert_live_hero(&self, hero: LiveHeroRecord) -> AppResult<LiveHeroRecord> {
        self.active().upsert_live_hero(hero).await
    }

    async fn delete_live_hero(&self, hero_id: &str) -> AppResult<bool> {
        self.active().delete_live_hero(hero_id).await
    }

    async fn list_live_shop_items(&self) -> AppResult<Vec<LiveShopItemRecord>> {
        self.active().list_live_shop_items().await
    }

    async fn upsert_live_shop_item(&self, item: LiveShopItemRecord) -> AppResult<LiveShopItemRecord> {
        self.active().upsert_live_shop_item(item).await
    }

    async fn delete_live_shop_item(&self, item_id: &str) -> AppResult<bool> {
        self.active().delete_live_shop_item(item_id).await
    }

    async fn append_audit_log(&self, log: AdminAuditLog) -> AppResult<()> {
        self.active().append_audit_log(log).await
    }

    async fn list_audit_logs(&self, page: u64, limit: u64) -> AppResult<(Vec<AdminAuditLog>, u64)> {
        self.active().list_audit_logs(page, limit).await
    }

    async fn list_audit_logs_filtered(
        &self,
        action_filter: Option<&str>,
        actor_filter: Option<&str>,
        page: u64,
        limit: u64,
    ) -> AppResult<(Vec<AdminAuditLog>, u64)> {
        self.active()
            .list_audit_logs_filtered(action_filter, actor_filter, page, limit)
            .await
    }

    async fn get_runtime_config(&self) -> AppResult<ServerRuntimeConfig> {
        self.active().get_runtime_config().await
    }

    async fn save_runtime_config(&self, cfg: &ServerRuntimeConfig) -> AppResult<()> {
        self.active().save_runtime_config(cfg).await
    }

    async fn economy_stats(&self) -> AppResult<EconomyStats> {
        self.active().economy_stats().await
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::models::{UserRecord, UserRole};

    struct SimulatedMongoStore(MemoryStore);

    #[async_trait]
    impl StorageBackend for SimulatedMongoStore {
        fn backend_name(&self) -> &'static str {
            "mongodb"
        }
        async fn ensure_indexes(&self) -> AppResult<()> {
            self.0.ensure_indexes().await
        }
        async fn create_user(&self, user: &UserRecord) -> AppResult<()> {
            self.0.create_user(user).await
        }
        async fn get_user_by_id(&self, user_id: &str) -> AppResult<Option<UserRecord>> {
            self.0.get_user_by_id(user_id).await
        }
        async fn get_user_by_email(&self, email: &str) -> AppResult<Option<UserRecord>> {
            self.0.get_user_by_email(email).await
        }
        async fn delete_user_by_email(&self, email: &str) -> AppResult<bool> {
            self.0.delete_user_by_email(email).await
        }
        async fn update_user(&self, user: &UserRecord) -> AppResult<()> {
            self.0.update_user(user).await
        }
        async fn list_users(&self, filter: &UserListFilter) -> AppResult<(Vec<UserRecord>, u64)> {
            self.0.list_users(filter).await
        }
        async fn top_leaderboard(&self, page: u64, limit: u64) -> AppResult<(Vec<UserRecord>, u64)> {
            self.0.top_leaderboard(page, limit).await
        }
        async fn apply_economy_mutation(
            &self,
            req: EconomyMutationRequest,
        ) -> AppResult<EconomyMutationResult> {
            self.0.apply_economy_mutation(req).await
        }
        async fn create_personal_mails(&self, mails: Vec<PersonalMail>) -> AppResult<()> {
            self.0.create_personal_mails(mails).await
        }
        async fn create_global_mail(&self, mail: GlobalMail) -> AppResult<()> {
            self.0.create_global_mail(mail).await
        }
        async fn list_inbox_for_user(&self, user_id: &str) -> AppResult<Vec<InboxItemView>> {
            self.0.list_inbox_for_user(user_id).await
        }
        async fn claim_mail_atomic(
            &self,
            user_id: &str,
            mail_id: &str,
            idempotency_key: &str,
            multiplier: u32,
        ) -> AppResult<MailClaimResult> {
            self.0
                .claim_mail_atomic(user_id, mail_id, idempotency_key, multiplier)
                .await
        }
        async fn claim_all_mails_atomic(
            &self,
            user_id: &str,
            multiplier: u32,
        ) -> AppResult<ClaimAllResult> {
            self.0.claim_all_mails_atomic(user_id, multiplier).await
        }
        async fn create_giftcodes(&self, codes: Vec<GiftcodeRecord>) -> AppResult<()> {
            self.0.create_giftcodes(codes).await
        }
        async fn list_giftcodes(
            &self,
            page: u64,
            limit: u64,
        ) -> AppResult<(Vec<GiftcodeRecord>, u64)> {
            self.0.list_giftcodes(page, limit).await
        }
        async fn update_giftcode(
            &self,
            code: &str,
            active: Option<bool>,
            max_uses: Option<u32>,
            expires_at: Option<Option<DateTime<Utc>>>,
        ) -> AppResult<GiftcodeRecord> {
            self.0
                .update_giftcode(code, active, max_uses, expires_at)
                .await
        }
        async fn redeem_giftcode_atomic(
            &self,
            user_id: &str,
            code: &str,
            multiplier: u32,
        ) -> AppResult<GiftcodeRedeemResult> {
            self.0
                .redeem_giftcode_atomic(user_id, code, multiplier)
                .await
        }
        async fn list_giftcode_redemptions(
            &self,
            code: &str,
            page: u64,
            limit: u64,
        ) -> AppResult<(Vec<GiftcodeRedemption>, u64)> {
            self.0.list_giftcode_redemptions(code, page, limit).await
        }
        async fn list_user_transactions(
            &self,
            user_id: &str,
            limit: u64,
        ) -> AppResult<Vec<EconomyTransaction>> {
            self.0.list_user_transactions(user_id, limit).await
        }
        async fn list_users_in_mmr_range(
            &self,
            min_mmr: u32,
            max_mmr: Option<u32>,
        ) -> AppResult<Vec<UserRecord>> {
            self.0.list_users_in_mmr_range(min_mmr, max_mmr).await
        }
        async fn save_match_snapshot(
            &self,
            snapshot: MatchSnapshotRecord,
        ) -> AppResult<MatchSnapshotRecord> {
            self.0.save_match_snapshot(snapshot).await
        }
        async fn get_match_snapshot(
            &self,
            user_id: &str,
            mode: Option<&str>,
        ) -> AppResult<Option<MatchSnapshotRecord>> {
            self.0.get_match_snapshot(user_id, mode).await
        }
        async fn delete_match_snapshot(&self, user_id: &str, mode: Option<&str>) -> AppResult<u64> {
            self.0.delete_match_snapshot(user_id, mode).await
        }
        async fn save_match_replay(
            &self,
            replay: MatchReplayRecord,
        ) -> AppResult<MatchReplayRecord> {
            self.0.save_match_replay(replay).await
        }
        async fn list_match_replays(
            &self,
            user_id: Option<&str>,
            mode: Option<&str>,
            page: u64,
            limit: u64,
        ) -> AppResult<(Vec<MatchReplayRecord>, u64)> {
            self.0.list_match_replays(user_id, mode, page, limit).await
        }
        async fn get_match_replay(&self, replay_id: &str) -> AppResult<Option<MatchReplayRecord>> {
            self.0.get_match_replay(replay_id).await
        }
        async fn delete_match_replay(&self, replay_id: &str, user_id: &str) -> AppResult<bool> {
            self.0.delete_match_replay(replay_id, user_id).await
        }
        async fn record_match_history(&self, record: MatchHistoryRecord) -> AppResult<()> {
            self.0.record_match_history(record).await
        }
        async fn list_match_history(
            &self,
            user_id: &str,
            limit: u64,
        ) -> AppResult<Vec<MatchHistoryRecord>> {
            self.0.list_match_history(user_id, limit).await
        }
        async fn list_live_cards(&self) -> AppResult<Vec<LiveCardRecord>> {
            self.0.list_live_cards().await
        }
        async fn upsert_live_card(&self, card: LiveCardRecord) -> AppResult<LiveCardRecord> {
            self.0.upsert_live_card(card).await
        }
        async fn delete_live_card(&self, card_id: &str) -> AppResult<bool> {
            self.0.delete_live_card(card_id).await
        }
        async fn list_live_decks(&self) -> AppResult<Vec<LiveDeckRecord>> {
            self.0.list_live_decks().await
        }
        async fn upsert_live_deck(&self, deck: LiveDeckRecord) -> AppResult<LiveDeckRecord> {
            self.0.upsert_live_deck(deck).await
        }
        async fn delete_live_deck(&self, deck_id: &str) -> AppResult<bool> {
            self.0.delete_live_deck(deck_id).await
        }
        async fn list_live_heroes(&self) -> AppResult<Vec<LiveHeroRecord>> {
            self.0.list_live_heroes().await
        }
        async fn upsert_live_hero(&self, hero: LiveHeroRecord) -> AppResult<LiveHeroRecord> {
            self.0.upsert_live_hero(hero).await
        }
        async fn delete_live_hero(&self, hero_id: &str) -> AppResult<bool> {
            self.0.delete_live_hero(hero_id).await
        }
        async fn list_live_shop_items(&self) -> AppResult<Vec<LiveShopItemRecord>> {
            self.0.list_live_shop_items().await
        }
        async fn upsert_live_shop_item(
            &self,
            item: LiveShopItemRecord,
        ) -> AppResult<LiveShopItemRecord> {
            self.0.upsert_live_shop_item(item).await
        }
        async fn delete_live_shop_item(&self, item_id: &str) -> AppResult<bool> {
            self.0.delete_live_shop_item(item_id).await
        }
        async fn append_audit_log(&self, log: AdminAuditLog) -> AppResult<()> {
            self.0.append_audit_log(log).await
        }
        async fn list_audit_logs(
            &self,
            page: u64,
            limit: u64,
        ) -> AppResult<(Vec<AdminAuditLog>, u64)> {
            self.0.list_audit_logs(page, limit).await
        }
        async fn list_audit_logs_filtered(
            &self,
            action_filter: Option<&str>,
            actor_filter: Option<&str>,
            page: u64,
            limit: u64,
        ) -> AppResult<(Vec<AdminAuditLog>, u64)> {
            self.0
                .list_audit_logs_filtered(action_filter, actor_filter, page, limit)
                .await
        }
        async fn get_runtime_config(&self) -> AppResult<ServerRuntimeConfig> {
            self.0.get_runtime_config().await
        }
        async fn save_runtime_config(&self, cfg: &ServerRuntimeConfig) -> AppResult<()> {
            self.0.save_runtime_config(cfg).await
        }
        async fn economy_stats(&self) -> AppResult<EconomyStats> {
            self.0.economy_stats().await
        }
    }

    #[tokio::test]
    async fn test_switchable_store_degraded_to_promoted_hot_swap() {
        let err = "MongoDB ping failed: received fatal alert: InternalError".to_string();
        let hint = diagnose_mongo_error(&err).map(ToOwned::to_owned);
        assert!(
            hint.as_deref()
                .is_some_and(|h| h.contains("0.0.0.0/0") && h.contains("Network Access")),
            "expected Atlas Network Access diagnostic hint"
        );

        let store = SwitchableStore::degraded_fallback(MemoryStore::new(), err, hint);
        assert_eq!(store.backend_name(), "memory_fallback");
        assert!(!store.is_mongodb_connected());
        let h1 = store.storage_health();
        assert!(h1.mongodb_configured);
        assert!(!h1.mongodb_connected);
        assert!(h1.degraded);
        assert!(h1.last_error.is_some());

        let fallback_user = UserRecord::new_player(
            "fallback@elementa.test".to_string(),
            "Fallback User".to_string(),
            "hash1".to_string(),
            UserRole::User,
        );
        store.create_user(&fallback_user).await.unwrap();
        assert!(store
            .get_user_by_email("fallback@elementa.test")
            .await
            .unwrap()
            .is_some());

        let attempt = store.record_reconnect_failure("timeout".to_string(), None);
        assert_eq!(attempt, 1);
        assert_eq!(store.storage_health().reconnect_attempts, 1);

        // Hot-swap to simulated MongoDB store containing a Mongo-only user
        let mongo_mem = MemoryStore::new();
        let mongo_user = UserRecord::new_player(
            "atlas@elementa.test".to_string(),
            "Atlas User".to_string(),
            "hash2".to_string(),
            UserRole::Admin,
        );
        mongo_mem.create_user(&mongo_user).await.unwrap();

        store.promote_store(Arc::new(SimulatedMongoStore(mongo_mem)));
        assert_eq!(store.backend_name(), "mongodb");
        assert!(store.is_mongodb_connected());

        let h2 = store.storage_health();
        assert!(h2.mongodb_configured);
        assert!(h2.mongodb_connected);
        assert!(!h2.degraded);
        assert!(h2.last_error.is_none());
        assert!(h2.hint.is_none());

        assert!(store
            .get_user_by_email("atlas@elementa.test")
            .await
            .unwrap()
            .is_some());
        assert!(store
            .get_user_by_email("fallback@elementa.test")
            .await
            .unwrap()
            .is_none());
    }
}
