use crate::error::{AppError, AppResult};
use crate::models::{
    AdminAuditLog, EconomyStats, EconomyTransaction, GiftcodeRecord, GiftcodeRedemption,
    GlobalMail, InboxItemView, PersonalMail, RewardBundle, ServerRuntimeConfig, UserMailClaim,
    UserRecord,
};
use crate::storage::{
    apply_rewards_to_user, validate_and_apply_mutation, ClaimAllResult, EconomyMutationRequest,
    EconomyMutationResult, GiftcodeRedeemResult, MailClaimResult, StorageBackend, UserListFilter,
};
use async_trait::async_trait;
use chrono::{DateTime, Utc};
use std::collections::{HashMap, HashSet};
use std::sync::Arc;
use tokio::sync::Mutex;

#[derive(Default)]
struct MemoryDb {
    users: HashMap<String, UserRecord>,
    email_index: HashMap<String, String>, // email -> user_id
    transactions: Vec<EconomyTransaction>,
    idempotency_index: HashMap<String, EconomyTransaction>,
    personal_mails: HashMap<String, PersonalMail>,
    global_mails: HashMap<String, GlobalMail>,
    user_mail_claims: HashSet<(String, String)>, // (user_id, mail_id)
    user_mail_claim_records: HashMap<(String, String), UserMailClaim>,
    giftcodes: HashMap<String, GiftcodeRecord>,
    giftcode_redemptions: HashSet<(String, String)>, // (code, user_id)
    giftcode_redemption_records: Vec<GiftcodeRedemption>,
    audit_logs: Vec<AdminAuditLog>,
    runtime_config: ServerRuntimeConfig,
}

/// Thread-safe ACID-transactional in-memory store with identical semantics to `MongoStore`.
/// Automatically selected when `MONGODB_URI` is unset (local dev & automated test suites).
#[derive(Clone)]
pub struct MemoryStore {
    db: Arc<Mutex<MemoryDb>>,
}

impl Default for MemoryStore {
    fn default() -> Self {
        Self::new()
    }
}

impl MemoryStore {
    pub fn new() -> Self {
        Self {
            db: Arc::new(Mutex::new(MemoryDb::default())),
        }
    }
}

#[async_trait]
impl StorageBackend for MemoryStore {
    fn backend_name(&self) -> &'static str {
        "memory"
    }

    async fn ensure_indexes(&self) -> AppResult<()> {
        Ok(())
    }

    async fn create_user(&self, user: &UserRecord) -> AppResult<()> {
        let mut db = self.db.lock().await;
        let email_key = user.email.trim().to_lowercase();
        if db.email_index.contains_key(&email_key) {
            return Err(AppError::conflict(
                "EMAIL_EXISTS",
                "An account with this email already exists",
            ));
        }
        let mut record = user.clone();
        record.email = email_key.clone();
        db.email_index.insert(email_key, record.id.clone());
        db.users.insert(record.id.clone(), record);
        Ok(())
    }

    async fn get_user_by_id(&self, user_id: &str) -> AppResult<Option<UserRecord>> {
        let db = self.db.lock().await;
        Ok(db.users.get(user_id).cloned())
    }

    async fn get_user_by_email(&self, email: &str) -> AppResult<Option<UserRecord>> {
        let db = self.db.lock().await;
        let key = email.trim().to_lowercase();
        Ok(db
            .email_index
            .get(&key)
            .and_then(|id| db.users.get(id))
            .cloned())
    }

    async fn update_user(&self, user: &UserRecord) -> AppResult<()> {
        let mut db = self.db.lock().await;
        let Some(existing) = db.users.get(&user.id).cloned() else {
            return Err(AppError::not_found("User not found"));
        };
        let new_email = user.email.trim().to_lowercase();
        if existing.email != new_email {
            if let Some(other_id) = db.email_index.get(&new_email) {
                if other_id != &user.id {
                    return Err(AppError::conflict(
                        "EMAIL_EXISTS",
                        "Target email is already in use",
                    ));
                }
            }
            db.email_index.remove(&existing.email);
            db.email_index.insert(new_email.clone(), user.id.clone());
        }
        let mut updated = user.clone();
        updated.email = new_email;
        updated.updated_at = Utc::now();
        db.users.insert(updated.id.clone(), updated);
        Ok(())
    }

    async fn list_users(&self, filter: &UserListFilter) -> AppResult<(Vec<UserRecord>, u64)> {
        let db = self.db.lock().await;
        let q = filter
            .search
            .as_deref()
            .map(|s| s.trim().to_lowercase())
            .filter(|s| !s.is_empty());

        let mut matching: Vec<UserRecord> = db
            .users
            .values()
            .filter(|u| {
                if let Some(role) = filter.role {
                    if u.role != role {
                        return false;
                    }
                }
                if let Some(banned) = filter.banned {
                    if u.banned != banned {
                        return false;
                    }
                }
                if let Some(ref query) = q {
                    let hit = u.email.to_lowercase().contains(query)
                        || u.display_name.to_lowercase().contains(query)
                        || u.id.to_lowercase().contains(query);
                    if !hit {
                        return false;
                    }
                }
                true
            })
            .cloned()
            .collect();

        matching.sort_by_key(|a| std::cmp::Reverse(a.created_at));
        let total = matching.len() as u64;
        let limit = filter.limit.clamp(1, 100) as usize;
        let page = filter.page.max(1) as usize;
        let start = (page - 1).saturating_mul(limit);
        let slice = matching.into_iter().skip(start).take(limit).collect();
        Ok((slice, total))
    }

    async fn top_leaderboard(&self, page: u64, limit: u64) -> AppResult<(Vec<UserRecord>, u64)> {
        let db = self.db.lock().await;
        let mut users: Vec<UserRecord> = db
            .users
            .values()
            .filter(|u| !u.banned)
            .cloned()
            .collect();
        users.sort_by(|a, b| {
            b.rank_mmr
                .cmp(&a.rank_mmr)
                .then_with(|| b.wins.cmp(&a.wins))
                .then_with(|| a.created_at.cmp(&b.created_at))
        });
        let total = users.len() as u64;
        let lim = limit.clamp(1, 100) as usize;
        let pg = page.max(1) as usize;
        let start = (pg - 1).saturating_mul(lim);
        let slice = users.into_iter().skip(start).take(lim).collect();
        Ok((slice, total))
    }

    async fn apply_economy_mutation(
        &self,
        req: EconomyMutationRequest,
    ) -> AppResult<EconomyMutationResult> {
        let mut db = self.db.lock().await;

        if let Some(existing_tx) = db.idempotency_index.get(&req.idempotency_key).cloned() {
            if existing_tx.user_id != req.user_id {
                return Err(AppError::conflict(
                    "IDEMPOTENCY_CONFLICT",
                    "Idempotency key already used by another user",
                ));
            }
            let user = db
                .users
                .get(&req.user_id)
                .cloned()
                .ok_or_else(|| AppError::not_found("User not found"))?;
            return Ok(EconomyMutationResult {
                user,
                transaction: existing_tx,
                idempotent_replay: true,
            });
        }

        let mut user = db
            .users
            .get(&req.user_id)
            .cloned()
            .ok_or_else(|| AppError::not_found("User not found"))?;

        validate_and_apply_mutation(&mut user, &req)?;

        let tx = EconomyTransaction {
            id: uuid::Uuid::new_v4().to_string(),
            user_id: user.id.clone(),
            idempotency_key: req.idempotency_key.clone(),
            kind: req.kind,
            delta_elc: req.delta_elc,
            delta_atm: req.delta_atm,
            delta_dust: req.delta_dust,
            balance_elc: user.elc,
            balance_atm: user.atm,
            balance_dust: user.atom_dust,
            ref_id: req.ref_id,
            note: req.note,
            created_at: Utc::now(),
        };

        db.users.insert(user.id.clone(), user.clone());
        db.transactions.push(tx.clone());
        db.idempotency_index.insert(req.idempotency_key, tx.clone());

        Ok(EconomyMutationResult {
            user,
            transaction: tx,
            idempotent_replay: false,
        })
    }

    async fn create_personal_mails(&self, mails: Vec<PersonalMail>) -> AppResult<()> {
        let mut db = self.db.lock().await;
        for m in mails {
            db.personal_mails.insert(m.id.clone(), m);
        }
        Ok(())
    }

    async fn create_global_mail(&self, mail: GlobalMail) -> AppResult<()> {
        let mut db = self.db.lock().await;
        db.global_mails.insert(mail.id.clone(), mail);
        Ok(())
    }

    async fn list_inbox_for_user(&self, user_id: &str) -> AppResult<Vec<InboxItemView>> {
        let db = self.db.lock().await;
        let now = Utc::now();
        let mut items = Vec::new();

        for m in db.personal_mails.values() {
            if m.user_id != user_id {
                continue;
            }
            if m.expires_at.is_some_and(|exp| exp < now && !m.claimed) {
                continue;
            }
            items.push(InboxItemView {
                id: m.id.clone(),
                is_global: false,
                title: m.title.clone(),
                body: m.body.clone(),
                sender_name: m.sender_name.clone(),
                rewards: m.rewards.clone(),
                claimed: m.claimed,
                claimed_at: m.claimed_at,
                created_at: m.created_at,
                expires_at: m.expires_at,
            });
        }

        for gm in db.global_mails.values() {
            let claim_rec = db
                .user_mail_claim_records
                .get(&(user_id.to_string(), gm.id.clone()));
            if gm.expires_at.is_some_and(|exp| exp < now && claim_rec.is_none()) {
                continue;
            }
            items.push(InboxItemView {
                id: gm.id.clone(),
                is_global: true,
                title: gm.title.clone(),
                body: gm.body.clone(),
                sender_name: gm.sender_name.clone(),
                rewards: gm.rewards.clone(),
                claimed: claim_rec.is_some(),
                claimed_at: claim_rec.map(|c| c.claimed_at),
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
        let mut db = self.db.lock().await;
        let now = Utc::now();

        if db.idempotency_index.contains_key(idempotency_key) {
            return Err(AppError::conflict(
                "MAIL_ALREADY_CLAIMED",
                "This mail claim idempotency key has already been processed",
            ));
        }

        let mut user = db
            .users
            .get(user_id)
            .cloned()
            .ok_or_else(|| AppError::not_found("User not found"))?;

        // Check personal mail first
        if let Some(pm) = db.personal_mails.get(mail_id).cloned() {
            if pm.user_id != user_id {
                return Err(AppError::not_found("Mail not found"));
            }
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

            let rewards_applied = pm.rewards.scaled(multiplier);
            apply_rewards_to_user(&mut user, &rewards_applied);

            let tx = EconomyTransaction {
                id: uuid::Uuid::new_v4().to_string(),
                user_id: user.id.clone(),
                idempotency_key: idempotency_key.to_string(),
                kind: "inbox_claim_personal".to_string(),
                delta_elc: rewards_applied.elc,
                delta_atm: rewards_applied.atm,
                delta_dust: rewards_applied.atom_dust,
                balance_elc: user.elc,
                balance_atm: user.atm,
                balance_dust: user.atom_dust,
                ref_id: Some(mail_id.to_string()),
                note: format!("Claimed personal mail: {}", pm.title),
                created_at: now,
            };

            if let Some(pm_mut) = db.personal_mails.get_mut(mail_id) {
                pm_mut.claimed = true;
                pm_mut.claimed_at = Some(now);
            }
            db.users.insert(user.id.clone(), user.clone());
            db.transactions.push(tx.clone());
            db.idempotency_index
                .insert(idempotency_key.to_string(), tx.clone());

            return Ok(MailClaimResult {
                mail_id: mail_id.to_string(),
                is_global: false,
                rewards_applied,
                user,
                transaction: tx,
            });
        }

        // Check global broadcast mail
        if let Some(gm) = db.global_mails.get(mail_id).cloned() {
            let claim_key = (user_id.to_string(), mail_id.to_string());
            if db.user_mail_claims.contains(&claim_key) {
                return Err(AppError::conflict(
                    "MAIL_ALREADY_CLAIMED",
                    "Global broadcast mail has already been claimed by this user",
                ));
            }
            if gm.expires_at.is_some_and(|exp| exp < now) {
                return Err(AppError::bad_request_code(
                    "MAIL_EXPIRED",
                    "Global mail has expired",
                ));
            }

            let rewards_applied = gm.rewards.scaled(multiplier);
            apply_rewards_to_user(&mut user, &rewards_applied);

            let tx = EconomyTransaction {
                id: uuid::Uuid::new_v4().to_string(),
                user_id: user.id.clone(),
                idempotency_key: idempotency_key.to_string(),
                kind: "inbox_claim_global".to_string(),
                delta_elc: rewards_applied.elc,
                delta_atm: rewards_applied.atm,
                delta_dust: rewards_applied.atom_dust,
                balance_elc: user.elc,
                balance_atm: user.atm,
                balance_dust: user.atom_dust,
                ref_id: Some(mail_id.to_string()),
                note: format!("Claimed global mail: {}", gm.title),
                created_at: now,
            };

            let claim = UserMailClaim {
                id: uuid::Uuid::new_v4().to_string(),
                user_id: user_id.to_string(),
                mail_id: mail_id.to_string(),
                claimed_at: now,
            };
            db.user_mail_claims.insert(claim_key.clone());
            db.user_mail_claim_records.insert(claim_key, claim);
            db.users.insert(user.id.clone(), user.clone());
            db.transactions.push(tx.clone());
            db.idempotency_index
                .insert(idempotency_key.to_string(), tx.clone());

            return Ok(MailClaimResult {
                mail_id: mail_id.to_string(),
                is_global: true,
                rewards_applied,
                user,
                transaction: tx,
            });
        }

        Err(AppError::not_found("Mail not found"))
    }

    async fn claim_all_mails_atomic(
        &self,
        user_id: &str,
        multiplier: u32,
    ) -> AppResult<ClaimAllResult> {
        let mut db = self.db.lock().await;
        let now = Utc::now();

        let mut user = db
            .users
            .get(user_id)
            .cloned()
            .ok_or_else(|| AppError::not_found("User not found"))?;

        let mut claimed_ids = Vec::new();
        let mut total_rewards = RewardBundle::default();

        // Collect unclaimed personal mails
        let personal_ids: Vec<String> = db
            .personal_mails
            .values()
            .filter(|m| {
                m.user_id == user_id
                    && !m.claimed
                    && !m.expires_at.is_some_and(|exp| exp < now)
            })
            .map(|m| m.id.clone())
            .collect();

        for mid in personal_ids {
            if let Some(m) = db.personal_mails.get_mut(&mid) {
                let r = m.rewards.scaled(multiplier);
                apply_rewards_to_user(&mut user, &r);
                total_rewards.elc += r.elc;
                total_rewards.atm += r.atm;
                total_rewards.atom_dust += r.atom_dust;
                total_rewards.cards.extend(r.cards);
                total_rewards.items.extend(r.items);
                m.claimed = true;
                m.claimed_at = Some(now);
                claimed_ids.push(mid);
            }
        }

        // Collect unclaimed global mails
        let global_to_claim: Vec<GlobalMail> = db
            .global_mails
            .values()
            .filter(|gm| {
                !db.user_mail_claims
                    .contains(&(user_id.to_string(), gm.id.clone()))
                    && !gm.expires_at.is_some_and(|exp| exp < now)
            })
            .cloned()
            .collect();

        for gm in global_to_claim {
            let r = gm.rewards.scaled(multiplier);
            apply_rewards_to_user(&mut user, &r);
            total_rewards.elc += r.elc;
            total_rewards.atm += r.atm;
            total_rewards.atom_dust += r.atom_dust;
            total_rewards.cards.extend(r.cards);
            total_rewards.items.extend(r.items);

            let key = (user_id.to_string(), gm.id.clone());
            db.user_mail_claims.insert(key.clone());
            db.user_mail_claim_records.insert(
                key,
                UserMailClaim {
                    id: uuid::Uuid::new_v4().to_string(),
                    user_id: user_id.to_string(),
                    mail_id: gm.id.clone(),
                    claimed_at: now,
                },
            );
            claimed_ids.push(gm.id);
        }

        if !claimed_ids.is_empty() {
            let idem = format!("claim_all:{user_id}:{}", uuid::Uuid::new_v4());
            let tx = EconomyTransaction {
                id: uuid::Uuid::new_v4().to_string(),
                user_id: user.id.clone(),
                idempotency_key: idem.clone(),
                kind: "inbox_claim_all".to_string(),
                delta_elc: total_rewards.elc,
                delta_atm: total_rewards.atm,
                delta_dust: total_rewards.atom_dust,
                balance_elc: user.elc,
                balance_atm: user.atm,
                balance_dust: user.atom_dust,
                ref_id: Some(format!("{} mails", claimed_ids.len())),
                note: "Claimed all inbox rewards".to_string(),
                created_at: now,
            };
            db.users.insert(user.id.clone(), user.clone());
            db.transactions.push(tx.clone());
            db.idempotency_index.insert(idem, tx);
        }

        Ok(ClaimAllResult {
            claimed_count: claimed_ids.len(),
            claimed_mail_ids: claimed_ids,
            total_rewards,
            user,
        })
    }

    async fn create_giftcodes(&self, codes: Vec<GiftcodeRecord>) -> AppResult<()> {
        let mut db = self.db.lock().await;
        for c in &codes {
            let norm = c.code.trim().to_uppercase();
            if db.giftcodes.contains_key(&norm) {
                return Err(AppError::conflict(
                    "GIFTCODE_EXISTS",
                    format!("Giftcode '{norm}' already exists"),
                ));
            }
        }
        for mut c in codes {
            c.code = c.code.trim().to_uppercase();
            db.giftcodes.insert(c.code.clone(), c);
        }
        Ok(())
    }

    async fn list_giftcodes(&self, page: u64, limit: u64) -> AppResult<(Vec<GiftcodeRecord>, u64)> {
        let db = self.db.lock().await;
        let mut all: Vec<GiftcodeRecord> = db.giftcodes.values().cloned().collect();
        all.sort_by_key(|a| std::cmp::Reverse(a.created_at));
        let total = all.len() as u64;
        let lim = limit.clamp(1, 500) as usize;
        let pg = page.max(1) as usize;
        let start = (pg - 1).saturating_mul(lim);
        let slice = all.into_iter().skip(start).take(lim).collect();
        Ok((slice, total))
    }

    async fn update_giftcode(
        &self,
        code: &str,
        active: Option<bool>,
        max_uses: Option<u32>,
        expires_at: Option<Option<DateTime<Utc>>>,
    ) -> AppResult<GiftcodeRecord> {
        let mut db = self.db.lock().await;
        let norm = code.trim().to_uppercase();
        let gc = db
            .giftcodes
            .get_mut(&norm)
            .ok_or_else(|| AppError::not_found(format!("Giftcode '{norm}' not found")))?;
        if let Some(a) = active {
            gc.active = a;
        }
        if let Some(m) = max_uses {
            gc.max_uses = m;
        }
        if let Some(exp) = expires_at {
            gc.expires_at = exp;
        }
        Ok(gc.clone())
    }

    async fn redeem_giftcode_atomic(
        &self,
        user_id: &str,
        code: &str,
        multiplier: u32,
    ) -> AppResult<GiftcodeRedeemResult> {
        let mut db = self.db.lock().await;
        let now = Utc::now();
        let norm = code.trim().to_uppercase();

        let gc = db
            .giftcodes
            .get(&norm)
            .cloned()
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
        let redeem_key = (norm.clone(), user_id.to_string());
        if db.giftcode_redemptions.contains(&redeem_key) {
            return Err(AppError::conflict(
                "GIFTCODE_ALREADY_REDEEMED",
                "You have already redeemed this giftcode",
            ));
        }
        if gc.used_count >= gc.max_uses {
            return Err(AppError::conflict(
                "GIFTCODE_EXHAUSTED",
                "This giftcode has reached its maximum redemption limit",
            ));
        }

        let mut user = db
            .users
            .get(user_id)
            .cloned()
            .ok_or_else(|| AppError::not_found("User not found"))?;

        let rewards_applied = gc.rewards.scaled(multiplier);
        apply_rewards_to_user(&mut user, &rewards_applied);

        let idem = format!("giftcode:{norm}:{user_id}");
        let tx = EconomyTransaction {
            id: uuid::Uuid::new_v4().to_string(),
            user_id: user.id.clone(),
            idempotency_key: idem.clone(),
            kind: "giftcode_redeem".to_string(),
            delta_elc: rewards_applied.elc,
            delta_atm: rewards_applied.atm,
            delta_dust: rewards_applied.atom_dust,
            balance_elc: user.elc,
            balance_atm: user.atm,
            balance_dust: user.atom_dust,
            ref_id: Some(norm.clone()),
            note: format!("Redeemed giftcode {norm}"),
            created_at: now,
        };

        if let Some(gc_mut) = db.giftcodes.get_mut(&norm) {
            gc_mut.used_count += 1;
        }
        db.giftcode_redemptions.insert(redeem_key);
        db.giftcode_redemption_records.push(GiftcodeRedemption {
            id: uuid::Uuid::new_v4().to_string(),
            code: norm.clone(),
            user_id: user_id.to_string(),
            redeemed_at: now,
        });
        db.users.insert(user.id.clone(), user.clone());
        db.transactions.push(tx.clone());
        db.idempotency_index.insert(idem, tx.clone());

        Ok(GiftcodeRedeemResult {
            code: norm,
            title: gc.title,
            rewards_applied,
            user,
            transaction: tx,
        })
    }

    async fn append_audit_log(&self, log: AdminAuditLog) -> AppResult<()> {
        let mut db = self.db.lock().await;
        db.audit_logs.push(log);
        Ok(())
    }

    async fn list_audit_logs(&self, page: u64, limit: u64) -> AppResult<(Vec<AdminAuditLog>, u64)> {
        let db = self.db.lock().await;
        let mut logs = db.audit_logs.clone();
        logs.sort_by_key(|a| std::cmp::Reverse(a.created_at));
        let total = logs.len() as u64;
        let lim = limit.clamp(1, 200) as usize;
        let pg = page.max(1) as usize;
        let start = (pg - 1).saturating_mul(lim);
        let slice = logs.into_iter().skip(start).take(lim).collect();
        Ok((slice, total))
    }

    async fn get_runtime_config(&self) -> AppResult<ServerRuntimeConfig> {
        let db = self.db.lock().await;
        Ok(db.runtime_config.clone())
    }

    async fn save_runtime_config(&self, cfg: &ServerRuntimeConfig) -> AppResult<()> {
        let mut db = self.db.lock().await;
        db.runtime_config = cfg.clone();
        Ok(())
    }

    async fn economy_stats(&self) -> AppResult<EconomyStats> {
        let db = self.db.lock().await;
        let mut stats = EconomyStats {
            total_users: db.users.len() as u64,
            total_transactions: db.transactions.len() as u64,
            total_giftcodes: db.giftcodes.len() as u64,
            total_global_mails: db.global_mails.len() as u64,
            ..Default::default()
        };
        for u in db.users.values() {
            if u.banned {
                stats.banned_users += 1;
            }
            stats.total_elc_circulation = stats.total_elc_circulation.saturating_add(u.elc);
            stats.total_atm_circulation = stats.total_atm_circulation.saturating_add(u.atm);
            stats.total_dust_circulation = stats.total_dust_circulation.saturating_add(u.atom_dust);
        }
        Ok(stats)
    }
}
