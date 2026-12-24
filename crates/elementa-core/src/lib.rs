//! `elementa-core` — Pure-Rust, zero-I/O, WASM-compatible chemistry, TCG, MOBA 2.5D,
//! AI, economy, and fuzzy search engine for ELEMENTA v4.0.
//!
//! All data structures implement `serde::{Serialize, Deserialize}` and all random
//! operations use [`rng::DeterministicRng`] so identical seeds yield bit-identical
//! outcomes on native servers and browser WebAssembly.

pub mod ai;
pub mod cards;
pub mod duel;
pub mod economy;
pub mod elements;
pub mod moba;
pub mod reactions;
pub mod rng;
pub mod search;
pub mod synergy;
pub mod tcg;

/// Engine semantic version string.
pub const ENGINE_VERSION: &str = "4.0.0";

/// High-level summary counts useful for health checks and diagnostics.
#[derive(Debug, Clone, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
pub struct CoreCatalogSummary {
    pub version: &'static str,
    pub elements_count: usize,
    pub reactions_count: usize,
    pub cards_count: usize,
    pub element_cards_count: usize,
    pub spell_cards_count: usize,
    pub field_trap_cards_count: usize,
    pub fusion_cards_count: usize,
    pub preset_decks_count: usize,
    pub moba_heroes_count: usize,
    pub moba_items_count: usize,
    pub shop_items_count: usize,
    pub flash_lab_questions_count: usize,
}

/// Return exact catalog inventory counts for all core databases.
pub fn catalog_summary() -> CoreCatalogSummary {
    use cards::{card_catalog, cards_by_kind, preset_decks, CardKind};
    CoreCatalogSummary {
        version: ENGINE_VERSION,
        elements_count: elements::periodic_table().len(),
        reactions_count: reactions::reactions_catalog().len(),
        cards_count: card_catalog().len(),
        element_cards_count: cards_by_kind(CardKind::ElementUnit).len(),
        spell_cards_count: cards_by_kind(CardKind::SpellCompound).len(),
        field_trap_cards_count: cards_by_kind(CardKind::FieldEnvironment).len()
            + cards_by_kind(CardKind::TrapCounter).len(),
        fusion_cards_count: cards_by_kind(CardKind::FusionBoss).len(),
        preset_decks_count: preset_decks().len(),
        moba_heroes_count: moba::moba_heroes_catalog().len(),
        moba_items_count: moba::moba_items_catalog().len(),
        shop_items_count: economy::shop_catalog().len(),
        flash_lab_questions_count: economy::flash_lab_quiz_bank().len(),
    }
}
