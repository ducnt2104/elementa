//! Deterministic Shop Catalog, Booster Packs with disclosed drop rates + 10-pack Legendary Pity,
//! Cosmetics (UI Themes, Interactive Playmats, Animated Card Backs, MOBA Skins, Recall/Kill FX,
//! Living Avatar Frames like Dragon Spine/Electron Orbit/Black Hole, Titles, Banners, Emotes, Audio Packs),
//! Periodic Dex group completion milestones, Daily/Weekly Quest templates, 7/30-day check-in tables,
//! Daily Lucky Spin wheel weights, Rank Tiers (Bronze -> Legendary Isotope), and
//! Flash Lab 30s Chemistry Quiz Bank (>= 44 balancing & reaction product challenges).

use crate::cards::{card_catalog, cards_by_rarity, CardRarity};
use crate::elements::{elements_by_family, ElementFamily};
use crate::rng::DeterministicRng;
use serde::{Deserialize, Serialize};
use std::sync::OnceLock;

/// Shop item category covering Booster Packs and all 10 Cosmetic verticals.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum ShopCategory {
    BoosterPack,
    UiTheme,
    InteractivePlaymat,
    AnimatedCardBack,
    MobaSkin,
    RecallKillFx,
    LivingAvatarFrame,
    Title,
    Banner,
    Emote,
    AudioPack,
}

/// Shop currency denomination.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum Currency {
    Atoms,
    QuantumCrystals,
    AtomDust,
}

/// Deterministic Shop Catalog item.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct ShopItem {
    pub id: &'static str,
    pub name_vi: &'static str,
    pub name_en: &'static str,
    pub category: ShopCategory,
    pub rarity: CardRarity,
    pub currency: Currency,
    pub price: u32,
    pub description_vi: &'static str,
    pub css_or_vfx_key: &'static str,
}

/// Disclosed booster pack drop rate table (weights sum to 10_000 bps = 100.00%).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub struct BoosterDropRates {
    pub common_bps: u32,
    pub rare_bps: u32,
    pub epic_bps: u32,
    pub legendary_bps: u32,
    pub mythic_bps: u32,
}

impl BoosterDropRates {
    pub const STANDARD: Self = Self {
        common_bps: 5500,    // 55.00%
        rare_bps: 3000,      // 30.00%
        epic_bps: 1100,      // 11.00%
        legendary_bps: 350,  //  3.50%
        mythic_bps: 50,      //  0.50%
    };

    pub const NONMETAL_REACTIONS: Self = Self {
        common_bps: 4800,    // 48.00%
        rare_bps: 3300,      // 33.00%
        epic_bps: 1400,      // 14.00%
        legendary_bps: 430,  //  4.30%
        mythic_bps: 70,      //  0.70%
    };

    pub const QUANTUM_PREMIUM: Self = Self {
        common_bps: 3000,    // 30.00%
        rare_bps: 4000,      // 40.00%
        epic_bps: 2000,      // 20.00%
        legendary_bps: 850,  //  8.50%
        mythic_bps: 150,     //  1.50%
    };

    pub fn for_pack_id(pack_id: &str) -> Self {
        match pack_id {
            "pack_quantum_premium" => Self::QUANTUM_PREMIUM,
            "pack_nonmetal_reactions" => Self::NONMETAL_REACTIONS,
            _ => Self::STANDARD,
        }
    }

    pub fn total_bps(self) -> u32 {
        self.common_bps + self.rare_bps + self.epic_bps + self.legendary_bps + self.mythic_bps
    }
}

/// Pity threshold: every 10th pack guarantees at least 1 Legendary or MythicIsotope card.
pub const LEGENDARY_PITY_THRESHOLD: u32 = 10;

/// Booster pack open result.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct BoosterOpenResult {
    pub pack_id: String,
    pub cards: Vec<String>,
    pub rarities: Vec<CardRarity>,
    pub pity_triggered: bool,
    #[serde(default, rename = "fakeOutUpgrade", alias = "fake_out_upgrade")]
    pub fake_out_upgrade: bool,
    pub new_pity_counter: u32,
}

/// Open a 5-card booster pack deterministically with strict 10-pack Legendary Pity.
/// `pity_counter` is the count of consecutive packs opened *without* a Legendary/Mythic (`0..9`).
/// When `pity_counter + 1 >= 10`, slot 4 is guaranteed Legendary or MythicIsotope and pity resets to 0.
pub fn open_booster_pack(
    pack_id: &str,
    rates: BoosterDropRates,
    pity_counter: u32,
    seed: u64,
) -> BoosterOpenResult {
    let mut rng = DeterministicRng::from_seed(seed);
    let weighted_rarities = [
        (CardRarity::Common, rates.common_bps),
        (CardRarity::Rare, rates.rare_bps),
        (CardRarity::Epic, rates.epic_bps),
        (CardRarity::Legendary, rates.legendary_bps),
        (CardRarity::MythicIsotope, rates.mythic_bps),
    ];

    let mut cards = Vec::with_capacity(5);
    let mut rarities = Vec::with_capacity(5);
    let mut pulled_high = false;
    let mut fake_out_upgrade = false;

    for slot in 0..5 {
        let mut chosen_rarity = rng
            .choose_weighted(&weighted_rarities)
            .copied()
            .unwrap_or(CardRarity::Common);

        // Slot 3 (index 3) guarantees at least Rare
        if slot == 3 && chosen_rarity == CardRarity::Common {
            chosen_rarity = CardRarity::Rare;
        }

        // Slot 4 enforces 10-pack Legendary Pity if no Legendary/Mythic pulled yet,
        // and supports dramatic Fake-out Upgrade when an Epic pillar cracks into Legendary/Mythic!
        let pity_now = slot == 4 && !pulled_high && (pity_counter + 1 >= LEGENDARY_PITY_THRESHOLD);
        if pity_now {
            if matches!(chosen_rarity, CardRarity::Rare | CardRarity::Epic) {
                fake_out_upgrade = true;
            }
            chosen_rarity = if rng.next_usize(100) < 15 {
                CardRarity::MythicIsotope
            } else {
                CardRarity::Legendary
            };
        } else if slot == 4 && chosen_rarity == CardRarity::Epic && !pulled_high && rng.next_usize(100) < 18 {
            fake_out_upgrade = true;
            chosen_rarity = if rng.next_usize(100) < 12 {
                CardRarity::MythicIsotope
            } else {
                CardRarity::Legendary
            };
        }

        if matches!(
            chosen_rarity,
            CardRarity::Legendary | CardRarity::MythicIsotope
        ) {
            pulled_high = true;
        }

        let pool = cards_by_rarity(chosen_rarity);
        let themed_pool: Vec<_> = if pack_id == "pack_nonmetal_reactions" {
            pool.iter()
                .copied()
                .filter(|c| {
                    matches!(
                        c.kind,
                        crate::cards::CardKind::SpellCompound
                            | crate::cards::CardKind::TrapCounter
                            | crate::cards::CardKind::FieldEnvironment
                    ) || matches!(
                        c.family,
                        Some(
                            ElementFamily::Nonmetal
                                | ElementFamily::Halogen
                                | ElementFamily::NobleGas
                                | ElementFamily::Metalloid
                        )
                    )
                })
                .collect()
        } else {
            Vec::new()
        };
        let active_pool = if themed_pool.is_empty() {
            &pool
        } else {
            &themed_pool
        };
        let picked = if active_pool.is_empty() {
            &card_catalog()[0]
        } else {
            active_pool[rng.next_usize(active_pool.len())]
        };
        cards.push(picked.id.clone());
        rarities.push(chosen_rarity);
    }

    let pity_triggered = pity_counter + 1 >= LEGENDARY_PITY_THRESHOLD;
    let new_pity_counter = if pulled_high { 0 } else { pity_counter + 1 };

    BoosterOpenResult {
        pack_id: pack_id.to_string(),
        cards,
        rarities,
        pity_triggered,
        fake_out_upgrade,
        new_pity_counter,
    }
}

static SHOP_CATALOG: OnceLock<Vec<ShopItem>> = OnceLock::new();

/// Complete deterministic Shop Catalog covering Booster Packs and all Cosmetic categories.
pub fn shop_catalog() -> &'static [ShopItem] {
    SHOP_CATALOG.get_or_init(|| {
        vec![
            // Booster Packs
            ShopItem { id: "pack_periodic_standard", name_vi: "Gói Nguyên Tố Chuẩn (5 lá)", name_en: "Standard Periodic Booster", category: ShopCategory::BoosterPack, rarity: CardRarity::Common, currency: Currency::Atoms, price: 100, description_vi: "5 lá bài ngẫu nhiên, chắc chắn >=1 Rare và bảo hiểm Legendary ở gói thứ 10.", css_or_vfx_key: "pack_standard" },
            ShopItem { id: "pack_alkali_fusion", name_vi: "Gói Bùng Nổ Kiềm & Nhiệt", name_en: "Alkali-Thermite Booster", category: ShopCategory::BoosterPack, rarity: CardRarity::Rare, currency: Currency::Atoms, price: 150, description_vi: "Ưu tiên nhóm IA, Nhôm, Sắt và bài Phản ứng tỏa nhiệt.", css_or_vfx_key: "pack_alkali" },
            ShopItem { id: "pack_nonmetal_reactions", name_vi: "Gói Phi Kim & Phản Ứng (5 lá)", name_en: "Nonmetal & Reactions Booster", category: ShopCategory::BoosterPack, rarity: CardRarity::Rare, currency: Currency::Atoms, price: 150, description_vi: "Ưu tiên Phi Kim, Halogen, Phép & Bẫy Phản Ứng (Epic 14%, Legendary 4.3%, Mythic 0.7%, bảo hiểm 10 gói).", css_or_vfx_key: "pack_nonmetal" },
            ShopItem { id: "pack_quantum_premium", name_vi: "Gói Đồng Vị Lượng Tử (Tỷ lệ cao)", name_en: "Quantum Isotope Premium Pack", category: ShopCategory::BoosterPack, rarity: CardRarity::Epic, currency: Currency::QuantumCrystals, price: 180, description_vi: "Tỷ lệ Epic 20%, Legendary 8.5%, Mythic 1.5% + bảo hiểm 10 gói.", css_or_vfx_key: "pack_quantum" },
            // UI Themes
            ShopItem { id: "theme_quantum_obsidian", name_vi: "Giao Diện Hắc Diện Lượng Tử", name_en: "Quantum Obsidian Theme", category: ShopCategory::UiTheme, rarity: CardRarity::Rare, currency: Currency::Atoms, price: 600, description_vi: "Tông xanh lục bảo-obsidian tối ưu độ tương phản cao.", css_or_vfx_key: "theme-quantum-obsidian" },
            ShopItem { id: "theme_cherenkov_blue", name_vi: "Giao Diện Bức Xạ Cherenkov", name_en: "Cherenkov Reactor Theme", category: ShopCategory::UiTheme, rarity: CardRarity::Epic, currency: Currency::Atoms, price: 1200, description_vi: "Ánh sáng xanh lam lò phản ứng hạt nhân chuẩn WCAG.", css_or_vfx_key: "theme-cherenkov" },
            ShopItem { id: "theme_alchemist_gold", name_vi: "Giao Diện Hoàng Kim Giả Kim", name_en: "Imperial Alchemist Theme", category: ShopCategory::UiTheme, rarity: CardRarity::Legendary, currency: Currency::QuantumCrystals, price: 450, description_vi: "Vàng nguyên chất Au-79 kết hợp kính mờ phòng lab hiện đại.", css_or_vfx_key: "theme-alchemist-gold" },
            ShopItem { id: "theme_cryo_crystal", name_vi: "Giao Diện Tinh Thể Băng (-196°C)", name_en: "Cryo Crystal Theme", category: ShopCategory::UiTheme, rarity: CardRarity::Epic, currency: Currency::Atoms, price: 950, description_vi: "Tinh thể băng nitơ lỏng -196°C sắc nét với độ tương phản cao.", css_or_vfx_key: "theme-cryo" },
            ShopItem { id: "theme_oled_minimal", name_vi: "Giao Diện Dark OLED Tối Giản", name_en: "Dark OLED Minimal Theme", category: ShopCategory::UiTheme, rarity: CardRarity::Rare, currency: Currency::Atoms, price: 500, description_vi: "Nền đen thuần OLED tiết kiệm pin kết hợp điểm nhấn lục lam.", css_or_vfx_key: "theme-oled" },
            // Interactive Playmats
            ShopItem { id: "playmat_cern_collider", name_vi: "Bàn Đấu Máy Va Chạm CERN", name_en: "CERN Particle Collider Playmat", category: ShopCategory::InteractivePlaymat, rarity: CardRarity::Epic, currency: Currency::Atoms, price: 1500, description_vi: "Hiệu ứng quỹ đạo hạt phát sáng mỗi khi kích hoạt phản ứng.", css_or_vfx_key: "mat_cern" },
            ShopItem { id: "playmat_periodic_sanctum", name_vi: "Bàn Đấu Thánh Đường Mendeleev", name_en: "Mendeleev Sanctum Playmat", category: ShopCategory::InteractivePlaymat, rarity: CardRarity::Legendary, currency: Currency::QuantumCrystals, price: 500, description_vi: "Tự động sáng ô nguyên tố tương ứng trên bảng tuần hoàn khi ra bài.", css_or_vfx_key: "mat_mendeleev" },
            // Animated Card Backs
            ShopItem { id: "cardback_orbital_3d", name_vi: "Lưng Bài Quỹ Đạo Orbital f", name_en: "f-Orbital Animated Card Back", category: ShopCategory::AnimatedCardBack, rarity: CardRarity::Rare, currency: Currency::Atoms, price: 800, description_vi: "Đám mây xác suất electron chuyển động mượt 60FPS.", css_or_vfx_key: "cb_orbital" },
            ShopItem { id: "cardback_supernova_nucleosynthesis", name_vi: "Lưng Bài Siêu Tân Tinh", name_en: "Supernova Nucleosynthesis Back", category: ShopCategory::AnimatedCardBack, rarity: CardRarity::Legendary, currency: Currency::QuantumCrystals, price: 400, description_vi: "Lò rèn vũ trụ tổng hợp mọi nguyên tố nặng vượt Fe-56.", css_or_vfx_key: "cb_supernova" },
            // MOBA Skins
            ShopItem { id: "skin_na_molten_knight", name_vi: "Trang Phục Natri — Kỵ Sĩ Lõi Chảy", name_en: "Molten Core Sodium Skin", category: ShopCategory::MobaSkin, rarity: CardRarity::Epic, currency: Currency::Atoms, price: 1800, description_vi: "Hiệu ứng ngọn lửa vàng 589nm đặc trưng quang phổ Natri.", css_or_vfx_key: "skin_na_molten" },
            ShopItem { id: "skin_fe_cyber_steel", name_vi: "Trang Phục Sắt — Chiến Giáp Inox", name_en: "Cyber Stainless Iron Skin", category: ShopCategory::MobaSkin, rarity: CardRarity::Legendary, currency: Currency::QuantumCrystals, price: 650, description_vi: "Bề mặt phản chiếu crom-niken và tia lửa nhiệt nhôm 2500°C.", css_or_vfx_key: "skin_fe_inox" },
            // Recall / Kill FX
            ShopItem { id: "fx_thermite_execution", name_vi: "Hiệu Ứng Hạ Gục Nhiệt Nhôm", name_en: "Thermite Molten Kill FX", category: ShopCategory::RecallKillFx, rarity: CardRarity::Epic, currency: Currency::Atoms, price: 1100, description_vi: "Bùng cháy tia lửa sắt nóng chảy khi hạ gục đối thủ.", css_or_vfx_key: "fx_thermite" },
            ShopItem { id: "fx_cryo_recall", name_vi: "Hiệu Ứng Biến Về Nitơ Lỏng", name_en: "Cryo Sublimation Recall FX", category: ShopCategory::RecallKillFx, rarity: CardRarity::Rare, currency: Currency::Atoms, price: 750, description_vi: "Làn sương nitơ lỏng -196°C bao bọc khi biến về tế đàn.", css_or_vfx_key: "fx_cryo_recall" },
            // Living Avatar Frames
            ShopItem { id: "frame_dragon_spine", name_vi: "Khung Động: Xương Sống Rồng Plasma", name_en: "Living Frame: Dragon Spine", category: ShopCategory::LivingAvatarFrame, rarity: CardRarity::Legendary, currency: Currency::QuantumCrystals, price: 550, description_vi: "Xương rồng kim loại phát quang dao động theo nhịp tim.", css_or_vfx_key: "frame_dragon_spine" },
            ShopItem { id: "frame_electron_orbit", name_vi: "Khung Động: Quỹ Đạo Electron", name_en: "Living Frame: Electron Orbit", category: ShopCategory::LivingAvatarFrame, rarity: CardRarity::Epic, currency: Currency::Atoms, price: 1300, description_vi: "Các electron hóa trị xoay quỹ đạo 3D liên tục quanh avatar.", css_or_vfx_key: "frame_electron_orbit" },
            ShopItem { id: "frame_black_hole", name_vi: "Khung Động: Chân Trời Sự Kiện Hố Đen", name_en: "Living Frame: Black Hole Horizon", category: ShopCategory::LivingAvatarFrame, rarity: CardRarity::MythicIsotope, currency: Currency::QuantumCrystals, price: 900, description_vi: "Đĩa bồi tụ xoáy hấp dẫn cong ánh sáng cấp Thần Thoại.", css_or_vfx_key: "frame_black_hole" },
            // Titles
            ShopItem { id: "title_nobel_laureate", name_vi: "Danh Hiệu: Viện Sĩ Hóa Học", name_en: "Title: Chemistry Laureate", category: ShopCategory::Title, rarity: CardRarity::Epic, currency: Currency::Atoms, price: 900, description_vi: "Hiển thị ánh kim cạnh tên người chơi trên bảng xếp hạng.", css_or_vfx_key: "title_laureate" },
            ShopItem { id: "title_critical_mass", name_vi: "Danh Hiệu: Khối Lượng Tới Hạn", name_en: "Title: Critical Mass", category: ShopCategory::Title, rarity: CardRarity::Legendary, currency: Currency::QuantumCrystals, price: 350, description_vi: "Danh hiệu đặc trưng của bậc thầy bộ bài Hạt Nhân.", css_or_vfx_key: "title_critical" },
            // Banners
            ShopItem { id: "banner_mendeleev_1869", name_vi: "Cờ Hồ Sơ: Bản Thảo Mendeleev 1869", name_en: "Mendeleev 1869 Manuscript Banner", category: ShopCategory::Banner, rarity: CardRarity::Rare, currency: Currency::Atoms, price: 650, description_vi: "Cờ hồ sơ cổ điển tôn vinh lịch sử Bảng Tuần Hoàn.", css_or_vfx_key: "banner_1869" },
            // Emotes
            ShopItem { id: "emote_boom_na", name_vi: "Biểu Cảm: Bùm! Natri Gặp Nước", name_en: "Emote: Sodium Splash Boom", category: ShopCategory::Emote, rarity: CardRarity::Common, currency: Currency::Atoms, price: 300, description_vi: "Thả biểu cảm nổ tung vui nhộn trong trận đấu.", css_or_vfx_key: "emote_na_boom" },
            ShopItem { id: "emote_noble_chill", name_vi: "Biểu Cảm: Trơ Như Khí Hiếm", name_en: "Emote: Noble Gas Unbothered", category: ShopCategory::Emote, rarity: CardRarity::Rare, currency: Currency::Atoms, price: 450, description_vi: "Thể hiện sự bình tĩnh tuyệt đối khi kích hoạt Khiên Trơ.", css_or_vfx_key: "emote_noble" },
            // Audio Packs
            ShopItem { id: "audio_synth_quantum", name_vi: "Gói Âm Thanh: Giao Hưởng Lượng Tử", name_en: "Quantum Synth Audio Pack", category: ShopCategory::AudioPack, rarity: CardRarity::Epic, currency: Currency::Atoms, price: 1000, description_vi: "Âm thanh phản ứng hóa học tổng hợp độ phân giải cao.", css_or_vfx_key: "audio_quantum" },
        ]
    })
}

/// Periodic Dex family completion milestone.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct PeriodicDexMilestone {
    pub family: ElementFamily,
    pub required_count: usize,
    pub reward_atoms: u32,
    pub reward_dust: u32,
    pub unlock_title_vi: &'static str,
}

/// Compute all 10 Periodic Dex family collection milestones derived directly from the 118 elements.
pub fn periodic_dex_milestones() -> Vec<PeriodicDexMilestone> {
    ElementFamily::ALL
        .iter()
        .map(|&fam| {
            let count = elements_by_family(fam).len();
            let (atoms, dust, title) = match fam {
                ElementFamily::AlkaliMetal => (500, 200, "Bậc Thầy Kim Loại Kiềm"),
                ElementFamily::AlkalineEarth => (500, 200, "Kiến Trúc Sư Kiềm Thổ"),
                ElementFamily::TransitionMetal => (1500, 600, "Thống Soái Kim Loại Chuyển Tiếp"),
                ElementFamily::PostTransition => (600, 250, "Học Giả Lưỡng Tính"),
                ElementFamily::Metalloid => (500, 200, "Kỹ Sư Bán Dẫn"),
                ElementFamily::Nonmetal => (600, 250, "Nhà Giả Kim Sự Sống"),
                ElementFamily::Halogen => (550, 250, "Chúa Tể Halogen"),
                ElementFamily::NobleGas => (600, 300, "Hộ Vệ Khí Hiếm"),
                ElementFamily::Lanthanide => (1000, 450, "Chủ Nhân Đất Hiếm"),
                ElementFamily::Actinide => (1200, 600, "Viện Sĩ Hạt Nhân"),
            };
            PeriodicDexMilestone {
                family: fam,
                required_count: count,
                reward_atoms: atoms,
                reward_dust: dust,
                unlock_title_vi: title,
            }
        })
        .collect()
}

/// Quest cadence.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum QuestCadence {
    Daily,
    Weekly,
}

/// Quest template for Daily & Weekly progression.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct QuestTemplate {
    pub id: &'static str,
    pub cadence: QuestCadence,
    pub title_vi: &'static str,
    pub metric_key: &'static str,
    pub target: u32,
    pub reward_atoms: u32,
    pub reward_dust: u32,
    pub reward_xp: u32,
}

/// Return Daily & Weekly quest templates.
pub fn quest_templates() -> Vec<QuestTemplate> {
    vec![
        QuestTemplate { id: "daily_reactions_5", cadence: QuestCadence::Daily, title_vi: "Kích hoạt 5 phản ứng hóa học trong trận", metric_key: "reactions_triggered", target: 5, reward_atoms: 120, reward_dust: 30, reward_xp: 150 },
        QuestTemplate { id: "daily_tcg_win_2", cadence: QuestCadence::Daily, title_vi: "Chiến thắng 2 trận TCG bất kỳ", metric_key: "tcg_wins", target: 2, reward_atoms: 150, reward_dust: 40, reward_xp: 200 },
        QuestTemplate { id: "daily_flash_lab_1", cadence: QuestCadence::Daily, title_vi: "Hoàn thành 1 phiên Flash Lab 30s đạt >= 5 câu đúng", metric_key: "flash_lab_clears", target: 1, reward_atoms: 100, reward_dust: 25, reward_xp: 120 },
        QuestTemplate { id: "daily_valence_3", cadence: QuestCadence::Daily, title_vi: "Sử dụng Tăng Hóa Trị (Valence Boost) 3 lần", metric_key: "valence_boosts", target: 3, reward_atoms: 90, reward_dust: 20, reward_xp: 100 },
        QuestTemplate { id: "daily_moba_1", cadence: QuestCadence::Daily, title_vi: "Hoàn thành 1 trận MOBA 2.5D Periodic Rift", metric_key: "moba_matches", target: 1, reward_atoms: 150, reward_dust: 35, reward_xp: 180 },
        QuestTemplate { id: "weekly_fusion_5", cadence: QuestCadence::Weekly, title_vi: "Tổng hợp thành công 5 Boss Hợp Chất Fusion", metric_key: "fusions_synthesized", target: 5, reward_atoms: 450, reward_dust: 150, reward_xp: 600 },
        QuestTemplate { id: "weekly_tower_5", cadence: QuestCadence::Weekly, title_vi: "Vượt qua 5 tầng Tháp Thí Nghiệm Lab Tower", metric_key: "tower_floors", target: 5, reward_atoms: 500, reward_dust: 180, reward_xp: 700 },
        QuestTemplate { id: "weekly_ranked_7", cadence: QuestCadence::Weekly, title_vi: "Thắng 7 trận Xếp Hạng (TCG hoặc MOBA)", metric_key: "ranked_wins", target: 7, reward_atoms: 650, reward_dust: 220, reward_xp: 900 },
    ]
}

/// Daily check-in milestone reward.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct CheckInReward {
    pub day: u8,
    pub atoms: u32,
    pub atom_dust: u32,
    pub quantum_crystals: u32,
    pub bonus_pack_id: Option<&'static str>,
}

/// 7-day weekly streak check-in rewards.
pub fn checkin_7_day_table() -> [CheckInReward; 7] {
    [
        CheckInReward { day: 1, atoms: 100, atom_dust: 20, quantum_crystals: 0, bonus_pack_id: None },
        CheckInReward { day: 2, atoms: 120, atom_dust: 30, quantum_crystals: 0, bonus_pack_id: None },
        CheckInReward { day: 3, atoms: 150, atom_dust: 40, quantum_crystals: 20, bonus_pack_id: Some("pack_periodic_standard") },
        CheckInReward { day: 4, atoms: 180, atom_dust: 50, quantum_crystals: 0, bonus_pack_id: None },
        CheckInReward { day: 5, atoms: 220, atom_dust: 75, quantum_crystals: 30, bonus_pack_id: None },
        CheckInReward { day: 6, atoms: 260, atom_dust: 100, quantum_crystals: 40, bonus_pack_id: Some("pack_alkali_fusion") },
        CheckInReward { day: 7, atoms: 400, atom_dust: 200, quantum_crystals: 100, bonus_pack_id: Some("pack_quantum_premium") },
    ]
}

/// 30-day monthly check-in table with progressive Atom, Dust, Crystal, and Pack milestones.
pub fn checkin_30_day_table() -> Vec<CheckInReward> {
    (1u8..=30)
        .map(|day| {
            let bonus_pack_id = match day {
                7 | 14 | 21 => Some("pack_alkali_fusion"),
                30 => Some("pack_quantum_premium"),
                5 | 10 | 15 | 20 | 25 => Some("pack_periodic_standard"),
                _ => None,
            };
            CheckInReward {
                day,
                atoms: 80 + u32::from(day) * 15,
                atom_dust: 15 + u32::from(day) * 5,
                quantum_crystals: if day % 5 == 0 { u32::from(day) * 4 } else { 0 },
                bonus_pack_id,
            }
        })
        .collect()
}

/// Daily Lucky Spin wheel slice.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct LuckySpinSlice {
    pub id: &'static str,
    pub label_vi: &'static str,
    pub weight: u32,
    pub atoms: u32,
    pub atom_dust: u32,
    pub quantum_crystals: u32,
    pub pack_id: Option<&'static str>,
}

/// Return the Daily Lucky Spin wheel configuration (weights sum to 1000).
pub fn daily_lucky_spin_wheel() -> Vec<LuckySpinSlice> {
    vec![
        LuckySpinSlice { id: "spin_atoms_80", label_vi: "80 Atoms", weight: 300, atoms: 80, atom_dust: 0, quantum_crystals: 0, pack_id: None },
        LuckySpinSlice { id: "spin_atoms_150", label_vi: "150 Atoms", weight: 220, atoms: 150, atom_dust: 0, quantum_crystals: 0, pack_id: None },
        LuckySpinSlice { id: "spin_dust_60", label_vi: "60 Bụi Nguyên Tử", weight: 180, atoms: 0, atom_dust: 60, quantum_crystals: 0, pack_id: None },
        LuckySpinSlice { id: "spin_dust_150", label_vi: "150 Bụi Nguyên Tử", weight: 110, atoms: 0, atom_dust: 150, quantum_crystals: 0, pack_id: None },
        LuckySpinSlice { id: "spin_pack_std", label_vi: "1 Gói Nguyên Tố Chuẩn", weight: 90, atoms: 0, atom_dust: 0, quantum_crystals: 0, pack_id: Some("pack_periodic_standard") },
        LuckySpinSlice { id: "spin_crystals_40", label_vi: "40 Tinh Thể Lượng Tử", weight: 60, atoms: 0, atom_dust: 0, quantum_crystals: 40, pack_id: None },
        LuckySpinSlice { id: "spin_pack_quantum", label_vi: "1 Gói Đồng Vị Lượng Tử", weight: 30, atoms: 0, atom_dust: 0, quantum_crystals: 0, pack_id: Some("pack_quantum_premium") },
        LuckySpinSlice { id: "spin_jackpot", label_vi: "JACKPOT 500 Atoms + 120 Tinh Thể", weight: 10, atoms: 500, atom_dust: 100, quantum_crystals: 120, pack_id: Some("pack_quantum_premium") },
    ]
}

/// Perform a deterministic Daily Lucky Spin.
pub fn roll_daily_lucky_spin(seed: u64) -> LuckySpinSlice {
    let wheel = daily_lucky_spin_wheel();
    let pairs: Vec<(LuckySpinSlice, u32)> = wheel.into_iter().map(|s| (s.clone(), s.weight)).collect();
    let mut rng = DeterministicRng::from_seed(seed);
    rng.choose_weighted(&pairs)
        .cloned()
        .unwrap_or(pairs[0].0.clone())
}

/// Competitive Ranked Tiers (Bronze -> Legendary Isotope).
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash, Serialize, Deserialize)]
pub enum RankTier {
    Bronze,
    Silver,
    Gold,
    Platinum,
    Diamond,
    MasterAlchemist,
    GrandmasterChemist,
    LegendaryIsotope,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct RankTierInfo {
    pub tier: RankTier,
    pub name_vi: &'static str,
    pub min_elo: u32,
    pub season_reward_atoms: u32,
    pub season_reward_crystals: u32,
}

const RANK_TIERS: [RankTierInfo; 8] = [
    RankTierInfo { tier: RankTier::Bronze, name_vi: "Đồng (Cu-29)", min_elo: 0, season_reward_atoms: 200, season_reward_crystals: 0 },
    RankTierInfo { tier: RankTier::Silver, name_vi: "Bạc (Ag-47)", min_elo: 1100, season_reward_atoms: 400, season_reward_crystals: 50 },
    RankTierInfo { tier: RankTier::Gold, name_vi: "Vàng (Au-79)", min_elo: 1300, season_reward_atoms: 700, season_reward_crystals: 120 },
    RankTierInfo { tier: RankTier::Platinum, name_vi: "Bạch Kim (Pt-78)", min_elo: 1500, season_reward_atoms: 1100, season_reward_crystals: 220 },
    RankTierInfo { tier: RankTier::Diamond, name_vi: "Kim Cương (C-sp3)", min_elo: 1750, season_reward_atoms: 1600, season_reward_crystals: 360 },
    RankTierInfo { tier: RankTier::MasterAlchemist, name_vi: "Cao Thủ Giả Kim", min_elo: 2000, season_reward_atoms: 2200, season_reward_crystals: 550 },
    RankTierInfo { tier: RankTier::GrandmasterChemist, name_vi: "Đại Kiện Tướng Hóa Học", min_elo: 2300, season_reward_atoms: 3000, season_reward_crystals: 800 },
    RankTierInfo { tier: RankTier::LegendaryIsotope, name_vi: "Đồng Vị Huyền Thoại", min_elo: 2600, season_reward_atoms: 4500, season_reward_crystals: 1200 },
];

/// Return all 8 competitive rank tiers.
pub fn rank_tiers() -> &'static [RankTierInfo] {
    &RANK_TIERS
}

/// Resolve the `RankTierInfo` for a given Elo score.
pub fn rank_for_elo(elo: u32) -> &'static RankTierInfo {
    RANK_TIERS
        .iter()
        .rev()
        .find(|t| elo >= t.min_elo)
        .unwrap_or(&RANK_TIERS[0])
}

/// Flash Lab 30s Chemistry Quiz challenge.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct FlashLabQuestion {
    pub id: &'static str,
    pub prompt_vi: &'static str,
    pub choices: [&'static str; 4],
    pub correct_index: usize,
    pub explanation_vi: &'static str,
    pub difficulty: u8,
}

static QUIZ_BANK: OnceLock<Vec<FlashLabQuestion>> = OnceLock::new();

/// Flash Lab 30s Chemistry Quiz Bank (44 balancing, stoichiometry & reaction product challenges).
pub fn flash_lab_quiz_bank() -> &'static [FlashLabQuestion] {
    QUIZ_BANK.get_or_init(|| {
        vec![
            FlashLabQuestion { id: "q01", prompt_vi: "Cân bằng: __Na + __H2O -> __NaOH + __H2", choices: ["2, 2, 2, 1", "1, 2, 1, 1", "2, 1, 2, 1", "1, 1, 1, 1"], correct_index: 0, explanation_vi: "2Na + 2H2O -> 2NaOH + H2↑ bảo toàn Na, H và O.", difficulty: 1 },
            FlashLabQuestion { id: "q02", prompt_vi: "Sản phẩm của phản ứng HCl + NaOH là gì?", choices: ["NaCl + H2O", "NaCl + H2", "NaO + H2Cl", "NaH + ClO"], correct_index: 0, explanation_vi: "Phản ứng trung hòa acid-base luôn tạo muối và nước.", difficulty: 1 },
            FlashLabQuestion { id: "q03", prompt_vi: "Kết tủa trắng tạo thành từ AgNO3 + NaCl là chất nào?", choices: ["AgCl", "NaNO3", "Ag2O", "Cl2"], correct_index: 0, explanation_vi: "Ag+ + Cl- -> AgCl↓ kết tủa trắng không tan trong HNO3.", difficulty: 1 },
            FlashLabQuestion { id: "q04", prompt_vi: "Cân bằng phản ứng Nhiệt Nhôm: __Al + __Fe2O3 -> __Al2O3 + __Fe", choices: ["2, 1, 1, 2", "1, 1, 1, 2", "4, 2, 2, 3", "2, 2, 1, 4"], correct_index: 0, explanation_vi: "2Al + Fe2O3 -> Al2O3 + 2Fe tỏa nhiệt tới 2500°C.", difficulty: 1 },
            FlashLabQuestion { id: "q05", prompt_vi: "BaCl2 + Na2SO4 tạo kết tủa trắng nào?", choices: ["BaSO4", "NaCl", "BaS", "SO2"], correct_index: 0, explanation_vi: "BaSO4 bền vững không tan trong cả acid mạnh.", difficulty: 1 },
            FlashLabQuestion { id: "q06", prompt_vi: "Cân bằng tổng hợp Amoniac: __N2 + __H2 -> __NH3", choices: ["1, 3, 2", "1, 2, 2", "2, 3, 2", "1, 3, 1"], correct_index: 0, explanation_vi: "Quy trình Haber-Bosch: N2 + 3H2 -> 2NH3.", difficulty: 1 },
            FlashLabQuestion { id: "q07", prompt_vi: "Nguyên tố nào có độ âm điện lớn nhất bảng tuần hoàn?", choices: ["Flo (F)", "Oxi (O)", "Clo (Cl)", "Xesi (Cs)"], correct_index: 0, explanation_vi: "Flo (Z=9) đạt độ âm điện Pauling cực đại 3.98.", difficulty: 1 },
            FlashLabQuestion { id: "q08", prompt_vi: "Cân bằng đốt cháy Metan: CH4 + __O2 -> CO2 + __H2O", choices: ["2, 2", "1, 2", "3, 2", "2, 1"], correct_index: 0, explanation_vi: "CH4 + 2O2 -> CO2 + 2H2O.", difficulty: 1 },
            FlashLabQuestion { id: "q09", prompt_vi: "Kim loại duy nhất ở thể lỏng tại điều kiện phòng là?", choices: ["Thủy ngân (Hg)", "Gali (Ga)", "Brom (Br)", "Natri (Na)"], correct_index: 0, explanation_vi: "Hg nóng chảy ở -38.83°C; Br là phi kim lỏng.", difficulty: 1 },
            FlashLabQuestion { id: "q10", prompt_vi: "Phi kim duy nhất ở thể lỏng ở điều kiện phòng là?", choices: ["Brom (Br)", "Iot (I)", "Clo (Cl)", "Thủy ngân (Hg)"], correct_index: 0, explanation_vi: "Brom là chất lỏng màu nâu đỏ dễ bay hơi.", difficulty: 1 },
            FlashLabQuestion { id: "q11", prompt_vi: "Cân bằng đốt Sắt trong Oxi: __Fe + __O2 -> __Fe3O4", choices: ["3, 2, 1", "2, 3, 1", "4, 3, 2", "3, 4, 1"], correct_index: 0, explanation_vi: "3Fe + 2O2 -> Fe3O4 tạo oxit sắt từ.", difficulty: 1 },
            FlashLabQuestion { id: "q12", prompt_vi: "Khí nào sinh ra khi thả Kẽm vào dung dịch HCl?", choices: ["H2", "O2", "Cl2", "CO2"], correct_index: 0, explanation_vi: "Zn + 2HCl -> ZnCl2 + H2↑.", difficulty: 1 },
            FlashLabQuestion { id: "q13", prompt_vi: "Dung dịch Pb(NO3)2 + 2KI tạo kết tủa màu gì?", choices: ["Vàng rực (PbI2)", "Trắng (PbCl2)", "Đen (PbS)", "Xanh lam"], correct_index: 0, explanation_vi: "Tinh thể PbI2 màu vàng rực gọi là 'Mưa Vàng'.", difficulty: 2 },
            FlashLabQuestion { id: "q14", prompt_vi: "Cân bằng điện phân nước: __H2O -> __H2 + __O2", choices: ["2, 2, 1", "1, 1, 1", "2, 1, 2", "4, 2, 2"], correct_index: 0, explanation_vi: "2H2O -> 2H2 + O2 theo tỷ lệ thể tích 2:1.", difficulty: 1 },
            FlashLabQuestion { id: "q15", prompt_vi: "Cân bằng: __Al + __HCl -> __AlCl3 + __H2", choices: ["2, 6, 2, 3", "1, 3, 1, 1", "2, 3, 2, 3", "4, 6, 4, 3"], correct_index: 0, explanation_vi: "2Al + 6HCl -> 2AlCl3 + 3H2.", difficulty: 2 },
            FlashLabQuestion { id: "q16", prompt_vi: "Halogen nào đẩy được Clo ra khỏi dung dịch muối NaCl?", choices: ["Flo (F2)", "Brom (Br2)", "Iot (I2)", "Astatin (At)"], correct_index: 0, explanation_vi: "Tính oxi hóa giảm dần: F2 > Cl2 > Br2 > I2.", difficulty: 2 },
            FlashLabQuestion { id: "q17", prompt_vi: "Chất xúc tác công nghiệp trong phản ứng 2SO2 + O2 -> 2SO3 là?", choices: ["V2O5", "NaCl", "CaCO3", "CuO"], correct_index: 0, explanation_vi: "Quy trình tiếp xúc dùng xúc tác Vanadi(V) oxit V2O5 ở 450°C.", difficulty: 2 },
            FlashLabQuestion { id: "q18", prompt_vi: "Cân bằng: __Fe + __Cl2 -> __FeCl3", choices: ["2, 3, 2", "1, 1, 1", "2, 2, 2", "3, 2, 2"], correct_index: 0, explanation_vi: "Cl2 có tính oxi hóa mạnh đưa Fe lên số oxi hóa +3.", difficulty: 1 },
            FlashLabQuestion { id: "q19", prompt_vi: "Hỗn hợp nào hòa tan được Vàng (Au)?", choices: ["Nước cường toan (HNO3 + 3HCl)", "HCl loãng", "H2SO4 loãng", "NaOH đặc"], correct_index: 0, explanation_vi: "Au + HNO3 + 4HCl -> HAuCl4 + NO + 2H2O.", difficulty: 2 },
            FlashLabQuestion { id: "q20", prompt_vi: "Acid nào ăn mòn được thủy tinh SiO2?", choices: ["HF", "HCl", "HBr", "HI"], correct_index: 0, explanation_vi: "4HF + SiO2 -> SiF4↑ + 2H2O.", difficulty: 2 },
            FlashLabQuestion { id: "q21", prompt_vi: "Cân bằng: __H2SO4 + __NaOH -> __Na2SO4 + __H2O", choices: ["1, 2, 1, 2", "1, 1, 1, 1", "2, 2, 1, 2", "1, 2, 2, 1"], correct_index: 0, explanation_vi: "H2SO4 là acid hai nấc cần 2 mol NaOH.", difficulty: 1 },
            FlashLabQuestion { id: "q22", prompt_vi: "Cân bằng đốt Photpho: __P + __O2 -> __P2O5", choices: ["4, 5, 2", "2, 5, 1", "4, 3, 2", "2, 3, 1"], correct_index: 0, explanation_vi: "4P + 5O2 -> 2P2O5 tạo khói trắng dày đặc.", difficulty: 2 },
            FlashLabQuestion { id: "q23", prompt_vi: "Ngọn lửa đặc trưng khi Kali (K) phản ứng với nước có màu gì?", choices: ["Tím hoa cà", "Vàng rực", "Xanh lục", "Đỏ thẫm"], correct_index: 0, explanation_vi: "Quang phổ phát xạ đặc trưng của ion K+ là màu tím hoa cà.", difficulty: 1 },
            FlashLabQuestion { id: "q24", prompt_vi: "Cân bằng: Cu + __HNO3(đặc) -> Cu(NO3)2 + __NO2 + __H2O", choices: ["4, 2, 2", "2, 1, 1", "6, 3, 3", "8, 2, 4"], correct_index: 0, explanation_vi: "Cu + 4HNO3 -> Cu(NO3)2 + 2NO2↑ + 2H2O.", difficulty: 2 },
            FlashLabQuestion { id: "q25", prompt_vi: "Cân bằng: __Cu + __HNO3(loãng) -> __Cu(NO3)2 + __NO + __H2O", choices: ["3, 8, 3, 2, 4", "1, 4, 1, 2, 2", "2, 6, 2, 2, 3", "3, 6, 3, 2, 3"], correct_index: 0, explanation_vi: "3Cu + 8HNO3 -> 3Cu(NO3)2 + 2NO + 4H2O.", difficulty: 3 },
            FlashLabQuestion { id: "q26", prompt_vi: "Sản phẩm của phản ứng Clo với dung dịch NaOH ở nhiệt độ thường là?", choices: ["NaCl + NaClO + H2O", "NaCl + NaClO3 + H2O", "NaCl + H2O", "NaClO + H2"], correct_index: 0, explanation_vi: "Cl2 + 2NaOH -> NaCl + NaClO + H2O (Nước Javel).", difficulty: 2 },
            FlashLabQuestion { id: "q27", prompt_vi: "Xúc tác MnO2 phân hủy H2O2 giải phóng khí nào?", choices: ["O2", "H2", "CO2", "Cl2"], correct_index: 0, explanation_vi: "2H2O2 -> 2H2O + O2↑ (thí nghiệm kem đánh răng voi).", difficulty: 1 },
            FlashLabQuestion { id: "q28", prompt_vi: "Cân bằng điện phân nóng chảy Al2O3: __Al2O3 -> __Al + __O2", choices: ["2, 4, 3", "1, 2, 3", "2, 2, 3", "4, 8, 3"], correct_index: 0, explanation_vi: "Quy trình Hall-Héroult: 2Al2O3 -> 4Al + 3O2.", difficulty: 2 },
            FlashLabQuestion { id: "q29", prompt_vi: "Cân bằng đốt Axetilen: __C2H2 + __O2 -> __CO2 + __H2O", choices: ["2, 5, 4, 2", "1, 3, 2, 1", "2, 3, 4, 2", "1, 5, 2, 2"], correct_index: 0, explanation_vi: "2C2H2 + 5O2 -> 4CO2 + 2H2O đạt 3100°C.", difficulty: 2 },
            FlashLabQuestion { id: "q30", prompt_vi: "Hợp chất nào là thành phần chính của thép không gỉ Inox cùng với Sắt?", choices: ["Crom (Cr)", "Natri (Na)", "Lưu huỳnh (S)", "Chì (Pb)"], correct_index: 0, explanation_vi: "Tối thiểu 10.5% Cr tạo màng thụ động Cr2O3 chống gỉ.", difficulty: 1 },
            FlashLabQuestion { id: "q31", prompt_vi: "Cân bằng lò cao: Fe2O3 + __CO -> __Fe + __CO2", choices: ["3, 2, 3", "2, 2, 2", "3, 1, 3", "1, 2, 1"], correct_index: 0, explanation_vi: "Fe2O3 + 3CO -> 2Fe + 3CO2.", difficulty: 1 },
            FlashLabQuestion { id: "q32", prompt_vi: "Kết tủa Cu(OH)2 có màu đặc trưng nào?", choices: ["Xanh lam", "Nâu đỏ", "Vàng đậm", "Đen tuyền"], correct_index: 0, explanation_vi: "Ion Cu2+ tạo kết tủa keo màu xanh lam Cu(OH)2.", difficulty: 1 },
            FlashLabQuestion { id: "q33", prompt_vi: "Cân bằng: __KMnO4 + __HCl -> 2KCl + 2MnCl2 + __Cl2 + 8H2O", choices: ["2, 16, 5", "2, 14, 5", "1, 8, 2", "2, 10, 3"], correct_index: 0, explanation_vi: "2KMnO4 + 16HCl -> 2KCl + 2MnCl2 + 5Cl2 + 8H2O.", difficulty: 3 },
            FlashLabQuestion { id: "q34", prompt_vi: "Khí hiếm nào được dùng làm môi trường bảo vệ mối hàn TIG/MIG phổ biến nhất?", choices: ["Argon (Ar)", "Radon (Rn)", "Oganesson (Og)", "Oxi (O2)"], correct_index: 0, explanation_vi: "Argon chiếm 0.93% khí quyển, trơ và nặng hơn không khí.", difficulty: 1 },
            FlashLabQuestion { id: "q35", prompt_vi: "Số hiệu nguyên tử Z của Oganesson (nguyên tố cuối cùng bảng tuần hoàn) là?", choices: ["118", "112", "108", "120"], correct_index: 0, explanation_vi: "Oganesson (Og) có Z=118, thuộc nhóm 18 chu kỳ 7.", difficulty: 1 },
            FlashLabQuestion { id: "q36", prompt_vi: "Kim loại có nhiệt độ nóng chảy cao nhất bảng tuần hoàn (3422°C) là?", choices: ["Vonfram (W)", "Sắt (Fe)", "Titan (Ti)", "Bạch kim (Pt)"], correct_index: 0, explanation_vi: "Vonfram (Tungsten, Z=74) dùng làm dây tóc bóng đèn và đầu xuyên giáp.", difficulty: 2 },
            FlashLabQuestion { id: "q37", prompt_vi: "Cân bằng quy trình Ostwald: __NH3 + __O2 -> __NO + __H2O", choices: ["4, 5, 4, 6", "2, 3, 2, 3", "4, 3, 4, 6", "2, 5, 2, 4"], correct_index: 0, explanation_vi: "4NH3 + 5O2 -> 4NO + 6H2O trên lưới xúc tác Pt.", difficulty: 3 },
            FlashLabQuestion { id: "q38", prompt_vi: "Chất nào dùng để nhận biết liên kết đôi C=C của Etilen C2H4?", choices: ["Nước Brom (Br2)", "Dung dịch NaCl", "Khí Nitơ N2", "Nước cất"], correct_index: 0, explanation_vi: "C2H4 + Br2 -> C2H4Br2 làm mất màu cam của nước brom tức thì.", difficulty: 2 },
            FlashLabQuestion { id: "q39", prompt_vi: "Cân bằng quang hợp: __CO2 + __H2O -> C6H12O6 + __O2", choices: ["6, 6, 6", "6, 12, 6", "3, 6, 3", "6, 6, 3"], correct_index: 0, explanation_vi: "6CO2 + 6H2O -> C6H12O6 + 6O2 dưới ánh sáng mặt trời.", difficulty: 1 },
            FlashLabQuestion { id: "q40", prompt_vi: "Cân bằng nhiệt phân KClO3: __KClO3 -> __KCl + __O2", choices: ["2, 2, 3", "1, 1, 2", "2, 1, 3", "3, 3, 2"], correct_index: 0, explanation_vi: "2KClO3 -> 2KCl + 3O2 (xúc tác MnO2).", difficulty: 1 },
            FlashLabQuestion { id: "q41", prompt_vi: "Cân bằng: __Al + __NaOH + __H2O -> __NaAlO2 + __H2", choices: ["2, 2, 2, 2, 3", "1, 1, 1, 1, 1", "2, 6, 2, 2, 3", "1, 2, 2, 1, 2"], correct_index: 0, explanation_vi: "2Al + 2NaOH + 2H2O -> 2NaAlO2 + 3H2↑.", difficulty: 3 },
            FlashLabQuestion { id: "q42", prompt_vi: "Trong pin điện hóa Daniell (Zn + CuSO4 -> ZnSO4 + Cu), cực nào bị ăn mòn (anot)?", choices: ["Kẽm (Zn)", "Đồng (Cu)", "Cầu muối", "Cả hai cực"], correct_index: 0, explanation_vi: "Zn có tính khử mạnh hơn nên bị oxi hóa tại anot: Zn -> Zn2+ + 2e-.", difficulty: 2 },
            FlashLabQuestion { id: "q43", prompt_vi: "Đồng vị tự nhiên nào duy trì được phản ứng phân hạch dây chuyền trong lò hạt nhân?", choices: ["U-235", "C-12", "Fe-56", "He-4"], correct_index: 0, explanation_vi: "U-235 hấp thụ neutron nhiệt phân hạch giải phóng ~200 MeV và 2-3 neutron mới.", difficulty: 2 },
            FlashLabQuestion { id: "q44", prompt_vi: "Cân bằng: __Na2O2 + __H2O -> __NaOH + __O2", choices: ["2, 2, 4, 1", "1, 1, 2, 1", "2, 4, 4, 1", "1, 2, 2, 2"], correct_index: 0, explanation_vi: "2Na2O2 + 2H2O -> 4NaOH + O2↑ dùng tái tạo dưỡng khí tàu ngầm.", difficulty: 2 },
        ]
    })
}

/// Draw `count` deterministic quiz questions for a 30-second Flash Lab session.
pub fn sample_flash_lab_session(seed: u64, count: usize) -> Vec<FlashLabQuestion> {
    let mut bank = flash_lab_quiz_bank().to_vec();
    let mut rng = DeterministicRng::from_seed(seed);
    rng.shuffle(&mut bank);
    bank.truncate(count.min(bank.len()));
    bank
}
