//! Cross-Mode Synergy Engine (ELEMENTA):
//! - Unified Element Vault (obtaining/upgrading any Element Card auto-unlocks its matching MOBA Hero,
//!   Elemental Passive, and Signature Skin)
//! - Shared Element Mastery Lv.1–10 (MOBA Hero Mastery milestones automatically grant Rare/Epic/Legendary
//!   TCG Cards, Duel Foils, and Signature FX across modes)

pub mod vault;

pub use vault::{
    card_unlocks_hero, hero_id_for_element_symbol, mastery_level_for_xp,
    mastery_milestone_rewards_for_symbol, mastery_rewards_table, mastery_xp_required,
    passive_id_for_element_symbol, skin_id_for_element_symbol, unlocked_heroes_from_cards,
    unlocked_passives_from_card_counts, unlocked_skins_from_card_counts, DuelFoilTier,
    MasteryLevelReward, MasterySymbolUnlock, MASTERY_MAX_LEVEL,
};
