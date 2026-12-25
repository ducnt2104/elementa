pub mod memory;
pub mod mongo;
pub mod resilient;

use crate::error::AppResult;
use crate::models::{
    AdminAuditLog, EconomyStats, EconomyTransaction, GiftcodeRecord, GiftcodeRedemption,
    GlobalMail, InboxItemView, LiveCardRecord, LiveDeckRecord, LiveHeroRecord, LiveShopItemRecord,
    MatchHistoryRecord, MatchReplayRecord, MatchSnapshotRecord, PersonalMail, RewardBundle,
    ServerRuntimeConfig, UserRecord, UserRole,
};
use async_trait::async_trait;
use chrono::{DateTime, Utc};
use elementa_core::cards::card_by_id;
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Default)]
pub struct UserListFilter {
    pub search: Option<String>,
    pub role: Option<UserRole>,
    pub banned: Option<bool>,
    pub page: u64,
    pub limit: u64,
}

#[derive(Debug, Clone)]
pub struct EconomyMutationRequest {
    pub user_id: String,
    pub idempotency_key: String,
    pub kind: String,
    pub delta_elc: i64,
    pub delta_atm: i64,
    pub delta_dust: i64,
    pub add_cards: Vec<(String, u32)>,
    pub remove_cards: Vec<(String, u32)>,
    pub add_items: Vec<String>,
    pub remove_items: Vec<String>,
    pub set_pity_counter: Option<u32>,
    pub set_pack_pity: Option<(String, u32)>,
    pub add_xp: u64,
    pub ref_id: Option<String>,
    pub note: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EconomyMutationResult {
    pub user: UserRecord,
    pub transaction: EconomyTransaction,
    pub idempotent_replay: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MailClaimResult {
    pub mail_id: String,
    pub is_global: bool,
    pub rewards_applied: RewardBundle,
    pub user: UserRecord,
    pub transaction: EconomyTransaction,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ClaimAllResult {
    pub claimed_count: usize,
    pub claimed_mail_ids: Vec<String>,
    pub total_rewards: RewardBundle,
    pub user: UserRecord,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GiftcodeRedeemResult {
    pub code: String,
    pub title: String,
    pub rewards_applied: RewardBundle,
    pub user: UserRecord,
    pub transaction: EconomyTransaction,
}

/// Apply cards/items/currencies from a `RewardBundle` onto an in-memory `UserRecord`.
pub fn apply_rewards_to_user(user: &mut UserRecord, rewards: &RewardBundle) {
    user.elc = user.elc.saturating_add(rewards.elc);
    user.atm = user.atm.saturating_add(rewards.atm);
    user.atom_dust = user.atom_dust.saturating_add(rewards.atom_dust);

    for cid in &rewards.cards {
        *user.owned_cards.entry(cid.clone()).or_insert(0) += 1;
        user.unlock_hero_for_card(cid);
        if let Some(card) = card_by_id(cid) {
            if let Some(z) = card.atomic_number {
                if !user.unlocked_elements.contains(&z) {
                    user.unlocked_elements.push(z);
                }
            }
        }
    }
    for item_id in &rewards.items {
        if !user.owned_items.contains(item_id) {
            user.owned_items.push(item_id.clone());
        }
    }
    user.updated_at = Utc::now();
}

/// Apply an `EconomyMutationRequest` to a `UserRecord`, rejecting negative balances or missing cards.
pub fn validate_and_apply_mutation(
    user: &mut UserRecord,
    req: &EconomyMutationRequest,
) -> Result<(), crate::error::AppError> {
    use crate::error::AppError;

    let new_elc = user
        .elc
        .checked_add(req.delta_elc)
        .ok_or_else(|| AppError::bad_request("ELC overflow"))?;
    let new_atm = user
        .atm
        .checked_add(req.delta_atm)
        .ok_or_else(|| AppError::bad_request("ATM overflow"))?;
    let new_dust = user
        .atom_dust
        .checked_add(req.delta_dust)
        .ok_or_else(|| AppError::bad_request("Atom Dust overflow"))?;

    if new_elc < 0 {
        return Err(AppError::bad_request_code(
            "INSUFFICIENT_ELC",
            format!("Insufficient ElemCoin (ELC): have {}", user.elc),
        ));
    }
    if new_atm < 0 {
        return Err(AppError::bad_request_code(
            "INSUFFICIENT_ATM",
            format!("Insufficient AtomGem (ATM): have {}", user.atm),
        ));
    }
    if new_dust < 0 {
        return Err(AppError::bad_request_code(
            "INSUFFICIENT_DUST",
            format!("Insufficient Atom Dust: have {}", user.atom_dust),
        ));
    }

    // Validate card removals before mutating
    for (cid, qty) in &req.remove_cards {
        let owned = user.owned_cards.get(cid).copied().unwrap_or(0);
        if owned < *qty {
            return Err(AppError::bad_request_code(
                "INSUFFICIENT_CARDS",
                format!("Not enough copies of card '{cid}' (have {owned}, need {qty})"),
            ));
        }
    }

    user.elc = new_elc;
    user.atm = new_atm;
    user.atom_dust = new_dust;

    for (cid, qty) in &req.remove_cards {
        if let Some(entry) = user.owned_cards.get_mut(cid) {
            *entry = entry.saturating_sub(*qty);
            if *entry == 0 {
                user.owned_cards.remove(cid);
            }
        }
    }

    for (cid, qty) in &req.add_cards {
        if *qty > 0 {
            *user.owned_cards.entry(cid.clone()).or_insert(0) += *qty;
            user.unlock_hero_for_card(cid);
            if let Some(card) = card_by_id(cid) {
                if let Some(z) = card.atomic_number {
                    if !user.unlocked_elements.contains(&z) {
                        user.unlocked_elements.push(z);
                    }
                }
            }
        }
    }

    for item_id in &req.add_items {
        if !user.owned_items.contains(item_id) {
            user.owned_items.push(item_id.clone());
        }
    }
    for item_id in &req.remove_items {
        user.owned_items.retain(|x| x != item_id);
    }

    if let Some(pity) = req.set_pity_counter {
        user.pity_counter = pity;
    }
    if let Some((ref pack_id, pity)) = req.set_pack_pity {
        user.pack_pity_counters.insert(pack_id.clone(), pity);
    }
    if req.add_xp > 0 {
        user.add_xp(req.add_xp);
    }
    user.updated_at = Utc::now();
    Ok(())
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct StorageHealth {
    pub backend: String,
    pub mongodb_configured: bool,
    pub mongodb_connected: bool,
    pub degraded: bool,
    pub reconnect_attempts: u64,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub last_error: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub hint: Option<String>,
}

#[async_trait]
pub trait StorageBackend: Send + Sync {
    fn backend_name(&self) -> &'static str;

    fn storage_health(&self) -> StorageHealth {
        let is_mongo = self.backend_name() == "mongodb";
        StorageHealth {
            backend: self.backend_name().to_string(),
            mongodb_configured: is_mongo,
            mongodb_connected: is_mongo,
            degraded: false,
            reconnect_attempts: 0,
            last_error: None,
            hint: None,
        }
    }

    async fn ensure_indexes(&self) -> AppResult<()>;

    // ---- Users ----
    async fn create_user(&self, user: &UserRecord) -> AppResult<()>;
    async fn get_user_by_id(&self, user_id: &str) -> AppResult<Option<UserRecord>>;
    async fn get_user_by_email(&self, email: &str) -> AppResult<Option<UserRecord>>;
    async fn delete_user_by_email(&self, email: &str) -> AppResult<bool>;
    async fn update_user(&self, user: &UserRecord) -> AppResult<()>;
    async fn list_users(&self, filter: &UserListFilter) -> AppResult<(Vec<UserRecord>, u64)>;
    async fn top_leaderboard(&self, page: u64, limit: u64) -> AppResult<(Vec<UserRecord>, u64)>;

    // ---- ACID Economy Ledger ----
    async fn apply_economy_mutation(
        &self,
        req: EconomyMutationRequest,
    ) -> AppResult<EconomyMutationResult>;

    // ---- Inbox (Personal + Global Broadcast + user_mail_claims) ----
    async fn create_personal_mails(&self, mails: Vec<PersonalMail>) -> AppResult<()>;
    async fn create_global_mail(&self, mail: GlobalMail) -> AppResult<()>;
    async fn list_inbox_for_user(&self, user_id: &str) -> AppResult<Vec<InboxItemView>>;
    async fn claim_mail_atomic(
        &self,
        user_id: &str,
        mail_id: &str,
        idempotency_key: &str,
        multiplier: u32,
    ) -> AppResult<MailClaimResult>;
    async fn claim_all_mails_atomic(
        &self,
        user_id: &str,
        multiplier: u32,
    ) -> AppResult<ClaimAllResult>;

    // ---- Giftcodes & Atomic Redemptions ----
    async fn create_giftcodes(&self, codes: Vec<GiftcodeRecord>) -> AppResult<()>;
    async fn list_giftcodes(&self, page: u64, limit: u64) -> AppResult<(Vec<GiftcodeRecord>, u64)>;
    async fn update_giftcode(
        &self,
        code: &str,
        active: Option<bool>,
        max_uses: Option<u32>,
        expires_at: Option<Option<DateTime<Utc>>>,
    ) -> AppResult<GiftcodeRecord>;
    async fn redeem_giftcode_atomic(
        &self,
        user_id: &str,
        code: &str,
        multiplier: u32,
    ) -> AppResult<GiftcodeRedeemResult>;
    async fn list_giftcode_redemptions(
        &self,
        code: &str,
        page: u64,
        limit: u64,
    ) -> AppResult<(Vec<GiftcodeRedemption>, u64)>;

    // ---- Player Telemetry & Rank Queries ----
    async fn list_user_transactions(
        &self,
        user_id: &str,
        limit: u64,
    ) -> AppResult<Vec<EconomyTransaction>>;
    async fn list_users_in_mmr_range(
        &self,
        min_mmr: u32,
        max_mmr: Option<u32>,
    ) -> AppResult<Vec<UserRecord>>;

    // ---- Match Snapshots, Replays & History ----
    async fn save_match_snapshot(&self, snapshot: MatchSnapshotRecord) -> AppResult<MatchSnapshotRecord>;
    async fn get_match_snapshot(
        &self,
        user_id: &str,
        mode: Option<&str>,
    ) -> AppResult<Option<MatchSnapshotRecord>>;
    async fn delete_match_snapshot(&self, user_id: &str, mode: Option<&str>) -> AppResult<u64>;

    async fn save_match_replay(&self, replay: MatchReplayRecord) -> AppResult<MatchReplayRecord>;
    async fn list_match_replays(
        &self,
        user_id: Option<&str>,
        mode: Option<&str>,
        page: u64,
        limit: u64,
    ) -> AppResult<(Vec<MatchReplayRecord>, u64)>;
    async fn get_match_replay(&self, replay_id: &str) -> AppResult<Option<MatchReplayRecord>>;
    async fn delete_match_replay(&self, replay_id: &str, user_id: &str) -> AppResult<bool>;

    async fn record_match_history(&self, record: MatchHistoryRecord) -> AppResult<()>;
    async fn list_match_history(
        &self,
        user_id: &str,
        limit: u64,
    ) -> AppResult<Vec<MatchHistoryRecord>>;

    // ---- Live-Ops Content CRUD (cards, decks, moba_heroes, shop_items) ----
    async fn list_live_cards(&self) -> AppResult<Vec<LiveCardRecord>>;
    async fn upsert_live_card(&self, card: LiveCardRecord) -> AppResult<LiveCardRecord>;
    async fn delete_live_card(&self, card_id: &str) -> AppResult<bool>;

    async fn list_live_decks(&self) -> AppResult<Vec<LiveDeckRecord>>;
    async fn upsert_live_deck(&self, deck: LiveDeckRecord) -> AppResult<LiveDeckRecord>;
    async fn delete_live_deck(&self, deck_id: &str) -> AppResult<bool>;

    async fn list_live_heroes(&self) -> AppResult<Vec<LiveHeroRecord>>;
    async fn upsert_live_hero(&self, hero: LiveHeroRecord) -> AppResult<LiveHeroRecord>;
    async fn delete_live_hero(&self, hero_id: &str) -> AppResult<bool>;

    async fn list_live_shop_items(&self) -> AppResult<Vec<LiveShopItemRecord>>;
    async fn upsert_live_shop_item(&self, item: LiveShopItemRecord) -> AppResult<LiveShopItemRecord>;
    async fn delete_live_shop_item(&self, item_id: &str) -> AppResult<bool>;

    // ---- Admin Governance Audit Logs & Runtime Config ----
    async fn append_audit_log(&self, log: AdminAuditLog) -> AppResult<()>;
    async fn list_audit_logs(&self, page: u64, limit: u64) -> AppResult<(Vec<AdminAuditLog>, u64)>;
    async fn list_audit_logs_filtered(
        &self,
        action_filter: Option<&str>,
        actor_filter: Option<&str>,
        page: u64,
        limit: u64,
    ) -> AppResult<(Vec<AdminAuditLog>, u64)>;
    async fn get_runtime_config(&self) -> AppResult<ServerRuntimeConfig>;
    async fn save_runtime_config(&self, cfg: &ServerRuntimeConfig) -> AppResult<()>;
    async fn economy_stats(&self) -> AppResult<EconomyStats>;
}
