use chrono::{DateTime, Datelike, Duration, FixedOffset, Utc};
use elementa_core::cards::preset_decks;
use elementa_core::economy::{quest_templates, rank_for_elo, BoosterDropRates, QuestCadence};
use elementa_core::synergy::{
    card_unlocks_hero, mastery_level_for_xp, unlocked_heroes_from_cards,
    unlocked_passives_from_card_counts, unlocked_skins_from_card_counts,
};
use elementa_core::tcg::{LabTowerRun, TcgMatchState};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;

/// Role hierarchy: `super_admin > admin > moderator > user`.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum UserRole {
    User,
    Moderator,
    Admin,
    SuperAdmin,
}

impl UserRole {
    pub fn rank(self) -> u8 {
        match self {
            Self::User => 1,
            Self::Moderator => 2,
            Self::Admin => 3,
            Self::SuperAdmin => 4,
        }
    }

    pub fn is_admin(self) -> bool {
        matches!(self, Self::Admin | Self::SuperAdmin)
    }

    pub fn is_moderator_or_above(self) -> bool {
        self.rank() >= Self::Moderator.rank()
    }

    pub fn as_str(self) -> &'static str {
        match self {
            Self::User => "user",
            Self::Moderator => "moderator",
            Self::Admin => "admin",
            Self::SuperAdmin => "super_admin",
        }
    }

    pub fn parse_str(s: &str) -> Option<Self> {
        match s.trim().to_ascii_lowercase().as_str() {
            "user" => Some(Self::User),
            "moderator" | "mod" => Some(Self::Moderator),
            "admin" => Some(Self::Admin),
            "super_admin" | "superadmin" => Some(Self::SuperAdmin),
            _ => None,
        }
    }
}

/// Default free starter cosmetic IDs that every player is permitted to equip without purchase.
pub const DEFAULT_FREE_COSMETIC_IDS: &[&str] = &[
    "theme_default",
    "playmat_default",
    "cardback_default",
    "frame_default",
    "skin_default",
    "fx_recall_default",
    "fx_kill_default",
    "title_default",
    "banner_default",
    "emote_default",
    "audio_default",
];

pub fn is_default_free_cosmetic(item_id: &str) -> bool {
    DEFAULT_FREE_COSMETIC_IDS.contains(&item_id)
}

/// Equipped cosmetics across all 11 visual/audio slots.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct EquippedCosmetics {
    pub theme: String,
    pub playmat: String,
    pub card_back: String,
    pub avatar_frame: String,
    pub moba_skin: String,
    pub recall_fx: String,
    pub kill_fx: String,
    pub title: String,
    pub banner: String,
    pub emote_pack: String,
    pub audio_pack: String,
}

impl Default for EquippedCosmetics {
    fn default() -> Self {
        Self {
            theme: "theme_default".to_string(),
            playmat: "playmat_default".to_string(),
            card_back: "cardback_default".to_string(),
            avatar_frame: "frame_default".to_string(),
            moba_skin: "skin_default".to_string(),
            recall_fx: "fx_recall_default".to_string(),
            kill_fx: "fx_kill_default".to_string(),
            title: "title_default".to_string(),
            banner: "banner_default".to_string(),
            emote_pack: "emote_default".to_string(),
            audio_pack: "audio_default".to_string(),
        }
    }
}

impl EquippedCosmetics {
    pub fn set_slot(&mut self, slot: &str, item_id: String) -> bool {
        match slot {
            "theme" => self.theme = item_id,
            "playmat" => self.playmat = item_id,
            "card_back" => self.card_back = item_id,
            "avatar_frame" => self.avatar_frame = item_id,
            "moba_skin" => self.moba_skin = item_id,
            "recall_fx" => self.recall_fx = item_id,
            "kill_fx" => self.kill_fx = item_id,
            "title" => self.title = item_id,
            "banner" => self.banner = item_id,
            "emote_pack" => self.emote_pack = item_id,
            "audio_pack" => self.audio_pack = item_id,
            _ => return false,
        }
        true
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct QuestProgress {
    pub quest_id: String,
    pub cadence: QuestCadence,
    pub title_vi: String,
    pub metric_key: String,
    pub progress: u32,
    pub target: u32,
    pub reward_elc: u32,
    pub reward_dust: u32,
    pub reward_xp: u32,
    pub claimed: bool,
}

pub fn default_quests() -> Vec<QuestProgress> {
    quest_templates()
        .into_iter()
        .map(|q| QuestProgress {
            quest_id: q.id.to_string(),
            cadence: q.cadence,
            title_vi: q.title_vi.to_string(),
            metric_key: q.metric_key.to_string(),
            progress: 0,
            target: q.target,
            reward_elc: q.reward_atoms,
            reward_dust: q.reward_dust,
            reward_xp: q.reward_xp,
            claimed: false,
        })
        .collect()
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct SavedDeck {
    pub id: String,
    pub name: String,
    pub card_ids: Vec<String>,
    pub updated_at: DateTime<Utc>,
}

/// Return the GMT+7 (`Asia/Ho_Chi_Minh`) timezone offset.
pub fn gmt7_offset() -> FixedOffset {
    FixedOffset::east_opt(7 * 3600).expect("valid +07:00 offset")
}

/// Format the current daily period key (`YYYY-MM-DD`) in GMT+7 (resets at 00:00 GMT+7).
pub fn gmt7_day_key(now: DateTime<Utc>) -> String {
    now.with_timezone(&gmt7_offset())
        .format("%Y-%m-%d")
        .to_string()
}

/// Format yesterday's daily period key (`YYYY-MM-DD`) in GMT+7.
pub fn gmt7_yesterday_key(now: DateTime<Utc>) -> String {
    (now.with_timezone(&gmt7_offset()) - Duration::days(1))
        .format("%Y-%m-%d")
        .to_string()
}

/// Format the ISO weekly period key (`YYYY-Www`) anchored to Monday 00:00 GMT+7.
pub fn gmt7_week_key(now: DateTime<Utc>) -> String {
    let local = now.with_timezone(&gmt7_offset());
    let iso = local.iso_week();
    format!("{:04}-W{:02}", iso.year(), iso.week())
}

/// Complete authoritative player document stored in MongoDB / MemoryStore.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UserRecord {
    pub id: String,
    pub email: String,
    pub display_name: String,
    pub password_hash: String,
    pub role: UserRole,
    pub banned: bool,
    pub ban_reason: Option<String>,
    pub muted_until: Option<DateTime<Utc>>,
    pub elc: i64,
    pub atm: i64,
    pub atom_dust: i64,
    pub xp: u64,
    pub level: u32,
    pub pity_counter: u32,
    pub owned_cards: HashMap<String, u32>,
    pub owned_items: Vec<String>,
    #[serde(default)]
    pub unlocked_heroes: Vec<String>,
    #[serde(default)]
    pub unlocked_skins: Vec<String>,
    #[serde(default)]
    pub unlocked_passives: Vec<String>,
    #[serde(default)]
    pub unlocked_signature_fx: Vec<String>,
    #[serde(default)]
    pub claimed_mastery_milestones: Vec<String>,
    #[serde(default)]
    pub element_mastery_xp: HashMap<String, u32>,
    #[serde(default)]
    pub pack_pity_counters: HashMap<String, u32>,
    #[serde(default)]
    pub warnings: Vec<UserWarning>,
    pub equipped: EquippedCosmetics,
    pub decks: Vec<SavedDeck>,
    pub unlocked_elements: Vec<u8>,
    pub claimed_dex_groups: Vec<String>,
    pub quests: Vec<QuestProgress>,
    pub quest_milestones_claimed: Vec<u8>,
    pub quest_reset_day: String,
    #[serde(default)]
    pub quest_reset_week: String,
    pub checkin_streak: u32,
    pub last_checkin_date: Option<String>,
    pub last_spin_date: Option<String>,
    pub tower_floor: u8,
    pub tower_best_floor: u8,
    pub rank_mmr: u32,
    pub win_streak: u32,
    pub wins: u32,
    pub losses: u32,
    /// `None` on legacy DB documents created before this field -> auto-migrated to `true`.
    /// `Some(false)` on brand-new user accounts -> triggers 3-step onboarding once.
    #[serde(default, rename = "tutorialCompleted", alias = "tutorial_completed")]
    pub tutorial_completed: Option<bool>,
    #[serde(default, rename = "tutorialCompletedAt", alias = "tutorial_completed_at")]
    pub tutorial_completed_at: Option<DateTime<Utc>>,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

impl UserRecord {
    /// Construct a fresh player record with authoritative starter cards, deck, and balances.
    pub fn new_player(
        email: String,
        display_name: String,
        password_hash: String,
        role: UserRole,
    ) -> Self {
        let now = Utc::now();
        let presets = preset_decks();
        let starter_deck = presets[0].clone();
        let mut owned_cards: HashMap<String, u32> = HashMap::new();
        for cid in &starter_deck.card_ids {
            *owned_cards.entry(cid.clone()).or_insert(0) += 1;
        }
        let owned_ids: Vec<String> = owned_cards.keys().cloned().collect();
        let unlocked_heroes = unlocked_heroes_from_cards(&owned_ids);
        let unlocked_passives = unlocked_passives_from_card_counts(&owned_cards);
        let unlocked_skins = unlocked_skins_from_card_counts(&owned_cards);
        // Grant a starter selection of elements for Periodic Dex progression
        let unlocked_elements = vec![1, 2, 3, 6, 7, 8, 11, 17, 19, 26];

        let decks = vec![SavedDeck {
            id: "deck_starter_1".to_string(),
            name: starter_deck.name_vi.to_string(),
            card_ids: starter_deck.card_ids,
            updated_at: now,
        }];

        let is_privileged = role.is_admin() || role == UserRole::Moderator;

        Self {
            id: uuid::Uuid::new_v4().to_string(),
            email: email.trim().to_lowercase(),
            display_name,
            password_hash,
            role,
            banned: false,
            ban_reason: None,
            muted_until: None,
            elc: 500,
            atm: 100,
            atom_dust: 120,
            xp: 0,
            level: 1,
            pity_counter: 0,
            owned_cards,
            owned_items: Vec::new(),
            unlocked_heroes,
            unlocked_skins,
            unlocked_passives,
            unlocked_signature_fx: Vec::new(),
            claimed_mastery_milestones: Vec::new(),
            element_mastery_xp: HashMap::new(),
            pack_pity_counters: HashMap::new(),
            warnings: Vec::new(),
            equipped: EquippedCosmetics::default(),
            decks,
            unlocked_elements,
            claimed_dex_groups: Vec::new(),
            quests: default_quests(),
            quest_milestones_claimed: Vec::new(),
            quest_reset_day: gmt7_day_key(now),
            quest_reset_week: gmt7_week_key(now),
            checkin_streak: 0,
            last_checkin_date: None,
            last_spin_date: None,
            tower_floor: 1,
            tower_best_floor: 0,
            rank_mmr: 1000,
            win_streak: 0,
            wins: 0,
            losses: 0,
            tutorial_completed: Some(is_privileged),
            tutorial_completed_at: if is_privileged { Some(now) } else { None },
            created_at: now,
            updated_at: now,
        }
    }

    /// Smart legacy migration check: existing accounts created before `tutorialCompleted` existed
    /// (`None`), admin/privileged accounts, or accounts with prior play activity automatically count
    /// as having completed onboarding so returning players are never nagged.
    pub fn is_legacy_or_completed_tutorial(&self) -> bool {
        match self.tutorial_completed {
            Some(true) => true,
            None => true,
            Some(false) => {
                self.role.is_admin()
                    || self.role == UserRole::Moderator
                    || self.wins > 0
                    || self.losses > 0
                    || self.xp > 0
                    || self.rank_mmr != 1000
                    || self.checkin_streak > 0
                    || self.tower_best_floor > 0
            }
        }
    }

    /// Persist migrated `tutorialCompleted = true` for legacy/admin/active accounts.
    /// Returns `true` if modified and caller should update storage.
    pub fn migrate_tutorial_if_needed(&mut self) -> bool {
        if self.tutorial_completed == Some(true) {
            return false;
        }
        if self.is_legacy_or_completed_tutorial() {
            let now = Utc::now();
            self.tutorial_completed = Some(true);
            if self.tutorial_completed_at.is_none() {
                self.tutorial_completed_at = Some(now);
            }
            self.updated_at = now;
            return true;
        }
        false
    }

    pub fn is_muted(&self) -> bool {
        self.muted_until.is_some_and(|until| until > Utc::now())
    }

    pub fn add_xp(&mut self, amount: u64) {
        self.xp = self.xp.saturating_add(amount);
        self.level = 1 + (self.xp / 500) as u32;
    }

    /// Auto-unlock the matching MOBA Hero whenever an Element Unit card is acquired.
    /// Returns `Some(hero_id)` if a new hero was newly unlocked.
    pub fn unlock_hero_for_card(&mut self, card_id: &str) -> Option<String> {
        let hero_id = card_unlocks_hero(card_id)?;
        if !self.unlocked_heroes.iter().any(|h| h == &hero_id) {
            self.unlocked_heroes.push(hero_id.clone());
            self.unlocked_heroes.sort();
            return Some(hero_id);
        }
        None
    }

    /// Synchronize `unlocked_heroes` with every Element card currently in `owned_cards`.
    pub fn sync_unlocked_heroes_from_cards(&mut self) {
        let owned_ids: Vec<String> = self
            .owned_cards
            .iter()
            .filter_map(|(cid, &qty)| if qty > 0 { Some(cid.clone()) } else { None })
            .collect();
        for hero_id in unlocked_heroes_from_cards(&owned_ids) {
            if !self.unlocked_heroes.iter().any(|h| h == &hero_id) {
                self.unlocked_heroes.push(hero_id);
            }
        }
        self.unlocked_heroes.sort();
    }

    /// Add Shared Mastery XP to an element symbol (canonicalized via `element_by_symbol`).
    /// Returns `(new_xp, new_level)` if valid element symbol.
    pub fn add_element_mastery_xp(&mut self, symbol: &str, amount: u32) -> Option<(u32, u8)> {
        let elem = elementa_core::elements::element_by_symbol(symbol)?;
        let key = elem.symbol.to_string();
        let entry = self.element_mastery_xp.entry(key).or_insert(0);
        *entry = entry.saturating_add(amount);
        let xp = *entry;
        Some((xp, mastery_level_for_xp(xp)))
    }

    pub fn to_public(&self) -> PublicUser {
        let rank = rank_for_elo(self.rank_mmr);
        let owned_ids: Vec<String> = self
            .owned_cards
            .iter()
            .filter_map(|(cid, &qty)| if qty > 0 { Some(cid.clone()) } else { None })
            .collect();
        let mut merged_heroes = self.unlocked_heroes.clone();
        for h in unlocked_heroes_from_cards(&owned_ids) {
            if !merged_heroes.iter().any(|x| x == &h) {
                merged_heroes.push(h);
            }
        }
        merged_heroes.sort();

        let mut merged_passives = self.unlocked_passives.clone();
        for p in unlocked_passives_from_card_counts(&self.owned_cards) {
            if !merged_passives.iter().any(|x| x == &p) {
                merged_passives.push(p);
            }
        }
        merged_passives.sort();

        let mut merged_skins = self.unlocked_skins.clone();
        for s in unlocked_skins_from_card_counts(&self.owned_cards) {
            if !merged_skins.iter().any(|x| x == &s) {
                merged_skins.push(s);
            }
        }
        merged_skins.sort();

        PublicUser {
            id: self.id.clone(),
            email: self.email.clone(),
            display_name: self.display_name.clone(),
            role: self.role,
            banned: self.banned,
            ban_reason: self.ban_reason.clone(),
            muted_until: self.muted_until,
            elc: self.elc,
            atm: self.atm,
            atom_dust: self.atom_dust,
            xp: self.xp,
            level: self.level,
            pity_counter: self.pity_counter,
            pack_pity_counters: self.pack_pity_counters.clone(),
            owned_cards: self.owned_cards.clone(),
            owned_items: self.owned_items.clone(),
            unlocked_heroes: merged_heroes,
            unlocked_skins: merged_skins,
            unlocked_passives: merged_passives,
            unlocked_signature_fx: self.unlocked_signature_fx.clone(),
            claimed_mastery_milestones: self.claimed_mastery_milestones.clone(),
            element_mastery_xp: self.element_mastery_xp.clone(),
            warnings: self.warnings.clone(),
            equipped: self.equipped.clone(),
            decks: self.decks.clone(),
            unlocked_elements: self.unlocked_elements.clone(),
            claimed_dex_groups: self.claimed_dex_groups.clone(),
            quests: self.quests.clone(),
            quest_milestones_claimed: self.quest_milestones_claimed.clone(),
            checkin_streak: self.checkin_streak,
            last_checkin_date: self.last_checkin_date.clone(),
            last_spin_date: self.last_spin_date.clone(),
            tower_floor: self.tower_floor,
            tower_best_floor: self.tower_best_floor,
            rank_mmr: self.rank_mmr,
            rank_tier: rank.name_vi.to_string(),
            win_streak: self.win_streak,
            wins: self.wins,
            losses: self.losses,
            tutorial_completed: self.is_legacy_or_completed_tutorial(),
            tutorial_completed_at: self.tutorial_completed_at,
            created_at: self.created_at,
            updated_at: self.updated_at,
        }
    }
}

/// Public-safe player profile DTO (omits `password_hash`).
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PublicUser {
    pub id: String,
    pub email: String,
    pub display_name: String,
    pub role: UserRole,
    pub banned: bool,
    pub ban_reason: Option<String>,
    pub muted_until: Option<DateTime<Utc>>,
    pub elc: i64,
    pub atm: i64,
    pub atom_dust: i64,
    pub xp: u64,
    pub level: u32,
    pub pity_counter: u32,
    pub owned_cards: HashMap<String, u32>,
    pub owned_items: Vec<String>,
    #[serde(default)]
    pub unlocked_heroes: Vec<String>,
    #[serde(default)]
    pub unlocked_skins: Vec<String>,
    #[serde(default)]
    pub unlocked_passives: Vec<String>,
    #[serde(default)]
    pub unlocked_signature_fx: Vec<String>,
    #[serde(default)]
    pub claimed_mastery_milestones: Vec<String>,
    #[serde(default)]
    pub element_mastery_xp: HashMap<String, u32>,
    #[serde(default)]
    pub pack_pity_counters: HashMap<String, u32>,
    #[serde(default)]
    pub warnings: Vec<UserWarning>,
    pub equipped: EquippedCosmetics,
    pub decks: Vec<SavedDeck>,
    pub unlocked_elements: Vec<u8>,
    pub claimed_dex_groups: Vec<String>,
    pub quests: Vec<QuestProgress>,
    pub quest_milestones_claimed: Vec<u8>,
    pub checkin_streak: u32,
    pub last_checkin_date: Option<String>,
    pub last_spin_date: Option<String>,
    pub tower_floor: u8,
    pub tower_best_floor: u8,
    pub rank_mmr: u32,
    pub rank_tier: String,
    pub win_streak: u32,
    pub wins: u32,
    pub losses: u32,
    #[serde(rename = "tutorialCompleted", alias = "tutorial_completed")]
    pub tutorial_completed: bool,
    #[serde(rename = "tutorialCompletedAt", alias = "tutorial_completed_at")]
    pub tutorial_completed_at: Option<DateTime<Utc>>,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

/// Reward payload attached to mails, giftcodes, check-ins, and milestones.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct RewardBundle {
    #[serde(default)]
    pub elc: i64,
    #[serde(default)]
    pub atm: i64,
    #[serde(default)]
    pub atom_dust: i64,
    #[serde(default)]
    pub cards: Vec<String>,
    #[serde(default)]
    pub items: Vec<String>,
}

impl RewardBundle {
    pub fn scaled(&self, multiplier: u32) -> Self {
        let m = i64::from(multiplier.max(1));
        Self {
            elc: self.elc.saturating_mul(m),
            atm: self.atm.saturating_mul(m),
            atom_dust: self.atom_dust.saturating_mul(m),
            cards: self.cards.clone(),
            items: self.items.clone(),
        }
    }
}

/// Immutable double-entry economy audit ledger row (`economy_transactions`).
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EconomyTransaction {
    pub id: String,
    pub user_id: String,
    pub idempotency_key: String,
    pub kind: String,
    pub delta_elc: i64,
    pub delta_atm: i64,
    pub delta_dust: i64,
    pub balance_elc: i64,
    pub balance_atm: i64,
    pub balance_dust: i64,
    pub ref_id: Option<String>,
    pub note: String,
    pub created_at: DateTime<Utc>,
}

/// Personal mail targeted at a single user (`personal_mails`).
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PersonalMail {
    pub id: String,
    pub user_id: String,
    pub title: String,
    pub body: String,
    pub sender_name: String,
    pub rewards: RewardBundle,
    pub claimed: bool,
    pub claimed_at: Option<DateTime<Utc>>,
    pub created_at: DateTime<Utc>,
    pub expires_at: Option<DateTime<Utc>>,
}

/// Global broadcast mail stored as ONE record (`global_mails`), joined with `user_mail_claims`.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GlobalMail {
    pub id: String,
    pub title: String,
    pub body: String,
    pub sender_name: String,
    pub rewards: RewardBundle,
    pub created_at: DateTime<Utc>,
    pub expires_at: Option<DateTime<Utc>>,
}

/// Per-user claim receipt for a GlobalMail (`user_mail_claims`, unique `(user_id, mail_id)`).
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UserMailClaim {
    pub id: String,
    pub user_id: String,
    pub mail_id: String,
    pub claimed_at: DateTime<Utc>,
}

/// Unified Inbox view returned by `GET /api/v4/inbox`.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct InboxItemView {
    pub id: String,
    pub is_global: bool,
    pub title: String,
    pub body: String,
    pub sender_name: String,
    pub rewards: RewardBundle,
    pub claimed: bool,
    pub claimed_at: Option<DateTime<Utc>>,
    pub created_at: DateTime<Utc>,
    pub expires_at: Option<DateTime<Utc>>,
}

fn default_one() -> u32 {
    1
}

/// Admin warning record stored on a player's profile.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UserWarning {
    pub id: String,
    pub reason: String,
    pub issued_by: String,
    pub created_at: DateTime<Utc>,
}

/// Redeemable giftcode definition (`giftcodes`).
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GiftcodeRecord {
    pub code: String,
    pub title: String,
    pub rewards: RewardBundle,
    pub max_uses: u32,
    #[serde(default = "default_one")]
    pub per_user_limit: u32,
    pub used_count: u32,
    pub active: bool,
    pub expires_at: Option<DateTime<Utc>>,
    pub created_by: String,
    pub created_at: DateTime<Utc>,
}

/// Per-user giftcode redemption receipt (`giftcode_redemptions`, unique `(code, user_id, redemption_seq)`).
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GiftcodeRedemption {
    pub id: String,
    pub code: String,
    pub user_id: String,
    #[serde(default = "default_one")]
    pub redemption_seq: u32,
    #[serde(default)]
    pub user_email: String,
    #[serde(default)]
    pub display_name: String,
    pub redeemed_at: DateTime<Utc>,
}

/// Immutable admin mutation audit entry (`audit_logs`).
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AdminAuditLog {
    pub id: String,
    pub actor_id: String,
    pub actor_email: String,
    pub actor_role: UserRole,
    pub action: String,
    pub target_id: Option<String>,
    pub details: serde_json::Value,
    pub created_at: DateTime<Utc>,
}

/// Live-Ops card balance override (applied immediately without redeploy).
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct CardBalanceOverride {
    #[serde(default)]
    pub atk: Option<i32>,
    #[serde(default)]
    pub hp: Option<i32>,
    #[serde(default)]
    pub electron_cost: Option<u8>,
}

/// Live-Ops MOBA hero balance override (applied immediately without redeploy).
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct HeroBalanceOverride {
    #[serde(default)]
    pub max_hp: Option<f32>,
    #[serde(default)]
    pub attack_damage: Option<f32>,
    #[serde(default)]
    pub ability_power: Option<f32>,
    #[serde(default)]
    pub armor: Option<f32>,
    #[serde(default)]
    pub magic_resist: Option<f32>,
    #[serde(default)]
    pub move_speed: Option<f32>,
    #[serde(default)]
    pub skill_cooldown_mult: Option<f32>,
}

/// Global Broadcast Banner pushed live over WebSocket (`broadcast_banner` event).
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BroadcastBanner {
    pub id: String,
    pub message: String,
    pub severity: String, // "info" | "warning" | "event" | "maintenance"
    pub created_by: String,
    pub created_at: DateTime<Utc>,
    pub expires_at: Option<DateTime<Utc>>,
}

/// Hot-reloaded admin runtime configuration (`server_config`).
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ServerRuntimeConfig {
    pub x2_reward_event: bool,
    pub x2_event_label: String,
    pub shop_price_overrides: HashMap<String, u32>,
    pub booster_rate_override: Option<BoosterDropRates>,
    #[serde(default)]
    pub pack_rate_overrides: HashMap<String, BoosterDropRates>,
    #[serde(default)]
    pub card_balance_overrides: HashMap<String, CardBalanceOverride>,
    #[serde(default)]
    pub hero_balance_overrides: HashMap<String, HeroBalanceOverride>,
    #[serde(default)]
    pub active_broadcast: Option<BroadcastBanner>,
    pub maintenance_notice: Option<String>,
    pub updated_at: DateTime<Utc>,
}

impl Default for ServerRuntimeConfig {
    fn default() -> Self {
        Self {
            x2_reward_event: false,
            x2_event_label: "Normal Lab Rates".to_string(),
            shop_price_overrides: HashMap::new(),
            booster_rate_override: None,
            pack_rate_overrides: HashMap::new(),
            card_balance_overrides: HashMap::new(),
            hero_balance_overrides: HashMap::new(),
            active_broadcast: None,
            maintenance_notice: None,
            updated_at: Utc::now(),
        }
    }
}

impl ServerRuntimeConfig {
    pub fn reward_multiplier(&self) -> u32 {
        if self.x2_reward_event {
            2
        } else {
            1
        }
    }
}

/// Aggregate economy statistics for the Admin Overview dashboard.
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct EconomyStats {
    pub total_users: u64,
    pub banned_users: u64,
    pub total_elc_circulation: i64,
    pub total_atm_circulation: i64,
    pub total_dust_circulation: i64,
    pub total_transactions: u64,
    pub total_giftcodes: u64,
    pub total_global_mails: u64,
}

/// Active 30s Flash Lab quiz session verified server-side.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FlashLabSession {
    pub session_id: String,
    pub user_id: String,
    pub question_ids: Vec<String>,
    pub started_at: DateTime<Utc>,
    pub expires_at: DateTime<Utc>,
    pub submitted: bool,
}

/// Active Roguelike Lab Tower session for a player.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TowerActiveSession {
    pub user_id: String,
    pub run: LabTowerRun,
    pub match_state: Option<TcgMatchState>,
    pub updated_at: DateTime<Utc>,
}

/// Leaderboard entry DTO.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LeaderboardEntry {
    pub rank: usize,
    pub user_id: String,
    pub display_name: String,
    pub rank_mmr: u32,
    pub rank_tier: String,
    pub wins: u32,
    pub losses: u32,
    pub win_streak: u32,
    pub tower_best_floor: u8,
    pub equipped_title: String,
    pub equipped_frame: String,
}

/// Active match snapshot persisted for F5 / network-drop auto-reconnect (`match_snapshots`).
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MatchSnapshotRecord {
    pub id: String,
    pub user_id: String,
    pub match_id: String,
    pub mode: String, // "tcg" | "moba"
    pub turn_or_tick: u64,
    pub state: serde_json::Value,
    #[serde(default)]
    pub metadata: serde_json::Value,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

/// Compact match replay record stored in `match_replays`.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MatchReplayRecord {
    pub id: String,
    pub match_id: String,
    pub user_id: String,
    pub display_name: String,
    pub mode: String, // "tcg" | "moba"
    pub title: String,
    pub opponent_name: String,
    pub result: String, // "win" | "loss" | "draw"
    pub duration_secs: u32,
    #[serde(default = "default_json_format")]
    pub format: String, // "json" | "binary_b64"
    pub events: serde_json::Value,
    #[serde(default)]
    pub summary: serde_json::Value,
    #[serde(default)]
    pub is_public: bool,
    pub created_at: DateTime<Utc>,
}

fn default_json_format() -> String {
    "json".to_string()
}

/// Completed match history summary stored in `matches`.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MatchHistoryRecord {
    pub id: String,
    pub match_id: String,
    pub mode: String, // "tcg" | "moba"
    pub ranked: bool,
    pub player_ids: Vec<String>,
    pub winner_id: Option<String>,
    #[serde(default)]
    pub summary: serde_json::Value,
    pub started_at: DateTime<Utc>,
    pub ended_at: DateTime<Utc>,
}

/// Live-Ops custom/override TCG card document (`cards`).
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LiveCardRecord {
    pub id: String,
    pub name_vi: String,
    #[serde(default)]
    pub name_en: String,
    pub symbol_or_formula: String,
    pub kind: String,
    pub rarity: String,
    pub electron_cost: u8,
    pub atk: i32,
    pub hp: i32,
    #[serde(default)]
    pub atomic_number: Option<u8>,
    #[serde(default)]
    pub family: Option<String>,
    #[serde(default)]
    pub chemical_tag: String,
    #[serde(default)]
    pub passive_vi: String,
    #[serde(default)]
    pub educational_note_vi: String,
    #[serde(default = "default_true_flag")]
    pub active: bool,
    pub updated_at: DateTime<Utc>,
}

/// Live-Ops custom/archetype deck document (`decks`).
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LiveDeckRecord {
    pub id: String,
    #[serde(default)]
    pub owner_id: Option<String>,
    pub name_vi: String,
    #[serde(default)]
    pub name_en: String,
    pub archetype: String,
    #[serde(default)]
    pub description_vi: String,
    pub card_ids: Vec<String>,
    #[serde(default)]
    pub extra_card_ids: Vec<String>,
    #[serde(default = "default_true_flag")]
    pub active: bool,
    pub updated_at: DateTime<Utc>,
}

/// Live-Ops MOBA hero document (`moba_heroes`).
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LiveHeroRecord {
    pub id: String,
    pub symbol: String,
    pub name_vi: String,
    #[serde(default)]
    pub name_en: String,
    pub role: String,
    pub max_hp: f32,
    pub max_mana: f32,
    pub attack_damage: f32,
    pub ability_power: f32,
    pub armor: f32,
    pub magic_resist: f32,
    pub move_speed: f32,
    pub attack_range: f32,
    #[serde(default)]
    pub skills: serde_json::Value,
    #[serde(default = "default_true_flag")]
    pub active: bool,
    pub updated_at: DateTime<Utc>,
}

/// Live-Ops Shop item document (`shop_items`).
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LiveShopItemRecord {
    pub id: String,
    pub name_vi: String,
    #[serde(default)]
    pub name_en: String,
    pub category: String,
    pub rarity: String,
    pub currency: String, // "Atoms" | "QuantumCrystals" | "AtomDust"
    pub price: u32,
    #[serde(default)]
    pub description_vi: String,
    #[serde(default)]
    pub css_or_vfx_key: String,
    #[serde(default = "default_true_flag")]
    pub active: bool,
    pub updated_at: DateTime<Utc>,
}

fn default_true_flag() -> bool {
    true
}
