//! Cross-Mode Synergy Engine (ELEMENTA v4.5):
//! - Unified Element Vault (obtaining any Element Card auto-unlocks its matching MOBA Hero)
//! - Shared Element Mastery Lv.1–10 (cross-mode Duel Foil + MOBA Emblem/Recall unlocks)
//! - 48 Composable Skill Primitives (`SkillPrimitive`)
//! - Unique Hero Kits for all 12 MOBA Champions (strictly zero duplicates)
//! - Card-to-MOBA Skill Blueprints for every Spell, Compound, Field, Trap, and Fusion card
//! - Deterministic Skill Forge Compiler & Slot Power Budget Guard (`Q=100, W=110, E=120, R=220`)

pub mod forge;
pub mod vault;

pub use forge::{
    compile_card_to_moba_skill, hero_kit_by_id, hero_unique_kits, list_compatible_skill_cards,
    skill_blueprint_by_card_id, skill_blueprints_catalog, validate_saved_loadouts,
    validate_skill_loadout, CompiledMobaSkill, CompiledSkillLoadout, HeroDefaultAbility,
    HeroKitSpec, HeroSavedLoadouts, MobaSkillBlueprint, ReactionGroup, SkillDelivery,
    SkillForgeError, SkillPrimitive, SkillSlot, MAX_SAVED_LOADOUTS_PER_HERO,
};
pub use vault::{
    card_unlocks_hero, hero_id_for_element_symbol, mastery_level_for_xp, mastery_rewards_table,
    mastery_xp_required, unlocked_heroes_from_cards, DuelFoilTier, MasteryLevelReward,
    MASTERY_MAX_LEVEL,
};
