import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  Cpu,
  Hammer,
  Layers,
  Lock,
  Play,
  RefreshCw,
  Save,
  Shield,
  Sparkles,
  Trash2,
  Unlock,
} from 'lucide-react';
import {
  rustApiClient,
  type CrossModeSkillSlot,
  type ElementVaultEntry,
  type HeroSkillLoadout,
  type MobaSkillKey,
  type PublicUser,
} from '../../services/rustApiClient';
import wasmBridge, {
  type CoreElement,
  type CoreMobaHeroDef,
  type CoreTcgCard,
} from '../../services/wasmBridge';
import { soundManagerV4 } from '../../vfx/soundManagerV4';

export interface SkillForgeLoadoutTabProps {
  user?: PublicUser | null;
  onNavigate?: (tab: string) => void;
  onPlayMobaWithLoadout?: (heroId: string, loadoutId?: string) => void;
}

type ForgeView = 'forge' | 'vault';

interface ForgeToast {
  id: number;
  kind: 'success' | 'error' | 'info';
  text: string;
}

interface HeroDefaultAbilityView {
  slot: string;
  id: string;
  name_vi: string;
  delivery: string;
  primitives: string[];
  cooldown_secs: number;
  mana_cost: number;
  base_damage: number;
  range: number;
}

interface HeroKitView {
  hero_id: string;
  element_symbol: string;
  passive: HeroDefaultAbilityView;
  q: HeroDefaultAbilityView;
  w: HeroDefaultAbilityView;
  e: HeroDefaultAbilityView;
  r: HeroDefaultAbilityView;
}

interface SkillBlueprintView {
  card_id: string;
  name_vi: string;
  formula: string;
  delivery: string;
  primitives: string[];
  reaction_group: string;
  compatible_elements: string[];
  chemical_tag: string;
  raw_base_damage: number;
  raw_cooldown: number;
  raw_mana_cost: number;
  raw_range: number;
  raw_cc_secs: number;
}

export interface CompiledMobaSkillView {
  card_id: string;
  slot: MobaSkillKey;
  name_vi: string;
  formula: string;
  chemical_tag: string;
  delivery: string;
  primitives: string[];
  damage: number;
  scaling_ratio: number;
  cooldown_secs: number;
  mana_cost: number;
  range: number;
  cc_duration_secs: number;
  shield_amount: number;
  heal_amount: number;
  computed_power_budget: number;
  max_slot_budget: number;
}

export interface StoredHeroLoadoutSet {
  hero_id: string;
  hero_symbol: string;
  active_index: number;
  loadouts: Array<{
    id: string;
    name: string;
    slots: Partial<Record<MobaSkillKey, CompiledMobaSkillView>>;
    updated_at: string;
  }>;
}

// Dynamic WASM bridge extension interface (resolves cleanly both before and after @rust-wasm #40 lands)
interface SynergyWasmBridgeExt {
  synergyHeroKits?: () => Promise<HeroKitView[]>;
  synergySkillBlueprints?: () => Promise<SkillBlueprintView[]>;
  synergyUnlockedHeroes?: (ownedCards: string[]) => Promise<string[]>;
  synergyCompatibleCards?: (heroElement: string, ownedCards: string[]) => Promise<SkillBlueprintView[]>;
  synergyCompileSkill?: (
    heroElement: string,
    slot: MobaSkillKey,
    cardId: string,
    ownedCards: string[],
  ) => Promise<CompiledMobaSkillView>;
  synergyValidateLoadout?: (
    heroId: string,
    loadout: Record<string, unknown>,
    ownedCards: string[],
  ) => Promise<{ valid: boolean; error?: string }>;
}

const LOCAL_LOADOUT_SETS_KEY = 'elementa_v45_hero_loadout_sets';
const SLOT_KEYS: readonly MobaSkillKey[] = ['Q', 'W', 'E', 'R'];

const SLOT_BUDGETS: Record<MobaSkillKey, number> = {
  Q: 100,
  W: 110,
  E: 120,
  R: 220,
};

const MASTERY_TABLE = [
  { level: 1, xp: 0, foil: 'Chuẩn', emblem: 'Tân Binh', recall: null },
  { level: 2, xp: 150, foil: 'Chuẩn', emblem: 'Hóa Trị I', recall: null },
  { level: 3, xp: 400, foil: 'Ánh Bạc', emblem: 'Phản Ứng Bạc', recall: null },
  { level: 4, xp: 800, foil: 'Ánh Bạc', emblem: 'Xúc Tác Sơ Cấp', recall: 'Vòng Ion' },
  { level: 5, xp: 1400, foil: 'Lăng Kính Ion', emblem: 'Lăng Kính', recall: 'Vòng Ion' },
  { level: 6, xp: 2200, foil: 'Lăng Kính Ion', emblem: 'Tinh Thể Bền', recall: 'Tháp Tinh Thể' },
  { level: 7, xp: 3300, foil: 'Ánh Sao Plasma', emblem: 'Ánh Sao', recall: 'Tháp Tinh Thể' },
  { level: 8, xp: 4700, foil: 'Ánh Sao Plasma', emblem: 'Đồng Vị', recall: 'Xoáy Quỹ Đạo' },
  { level: 9, xp: 6500, foil: 'Hologram Lượng Tử', emblem: 'Viện Sĩ', recall: 'Xoáy Quỹ Đạo' },
  { level: 10, xp: 9000, foil: 'Hologram Lượng Tử', emblem: 'Huyền Thoại', recall: 'Siêu Tân Tinh' },
];

const DELIVERY_LABELS: Record<string, string> = {
  LineSkillshot: 'Định Hướng',
  GroundAoeZone: 'Vùng AoE',
  SelfAuraPulse: 'Hào Quang',
  DirectionalDash: 'Lao Tới',
  DeployableTrap: 'Đặt Bẫy',
  ChanneledBeam: 'Tia Năng Lượng',
  TargetedChain: 'Xích Khóa',
  WallBarrier: 'Tường Chắn',
};

const FALLBACK_HEROES: CoreMobaHeroDef[] = [
  { id: 'hero_na_brawler', symbol: 'Na', name_vi: 'Natri — Hiệp Sĩ Kiềm', name_en: 'Sodium Vanguard', role: 'Tank', max_hp: 850, max_mana: 320, attack_damage: 58, ability_power: 0, armor: 38, magic_resist: 32, move_speed: 345, attack_range: 130, skills: [] },
  { id: 'hero_fe_warden', symbol: 'Fe', name_vi: 'Sắt — Giám Ngục Thép', name_en: 'Iron Juggernaut', role: 'Fighter', max_hp: 840, max_mana: 280, attack_damage: 62, ability_power: 0, armor: 40, magic_resist: 32, move_speed: 340, attack_range: 140, skills: [] },
  { id: 'hero_cl_toxic', symbol: 'Cl', name_vi: 'Clo — Thích Khách Halogen', name_en: 'Chlorine Alchemist', role: 'Mage', max_hp: 620, max_mana: 440, attack_damage: 48, ability_power: 42, armor: 24, magic_resist: 34, move_speed: 335, attack_range: 520, skills: [] },
  { id: 'hero_cu_striker', symbol: 'Cu', name_vi: 'Đồng — Xạ Thủ Dẫn Điện', name_en: 'Copper Arc Striker', role: 'Marksman', max_hp: 600, max_mana: 340, attack_damage: 66, ability_power: 10, armor: 26, magic_resist: 28, move_speed: 335, attack_range: 560, skills: [] },
  { id: 'hero_al_vanguard', symbol: 'Al', name_vi: 'Nhôm — Tiên Phong Lưỡng Tính', name_en: 'Aluminium Vanguard', role: 'Tank', max_hp: 880, max_mana: 310, attack_damage: 56, ability_power: 15, armor: 42, magic_resist: 36, move_speed: 340, attack_range: 135, skills: [] },
  { id: 'hero_o_arsonist', symbol: 'O', name_vi: 'Oxi — Pháp Sư Thiêu Đốt', name_en: 'Oxygen Pyromancer', role: 'Mage', max_hp: 610, max_mana: 460, attack_damage: 45, ability_power: 46, armor: 22, magic_resist: 34, move_speed: 340, attack_range: 540, skills: [] },
  { id: 'hero_h_scout', symbol: 'H', name_vi: 'Hiđro — Trinh Sát Siêu Nhẹ', name_en: 'Hydrogen Volt Scout', role: 'Assassin', max_hp: 590, max_mana: 350, attack_damage: 64, ability_power: 20, armor: 24, magic_resist: 28, move_speed: 365, attack_range: 480, skills: [] },
  { id: 'hero_ba_titan', symbol: 'Ba', name_vi: 'Bari — Khổng Lồ Kết Tủa', name_en: 'Barium Titan', role: 'Tank', max_hp: 910, max_mana: 330, attack_damage: 54, ability_power: 20, armor: 44, magic_resist: 38, move_speed: 330, attack_range: 140, skills: [] },
  { id: 'hero_c_mage', symbol: 'C', name_vi: 'Carbon — Nhà Giả Kim Hữu Cơ', name_en: 'Carbon Weaver', role: 'Mage', max_hp: 660, max_mana: 430, attack_damage: 50, ability_power: 44, armor: 30, magic_resist: 32, move_speed: 338, attack_range: 520, skills: [] },
  { id: 'hero_s_assassin', symbol: 'S', name_vi: 'Lưu Huỳnh — Sát Thủ Oleum', name_en: 'Sulfur Blade', role: 'Assassin', max_hp: 615, max_mana: 340, attack_damage: 68, ability_power: 25, armor: 26, magic_resist: 30, move_speed: 355, attack_range: 150, skills: [] },
  { id: 'hero_ca_tank', symbol: 'Ca', name_vi: 'Canxi — Vệ Binh Vôi Sống', name_en: 'Calcium Warden', role: 'Tank', max_hp: 890, max_mana: 300, attack_damage: 57, ability_power: 10, armor: 45, magic_resist: 34, move_speed: 332, attack_range: 135, skills: [] },
  { id: 'hero_n_marksman', symbol: 'N', name_vi: 'Nitơ — Xạ Thủ Khí Trơ', name_en: 'Nitrogen Sniper', role: 'Marksman', max_hp: 595, max_mana: 360, attack_damage: 67, ability_power: 15, armor: 25, magic_resist: 30, move_speed: 340, attack_range: 580, skills: [] },
];

const FALLBACK_BLUEPRINTS: SkillBlueprintView[] = [
  { card_id: 'spell_h2o', name_vi: 'Thủy Phân Bùng Nổ H2O', formula: '2Na + 2H2O → 2NaOH + H2↑', delivery: 'GroundAoeZone', primitives: ['AlkaliHydroBlast', 'SolvationKnockbackWave'], reaction_group: 'AqueousAlkali', compatible_elements: ['Na', 'K', 'Li', 'Ca', 'H', 'O', 'ALL'], chemical_tag: 'H2O', raw_base_damage: 95, raw_cooldown: 6.5, raw_mana_cost: 45, raw_range: 600, raw_cc_secs: 0.7 },
  { card_id: 'spell_hcl', name_vi: 'Tia Axit Clohidric HCl', formula: 'HCl + NaOH → NaCl + H2O', delivery: 'LineSkillshot', primitives: ['AcidArmorShred', 'TitrationExecute'], reaction_group: 'AcidBase', compatible_elements: ['H', 'Cl', 'Na', 'Fe', 'Al', 'Ca', 'ALL'], chemical_tag: 'HCl', raw_base_damage: 90, raw_cooldown: 6.0, raw_mana_cost: 42, raw_range: 640, raw_cc_secs: 0.5 },
  { card_id: 'spell_thermite_igniter', name_vi: 'Mồi Nhiệt Nhôm 2500°C', formula: '2Al + Fe2O3 → Al2O3 + 2Fe', delivery: 'GroundAoeZone', primitives: ['ThermalOverheat', 'ExothermicShockwave'], reaction_group: 'ThermiteMetallurgy', compatible_elements: ['Al', 'Fe', 'O', 'Cu', 'ALL'], chemical_tag: 'Thermite', raw_base_damage: 112, raw_cooldown: 8.5, raw_mana_cost: 55, raw_range: 560, raw_cc_secs: 0.6 },
  { card_id: 'trap_precipitation', name_vi: 'Bẫy Kết Tủa AgCl↓', formula: 'Ag⁺ + Cl⁻ → AgCl↓', delivery: 'DeployableTrap', primitives: ['HiddenTrap', 'CrystalPetrify'], reaction_group: 'Precipitation', compatible_elements: ['Cl', 'Ba', 'Ca', 'Cu', 'Fe', 'ALL'], chemical_tag: 'AgCl', raw_base_damage: 78, raw_cooldown: 9.5, raw_mana_cost: 50, raw_range: 540, raw_cc_secs: 1.2 },
  { card_id: 'spell_pt_catalyst', name_vi: 'Xúc Tác Bạch Kim Pt', formula: 'ΔEa↓ · Hồi Chiêu Nhanh', delivery: 'SelfAuraPulse', primitives: ['CatalystCooldownReset', 'AromaticResonanceHaste'], reaction_group: 'ElectroCatalysis', compatible_elements: ['ALL'], chemical_tag: 'Pt', raw_base_damage: 55, raw_cooldown: 9.0, raw_mana_cost: 45, raw_range: 360, raw_cc_secs: 0.4 },
  { card_id: 'spell_cryo_condense', name_vi: 'Ngưng Tụ Nitơ Lỏng', formula: 'N2(l) -196°C', delivery: 'LineSkillshot', primitives: ['CryoStasisFreeze', 'EndothermicFrostSlow'], reaction_group: 'NobleCryo', compatible_elements: ['N', 'O', 'C', 'H', 'ALL'], chemical_tag: 'Cryo', raw_base_damage: 84, raw_cooldown: 7.5, raw_mana_cost: 48, raw_range: 650, raw_cc_secs: 1.1 },
  { card_id: 'fusion_h2o_spirit', name_vi: 'Siêu Bão Tinh Linh H2O', formula: '2H2 + O2 → 2H2O', delivery: 'ChanneledBeam', primitives: ['AlkaliHydroBlast', 'ReactionChainDetonate'], reaction_group: 'AqueousAlkali', compatible_elements: ['H', 'O', 'Na', 'ALL'], chemical_tag: 'H2O', raw_base_damage: 165, raw_cooldown: 11.0, raw_mana_cost: 85, raw_range: 720, raw_cc_secs: 1.4 },
  { card_id: 'trap_passivation_layer', name_vi: 'Giáp Oxit Thụ Động Al2O3', formula: '4Al + 3O2 → 2Al2O3', delivery: 'WallBarrier', primitives: ['OxidePassivationArmor', 'ShieldAbsorb'], reaction_group: 'ThermiteMetallurgy', compatible_elements: ['Al', 'Fe', 'O', 'Ca', 'ALL'], chemical_tag: 'Al2O3', raw_base_damage: 60, raw_cooldown: 10.5, raw_mana_cost: 52, raw_range: 420, raw_cc_secs: 0.5 },
];

function buildFallbackKit(hero: CoreMobaHeroDef): HeroKitView {
  const s = hero.symbol;
  return {
    hero_id: hero.id,
    element_symbol: s,
    passive: { slot: 'P', id: `${hero.id}_p`, name_vi: `Nội Tại ${s}`, delivery: 'SelfAuraPulse', primitives: ['ReactionChainDetonate'], cooldown_secs: 0, mana_cost: 0, base_damage: 24, range: 220 },
    q: { slot: 'Q', id: `${hero.id}_q`, name_vi: `Xung Kích ${s}`, delivery: 'LineSkillshot', primitives: ['ExothermicShockwave'], cooldown_secs: 6.5, mana_cost: 45, base_damage: 84, range: 600 },
    w: { slot: 'W', id: `${hero.id}_w`, name_vi: `Hào Quang ${s}`, delivery: 'SelfAuraPulse', primitives: ['ShieldAbsorb'], cooldown_secs: 10.0, mana_cost: 55, base_damage: 56, range: 320 },
    e: { slot: 'E', id: `${hero.id}_e`, name_vi: `Đột Phá ${s}`, delivery: 'DirectionalDash', primitives: ['Dash'], cooldown_secs: 10.5, mana_cost: 50, base_damage: 74, range: 460 },
    r: { slot: 'R', id: `${hero.id}_r`, name_vi: `Cực Hạn ${s}`, delivery: 'GroundAoeZone', primitives: ['ReactionChainDetonate', 'Knockup'], cooldown_secs: 65.0, mana_cost: 100, base_damage: 225, range: 720 },
  };
}

function localCompileSkill(
  slot: MobaSkillKey,
  bp: SkillBlueprintView,
): CompiledMobaSkillView {
  const budget = SLOT_BUDGETS[slot];
  const scale = slot === 'R' ? 1.55 : slot === 'E' ? 0.9 : slot === 'W' ? 0.82 : 0.86;
  const maxDmg = slot === 'R' ? 280 : slot === 'E' ? 120 : slot === 'W' ? 105 : 115;
  const minCd = slot === 'R' ? 45 : slot === 'E' ? 7 : slot === 'W' ? 6 : 4;
  const maxCd = slot === 'R' ? 120 : slot === 'E' ? 18 : slot === 'W' ? 16 : 12;
  const maxCc = slot === 'R' ? 2.25 : slot === 'E' ? 1.5 : slot === 'W' ? 1.25 : 1.0;

  let damage = Math.min(maxDmg, Math.max(25, Math.round(bp.raw_base_damage * scale)));
  const cooldown = Math.min(maxCd, Math.max(minCd, Number((bp.raw_cooldown * (slot === 'R' ? 4.2 : 1)).toFixed(1))));
  const mana = Math.min(slot === 'R' ? 130 : 80, Math.max(30, Math.round(bp.raw_mana_cost)));
  const range = Math.min(slot === 'R' ? 820 : 680, Math.max(240, Math.round(bp.raw_range)));
  const cc = Math.min(maxCc, Number(bp.raw_cc_secs.toFixed(2)));
  const shield = bp.primitives.some((p) => p.includes('Shield') || p.includes('Armor'))
    ? slot === 'R'
      ? 180
      : 90
    : 0;
  const heal = bp.primitives.some((p) => p.includes('Drain') || p.includes('Cleanse'))
    ? slot === 'R'
      ? 140
      : 70
    : 0;

  let power = Math.round(
    (damage / Math.max(3, cooldown)) * 2.4 +
      damage * 0.28 +
      Math.min(18, range / 45) +
      cc * 18 +
      (shield + heal) * 0.14 +
      bp.primitives.length * 14,
  );
  if (power > budget) {
    const ratio = budget / Math.max(1, power);
    damage = Math.max(20, Math.round(damage * ratio * 0.94));
    power = Math.min(budget, Math.round(power * ratio));
  }

  return {
    card_id: bp.card_id,
    slot,
    name_vi: bp.name_vi,
    formula: bp.formula,
    chemical_tag: bp.chemical_tag,
    delivery: bp.delivery,
    primitives: bp.primitives,
    damage,
    scaling_ratio: slot === 'R' ? 0.85 : slot === 'E' ? 0.6 : slot === 'W' ? 0.5 : 0.55,
    cooldown_secs: cooldown,
    mana_cost: mana,
    range,
    cc_duration_secs: cc,
    shield_amount: shield,
    heal_amount: heal,
    computed_power_budget: Math.min(budget, power),
    max_slot_budget: budget,
  };
}

function readStoredLoadoutSets(): Record<string, StoredHeroLoadoutSet> {
  if (typeof window === 'undefined' || !window.localStorage) return {};
  try {
    const raw = window.localStorage.getItem(LOCAL_LOADOUT_SETS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, StoredHeroLoadoutSet>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeStoredLoadoutSets(map: Record<string, StoredHeroLoadoutSet>): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(LOCAL_LOADOUT_SETS_KEY, JSON.stringify(map));
  } catch {
    // ignore storage quota
  }
}

function defaultHeroLoadoutSet(hero: CoreMobaHeroDef): StoredHeroLoadoutSet {
  const now = new Date().toISOString();
  return {
    hero_id: hero.id,
    hero_symbol: hero.symbol,
    active_index: 0,
    loadouts: [
      { id: `${hero.id}_slot_1`, name: 'Bộ Kỹ Năng 1', slots: {}, updated_at: now },
      { id: `${hero.id}_slot_2`, name: 'Bộ Kỹ Năng 2', slots: {}, updated_at: now },
      { id: `${hero.id}_slot_3`, name: 'Bộ Kỹ Năng 3', slots: {}, updated_at: now },
    ],
  };
}

export const SkillForgeLoadoutTab: React.FC<SkillForgeLoadoutTabProps> = ({
  user: controlledUser,
  onNavigate,
  onPlayMobaWithLoadout,
}) => {
  const [user, setUser] = useState<PublicUser | null>(
    controlledUser ?? rustApiClient.getCachedUser(),
  );
  const [view, setView] = useState<ForgeView>('forge');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<ForgeToast | null>(null);

  const [heroes, setHeroes] = useState<CoreMobaHeroDef[]>(FALLBACK_HEROES);
  const [kitsByHero, setKitsByHero] = useState<Record<string, HeroKitView>>({});
  const [blueprints, setBlueprints] = useState<SkillBlueprintView[]>(FALLBACK_BLUEPRINTS);
  const [elements, setElements] = useState<CoreElement[]>([]);
  const [cards, setCards] = useState<CoreTcgCard[]>([]);
  const [vaultEntries, setVaultEntries] = useState<ElementVaultEntry[]>([]);

  const [selectedHeroId, setSelectedHeroId] = useState<string>('hero_na_brawler');
  const [activeSlot, setActiveSlot] = useState<MobaSkillKey>('Q');
  const [loadoutSets, setLoadoutSets] = useState<Record<string, StoredHeroLoadoutSet>>(
    () => readStoredLoadoutSets(),
  );
  const [vaultFilter, setVaultFilter] = useState<'all' | 'unlocked'>('all');

  const pushToast = useCallback((kind: ForgeToast['kind'], text: string) => {
    const id = Date.now();
    setToast({ id, kind, text });
    setTimeout(() => {
      setToast((curr) => (curr?.id === id ? null : curr));
    }, 3400);
  }, []);

  useEffect(() => {
    if (controlledUser !== undefined) setUser(controlledUser);
  }, [controlledUser]);

  useEffect(() => {
    return rustApiClient.subscribeUser((next) => setUser(next));
  }, []);

  // Load catalog + WASM synergy kits/blueprints + Element Vault
  useEffect(() => {
    let alive = true;
    const ext = wasmBridge as unknown as SynergyWasmBridgeExt;

    const loadAll = async () => {
      setLoading(true);
      try {
        const [catalog, vaultRes] = await Promise.all([
          wasmBridge.getCoreCatalog().catch(() => null),
          rustApiClient.getElementVault().catch(() => null),
        ]);

        if (!alive) return;

        const heroList =
          catalog && catalog.mobaHeroes.length > 0
            ? catalog.mobaHeroes
            : FALLBACK_HEROES;
        setHeroes(heroList);
        if (catalog?.elements.length) setElements(catalog.elements);
        if (catalog?.cards.length) setCards(catalog.cards);
        if (vaultRes?.entries) setVaultEntries(vaultRes.entries);

        // Fetch WASM unique kits & skill blueprints if exposed by @rust-wasm
        const [kitsRes, bpsRes] = await Promise.all([
          ext.synergyHeroKits ? ext.synergyHeroKits().catch(() => null) : Promise.resolve(null),
          ext.synergySkillBlueprints
            ? ext.synergySkillBlueprints().catch(() => null)
            : Promise.resolve(null),
        ]);

        if (!alive) return;

        const kitMap: Record<string, HeroKitView> = {};
        if (kitsRes && kitsRes.length > 0) {
          for (const k of kitsRes) kitMap[k.hero_id] = k;
        } else {
          for (const h of heroList) kitMap[h.id] = buildFallbackKit(h);
        }
        setKitsByHero(kitMap);

        if (bpsRes && bpsRes.length > 0) {
          setBlueprints(bpsRes);
        } else if (catalog && catalog.cards.length > 0) {
          // Synthesize blueprints cleanly from real catalog non-element cards if WASM export is still building
          const nonElem = catalog.cards.filter((c) => c.kind !== 'ElementUnit');
          if (nonElem.length > 0) {
            const derived: SkillBlueprintView[] = nonElem.slice(0, 48).map((c) => ({
              card_id: c.id,
              name_vi: c.name_vi,
              formula: c.symbol_or_formula,
              delivery:
                c.kind === 'TrapCounter'
                  ? 'DeployableTrap'
                  : c.kind === 'FieldEnvironment'
                    ? 'GroundAoeZone'
                    : c.kind === 'FusionBoss'
                      ? 'ChanneledBeam'
                      : 'LineSkillshot',
              primitives:
                c.kind === 'TrapCounter'
                  ? ['HiddenTrap', 'CrystalPetrify']
                  : c.kind === 'FusionBoss'
                    ? ['ReactionChainDetonate', 'ExothermicShockwave']
                    : ['AlkaliHydroBlast', 'AcidArmorShred'],
              reaction_group: 'UniversalLab',
              compatible_elements: ['ALL'],
              chemical_tag: c.chemical_tag,
              raw_base_damage: Math.max(55, c.atk > 0 ? c.atk : 85),
              raw_cooldown: 6 + (c.electron_cost % 5),
              raw_mana_cost: 35 + c.electron_cost * 4,
              raw_range: 540 + (c.electron_cost % 4) * 40,
              raw_cc_secs: c.kind === 'TrapCounter' ? 1.1 : 0.6,
            }));
            setBlueprints([...FALLBACK_BLUEPRINTS, ...derived.filter((d) => !FALLBACK_BLUEPRINTS.some((f) => f.card_id === d.card_id))]);
          }
        }
      } finally {
        if (alive) setLoading(false);
      }
    };

    void loadAll();
    return () => {
      alive = false;
    };
  }, []);

  // Derive owned card IDs (falls back to starter cards in guest/offline mode so Forge is immediately playable)
  const ownedCardIds = useMemo(() => {
    const serverOwned = user ? Object.keys(user.owned_cards).filter((k) => (user.owned_cards[k] ?? 0) > 0) : [];
    if (serverOwned.length > 0) return serverOwned;
    const starterDefaults = [
      ...FALLBACK_BLUEPRINTS.map((b) => b.card_id),
      'elem_001_h',
      'elem_006_c',
      'elem_007_n',
      'elem_008_o',
      'elem_011_na',
      'elem_013_al',
      'elem_016_s',
      'elem_017_cl',
      'elem_020_ca',
      'elem_026_fe',
      'elem_029_cu',
      'elem_056_ba',
    ];
    return starterDefaults;
  }, [user]);

  const ownedCardSet = useMemo(() => new Set(ownedCardIds), [ownedCardIds]);

  // Unified Element Vault: Element Cards -> Auto-Unlocked MOBA Heroes
  const unlockedSymbolSet = useMemo(() => {
    const set = new Set<string>();
    for (const v of vaultEntries) {
      if (v.unlocked) set.add(v.symbol.toUpperCase());
    }
    if (user && elements.length > 0) {
      for (const z of user.unlocked_elements) {
        const el = elements.find((e) => e.atomic_number === z);
        if (el) set.add(el.symbol.toUpperCase());
      }
    }
    for (const cid of ownedCardIds) {
      const m = cid.match(/^elem_\d+_([a-z]+)$/i) ?? cid.match(/^el_([a-z]+)$/i);
      if (m?.[1]) set.add(m[1].toUpperCase());
    }
    if (set.size === 0) {
      ['H', 'C', 'N', 'O', 'NA', 'AL', 'S', 'CL', 'CA', 'FE', 'CU', 'BA'].forEach((s) =>
        set.add(s),
      );
    }
    return set;
  }, [vaultEntries, user, elements, ownedCardIds]);

  const selectedHero = useMemo(
    () => heroes.find((h) => h.id === selectedHeroId) ?? heroes[0],
    [heroes, selectedHeroId],
  );

  const selectedKit = useMemo(
    () =>
      kitsByHero[selectedHero.id] ?? buildFallbackKit(selectedHero),
    [kitsByHero, selectedHero],
  );

  const currentHeroSet: StoredHeroLoadoutSet = useMemo(() => {
    return loadoutSets[selectedHero.id] ?? defaultHeroLoadoutSet(selectedHero);
  }, [loadoutSets, selectedHero]);

  const activeLoadout =
    currentHeroSet.loadouts[currentHeroSet.active_index] ??
    currentHeroSet.loadouts[0];

  // Compatible cards for selected Hero
  const compatibleCards = useMemo(() => {
    const sym = selectedHero.symbol.toUpperCase();
    return blueprints.filter((bp) => {
      const compat =
        bp.compatible_elements.some((e) => e.toUpperCase() === 'ALL') ||
        bp.compatible_elements.some((e) => e.toUpperCase() === sym);
      return compat;
    });
  }, [blueprints, selectedHero]);

  const sortedCompatibleCards = useMemo(() => {
    return [...compatibleCards].sort((a, b) => {
      const aOwned = ownedCardSet.has(a.card_id) ? 1 : 0;
      const bOwned = ownedCardSet.has(b.card_id) ? 1 : 0;
      return bOwned - aOwned || b.raw_base_damage - a.raw_base_damage;
    });
  }, [compatibleCards, ownedCardSet]);

  const updateHeroSet = useCallback(
    (heroId: string, updater: (prev: StoredHeroLoadoutSet) => StoredHeroLoadoutSet) => {
      setLoadoutSets((prev) => {
        const base =
          prev[heroId] ??
          defaultHeroLoadoutSet(
            heroes.find((h) => h.id === heroId) ?? selectedHero,
          );
        const nextSet = updater(base);
        const nextAll = { ...prev, [heroId]: nextSet };
        writeStoredLoadoutSets(nextAll);
        return nextAll;
      });
    },
    [heroes, selectedHero],
  );

  const handleBindCardToSlot = async (bp: SkillBlueprintView) => {
    const isOwned = ownedCardSet.has(bp.card_id);
    if (!isOwned) {
      pushToast('error', `Chưa sở hữu thẻ ${bp.name_vi} — mở gói hoặc chế tác trước!`);
      return;
    }

    // Prevent duplicate card across Q/W/E/R of same loadout
    for (const sk of SLOT_KEYS) {
      if (sk !== activeSlot && activeLoadout.slots[sk]?.card_id === bp.card_id) {
        pushToast('error', `Thẻ ${bp.formula} đã gắn ở ô ${sk}.`);
        return;
      }
    }

    soundManagerV4.playSfx('card_place');
    const ext = wasmBridge as unknown as SynergyWasmBridgeExt;
    let compiled: CompiledMobaSkillView;

    try {
      if (ext.synergyCompileSkill) {
        compiled = await ext.synergyCompileSkill(
          selectedHero.symbol,
          activeSlot,
          bp.card_id,
          ownedCardIds,
        );
      } else {
        compiled = localCompileSkill(activeSlot, bp);
      }
    } catch {
      compiled = localCompileSkill(activeSlot, bp);
    }

    updateHeroSet(selectedHero.id, (prev) => {
      const nextLoadouts = prev.loadouts.map((lo, idx) =>
        idx === prev.active_index
          ? {
              ...lo,
              slots: { ...lo.slots, [activeSlot]: compiled },
              updated_at: new Date().toISOString(),
            }
          : lo,
      );
      return { ...prev, loadouts: nextLoadouts };
    });

    pushToast(
      'success',
      `Đã rèn ${compiled.name_vi} vào ô ${activeSlot} (${compiled.computed_power_budget}/${compiled.max_slot_budget})`,
    );
  };

  const handleClearSlot = (slot: MobaSkillKey) => {
    soundManagerV4.playSfx('ui_click');
    updateHeroSet(selectedHero.id, (prev) => {
      const nextLoadouts = prev.loadouts.map((lo, idx) => {
        if (idx !== prev.active_index) return lo;
        const copy = { ...lo.slots };
        delete copy[slot];
        return { ...lo, slots: copy, updated_at: new Date().toISOString() };
      });
      return { ...prev, loadouts: nextLoadouts };
    });
  };

  const handleSaveLoadout = async () => {
    setSaving(true);
    soundManagerV4.playSfx('ui_click');
    try {
      const slotsList: CrossModeSkillSlot[] = SLOT_KEYS.flatMap((sk) => {
        const s = activeLoadout.slots[sk];
        if (!s) return [];
        return [
          {
            slot: sk,
            card_id: s.card_id,
            skill_name_vi: s.name_vi,
            formula_tag: s.formula,
            cooldown_secs: s.cooldown_secs,
          },
        ];
      });

      const payload: HeroSkillLoadout = {
        hero_symbol: selectedHero.symbol,
        hero_id: selectedHero.id,
        slots: slotsList,
        updated_at: new Date().toISOString(),
      };

      await rustApiClient.saveSkillLoadout(payload);
      soundManagerV4.playSfx('rank_up');
      pushToast('success', `Đã lưu ${activeLoadout.name} cho ${selectedHero.symbol}!`);
    } catch {
      pushToast('info', 'Đã lưu cục bộ (Offline).');
    } finally {
      setSaving(false);
    }
  };

  const handleLaunchMoba = async () => {
    await handleSaveLoadout();
    if (onPlayMobaWithLoadout) {
      onPlayMobaWithLoadout(selectedHero.id, activeLoadout.id);
    } else {
      onNavigate?.('PRO_MOBA');
    }
  };

  // Compute Mastery Lv.1–10 for selected hero
  const selectedMastery = useMemo(() => {
    const entry = vaultEntries.find(
      (v) => v.symbol.toUpperCase() === selectedHero.symbol.toUpperCase(),
    );
    const copies = entry?.card_copies ?? 2;
    const xp = entry?.mastery_xp ?? copies * 220 + (user?.wins ?? 0) * 80;
    let level = 1;
    for (const row of MASTERY_TABLE) {
      if (xp >= row.xp) level = row.level;
    }
    const curr = MASTERY_TABLE[level - 1];
    const next = MASTERY_TABLE[level] ?? null;
    const pct = next
      ? Math.min(
          100,
          Math.round(((xp - curr.xp) / Math.max(1, next.xp - curr.xp)) * 100),
        )
      : 100;
    return { level, xp, curr, next, pct, copies };
  }, [vaultEntries, selectedHero, user]);

  // Vault list combining 118 elements or fallback entries
  const vaultCards = useMemo(() => {
    const src =
      elements.length > 0
        ? elements.map((el) => {
            const unlocked = unlockedSymbolSet.has(el.symbol.toUpperCase());
            const entry = vaultEntries.find((v) => v.atomic_number === el.atomic_number);
            const copies = entry?.card_copies ?? (unlocked ? 1 : 0);
            const xp = entry?.mastery_xp ?? copies * 180;
            let lvl = 1;
            for (const row of MASTERY_TABLE) {
              if (xp >= row.xp) lvl = row.level;
            }
            const isCore = heroes.some(
              (h) => h.symbol.toUpperCase() === el.symbol.toUpperCase(),
            );
            return {
              z: el.atomic_number,
              symbol: el.symbol,
              name_vi: el.name_vi,
              family: el.family,
              unlocked,
              copies,
              masteryLevel: unlocked ? lvl : 0,
              isCore,
              heroId:
                heroes.find((h) => h.symbol.toUpperCase() === el.symbol.toUpperCase())
                  ?.id ?? `hero_elem_${el.symbol.toLowerCase()}`,
            };
          })
        : heroes.map((h, i) => ({
            z: i + 1,
            symbol: h.symbol,
            name_vi: h.name_vi.split('—')[0]?.trim() ?? h.symbol,
            family: h.role,
            unlocked: unlockedSymbolSet.has(h.symbol.toUpperCase()),
            copies: 2,
            masteryLevel: 3,
            isCore: true,
            heroId: h.id,
          }));

    return vaultFilter === 'unlocked' ? src.filter((x) => x.unlocked) : src;
  }, [elements, heroes, unlockedSymbolSet, vaultEntries, vaultFilter]);

  const activeCompiledSlot = activeLoadout.slots[activeSlot];
  const defaultAbilityForSlot =
    activeSlot === 'Q'
      ? selectedKit.q
      : activeSlot === 'W'
        ? selectedKit.w
        : activeSlot === 'E'
          ? selectedKit.e
          : selectedKit.r;

  const totalBudgetUsed = SLOT_KEYS.reduce(
    (sum, k) => sum + (activeLoadout.slots[k]?.computed_power_budget ?? 0),
    0,
  );
  const totalBudgetMax = SLOT_BUDGETS.Q + SLOT_BUDGETS.W + SLOT_BUDGETS.E + SLOT_BUDGETS.R;

  return (
    <section className="w-full max-w-7xl mx-auto px-3 sm:px-5 py-4 space-y-4 overflow-x-hidden">
      {/* Toast */}
      {toast && (
        <div
          role="status"
          className={`fixed bottom-4 right-4 left-4 sm:left-auto sm:max-w-sm z-50 flex items-center gap-2.5 rounded-2xl border px-4 py-3 text-xs font-bold shadow-2xl backdrop-blur-md animate-fadeIn ${
            toast.kind === 'error'
              ? 'border-rose-400/50 bg-rose-950/95 text-rose-100'
              : toast.kind === 'success'
                ? 'border-emerald-400/50 bg-emerald-950/95 text-emerald-100'
                : 'border-cyan-400/50 bg-slate-900/95 text-cyan-100'
          }`}
        >
          {toast.kind === 'error' ? (
            <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400" />
          ) : (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
          )}
          <span className="min-w-0 break-words">{toast.text}</span>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-cyan-500/30 bg-slate-900/90 p-3.5 sm:p-4">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-amber-400/45 bg-gradient-to-br from-amber-500/20 to-cyan-500/20 text-amber-300">
            <Hammer className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h1 className="text-lg sm:text-xl font-extrabold text-white leading-snug">
              Xưởng Kỹ Năng Liên Thông
            </h1>
            <p className="text-xs text-slate-400">
              Thẻ Nguyên Tố ↔ Tướng MOBA · Rèn Chiêu Q/W/E/R
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 rounded-xl bg-slate-950 p-1 border border-slate-800">
          <button
            type="button"
            onClick={() => {
              soundManagerV4.playSfx('ui_click');
              setView('forge');
            }}
            className={`flex min-h-[40px] items-center gap-2 rounded-lg px-3.5 text-xs sm:text-sm font-extrabold transition ${
              view === 'forge'
                ? 'bg-amber-400 text-slate-950'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Hammer className="h-4 w-4" />
            <span>Xưởng Chiêu</span>
          </button>
          <button
            type="button"
            onClick={() => {
              soundManagerV4.playSfx('ui_click');
              setView('vault');
            }}
            className={`flex min-h-[40px] items-center gap-2 rounded-lg px-3.5 text-xs sm:text-sm font-extrabold transition ${
              view === 'vault'
                ? 'bg-cyan-500 text-slate-950'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Layers className="h-4 w-4" />
            <span>Kho Liên Thông ({unlockedSymbolSet.size})</span>
          </button>
        </div>
      </div>

      {loading ? (
        <div className="flex items-center justify-center gap-2 py-16 text-xs font-mono text-cyan-300">
          <RefreshCw className="h-4 w-4 animate-spin" />
          <span>Đang đồng bộ Kho Nguyên Tố & Xưởng Rèn...</span>
        </div>
      ) : view === 'vault' ? (
        /* ================================================================
           UNIFIED ELEMENT VAULT VIEW (ELEMENT CARDS <-> MOBA HEROES + MASTERY)
        ================================================================ */
        <div className="space-y-4">
          {/* Shared Mastery Lv.1–10 Preview Bar */}
          <div className="rounded-2xl border border-amber-400/35 bg-gradient-to-r from-amber-500/10 via-slate-900 to-cyan-950/30 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Award className="h-5 w-5 text-amber-300" />
                <h2 className="text-sm font-extrabold text-white">
                  Thông Thạo Chung Lv.1–10 (Đấu Bài + MOBA)
                </h2>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setVaultFilter('all')}
                  className={`min-h-[36px] rounded-lg px-3 text-xs font-bold border ${
                    vaultFilter === 'all'
                      ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                      : 'border-slate-800 bg-slate-950 text-slate-400'
                  }`}
                >
                  Tất Cả ({elements.length || heroes.length})
                </button>
                <button
                  type="button"
                  onClick={() => setVaultFilter('unlocked')}
                  className={`min-h-[36px] rounded-lg px-3 text-xs font-bold border ${
                    vaultFilter === 'unlocked'
                      ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                      : 'border-slate-800 bg-slate-950 text-slate-400'
                  }`}
                >
                  Đã Mở Khóa ({unlockedSymbolSet.size})
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-[11px] font-mono">
              {[MASTERY_TABLE[2], MASTERY_TABLE[3], MASTERY_TABLE[4], MASTERY_TABLE[6], MASTERY_TABLE[9]].map(
                (m) => (
                  <div
                    key={m.level}
                    className="rounded-xl border border-slate-800 bg-slate-950/80 p-2.5"
                  >
                    <div className="font-black text-amber-300">Lv.{m.level}</div>
                    <div className="text-cyan-200 truncate">Foil: {m.foil}</div>
                    <div className="text-slate-400 truncate">
                      {m.recall ? `Biến Về: ${m.recall}` : `Huy Hiệu: ${m.emblem}`}
                    </div>
                  </div>
                ),
              )}
            </div>
          </div>

          {/* Element Cards <-> Auto-Unlocked Heroes Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2.5">
            {vaultCards.map((entry) => (
              <button
                key={`${entry.z}-${entry.symbol}`}
                type="button"
                onClick={() => {
                  soundManagerV4.playSfx('ui_click');
                  if (entry.isCore) {
                    setSelectedHeroId(entry.heroId);
                    setView('forge');
                  } else {
                    pushToast(
                      'info',
                      `${entry.symbol} (${entry.name_vi}): ${entry.unlocked ? 'Đã liên thông Tướng MOBA!' : 'Mở thẻ để tự mở khóa Tướng.'}`,
                    );
                  }
                }}
                className={`rounded-2xl border p-3 text-left transition ${
                  entry.unlocked
                    ? entry.isCore
                      ? 'border-cyan-400/50 bg-gradient-to-b from-cyan-950/45 to-slate-900 hover:border-amber-400/70'
                      : 'border-emerald-500/35 bg-slate-900/90 hover:border-cyan-400/50'
                    : 'border-slate-800/80 bg-slate-950/70 opacity-60'
                }`}
              >
                <div className="flex items-center justify-between font-mono text-[10px]">
                  <span className="text-slate-400">Z={entry.z}</span>
                  {entry.unlocked ? (
                    <span className="inline-flex items-center gap-0.5 text-emerald-300 font-bold">
                      <Unlock className="h-3 w-3" /> MOBA
                    </span>
                  ) : (
                    <Lock className="h-3 w-3 text-slate-600" />
                  )}
                </div>

                <div className="mt-2 flex items-baseline justify-between">
                  <span className="font-mono text-2xl font-black text-white">
                    {entry.symbol}
                  </span>
                  {entry.unlocked && (
                    <span className="rounded bg-amber-400/20 px-1.5 py-0.5 font-mono text-[10px] font-black text-amber-300">
                      Lv.{entry.masteryLevel}
                    </span>
                  )}
                </div>

                <div className="mt-1 truncate text-xs font-bold text-slate-200">
                  {entry.name_vi}
                </div>
                <div className="mt-1 flex items-center justify-between text-[10px] font-mono text-slate-400">
                  <span>{entry.isCore ? 'Xưởng Chiêu' : 'Nguyên Tố'}</span>
                  <span>x{entry.copies}</span>
                </div>
              </button>
            ))}
          </div>
        </div>
      ) : (
        /* ================================================================
           CARD-TO-MOBA SKILL FORGE VIEW
        ================================================================ */
        <div className="space-y-4">
          {/* 12 Champion Strip */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {heroes.map((h) => {
              const unlocked = unlockedSymbolSet.has(h.symbol.toUpperCase());
              const active = h.id === selectedHero.id;
              return (
                <button
                  key={h.id}
                  type="button"
                  onClick={() => {
                    soundManagerV4.playSfx('ui_click');
                    setSelectedHeroId(h.id);
                  }}
                  className={`flex min-h-[54px] shrink-0 items-center gap-2.5 rounded-2xl border px-3 py-2 transition ${
                    active
                      ? 'border-amber-400 bg-amber-400/15 shadow-[0_0_20px_rgba(251,191,36,0.2)]'
                      : 'border-slate-800 bg-slate-900/80 hover:border-slate-700'
                  }`}
                >
                  <span
                    className={`flex h-9 w-9 items-center justify-center rounded-xl font-mono text-sm font-black ${
                      active
                        ? 'bg-amber-400 text-slate-950'
                        : unlocked
                          ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/35'
                          : 'bg-slate-800 text-slate-500'
                    }`}
                  >
                    {h.symbol}
                  </span>
                  <div className="text-left">
                    <div className="text-xs font-extrabold text-white whitespace-nowrap">
                      {h.name_vi.split('—')[0]?.trim() ?? h.symbol}
                    </div>
                    <div className="flex items-center gap-1 text-[10px] font-mono text-slate-400">
                      <span>{h.role}</span>
                      {unlocked && (
                        <CheckCircle2 className="h-3 w-3 text-emerald-400" />
                      )}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* LEFT: Hero Identity, Mastery, Passive & 3 Loadouts + Q/W/E/R Slots */}
            <div className="lg:col-span-7 space-y-4">
              {/* Hero Card + Shared Mastery Bar */}
              <div className="rounded-2xl border border-slate-800 bg-slate-900/90 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="flex h-13 w-13 shrink-0 items-center justify-center rounded-2xl border-2 border-cyan-400/60 bg-gradient-to-br from-cyan-500/25 to-indigo-950 font-mono text-2xl font-black text-white px-3 py-2">
                      {selectedHero.symbol}
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-base font-extrabold text-white truncate">
                          {selectedHero.name_vi}
                        </h2>
                        <span className="rounded-full border border-emerald-400/40 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-black text-emerald-300">
                          Liên Thông Thẻ ↔ MOBA
                        </span>
                      </div>
                      <div className="mt-1 flex flex-wrap gap-2 font-mono text-[11px] text-slate-300 tabular-nums">
                        <span>HP {selectedHero.max_hp}</span>
                        <span>AD {selectedHero.attack_damage}</span>
                        <span>AP {selectedHero.ability_power}</span>
                        <span>Giáp {selectedHero.armor}</span>
                      </div>
                    </div>
                  </div>

                  {/* Mastery Badge */}
                  <div className="rounded-xl border border-amber-400/35 bg-amber-500/10 px-3 py-2 text-right font-mono">
                    <div className="text-xs font-black text-amber-300">
                      Thông Thạo Lv.{selectedMastery.level}/10
                    </div>
                    <div className="text-[10px] text-slate-300">
                      Foil: {selectedMastery.curr.foil}
                    </div>
                  </div>
                </div>

                {/* Mastery Progress */}
                <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-cyan-400 to-amber-400"
                    style={{ width: `${selectedMastery.pct}%` }}
                  />
                </div>

                {/* Passive Box */}
                <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950/80 px-3 py-2 text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="rounded-md bg-violet-500/25 border border-violet-400/40 px-2 py-0.5 font-mono text-[10px] font-black text-violet-200">
                      NỘI TẠI
                    </span>
                    <span className="truncate font-bold text-white">
                      {selectedKit.passive.name_vi}
                    </span>
                  </div>
                  <span className="shrink-0 font-mono text-[10px] text-cyan-300">
                    {selectedKit.passive.primitives.slice(0, 2).join(' · ')}
                  </span>
                </div>
              </div>

              {/* 3 Saved Loadout Tabs + Overall Balance Guard */}
              <div className="rounded-2xl border border-slate-800 bg-slate-900/90 p-4 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    {currentHeroSet.loadouts.map((lo, idx) => (
                      <button
                        key={lo.id}
                        type="button"
                        onClick={() => {
                          soundManagerV4.playSfx('ui_click');
                          updateHeroSet(selectedHero.id, (prev) => ({
                            ...prev,
                            active_index: idx,
                          }));
                        }}
                        className={`min-h-[38px] rounded-xl border px-3 text-xs font-extrabold transition ${
                          idx === currentHeroSet.active_index
                            ? 'border-cyan-400 bg-cyan-500 text-slate-950'
                            : 'border-slate-700 bg-slate-950 text-slate-300 hover:text-white'
                        }`}
                      >
                        Bộ {idx + 1}
                      </button>
                    ))}
                  </div>

                  <div className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-400/35 bg-emerald-500/10 px-3 py-1.5 font-mono text-xs font-bold text-emerald-200 tabular-nums">
                    <Shield className="h-3.5 w-3.5 text-emerald-400" />
                    <span>
                      Ngân Sách {totalBudgetUsed}/{totalBudgetMax}
                    </span>
                  </div>
                </div>

                {/* 4 Forged Skill Slots Q / W / E / R */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {SLOT_KEYS.map((sk) => {
                    const forged = activeLoadout.slots[sk];
                    const defAb =
                      sk === 'Q'
                        ? selectedKit.q
                        : sk === 'W'
                          ? selectedKit.w
                          : sk === 'E'
                            ? selectedKit.e
                            : selectedKit.r;
                    const budget = SLOT_BUDGETS[sk];
                    const used = forged?.computed_power_budget ?? 0;
                    const budgetPct = Math.min(100, Math.round((used / budget) * 100));
                    const isSelected = activeSlot === sk;

                    return (
                      <div
                        key={sk}
                        onClick={() => {
                          soundManagerV4.playSfx('ui_click');
                          setActiveSlot(sk);
                        }}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') setActiveSlot(sk);
                        }}
                        className={`rounded-2xl border p-3.5 cursor-pointer transition space-y-2.5 ${
                          isSelected
                            ? 'border-amber-400 bg-amber-500/10 shadow-[0_0_20px_rgba(251,191,36,0.18)]'
                            : forged
                              ? 'border-cyan-400/45 bg-slate-950/90'
                              : 'border-slate-800 bg-slate-950/65 hover:border-slate-700'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl font-mono text-sm font-black ${
                                sk === 'R'
                                  ? 'bg-gradient-to-br from-rose-500 to-amber-400 text-slate-950'
                                  : isSelected
                                    ? 'bg-amber-400 text-slate-950'
                                    : 'bg-slate-800 text-cyan-300'
                              }`}
                            >
                              {sk}
                            </span>
                            <div className="min-w-0">
                              <div className="truncate text-xs font-extrabold text-white">
                                {forged ? forged.name_vi : defAb.name_vi}
                              </div>
                              <div className="truncate font-mono text-[10px] text-slate-400">
                                {forged ? forged.formula : 'Chiêu Mặc Định'}
                              </div>
                            </div>
                          </div>

                          {forged && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleClearSlot(sk);
                              }}
                              aria-label={`Gỡ thẻ khỏi ô ${sk}`}
                              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-rose-500/35 bg-rose-500/15 text-rose-300 hover:bg-rose-500/25"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>

                        {/* Stats Chips */}
                        <div className="flex flex-wrap gap-1.5 font-mono text-[10px] font-bold tabular-nums">
                          <span className="rounded bg-rose-500/15 px-1.5 py-0.5 text-rose-300">
                            DMG {forged ? forged.damage : defAb.base_damage}
                          </span>
                          <span className="rounded bg-cyan-500/15 px-1.5 py-0.5 text-cyan-300">
                            CD {forged ? forged.cooldown_secs : defAb.cooldown_secs}s
                          </span>
                          <span className="rounded bg-sky-500/15 px-1.5 py-0.5 text-sky-300">
                            MP {forged ? forged.mana_cost : defAb.mana_cost}
                          </span>
                          {forged && forged.cc_duration_secs > 0 && (
                            <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-amber-300">
                              CC {forged.cc_duration_secs}s
                            </span>
                          )}
                        </div>

                        {/* Rust Balance Guard Power Budget Bar */}
                        <div className="space-y-1">
                          <div className="flex items-center justify-between font-mono text-[10px] tabular-nums">
                            <span className="text-slate-400">
                              {DELIVERY_LABELS[forged?.delivery ?? defAb.delivery] ??
                                (forged?.delivery ?? defAb.delivery)}
                            </span>
                            <span
                              className={
                                forged ? 'text-emerald-300 font-bold' : 'text-slate-500'
                              }
                            >
                              {forged ? `${used}/${budget} BP` : `Giới hạn ${budget}`}
                            </span>
                          </div>
                          <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-all duration-200 ${
                                forged
                                  ? 'bg-gradient-to-r from-emerald-400 to-amber-400'
                                  : 'bg-slate-700'
                              }`}
                              style={{ width: `${forged ? budgetPct : 25}%` }}
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Save & Launch MOBA Actions */}
                <div className="flex flex-wrap gap-2.5 pt-2 border-t border-slate-800">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void handleSaveLoadout()}
                    className="flex flex-1 min-w-[140px] min-h-[46px] items-center justify-center gap-2 rounded-xl border border-cyan-400/45 bg-cyan-500/15 px-4 text-xs font-extrabold text-cyan-200 hover:bg-cyan-500/25 disabled:opacity-50 transition"
                  >
                    {saving ? (
                      <RefreshCw className="h-4 w-4 animate-spin" />
                    ) : (
                      <Save className="h-4 w-4" />
                    )}
                    <span>Lưu Bộ Kỹ Năng</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleLaunchMoba()}
                    className="flex flex-1 min-w-[170px] min-h-[46px] items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-400 via-orange-400 to-rose-400 px-5 text-xs sm:text-sm font-black text-slate-950 shadow-lg shadow-amber-500/25 hover:brightness-110 transition"
                  >
                    <Play className="h-4 w-4 fill-current" />
                    <span>Vào Đấu Trường Ngay</span>
                  </button>
                </div>
              </div>
            </div>

            {/* RIGHT: Compatible Owned Cards Picker for Active Slot */}
            <div className="lg:col-span-5 rounded-2xl border border-slate-800 bg-slate-900/90 p-4 space-y-3 flex flex-col">
              <div className="flex items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
                <div className="min-w-0">
                  <h3 className="text-sm font-extrabold text-white flex items-center gap-2">
                    <Sparkles className="h-4 w-4 text-amber-400 shrink-0" />
                    <span>Chọn Thẻ Gắn Ô {activeSlot}</span>
                  </h3>
                  <p className="text-[11px] font-mono text-slate-400">
                    Ngân Sách Tối Đa: {SLOT_BUDGETS[activeSlot]} BP · Tương thích{' '}
                    {selectedHero.symbol}
                  </p>
                </div>
                <span className="rounded-lg bg-slate-950 border border-slate-800 px-2.5 py-1 font-mono text-xs font-bold text-cyan-300">
                  {sortedCompatibleCards.length} thẻ
                </span>
              </div>

              {/* Active Slot Preview Strip */}
              <div className="rounded-xl border border-amber-400/30 bg-amber-500/10 p-2.5 text-xs flex items-center justify-between gap-2">
                <span className="truncate font-bold text-amber-100">
                  Ô {activeSlot}:{' '}
                  {activeCompiledSlot?.name_vi ?? defaultAbilityForSlot.name_vi}
                </span>
                <span className="shrink-0 font-mono text-[11px] text-amber-300 font-black">
                  {activeCompiledSlot
                    ? `${activeCompiledSlot.computed_power_budget}/${activeCompiledSlot.max_slot_budget}`
                    : 'Mặc Định'}
                </span>
              </div>

              {/* Card List */}
              <div className="space-y-2 max-h-[480px] overflow-y-auto pr-1">
                {sortedCompatibleCards.map((bp) => {
                  const owned = ownedCardSet.has(bp.card_id);
                  const equippedHere = activeCompiledSlot?.card_id === bp.card_id;
                  const equippedOther = SLOT_KEYS.find(
                    (k) => k !== activeSlot && activeLoadout.slots[k]?.card_id === bp.card_id,
                  );

                  return (
                    <button
                      key={bp.card_id}
                      type="button"
                      onClick={() => void handleBindCardToSlot(bp)}
                      className={`w-full rounded-xl border p-3 text-left transition ${
                        equippedHere
                          ? 'border-emerald-400/65 bg-emerald-500/15'
                          : owned
                            ? 'border-slate-800 bg-slate-950/80 hover:border-cyan-400/55'
                            : 'border-slate-800/60 bg-slate-950/40 opacity-55'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="truncate text-xs font-extrabold text-white">
                              {bp.name_vi}
                            </span>
                            {equippedHere && (
                              <span className="rounded bg-emerald-400 px-1.5 py-0.5 font-mono text-[9px] font-black text-slate-950">
                                ĐANG GẮN
                              </span>
                            )}
                            {equippedOther && (
                              <span className="rounded bg-slate-700 px-1.5 py-0.5 font-mono text-[9px] font-bold text-slate-200">
                                Ô {equippedOther}
                              </span>
                            )}
                          </div>
                          <div className="mt-0.5 truncate font-mono text-[11px] text-cyan-300">
                            {bp.formula}
                          </div>
                        </div>

                        {!owned ? (
                          <Lock className="h-4 w-4 shrink-0 text-slate-500" />
                        ) : (
                          <span className="shrink-0 rounded-lg bg-amber-400/15 border border-amber-400/35 px-2 py-0.5 font-mono text-[10px] font-bold text-amber-200">
                            {DELIVERY_LABELS[bp.delivery] ?? bp.delivery}
                          </span>
                        )}
                      </div>

                      <div className="mt-2 flex flex-wrap gap-1.5 font-mono text-[10px] text-slate-400">
                        <span>DMG ~{Math.round(bp.raw_base_damage)}</span>
                        <span>· CD {bp.raw_cooldown}s</span>
                        <span>· {bp.primitives.slice(0, 2).join(' + ')}</span>
                      </div>
                    </button>
                  );
                })}
              </div>

              {cards.length === 0 && (
                <div className="flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-950/70 p-2.5 text-[11px] text-slate-400">
                  <Cpu className="h-4 w-4 text-cyan-400 shrink-0" />
                  <span>Đang dùng bộ bản thiết kế hóa học mặc định.</span>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
};

export default SkillForgeLoadoutTab;
