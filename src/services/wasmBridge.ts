// Typed TypeScript Strict client wrapping the ELEMENTA v4.0 Rust WASM Web Worker
// (`src/workers/elementaWasm.worker.ts`), with clean, zero-throw graceful fallback
// when running in headless Node test environments without Web Workers or WASM fetch.

import type {
  WasmWorkerMethod,
  WasmWorkerRequest,
  WasmWorkerResponse,
} from '../workers/elementaWasm.worker';

// ============================================================================
// PUBLIC DOMAIN TYPES (MATCHING `elementa-core` & `elementa-wasm` JSON SCHEMAS)
// ============================================================================

export interface WasmErrorInfo {
  code: string;
  message: string;
}

export interface WasmEnvelope<T> {
  ok: boolean;
  data?: T;
  error?: WasmErrorInfo;
}

export interface CoreCatalogSummary {
  version: string;
  elements_count: number;
  reactions_count: number;
  cards_count: number;
  element_cards_count: number;
  spell_cards_count: number;
  field_trap_cards_count: number;
  fusion_cards_count: number;
  preset_decks_count: number;
  moba_heroes_count: number;
  moba_items_count: number;
  shop_items_count: number;
  flash_lab_questions_count: number;
}

export type ElementFamily =
  | 'AlkaliMetal'
  | 'AlkalineEarth'
  | 'TransitionMetal'
  | 'PostTransition'
  | 'Metalloid'
  | 'Nonmetal'
  | 'Halogen'
  | 'NobleGas'
  | 'Lanthanide'
  | 'Actinide';

export type StandardState = 'Solid' | 'Liquid' | 'Gas';

export interface CoreElement {
  atomic_number: number;
  symbol: string;
  name_vi: string;
  name_en: string;
  atomic_mass: number;
  electronegativity: number | null;
  oxidation_states: number[];
  group: number | null;
  period: number;
  family: ElementFamily;
  outer_electron_config: string;
  standard_state: StandardState;
  radioactive: boolean;
  reaction_tags: string[];
}

export type CardRarity = 'Common' | 'Rare' | 'Epic' | 'Legendary' | 'MythicIsotope';
export type CardKind =
  | 'ElementUnit'
  | 'SpellCompound'
  | 'FieldEnvironment'
  | 'TrapCounter'
  | 'FusionBoss';

export interface CoreTcgCard {
  id: string;
  name_vi: string;
  name_en: string;
  symbol_or_formula: string;
  kind: CardKind;
  rarity: CardRarity;
  electron_cost: number;
  atk: number;
  hp: number;
  atomic_number: number | null;
  family: ElementFamily | null;
  fusion_materials: string[];
  chemical_tag: string;
  effect: Record<string, unknown>;
  passive_vi: string;
  educational_note_vi: string;
}

export interface ReactionEffect {
  aoe_damage: number;
  knockback: number;
  spawn_h2_tokens: number;
  cleanse_and_heal: number;
  stun_petrify_turns: number;
  armor_pierce_burn: number;
  true_damage: number;
  half_life_self_cost: number;
  cc_immune_shield: number;
  catalyst_boost_pct: number;
  applied_status: string;
  vfx_tag: string;
}

export interface CoreChemicalReaction {
  id: string;
  name_vi: string;
  name_en: string;
  category: string;
  reactants: string[];
  products: string[];
  balanced_equation: string;
  exothermic: boolean;
  condition: string | null;
  effect: ReactionEffect;
  note_vi: string;
}

export interface CoreShopItem {
  id: string;
  name_vi: string;
  name_en: string;
  category: string;
  rarity: CardRarity;
  currency: 'Atoms' | 'QuantumCrystals' | 'AtomDust';
  price: number;
  description_vi: string;
  css_or_vfx_key: string;
}

export interface CorePresetDeck {
  id: string;
  name_vi: string;
  name_en: string;
  archetype: string;
  description_vi: string;
  card_ids: string[];
}

export interface CoreFlashLabQuestion {
  id: string;
  prompt_vi: string;
  choices: [string, string, string, string];
  correct_index: number;
  explanation_vi: string;
  difficulty: number;
}

export interface CoreMobaHeroDef {
  id: string;
  symbol: string;
  name_vi: string;
  name_en: string;
  role: HeroRole;
  max_hp: number;
  max_mana: number;
  attack_damage: number;
  ability_power: number;
  armor: number;
  magic_resist: number;
  move_speed: number;
  attack_range: number;
  skills: Array<{
    slot: string;
    name_vi: string;
    cooldown_secs: number;
    mana_cost: number;
    base_damage: number;
    range: number;
    radius: number;
    damage_kind: DamageKind;
    chemical_tag: string;
  }>;
}

export interface CoreMobaItemDef {
  id: string;
  name_vi: string;
  formula: string;
  cost: number;
  bonus_hp: number;
  bonus_mana: number;
  bonus_ad: number;
  bonus_ap: number;
  bonus_armor: number;
  bonus_mr: number;
  bonus_move_speed: number;
  armor_pen_pct: number;
}

export interface CoreTowerFloorBoss {
  floor: number;
  boss_name_vi: string;
  boss_title_en: string;
  boss_hp: number;
  signature_card_id: string;
  field_card_id: string | null;
  deck_preset_id: string;
  atom_reward: number;
}

export interface CoreCatalogBundle {
  summary: CoreCatalogSummary;
  elements: CoreElement[];
  cards: CoreTcgCard[];
  reactions: CoreChemicalReaction[];
  shop: CoreShopItem[];
  presetDecks: CorePresetDeck[];
  flashLabQuizzes: CoreFlashLabQuestion[];
  mobaHeroes: CoreMobaHeroDef[];
  mobaItems: CoreMobaItemDef[];
  mobaBranchingItems?: BranchingItemDef[];
  towerFloors: CoreTowerFloorBoss[];
}

export type SearchDomain = 'Element' | 'Card' | 'Reaction';

export interface FuzzySearchHit {
  domain: SearchDomain;
  id: string;
  title_vi: string;
  subtitle: string;
  score: number;
}

export interface ReactionResolveResult {
  triggered: boolean;
  actor: string;
  target: string;
  reaction: CoreChemicalReaction | null;
}

export type TcgDifficulty = 'Easy' | 'Medium' | 'Hard' | 'Master' | 'Novice' | 'Chemist' | 'Professor';

export interface TcgNewMatchConfig {
  match_id?: number;
  mode?: 'Standard' | 'Ranked' | 'Custom' | 'Blitz' | 'LabTower' | string;
  floor?: number;
  seed?: number;
  player0_name?: string;
  player1_name?: string;
  player0_deck_id?: string;
  player1_deck_id?: string;
  player0_deck?: string[];
  player1_deck?: string[];
}

export interface TcgBoardUnit {
  instance_id: number;
  card_id: string;
  name_vi: string;
  symbol_or_formula: string;
  family: ElementFamily | null;
  chemical_tag: string;
  atk: number;
  hp: number;
  max_hp: number;
  shield: number;
  true_damage_on_hit: number;
  summoning_sick: boolean;
  has_attacked: boolean;
  stunned_turns: number;
  burn_damage: number;
  burn_turns: number;
  statuses: string[];
}

export interface TcgPlayerState {
  player_index: number;
  name: string;
  hp: number;
  max_hp: number;
  shield: number;
  electrons: number;
  max_electrons: number;
  overcharge: number;
  catalyst_boost_pct: number;
  valence_boost_used: boolean;
  deck: string[];
  hand: string[];
  graveyard: string[];
  board: Array<TcgBoardUnit | null>;
  trap: Record<string, unknown> | null;
}

export interface TcgReactionTriggerEvent {
  reaction_id: string;
  reaction_name_vi: string;
  balanced_equation: string;
  actor_tag: string;
  target_tag: string;
  bonus_damage: number;
  true_damage: number;
  heal_and_cleanse: number;
  shield_granted: number;
  stun_turns: number;
  h2_tokens_spawned: number;
  applied_status: string;
  vfx_tag: string;
}

export interface TcgMatchState {
  match_id: number;
  mode: string | { LabTower: { floor: number } };
  turn: number;
  active_player: number;
  players: [TcgPlayerState, TcgPlayerState];
  field: Record<string, unknown> | null;
  winner: number | null;
  next_instance_id: number;
  rng: Record<string, unknown>;
  recent_reactions: TcgReactionTriggerEvent[];
}

export type TcgAction =
  | { PlayUnit: { card_id: string; slot: number } }
  | { PlaySpell: { card_id: string; target_slot: number | null; target_friendly: boolean } }
  | { PlayFieldOrTrap: { card_id: string } }
  | { SynthesizeFusion: { boss_card_id: string; material_slots: number[]; target_slot: number } }
  | { AttackUnit: { attacker_slot: number; defender_slot: number } }
  | { AttackPlayer: { attacker_slot: number } }
  | { ValenceBoost: { sacrifice_card_id: string } }
  | 'TriggerOvercharge'
  | 'EndTurn'
  | 'Surrender';

export interface TcgActionEnvelope {
  player?: number;
  action: TcgAction;
}

export interface TcgActionOutcome {
  events: Array<Record<string, unknown>>;
  reactions_triggered: TcgReactionTriggerEvent[];
  winner: number | null;
}

export interface TcgApplyActionResult {
  state: TcgMatchState;
  outcome: TcgActionOutcome;
}

export interface TcgAiMoveResult {
  player: number;
  difficulty: TcgDifficulty;
  action: TcgAction;
  evaluation: number;
}

export interface TowerDraftOption {
  id: string;
  title_vi: string;
  is_relic: boolean;
  card_id: string | null;
  bonus_hp: number;
  bonus_starting_electrons: number;
  bonus_reaction_pct: number;
}

export interface TowerFloorPayload {
  floor: number;
  boss: CoreTowerFloorBoss;
  match_state: TcgMatchState;
  draft_preview: [TowerDraftOption, TowerDraftOption, TowerDraftOption] | null;
}

export type HeroRole = 'Tank' | 'Fighter' | 'Mage' | 'Marksman' | 'Assassin' | 'Support';
export type DamageKind = 'Physical' | 'ChemicalMagic' | 'True';
export type MobaTeam = 'Blue' | 'Red';

export interface Vec2 {
  x: number;
  y: number;
}

export interface MobaCcTimers {
  stun: number;
  petrify: number;
  slow: number;
  slow_pct: number;
  silence: number;
  knockback: number;
  corrosion: number;
  corrosion_armor_shred: number;
}

export type JungleBuffKind = 'CatalystBuff' | 'FusionHeatBuff' | 'PlasmaDragonBuff';

export interface MobaActiveBuff {
  kind: JungleBuffKind;
  remaining_secs: number;
}

export type SummonerSpell = 'Flash' | 'Heal' | 'Cleanse' | 'Smite' | 'Ignite';

export type TowerAggroState =
  | 'Safe'
  | { TargetingMinion: number }
  | { TargetingPlayer: string };

export interface BushZone {
  id: string;
  center: Vec2;
  radius: number;
}

export interface GoldPopupEvent {
  hero_id: string;
  amount: number;
  is_last_hit_bonus: boolean;
  pos: Vec2;
  label: string;
}

export interface TowerShotEvent {
  tower_id: string;
  target_id: string;
  target_is_hero: boolean;
  damage: number;
  escalation_stacks: number;
  aggro_state: TowerAggroState;
}

export interface SummonerCastResult {
  spell: SummonerSpell;
  hero_id: string;
  summary_vi: string;
  damage_dealt: number;
  heal_amount: number;
  new_pos: Vec2;
}

export interface ForgedSkillCastResult {
  hero_id: string;
  slot: SkillSlot;
  card_id: string;
  skill_name_vi: string;
  projectile_id: number | null;
  instant_damage_total: number;
  shield_granted: number;
  heal_granted: number;
  reactions: MobaReactionEvent[];
  tower_aggro_swapped: boolean;
}

export type ItemTier = 'Tier1Basic' | 'Tier2Component' | 'Tier3Legendary';

export interface BranchingItemDef {
  id: string;
  name_vi: string;
  formula: string;
  tier: ItemTier;
  total_cost: number;
  recipe_ids: string[];
  bonus_hp: number;
  bonus_mana: number;
  bonus_ad: number;
  bonus_ap: number;
  bonus_armor: number;
  bonus_mr: number;
  bonus_move_speed: number;
  armor_pen_pct: number;
}

export interface QuickBuyOption {
  item_id: string;
  name_vi: string;
  tier: ItemTier;
  effective_cost: number;
  affordable: boolean;
  upgrades_owned_components: number;
}

export interface MobaHeroEntity {
  id: string;
  hero_def_id: string;
  symbol: string;
  team: MobaTeam;
  pos: Vec2;
  radius: number;
  level: number;
  hp: number;
  max_hp: number;
  shield: number;
  mana: number;
  max_mana: number;
  ad: number;
  ap: number;
  armor: number;
  magic_resist: number;
  armor_pen_pct: number;
  move_speed: number;
  gold: number;
  kills: number;
  deaths: number;
  assists: number;
  alive: boolean;
  respawn_timer: number;
  stun_timer: number;
  elemental_status: string | null;
  items: string[];
  xp?: number;
  cc?: MobaCcTimers;
  buffs?: MobaActiveBuff[];
  in_bush?: boolean;
  stealthed?: boolean;
  stealth_break_timer?: number;
  summoner_cooldowns?: [number, number, number, number, number];
  skill_cooldowns?: [number, number, number, number];
  ignite_dps?: number;
  ignite_timer?: number;
  equipped_loadout?: CompiledSkillLoadout | null;
}

export interface MobaProjectileSpec {
  owner_id: string;
  target_pos: Vec2;
  speed: number;
  range: number;
  radius: number;
  damage: number;
  damage_kind: DamageKind;
  chemical_tag: string;
}

export interface MobaReactionEvent {
  reaction_id: string;
  balanced_equation: string;
  attacker_id: string;
  victim_id: string;
  bonus_damage: number;
  true_damage: number;
  stun_seconds: number;
  vfx_tag: string;
}

export interface MobaMatchState {
  mode: 'ThreeVsThree' | 'FiveVsFive';
  map_size: number;
  elapsed_secs: number;
  heroes: MobaHeroEntity[];
  projectiles: Array<Record<string, unknown>>;
  towers: Array<Record<string, unknown>>;
  minions: Array<Record<string, unknown>>;
  jungle_camps: Array<Record<string, unknown>>;
  dragon_buffs: [number, number];
  winner: MobaTeam | null;
  next_entity_id: number;
  wave_timer?: number;
  bush_zones?: BushZone[];
  team_dragon_buff_timers?: [number, number];
}

export interface MobaStepInput {
  hero_moves?: Array<{ hero_id: string; dx: number; dy: number }>;
  hero_id?: string;
  move_x?: number;
  move_y?: number;
  projectiles?: MobaProjectileSpec[];
  buy_items?: Array<{ hero_id: string; item_id: string }>;
  spawn_wave?: boolean;
}

export interface MobaStepResult {
  state: MobaMatchState;
  reactions: MobaReactionEvent[];
  tower_shots?: TowerShotEvent[];
  gold_popups?: GoldPopupEvent[];
  wave_spawned?: boolean;
  warnings: string[];
}

export interface MobaCastForgedSkillResult {
  state: MobaMatchState;
  result: ForgedSkillCastResult;
}

export interface MobaBuyItemResult {
  state: MobaMatchState;
  item_id: string;
  gold_spent: number;
}

export interface MobaCastSummonerResult {
  state: MobaMatchState;
  result: SummonerCastResult;
}

// ============================================================================
// v4.5 YU-GI-OH! OFFICIAL-LOGIC DUEL TYPES (`duel::*`)
// ============================================================================

export type DuelMode = 'Standard' | 'SpeedDuel';

export type DuelPhase =
  | 'DrawPhase'
  | 'StandbyPhase'
  | 'MainPhase1'
  | 'BattlePhase'
  | 'MainPhase2'
  | 'EndPhase';

export type MonsterPosition = 'FaceUpAttack' | 'FaceUpDefense' | 'FaceDownDefense';

export type SpellSpeed = 'SS1' | 'SS2' | 'SS3';

export type DuelCardSubtype =
  | 'EffectMonster'
  | 'TunerMonster'
  | 'FlipMonster'
  | 'FusionMonster'
  | 'SynchroMonster'
  | 'XyzMonster'
  | 'NormalSpell'
  | 'QuickPlaySpell'
  | 'EquipSpell'
  | 'FieldSpell'
  | 'ContinuousSpell'
  | 'NormalTrap'
  | 'ContinuousTrap'
  | 'CounterTrap';

export type ActionHighlightColor =
  | 'SummonBlue'
  | 'ActivateGold'
  | 'AttackRed'
  | 'PhaseNeutral';

export interface DuelStarterDeck {
  id: string;
  name_vi: string;
  name_en: string;
  mode: DuelMode;
  main_deck: string[];
  extra_deck: string[];
}

export interface DuelCardProfile {
  card_id: string;
  name_vi: string;
  symbol_or_formula: string;
  subtype: DuelCardSubtype;
  stars: number;
  atk: number;
  def: number;
  family: ElementFamily | null;
  chemical_tag: string;
  piercing: boolean;
  flip_effect: string | Record<string, unknown>;
  effect: string | Record<string, unknown>;
  fusion_materials: string[];
  xyz_material_count: number;
}

export interface DuelMonster {
  instance_id: number;
  card_id: string;
  name_vi: string;
  symbol_or_formula: string;
  subtype: DuelCardSubtype;
  stars: number;
  base_atk: number;
  base_def: number;
  atk_mod: number;
  def_mod: number;
  family: ElementFamily | null;
  chemical_tag: string;
  position: MonsterPosition;
  piercing: boolean;
  summoned_turn: number;
  position_changed_this_turn: boolean;
  attacked_this_turn: boolean;
  flip_triggered: boolean;
  stunned_turns: number;
  overlay_units: string[];
}

export interface SetSpellTrap {
  instance_id: number;
  card_id: string;
  subtype: DuelCardSubtype;
  face_up: boolean;
  set_turn: number;
  equipped_monster_zone: number | null;
}

export interface ActiveDuelField {
  card_id: string;
  name_vi: string;
  condition_tag: string;
  atk_bonus: number;
  def_bonus: number;
}

export interface ChainLink {
  link_number: number;
  player: number;
  card_id: string;
  subtype: DuelCardSubtype;
  spell_speed: SpellSpeed;
  source_zone: number | null;
  target_player: number | null;
  target_zone: number | null;
  effect: string | Record<string, unknown>;
  negated: boolean;
}

export interface ChainResolutionEvent {
  link_number: number;
  player: number;
  card_id: string;
  spell_speed: SpellSpeed;
  negated: boolean;
  negated_target_link: number | null;
  summary_vi: string;
}

export interface ChemistryClashEvent {
  reaction_id: string;
  reaction_name_vi: string;
  balanced_equation: string;
  attacker_tag: string;
  defender_tag: string;
  bonus_lp_damage: number;
  atk_swing: number;
  stun_turns: number;
  heal_lp: number;
  vfx_tag: string;
}

export interface DuelPlayerState {
  player_index: number;
  name: string;
  lp: number;
  main_deck: string[];
  extra_deck: string[];
  hand: string[];
  monster_zones: Array<DuelMonster | null>;
  spell_trap_zones: Array<SetSpellTrap | null>;
  field_zone: ActiveDuelField | null;
  graveyard: string[];
  banished: string[];
  normal_summon_used: boolean;
}

export interface DuelState {
  duel_id: number;
  mode: DuelMode;
  turn: number;
  active_player: number;
  phase: DuelPhase;
  auto_skip_empty_phases: boolean;
  players: [DuelPlayerState, DuelPlayerState];
  chain_stack: ChainLink[];
  chain_priority_player: number | null;
  chain_consecutive_passes: number;
  entered_battle_this_turn: boolean;
  winner: number | null;
  next_instance_id: number;
  rng: Record<string, unknown>;
}

export type DuelAction =
  | 'AdvancePhase'
  | {
      NormalSummonOrSet: {
        card_id: string;
        zone: number;
        face_down_defense: boolean;
        tribute_zones: number[];
      };
    }
  | { ChangePosition: { zone: number } }
  | {
      FusionSummon: {
        extra_card_id: string;
        synthesis_spell_id: string;
        field_material_zones: number[];
        hand_material_ids: string[];
        target_zone: number;
      };
    }
  | {
      SynchroSummon: {
        extra_card_id: string;
        tuner_zone: number;
        non_tuner_zones: number[];
        target_zone: number;
      };
    }
  | {
      XyzSummon: {
        extra_card_id: string;
        material_zones: number[];
        target_zone: number;
      };
    }
  | { ActivateXyzEffect: { zone: number; target_zone: number | null } }
  | { SetSpellTrap: { card_id: string; zone: number } }
  | {
      ActivateSpellFromHand: {
        card_id: string;
        target_player: number | null;
        target_zone: number | null;
      };
    }
  | {
      ActivateSetSpellTrap: {
        zone: number;
        target_player: number | null;
        target_zone: number | null;
      };
    }
  | 'PassChain'
  | 'ResolveChainTimeout'
  | { DeclareAttack: { attacker_zone: number; target_zone: number | null } }
  | 'Surrender';

export interface DuelActionEnvelope {
  player?: number;
  action: DuelAction;
}

export interface LegalActionHint {
  highlight: ActionHighlightColor;
  label_vi: string;
  action: DuelAction;
}

export interface DuelNewMatchConfig {
  duel_id?: number;
  mode?: DuelMode | string;
  seed?: number;
  auto_skip_empty_phases?: boolean;
  player0_name?: string;
  player1_name?: string;
  player0_deck_id?: string;
  player1_deck_id?: string;
  player0_main_deck?: string[];
  player0_extra_deck?: string[];
  player1_main_deck?: string[];
  player1_extra_deck?: string[];
}

export interface DuelActionOutcome {
  events: Array<Record<string, unknown>>;
  chain_resolutions: ChainResolutionEvent[];
  chemistry_clashes: ChemistryClashEvent[];
  winner: number | null;
}

export interface DuelApplyActionResult {
  state: DuelState;
  outcome: DuelActionOutcome;
}

export interface DuelLegalActionsResult {
  player: number;
  in_chain: boolean;
  has_chain_responses: boolean;
  actions: LegalActionHint[];
  chain_responses: LegalActionHint[];
}

export interface DuelAiChooseResult {
  player: number;
  difficulty: TcgDifficulty;
  action: DuelAction;
}

// ============================================================================
// v4.5 CROSS-MODE VAULT & CARD-TO-MOBA SKILL FORGE TYPES (`synergy::*`)
// ============================================================================

export type SkillSlot = 'Q' | 'W' | 'E' | 'R';

export type SkillDelivery =
  | 'LineSkillshot'
  | 'GroundAoeZone'
  | 'SelfAuraPulse'
  | 'DirectionalDash'
  | 'DeployableTrap'
  | 'ChanneledBeam'
  | 'TargetedChain'
  | 'WallBarrier';

export type ReactionGroup =
  | 'AqueousAlkali'
  | 'AcidBase'
  | 'Precipitation'
  | 'ThermiteMetallurgy'
  | 'HalogenOxidation'
  | 'OrganicAllotrope'
  | 'NuclearIsotope'
  | 'NobleCryo'
  | 'ElectroCatalysis'
  | 'UniversalLab';

export interface HeroDefaultAbility {
  slot: string;
  id: string;
  name_vi: string;
  delivery: SkillDelivery;
  primitives: string[];
  cooldown_secs: number;
  mana_cost: number;
  base_damage: number;
  range: number;
}

export interface HeroKitSpec {
  hero_id: string;
  element_symbol: string;
  passive: HeroDefaultAbility;
  q: HeroDefaultAbility;
  w: HeroDefaultAbility;
  e: HeroDefaultAbility;
  r: HeroDefaultAbility;
}

export interface MobaSkillBlueprint {
  card_id: string;
  name_vi: string;
  formula: string;
  delivery: SkillDelivery;
  primitives: [string, string];
  reaction_group: ReactionGroup;
  compatible_elements: string[];
  chemical_tag: string;
  raw_base_damage: number;
  raw_cooldown: number;
  raw_mana_cost: number;
  raw_range: number;
  raw_cc_secs: number;
  signature_key: string;
}

export interface CompiledMobaSkill {
  card_id: string;
  slot: SkillSlot;
  name_vi: string;
  formula: string;
  chemical_tag: string;
  delivery: SkillDelivery;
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

export interface CompiledSkillLoadout {
  loadout_name: string;
  q: CompiledMobaSkill | null;
  w: CompiledMobaSkill | null;
  e: CompiledMobaSkill | null;
  r: CompiledMobaSkill | null;
}

export interface SkillLoadoutValidationResult {
  valid: boolean;
  error_code?: string;
  error_message?: string;
}

export type DuelFoilTier =
  | 'Standard'
  | 'SilverGloss'
  | 'PrismaticIon'
  | 'StarlightPlasma'
  | 'QuantumHologram';

export interface MasteryLevelReward {
  level: number;
  cumulative_xp: number;
  duel_foil_tier: DuelFoilTier;
  moba_emblem_vi: string;
  moba_recall_vfx: string | null;
  bonus_atoms: number;
  bonus_dust: number;
}

export interface NavGrid {
  width: number;
  height: number;
  blocked: boolean[];
}

export interface GridPos {
  x: number;
  y: number;
}

export interface PathfindingResult {
  found: boolean;
  path: GridPos[];
  length: number;
}

export interface HeroForgeBlueprint {
  name: string;
  element_symbol: string;
  role: HeroRole;
  max_hp: number;
  max_mana: number;
  attack_damage: number;
  ability_power: number;
  armor: number;
  magic_resist: number;
  move_speed: number;
  attack_range: number;
  skill_q_damage: number;
  skill_q_cooldown: number;
  skill_r_damage: number;
  skill_r_cooldown: number;
  lore: string;
}

export interface HeroForgeValidationResult {
  valid: boolean;
  error_code?: string;
  error_message?: string;
}

export interface DragonSpineSegment {
  index: number;
  t: number;
  x: number;
  y: number;
  angle: number;
  width: number;
  glow: number;
  left_x: number;
  left_y: number;
  right_x: number;
  right_y: number;
}

export interface DragonSpineFrame {
  time_sec: number;
  cx: number;
  cy: number;
  radius: number;
  head_angle: number;
  segments: DragonSpineSegment[];
}

export interface ElectronOrbitShell {
  shell_index: number;
  rx: number;
  ry: number;
  rotation: number;
  electron_count: number;
}

export interface ElectronParticle {
  shell_index: number;
  electron_index: number;
  x: number;
  y: number;
  z: number;
  depth_scale: number;
  alpha: number;
  speed_rad_sec: number;
}

export interface ElectronOrbitsFrame {
  time_sec: number;
  cx: number;
  cy: number;
  radius: number;
  shells: ElectronOrbitShell[];
  electrons: ElectronParticle[];
}

export type WasmRuntimeMode = 'uninitialized' | 'worker' | 'fallback';

// ============================================================================
// WORKER RPC CLIENT + GRACEFUL HEADLESS NODE FALLBACK
// ============================================================================

interface PendingCall {
  resolve: (rawJson: string) => void;
  reject: (err: Error) => void;
  timer: ReturnType<typeof setTimeout>;
}

const RPC_TIMEOUT_MS = 12_000;

let workerInstance: Worker | null = null;
let runtimeMode: WasmRuntimeMode = 'uninitialized';
let initPromise: Promise<boolean> | null = null;
let nextRequestId = 1;
const pendingCalls = new Map<number, PendingCall>();
let cachedCatalog: CoreCatalogBundle | null = null;

function canUseWebWorker(): boolean {
  return (
    typeof Worker !== 'undefined' &&
    typeof window !== 'undefined' &&
    typeof WebAssembly !== 'undefined'
  );
}

function rejectAllPending(reason: string): void {
  for (const [, entry] of pendingCalls) {
    clearTimeout(entry.timer);
    entry.reject(new Error(reason));
  }
  pendingCalls.clear();
}

function sendWorkerRpc(method: WasmWorkerMethod, args: unknown[] = []): Promise<string> {
  if (!workerInstance) {
    return Promise.reject(new Error('WASM Worker is not running'));
  }

  const id = nextRequestId++;
  const req: WasmWorkerRequest = { id, method, args };

  return new Promise<string>((resolve, reject) => {
    const timer = setTimeout(() => {
      pendingCalls.delete(id);
      reject(new Error(`WASM Worker RPC timeout for '${method}'`));
    }, RPC_TIMEOUT_MS);

    pendingCalls.set(id, { resolve, reject, timer });
    try {
      workerInstance!.postMessage(req);
    } catch (err) {
      clearTimeout(timer);
      pendingCalls.delete(id);
      reject(err instanceof Error ? err : new Error(String(err)));
    }
  });
}

function parseEnvelope<T>(rawJson: string): WasmEnvelope<T> {
  try {
    return JSON.parse(rawJson) as WasmEnvelope<T>;
  } catch (err) {
    return {
      ok: false,
      error: {
        code: 'JSON_PARSE_ERROR',
        message: err instanceof Error ? err.message : 'Invalid JSON from WASM',
      },
    };
  }
}

function unwrapOrThrow<T>(env: WasmEnvelope<T>, context: string): T {
  if (env.ok && env.data !== undefined) {
    return env.data;
  }
  const code = env.error?.code ?? 'WASM_ERROR';
  const msg = env.error?.message ?? `WASM call '${context}' failed`;
  throw new Error(`[${code}] ${msg}`);
}

/**
 * Initialize the ELEMENTA v4.0 Rust WASM engine inside a Dedicated Web Worker.
 * Resolves to `true` when WASM is live inside the Worker, or `false` if running
 * in headless Node tests / unsupported browsers (graceful TypeScript fallback).
 */
export async function initWasm(): Promise<boolean> {
  if (runtimeMode === 'worker' && workerInstance) {
    return true;
  }
  if (runtimeMode === 'fallback') {
    return false;
  }
  if (initPromise) {
    return initPromise;
  }

  initPromise = (async (): Promise<boolean> => {
    if (!canUseWebWorker()) {
      runtimeMode = 'fallback';
      return false;
    }

    try {
      const worker = new Worker(
        new URL('../workers/elementaWasm.worker.ts', import.meta.url),
        { type: 'module' },
      );

      worker.addEventListener('message', (event: MessageEvent<WasmWorkerResponse>) => {
        const res = event.data;
        if (!res || typeof res.id !== 'number') return;
        const pending = pendingCalls.get(res.id);
        if (!pending) return;
        clearTimeout(pending.timer);
        pendingCalls.delete(res.id);

        if (res.ok && typeof res.rawJson === 'string') {
          pending.resolve(res.rawJson);
        } else {
          const code = res.error?.code ?? 'WASM_WORKER_ERROR';
          const msg = res.error?.message ?? 'Unknown WASM Worker error';
          pending.reject(new Error(`[${code}] ${msg}`));
        }
      });

      worker.addEventListener('error', (event: ErrorEvent) => {
        const msg = event.message || 'WASM Worker runtime error';
        rejectAllPending(msg);
        worker.terminate();
        if (workerInstance === worker) {
          workerInstance = null;
          runtimeMode = 'fallback';
        }
      });

      workerInstance = worker;
      const raw = await sendWorkerRpc('init', []);
      const env = parseEnvelope<CoreCatalogSummary>(raw);
      if (!env.ok || !env.data) {
        throw new Error(env.error?.message ?? 'WASM init handshake returned error');
      }

      runtimeMode = 'worker';
      return true;
    } catch {
      if (workerInstance) {
        workerInstance.terminate();
        workerInstance = null;
      }
      rejectAllPending('WASM Worker initialization fell back to TS mode');
      runtimeMode = 'fallback';
      return false;
    } finally {
      initPromise = null;
    }
  })();

  return initPromise;
}

/** Return `true` if the Rust WASM Worker is initialized and ready. */
export function isWasmReady(): boolean {
  return runtimeMode === 'worker' && workerInstance !== null;
}

/** Inspect current bridge execution mode (`'worker'`, `'fallback'`, or `'uninitialized'`). */
export function getWasmRuntimeMode(): WasmRuntimeMode {
  return runtimeMode;
}

/** Terminate the active Web Worker and reset bridge state (useful for tests/unmount). */
export function disposeWasmWorker(): void {
  rejectAllPending('WASM Worker disposed');
  if (workerInstance) {
    workerInstance.terminate();
    workerInstance = null;
  }
  runtimeMode = 'uninitialized';
  initPromise = null;
  cachedCatalog = null;
}

async function callWasmOrFallback<T>(
  method: WasmWorkerMethod,
  args: unknown[],
  fallbackFn: () => T,
): Promise<T> {
  if (runtimeMode === 'uninitialized') {
    await initWasm();
  }
  if (runtimeMode === 'worker' && workerInstance) {
    const raw = await sendWorkerRpc(method, args);
    const env = parseEnvelope<T>(raw);
    return unwrapOrThrow(env, method);
  }
  return fallbackFn();
}

// ============================================================================
// DETERMINISTIC PURE-TYPESCRIPT FALLBACKS (FOR HEADLESS NODE TESTS / NO-WORKER)
// ============================================================================

const FALLBACK_REACTIONS: Array<{
  a: string;
  b: string;
  reaction: CoreChemicalReaction;
}> = [
  {
    a: 'na',
    b: 'h2o',
    reaction: {
      id: 'rx_na_h2o',
      name_vi: 'Nổ Kiềm Natri + Nước',
      name_en: 'Sodium Water Explosion',
      category: 'AlkaliWaterExplosion',
      reactants: ['Na', 'H2O'],
      products: ['NaOH', 'H2'],
      balanced_equation: '2Na + 2H2O -> 2NaOH + H2',
      exothermic: true,
      condition: null,
      effect: {
        aoe_damage: 90,
        knockback: 180,
        spawn_h2_tokens: 1,
        cleanse_and_heal: 0,
        stun_petrify_turns: 0,
        armor_pierce_burn: 22,
        true_damage: 0,
        half_life_self_cost: 0,
        cc_immune_shield: 0,
        catalyst_boost_pct: 100,
        applied_status: 'ALKALINE',
        vfx_tag: 'vfx_alkali_explosion',
      },
      note_vi: 'Natri phản ứng mãnh liệt với nước tạo NaOH và khí H2 dễ cháy nổ.',
    },
  },
  {
    a: 'hcl',
    b: 'naoh',
    reaction: {
      id: 'rx_hcl_naoh',
      name_vi: 'Trung Hòa Acid-Base (HCl + NaOH)',
      name_en: 'Acid-Base Neutralization',
      category: 'AcidBaseNeutralization',
      reactants: ['HCl', 'NaOH'],
      products: ['NaCl', 'H2O'],
      balanced_equation: 'HCl + NaOH -> NaCl + H2O',
      exothermic: true,
      condition: null,
      effect: {
        aoe_damage: 0,
        knockback: 0,
        spawn_h2_tokens: 0,
        cleanse_and_heal: 70,
        stun_petrify_turns: 0,
        armor_pierce_burn: 0,
        true_damage: 0,
        half_life_self_cost: 0,
        cc_immune_shield: 35,
        catalyst_boost_pct: 100,
        applied_status: 'NEUTRALIZED',
        vfx_tag: 'vfx_neutralize_ripple',
      },
      note_vi: 'Phản ứng trung hòa giải độc và hồi phục, tạo muối ăn NaCl và nước.',
    },
  },
  {
    a: 'al',
    b: 'fe2o3',
    reaction: {
      id: 'rx_thermite_al_fe2o3',
      name_vi: 'Phản Ứng Nhiệt Nhôm (Thermite)',
      name_en: 'Aluminium Thermite Reaction',
      category: 'ThermiteRedox',
      reactants: ['Al', 'Fe2O3'],
      products: ['Al2O3', 'Fe'],
      balanced_equation: '2Al + Fe2O3 -> Al2O3 + 2Fe',
      exothermic: true,
      condition: 'Heat',
      effect: {
        aoe_damage: 110,
        knockback: 90,
        spawn_h2_tokens: 0,
        cleanse_and_heal: 0,
        stun_petrify_turns: 0,
        armor_pierce_burn: 55,
        true_damage: 27,
        half_life_self_cost: 0,
        cc_immune_shield: 0,
        catalyst_boost_pct: 100,
        applied_status: 'BURNING',
        vfx_tag: 'vfx_thermite_molten',
      },
      note_vi: 'Tỏa nhiệt tới 2500°C làm nóng chảy sắt, xuyên phá giáp kim loại.',
    },
  },
  {
    a: 'ag',
    b: 'cl',
    reaction: {
      id: 'rx_ag_cl_precip',
      name_vi: 'Kết Tủa Trắng Bạc Clorua (AgCl↓)',
      name_en: 'Silver Chloride Precipitation',
      category: 'PrecipitationCrowdControl',
      reactants: ['Ag', 'Cl'],
      products: ['AgCl'],
      balanced_equation: 'AgNO3 + NaCl -> AgCl + NaNO3',
      exothermic: false,
      condition: null,
      effect: {
        aoe_damage: 38,
        knockback: 0,
        spawn_h2_tokens: 0,
        cleanse_and_heal: 0,
        stun_petrify_turns: 2,
        armor_pierce_burn: 0,
        true_damage: 0,
        half_life_self_cost: 0,
        cc_immune_shield: 0,
        catalyst_boost_pct: 100,
        applied_status: 'PETRIFIED',
        vfx_tag: 'vfx_precipitate_crystal',
      },
      note_vi: 'Kết tủa trắng AgCl không tan làm hóa đá mục tiêu.',
    },
  },
];

function fallbackResolveReaction(a: string, b: string): ReactionResolveResult {
  const na = a.trim().toLowerCase();
  const nb = b.trim().toLowerCase();
  if (!na || !nb) {
    return { triggered: false, actor: a.trim(), target: b.trim(), reaction: null };
  }
  const hit = FALLBACK_REACTIONS.find(
    (entry) => (entry.a === na && entry.b === nb) || (entry.a === nb && entry.b === na),
  );
  return {
    triggered: Boolean(hit),
    actor: a.trim(),
    target: b.trim(),
    reaction: hit ? hit.reaction : null,
  };
}

function fallbackAStar(
  grid: NavGrid,
  sx: number,
  sy: number,
  gx: number,
  gy: number,
): PathfindingResult {
  const w = Math.trunc(grid.width);
  const h = Math.trunc(grid.height);
  if (w <= 0 || h <= 0 || w > 1024 || h > 1024 || grid.blocked.length !== w * h) {
    return { found: false, path: [], length: 0 };
  }
  const isWalkable = (x: number, y: number): boolean =>
    x >= 0 && x < w && y >= 0 && y < h && !grid.blocked[y * w + x];

  if (!isWalkable(sx, sy) || !isWalkable(gx, gy)) {
    return { found: false, path: [], length: 0 };
  }
  if (sx === gx && sy === gy) {
    return { found: true, path: [{ x: sx, y: sy }], length: 1 };
  }

  const key = (x: number, y: number): number => y * w + x;
  const octile = (x1: number, y1: number, x2: number, y2: number): number => {
    const dx = Math.abs(x1 - x2);
    const dy = Math.abs(y1 - y2);
    return 14 * Math.min(dx, dy) + 10 * Math.abs(dx - dy);
  };

  const gScore = new Map<number, number>([[key(sx, sy), 0]]);
  const cameFrom = new Map<number, GridPos>();
  const open: Array<{ x: number; y: number; g: number; f: number }> = [
    { x: sx, y: sy, g: 0, f: octile(sx, sy, gx, gy) },
  ];

  const dirs: ReadonlyArray<[number, number, number]> = [
    [1, 0, 10],
    [-1, 0, 10],
    [0, 1, 10],
    [0, -1, 10],
    [1, 1, 14],
    [1, -1, 14],
    [-1, 1, 14],
    [-1, -1, 14],
  ];

  while (open.length > 0) {
    let bestIdx = 0;
    for (let i = 1; i < open.length; i++) {
      if (open[i].f < open[bestIdx].f) bestIdx = i;
    }
    const current = open.splice(bestIdx, 1)[0];
    if (current.x === gx && current.y === gy) {
      const path: GridPos[] = [{ x: gx, y: gy }];
      let curKey = key(gx, gy);
      while (cameFrom.has(curKey)) {
        const prev = cameFrom.get(curKey)!;
        path.push(prev);
        curKey = key(prev.x, prev.y);
      }
      path.reverse();
      return { found: true, path, length: path.length };
    }

    const bestG = gScore.get(key(current.x, current.y)) ?? Number.POSITIVE_INFINITY;
    if (current.g > bestG) continue;

    for (const [dx, dy, cost] of dirs) {
      const nx = current.x + dx;
      const ny = current.y + dy;
      if (!isWalkable(nx, ny)) continue;
      if (dx !== 0 && dy !== 0 && (!isWalkable(current.x + dx, current.y) || !isWalkable(current.x, current.y + dy))) {
        continue;
      }
      const nextKey = key(nx, ny);
      const tentativeG = current.g + cost;
      if (tentativeG < (gScore.get(nextKey) ?? Number.POSITIVE_INFINITY)) {
        cameFrom.set(nextKey, { x: current.x, y: current.y });
        gScore.set(nextKey, tentativeG);
        open.push({ x: nx, y: ny, g: tentativeG, f: tentativeG + octile(nx, ny, gx, gy) });
      }
    }
  }

  return { found: false, path: [], length: 0 };
}

function fallbackValidateHeroForge(bp: HeroForgeBlueprint): HeroForgeValidationResult {
  const name = (bp.name ?? '').trim();
  if (name.length < 2 || name.length > 48) {
    return { valid: false, error_code: 'INVALID_NAME', error_message: 'Invalid or empty hero name (2..=48)' };
  }
  const combined = `${bp.name} ${bp.lore}`.toLowerCase();
  const forbidden = ['<script', '</script', 'javascript:', 'onerror=', 'onload=', '<iframe', 'eval('];
  if (forbidden.some((bad) => combined.includes(bad)) || (bp.lore ?? '').length > 600) {
    return { valid: false, error_code: 'UNSAFE_CONTENT', error_message: 'Unsafe content detected in hero text fields' };
  }
  const checks: Array<[string, number, number, number]> = [
    ['max_hp', bp.max_hp, 480, 960],
    ['max_mana', bp.max_mana, 200, 550],
    ['attack_damage', bp.attack_damage, 38, 78],
    ['ability_power', bp.ability_power, 0, 60],
    ['armor', bp.armor, 16, 52],
    ['magic_resist', bp.magic_resist, 20, 48],
    ['move_speed', bp.move_speed, 315, 375],
    ['attack_range', bp.attack_range, 115, 600],
    ['skill_q_damage', bp.skill_q_damage, 40, 125],
    ['skill_q_cooldown', bp.skill_q_cooldown, 3, 16],
    ['skill_r_damage', bp.skill_r_damage, 120, 310],
    ['skill_r_cooldown', bp.skill_r_cooldown, 35, 140],
  ];
  for (const [stat, val, min, max] of checks) {
    if (!Number.isFinite(val) || val < min || val > max) {
      return {
        valid: false,
        error_code: 'STAT_OUT_OF_BOUNDS',
        error_message: `Stat '${stat}' value ${val} out of bounds [${min}..=${max}]`,
      };
    }
  }
  const budget = Math.trunc(
    bp.max_hp / 10 +
      bp.attack_damage * 1.4 +
      bp.ability_power * 1.3 +
      bp.armor * 1.2 +
      bp.magic_resist * 1.1 +
      (bp.move_speed - 300) * 1.5 +
      bp.attack_range / 12 +
      (bp.skill_q_damage / bp.skill_q_cooldown) * 3 +
      (bp.skill_r_damage / bp.skill_r_cooldown) * 8,
  );
  if (budget > 460) {
    return {
      valid: false,
      error_code: 'POWER_BUDGET_EXCEEDED',
      error_message: `Total combat power budget ${budget} exceeds cap 460`,
    };
  }
  return { valid: true };
}

function fallbackDragonSpine(
  timeSec: number,
  cx: number,
  cy: number,
  radius: number,
  segments: number,
): DragonSpineFrame {
  const rBase = Math.max(4, Math.min(4096, Number.isFinite(radius) && radius > 0 ? radius : 48));
  const tSec = Number.isFinite(timeSec) ? timeSec : 0;
  const safeCx = Number.isFinite(cx) ? cx : 0;
  const safeCy = Number.isFinite(cy) ? cy : 0;
  const count = Math.max(0, Math.min(128, Math.trunc(segments)));
  const headAngle = tSec * 1.15;

  if (count === 0) {
    return { time_sec: tSec, cx: safeCx, cy: safeCy, radius: rBase, head_angle: headAngle, segments: [] };
  }

  const arcSpan = 1.45 * Math.PI;
  const denom = Math.max(1, count - 1);
  const positions: Array<[number, number, number]> = [];

  for (let i = 0; i < count; i++) {
    const t = i / denom;
    const theta = headAngle - t * arcSpan;
    const wave = Math.sin(tSec * 5.2 - t * 9.5);
    const envelope = 0.045 + 0.085 * t * (1 - 0.35 * t);
    const shimmer = Math.cos(tSec * 8.5 - t * 14) * 0.012;
    const rI = rBase * (1 + wave * envelope + shimmer);
    positions.push([safeCx + rI * Math.cos(theta), safeCy + rI * Math.sin(theta), t]);
  }

  const out: DragonSpineSegment[] = [];
  for (let i = 0; i < count; i++) {
    const [x, y, t] = positions[i];
    let angle = headAngle + Math.PI * 0.5;
    if (count > 1) {
      if (i === 0) {
        const [nx, ny] = positions[1];
        angle = Math.atan2(y - ny, x - nx);
      } else {
        const [px, py] = positions[i - 1];
        angle = Math.atan2(py - y, px - x);
      }
    }
    const widthFactor =
      i === 0
        ? 0.145
        : t < 0.12
          ? 0.095 + 0.03 * (t / 0.12)
          : 0.125 * (1 - Math.pow(Math.min(1, Math.max(0, (t - 0.12) / 0.88)), 2) * 0.82);
    const width = rBase * widthFactor;
    const halfW = width * 0.5;
    const perp = angle + Math.PI * 0.5;
    const pc = Math.cos(perp);
    const ps = Math.sin(perp);
    const glow = 0.55 + 0.45 * Math.abs(Math.sin(tSec * 3.8 - t * 6));

    out.push({
      index: i,
      t,
      x,
      y,
      angle,
      width,
      glow,
      left_x: x + pc * halfW,
      left_y: y + ps * halfW,
      right_x: x - pc * halfW,
      right_y: y - ps * halfW,
    });
  }

  return { time_sec: tSec, cx: safeCx, cy: safeCy, radius: rBase, head_angle: headAngle, segments: out };
}

function fallbackElectronOrbits(
  timeSec: number,
  cx: number,
  cy: number,
  radius: number,
  shells: number,
): ElectronOrbitsFrame {
  const rBase = Math.max(4, Math.min(4096, Number.isFinite(radius) && radius > 0 ? radius : 48));
  const tSec = Number.isFinite(timeSec) ? timeSec : 0;
  const safeCx = Number.isFinite(cx) ? cx : 0;
  const safeCy = Number.isFinite(cy) ? cy : 0;
  const shellCount = Math.max(0, Math.min(7, Math.trunc(shells)));
  const electronsPerShell = [2, 4, 6, 8, 8, 10, 12];

  const shellDefs: ElectronOrbitShell[] = [];
  const electrons: ElectronParticle[] = [];

  for (let s = 0; s < shellCount; s++) {
    const shellRadius = rBase * (0.94 + s * 0.14);
    const tiltX = 0.48 + ((s * 0.27) % 0.55);
    const precession = tSec * (0.24 / (1 + s * 0.45));
    const rotation = (s * Math.PI) / Math.max(1, shellCount) + precession;
    const rx = shellRadius;
    const ry = shellRadius * Math.max(0.28, Math.abs(Math.cos(tiltX)));
    const eCount = electronsPerShell[s];

    shellDefs.push({
      shell_index: s + 1,
      rx,
      ry,
      rotation,
      electron_count: eCount,
    });

    const dir = s % 2 === 0 ? 1 : -1;
    const omega = dir * (2.6 / (1 + s * 0.32));
    const rotC = Math.cos(rotation);
    const rotS = Math.sin(rotation);
    const sinTilt = Math.sin(tiltX);

    for (let e = 0; e < eCount; e++) {
      const phase = tSec * omega + (e * Math.PI * 2) / eCount;
      const localX = rx * Math.cos(phase);
      const localY = ry * Math.sin(phase);
      const x = safeCx + localX * rotC - localY * rotS;
      const y = safeCy + localX * rotS + localY * rotC;
      const z = Math.max(-1, Math.min(1, Math.sin(phase) * sinTilt));
      const depthNorm = (z + 1) * 0.5;

      electrons.push({
        shell_index: s + 1,
        electron_index: e,
        x,
        y,
        z,
        depth_scale: 0.72 + 0.36 * depthNorm,
        alpha: 0.4 + 0.6 * depthNorm,
        speed_rad_sec: omega,
      });
    }
  }

  return { time_sec: tSec, cx: safeCx, cy: safeCy, radius: rBase, shells: shellDefs, electrons };
}

function fallbackEmptyCatalog(): CoreCatalogBundle {
  return {
    summary: {
      version: '4.0.0-fallback',
      elements_count: 0,
      reactions_count: FALLBACK_REACTIONS.length,
      cards_count: 0,
      element_cards_count: 0,
      spell_cards_count: 0,
      field_trap_cards_count: 0,
      fusion_cards_count: 0,
      preset_decks_count: 0,
      moba_heroes_count: 0,
      moba_items_count: 0,
      shop_items_count: 0,
      flash_lab_questions_count: 0,
    },
    elements: [],
    cards: [],
    reactions: FALLBACK_REACTIONS.map((r) => r.reaction),
    shop: [],
    presetDecks: [],
    flashLabQuizzes: [],
    mobaHeroes: [],
    mobaItems: [],
    towerFloors: [],
  };
}

// ============================================================================
// PUBLIC ASYNC API
// ============================================================================

/** Ultra-fast (<5ms) fuzzy search across all 118 elements, 235 cards, and 178 reactions. */
export async function fuzzySearch(query: string, limit = 20): Promise<FuzzySearchHit[]> {
  return callWasmOrFallback<FuzzySearchHit[]>('fuzzy_search', [query, limit], () => {
    const q = query.trim().toLowerCase();
    if (!q || limit <= 0) return [];
    return FALLBACK_REACTIONS.filter(
      (r) =>
        r.reaction.name_vi.toLowerCase().includes(q) ||
        r.reaction.balanced_equation.toLowerCase().includes(q),
    )
      .slice(0, limit)
      .map((r) => ({
        domain: 'Reaction' as const,
        id: r.reaction.id,
        title_vi: r.reaction.name_vi,
        subtitle: r.reaction.balanced_equation,
        score: 700,
      }));
  });
}

/** Resolve the highest-priority chemical reaction between actor symbol and target status. */
export async function resolveReaction(
  actorSymbol: string,
  targetStatus: string,
): Promise<ReactionResolveResult> {
  return callWasmOrFallback<ReactionResolveResult>(
    'resolve_reaction',
    [actorSymbol, targetStatus],
    () => fallbackResolveReaction(actorSymbol, targetStatus),
  );
}

/** Create a new deterministic TCG match state in Rust WASM. */
export async function tcgNewMatch(config: TcgNewMatchConfig = {}): Promise<TcgMatchState> {
  const cfgJson = JSON.stringify(config);
  return callWasmOrFallback<TcgMatchState>('tcg_new_match', [cfgJson], () => {
    const makeEmptyPlayer = (idx: number, name: string): TcgPlayerState => ({
      player_index: idx,
      name,
      hp: 1000,
      max_hp: 1000,
      shield: 0,
      electrons: config.mode === 'Blitz' ? 5 : 1,
      max_electrons: config.mode === 'Blitz' ? 5 : 1,
      overcharge: 0,
      catalyst_boost_pct: 100,
      valence_boost_used: false,
      deck: [],
      hand: [],
      graveyard: [],
      board: [null, null, null, null, null],
      trap: null,
    });
    return {
      match_id: config.match_id ?? 1,
      mode: config.mode ?? 'Standard',
      turn: 1,
      active_player: 0,
      players: [
        makeEmptyPlayer(0, config.player0_name ?? 'Nhà Giả Kim'),
        makeEmptyPlayer(1, config.player1_name ?? 'AI Phòng Thí Nghiệm'),
      ],
      field: null,
      winner: null,
      next_instance_id: 1,
      rng: {},
      recent_reactions: [],
    };
  });
}

const TCG_UNIT_ACTIONS = new Set(['EndTurn', 'TriggerOvercharge', 'Surrender']);

function serializeTcgAction(action: TcgAction | TcgActionEnvelope | string): string {
  if (typeof action !== 'string') {
    return JSON.stringify(action);
  }
  const trimmed = action.trim();
  if (TCG_UNIT_ACTIONS.has(trimmed)) {
    return JSON.stringify(trimmed);
  }
  return action;
}

/** Apply a validated TCG action (`TcgAction` or `{ player, action }` envelope). */
export async function tcgApplyAction(
  state: TcgMatchState | string,
  action: TcgAction | TcgActionEnvelope | string,
): Promise<TcgApplyActionResult> {
  const stateJson = typeof state === 'string' ? state : JSON.stringify(state);
  const actionJson = serializeTcgAction(action);
  return callWasmOrFallback<TcgApplyActionResult>(
    'tcg_apply_action',
    [stateJson, actionJson],
    () => {
      const parsedState =
        typeof state === 'string' ? (JSON.parse(state) as TcgMatchState) : { ...state };
      const parsedAction = JSON.parse(actionJson) as unknown;
      const isEndTurn =
        parsedAction === 'EndTurn' ||
        (typeof parsedAction === 'object' &&
          parsedAction !== null &&
          (parsedAction as { action?: unknown }).action === 'EndTurn');
      if (isEndTurn) {
        parsedState.active_player = parsedState.active_player === 0 ? 1 : 0;
        parsedState.turn += 1;
      }
      return {
        state: parsedState,
        outcome: { events: [], reactions_triggered: [], winner: parsedState.winner },
      };
    },
  );
}

/** Compute the AI Bot's next deterministic TCG move (`Novice` / `Chemist` / `Professor`). */
export async function tcgAiChooseMove(
  state: TcgMatchState | string,
  difficulty: TcgDifficulty = 'Chemist',
): Promise<TcgAiMoveResult> {
  const stateJson = typeof state === 'string' ? state : JSON.stringify(state);
  return callWasmOrFallback<TcgAiMoveResult>(
    'tcg_ai_choose_move',
    [stateJson, difficulty],
    () => {
      const parsedState =
        typeof state === 'string' ? (JSON.parse(state) as TcgMatchState) : state;
      return {
        player: parsedState.active_player,
        difficulty,
        action: 'EndTurn',
        evaluation: 0,
      };
    },
  );
}

/** Generate a deterministic Roguelike Lab Tower floor (`1..=15`) with boss & match state. */
export async function tcgTowerFloor(
  floor: number,
  seed: number | bigint = 1,
): Promise<TowerFloorPayload> {
  return callWasmOrFallback<TowerFloorPayload>(
    'tcg_tower_floor',
    [floor, typeof seed === 'bigint' ? seed.toString() : seed],
    () => {
      const clamped = Math.max(1, Math.min(15, Math.trunc(floor)));
      const emptyPlayer = (idx: number, name: string, hp: number): TcgPlayerState => ({
        player_index: idx,
        name,
        hp,
        max_hp: hp,
        shield: 0,
        electrons: 2,
        max_electrons: 2,
        overcharge: 0,
        catalyst_boost_pct: 100,
        valence_boost_used: false,
        deck: [],
        hand: [],
        graveyard: [],
        board: [null, null, null, null, null],
        trap: null,
      });
      return {
        floor: clamped,
        boss: {
          floor: clamped,
          boss_name_vi: `Boss Tầng ${clamped}`,
          boss_title_en: `Lab Tower Boss ${clamped}`,
          boss_hp: 540 + clamped * 60,
          signature_card_id: 'fusion_h2o_spirit',
          field_card_id: null,
          deck_preset_id: 'deck_alkali_water_burst',
          atom_reward: 50 + clamped * 20,
        },
        match_state: {
          match_id: Number(seed) || 1,
          mode: { LabTower: { floor: clamped } },
          turn: 1,
          active_player: 0,
          players: [
            emptyPlayer(0, 'Nhà Giả Kim', 1000),
            emptyPlayer(1, `Boss Tầng ${clamped}`, 540 + clamped * 60),
          ],
          field: null,
          winner: null,
          next_instance_id: 1,
          rng: {},
          recent_reactions: [],
        },
        draft_preview: null,
      };
    },
  );
}

/** Initialize a deterministic 3v3 or 5v5 MOBA 2.5D Periodic Rift match. */
export async function mobaNewMatch(
  mode: '3v3' | '5v5' | string = '5v5',
  heroId = 'hero_na_brawler',
  seed: number | bigint = 1,
): Promise<MobaMatchState> {
  return callWasmOrFallback<MobaMatchState>(
    'moba_new_match',
    [mode, heroId, typeof seed === 'bigint' ? seed.toString() : seed],
    () => ({
      mode: mode === '3v3' ? 'ThreeVsThree' : 'FiveVsFive',
      map_size: 2400,
      elapsed_secs: 0,
      heroes: [],
      projectiles: [],
      towers: [],
      minions: [],
      jungle_camps: [],
      dragon_buffs: [0, 0],
      winner: null,
      next_entity_id: 1,
    }),
  );
}

/** Advance MOBA 2.5D physics, projectiles, collisions, and inter-hero chemical reactions. */
export async function mobaStep(
  state: MobaMatchState | string,
  input: MobaStepInput | string = {},
  dt = 1 / 60,
): Promise<MobaStepResult> {
  const stateJson = typeof state === 'string' ? state : JSON.stringify(state);
  const inputJson = typeof input === 'string' ? input : JSON.stringify(input);
  return callWasmOrFallback<MobaStepResult>('moba_step', [stateJson, inputJson, dt], () => {
    const parsedState =
      typeof state === 'string' ? (JSON.parse(state) as MobaMatchState) : { ...state };
    const safeDt = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.5) : 0;
    parsedState.elapsed_secs = (parsedState.elapsed_secs ?? 0) + safeDt;
    return {
      state: parsedState,
      reactions: [],
      tower_shots: [],
      gold_popups: [],
      wave_spawned: false,
      warnings: [],
    };
  });
}

// ============================================================================
// v4.5 YU-GI-OH! OFFICIAL-LOGIC DUEL API
// ============================================================================

const DUEL_UNIT_ACTIONS = new Set(['AdvancePhase', 'PassChain', 'ResolveChainTimeout', 'Surrender']);

function serializeDuelAction(action: DuelAction | DuelActionEnvelope | string): string {
  if (typeof action !== 'string') {
    return JSON.stringify(action);
  }
  const trimmed = action.trim();
  if (DUEL_UNIT_ACTIONS.has(trimmed)) {
    return JSON.stringify(trimmed);
  }
  return action;
}

/** Return ready-to-play Yu-Gi-Oh! starter decks (Standard 40+10 and SpeedDuel 20+6). */
export async function duelStarterDecks(): Promise<DuelStarterDeck[]> {
  return callWasmOrFallback<DuelStarterDeck[]>('duel_starter_decks', [], () => [
    {
      id: 'duel_starter_alkali_fusion',
      name_vi: 'Bộ Bài Chuẩn: Kiềm-Nước Dung Hợp (40+10)',
      name_en: 'Alkali-Water Synthesis Standard Deck',
      mode: 'Standard',
      main_deck: [],
      extra_deck: [],
    },
    {
      id: 'duel_speed_blitz_20',
      name_vi: 'Bộ Bài Tốc Chiến: Phản Ứng Siêu Tốc (20+6)',
      name_en: 'Speed Duel Hydro-Thermite Deck',
      mode: 'SpeedDuel',
      main_deck: [],
      extra_deck: [],
    },
  ]);
}

/** Return special Yu-Gi-Oh! Synchro, Xyz, Synthesis Spell, and Counter Trap profiles. */
export async function duelSpecialCards(): Promise<DuelCardProfile[]> {
  return callWasmOrFallback<DuelCardProfile[]>('duel_special_cards', [], () => []);
}

/** Look up the derived Yu-Gi-Oh! combat & rules profile for any card ID. */
export async function duelCardProfile(cardId: string): Promise<DuelCardProfile | null> {
  return callWasmOrFallback<DuelCardProfile | null>('duel_card_profile', [cardId], () => null);
}

/** Create a new deterministic Yu-Gi-Oh! Duel (`Standard` 8000 LP 5+5+1 or `SpeedDuel` 4000 LP 3+3+1). */
export async function duelNewMatch(config: DuelNewMatchConfig = {}): Promise<DuelState> {
  const cfgJson = JSON.stringify(config);
  return callWasmOrFallback<DuelState>('duel_new_match', [cfgJson], () => {
    const isSpeed =
      typeof config.mode === 'string' && config.mode.toLowerCase().includes('speed');
    const mode: DuelMode = isSpeed ? 'SpeedDuel' : 'Standard';
    const zones = isSpeed ? 3 : 5;
    const lp = isSpeed ? 4000 : 8000;
    const makePlayer = (idx: number, name: string): DuelPlayerState => ({
      player_index: idx,
      name,
      lp,
      main_deck: [],
      extra_deck: [],
      hand: [],
      monster_zones: Array.from({ length: zones }, () => null),
      spell_trap_zones: Array.from({ length: zones }, () => null),
      field_zone: null,
      graveyard: [],
      banished: [],
      normal_summon_used: false,
    });
    return {
      duel_id: config.duel_id ?? 1,
      mode,
      turn: 1,
      active_player: 0,
      phase: config.auto_skip_empty_phases === false ? 'DrawPhase' : 'MainPhase1',
      auto_skip_empty_phases: config.auto_skip_empty_phases ?? true,
      players: [
        makePlayer(0, config.player0_name ?? 'Nhà Giả Kim'),
        makePlayer(1, config.player1_name ?? 'AI Đấu Bài'),
      ],
      chain_stack: [],
      chain_priority_player: null,
      chain_consecutive_passes: 0,
      entered_battle_this_turn: false,
      winner: null,
      next_instance_id: 1,
      rng: {},
    };
  });
}

/** Apply a validated Yu-Gi-Oh! `DuelAction` (or `{ player, action }` envelope). */
export async function duelApplyAction(
  state: DuelState | string,
  action: DuelAction | DuelActionEnvelope | string,
): Promise<DuelApplyActionResult> {
  const stateJson = typeof state === 'string' ? state : JSON.stringify(state);
  const actionJson = serializeDuelAction(action);
  return callWasmOrFallback<DuelApplyActionResult>(
    'duel_apply_action',
    [stateJson, actionJson],
    () => {
      const parsedState: DuelState =
        typeof state === 'string' ? (JSON.parse(state) as DuelState) : { ...state };
      const parsedAction = JSON.parse(actionJson) as unknown;
      const act =
        typeof parsedAction === 'object' &&
        parsedAction !== null &&
        'action' in parsedAction
          ? (parsedAction as DuelActionEnvelope).action
          : parsedAction;
      if (act === 'AdvancePhase') {
        const order: DuelPhase[] = [
          'DrawPhase',
          'StandbyPhase',
          'MainPhase1',
          'BattlePhase',
          'MainPhase2',
          'EndPhase',
        ];
        const idx = order.indexOf(parsedState.phase);
        if (idx === order.length - 1) {
          parsedState.active_player = parsedState.active_player === 0 ? 1 : 0;
          parsedState.turn += 1;
          parsedState.phase = 'MainPhase1';
        } else {
          parsedState.phase = order[(idx + 1) % order.length];
        }
      }
      return {
        state: parsedState,
        outcome: {
          events: [],
          chain_resolutions: [],
          chemistry_clashes: [],
          winner: parsedState.winner,
        },
      };
    },
  );
}

/** Compute categorized legal action highlights (Blue/Gold/Red) & Smart Chain responses. */
export async function duelLegalActions(
  state: DuelState | string,
  player = 0,
): Promise<DuelLegalActionsResult> {
  const stateJson = typeof state === 'string' ? state : JSON.stringify(state);
  return callWasmOrFallback<DuelLegalActionsResult>(
    'duel_legal_actions',
    [stateJson, player],
    () => {
      const parsed: DuelState =
        typeof state === 'string' ? (JSON.parse(state) as DuelState) : state;
      const inChain = parsed.chain_stack.length > 0;
      const actions: LegalActionHint[] =
        parsed.winner === null && parsed.active_player === player
          ? [
              {
                highlight: 'PhaseNeutral',
                label_vi: inChain ? 'Bỏ qua Chuỗi' : 'Chuyển Pha',
                action: inChain ? 'PassChain' : 'AdvancePhase',
              },
            ]
          : [];
      return {
        player,
        in_chain: inChain,
        has_chain_responses: false,
        actions,
        chain_responses: [],
      };
    },
  );
}

/** Choose the next deterministic legal Yu-Gi-Oh! AI move (`Novice` / `Chemist` / `Professor`). */
export async function duelAiChoose(
  state: DuelState | string,
  difficulty: TcgDifficulty = 'Chemist',
): Promise<DuelAiChooseResult> {
  const stateJson = typeof state === 'string' ? state : JSON.stringify(state);
  return callWasmOrFallback<DuelAiChooseResult>(
    'duel_ai_choose',
    [stateJson, difficulty],
    () => {
      const parsed: DuelState =
        typeof state === 'string' ? (JSON.parse(state) as DuelState) : state;
      return {
        player: parsed.chain_priority_player ?? parsed.active_player,
        difficulty,
        action: parsed.chain_stack.length > 0 ? 'PassChain' : 'AdvancePhase',
      };
    },
  );
}

// ============================================================================
// v4.5 CROSS-MODE UNIFIED VAULT & CARD-TO-MOBA SKILL FORGE API
// ============================================================================

const CORE_ELEMENT_TO_HERO_FALLBACK: Record<string, string> = {
  elem_011_na: 'hero_na_brawler',
  elem_026_fe: 'hero_fe_warden',
  elem_017_cl: 'hero_cl_toxic',
  elem_029_cu: 'hero_cu_striker',
  elem_013_al: 'hero_al_vanguard',
  elem_008_o: 'hero_o_arsonist',
  elem_001_h: 'hero_h_scout',
  elem_056_ba: 'hero_ba_titan',
  elem_006_c: 'hero_c_mage',
  elem_016_s: 'hero_s_assassin',
  elem_020_ca: 'hero_ca_tank',
  elem_007_n: 'hero_n_marksman',
};

const SLOT_BUDGET_FALLBACK: Record<SkillSlot, number> = {
  Q: 100,
  W: 110,
  E: 120,
  R: 220,
};

/** Deprecated legacy hook (returns empty array; skill forge removed). */
export async function synergyHeroKits(): Promise<HeroKitSpec[]> {
  return [];
}

/** Deprecated legacy hook (returns empty array; skill forge removed). */
export async function synergySkillBlueprints(): Promise<MobaSkillBlueprint[]> {
  return [];
}

/** Return the Shared Element Mastery Lv.1–10 cross-mode unlock table. */
export async function synergyMasteryTable(): Promise<MasteryLevelReward[]> {
  return callWasmOrFallback<MasteryLevelReward[]>('synergy_mastery_table', [], () => []);
}

/** Compute sorted MOBA Hero IDs unlocked automatically from owned Element Unit cards. */
export async function synergyUnlockedHeroes(
  ownedCards: string[] | string,
): Promise<string[]> {
  const ownedJson = typeof ownedCards === 'string' ? ownedCards : JSON.stringify(ownedCards);
  return callWasmOrFallback<string[]>('synergy_unlocked_heroes', [ownedJson], () => {
    const arr: string[] =
      typeof ownedCards === 'string' ? (JSON.parse(ownedCards) as string[]) : ownedCards;
    const set = new Set<string>();
    for (const cid of arr) {
      if (CORE_ELEMENT_TO_HERO_FALLBACK[cid]) {
        set.add(CORE_ELEMENT_TO_HERO_FALLBACK[cid]);
      } else {
        const match = /^elem_\d{3}_([a-z]{1,2})$/i.exec(cid);
        if (match) {
          set.add(`hero_elem_${match[1].toLowerCase()}`);
        }
      }
    }
    return Array.from(set).sort();
  });
}

/** Deprecated legacy hook (returns empty array; skill forge removed). */
export async function synergyCompatibleCards(
  _heroElement: string,
  _ownedCards: string[] | string,
): Promise<MobaSkillBlueprint[]> {
  return [];
}

/** Deprecated legacy hook (skill forge removed; returns deterministic placeholder summary). */
export async function synergyCompileSkill(
  heroElement: string,
  slot: SkillSlot,
  cardId: string,
  _ownedCards: string[] | string,
): Promise<CompiledMobaSkill> {
  const budget = SLOT_BUDGET_FALLBACK[slot];
  return {
    card_id: cardId,
    slot,
    name_vi: cardId,
    formula: heroElement,
    chemical_tag: heroElement,
    delivery: 'LineSkillshot',
    primitives: ['ReactionChainDetonate'],
    damage: slot === 'R' ? 180 : 75,
    scaling_ratio: slot === 'R' ? 0.85 : 0.55,
    cooldown_secs: slot === 'R' ? 60 : 7,
    mana_cost: slot === 'R' ? 100 : 45,
    range: slot === 'R' ? 720 : 600,
    cc_duration_secs: 0.5,
    shield_amount: 0,
    heal_amount: 0,
    computed_power_budget: Math.min(budget, Math.round(budget * 0.85)),
    max_slot_budget: budget,
  };
}

/** Strictly validate a custom Hero `CompiledSkillLoadout` locally against ownership & Balance Guard. */
export async function synergyValidateLoadout(
  _heroId: string,
  loadout: CompiledSkillLoadout | string,
  ownedCards: string[] | string,
): Promise<SkillLoadoutValidationResult> {
  try {
    const parsed: CompiledSkillLoadout =
      typeof loadout === 'string' ? (JSON.parse(loadout) as CompiledSkillLoadout) : loadout;
    const owned: string[] =
      typeof ownedCards === 'string' ? (JSON.parse(ownedCards) as string[]) : ownedCards;
    const ownedSet = new Set(owned);
    const seen = new Set<string>();
    const slots: Array<[SkillSlot, CompiledMobaSkill | null]> = [
      ['Q', parsed.q],
      ['W', parsed.w],
      ['E', parsed.e],
      ['R', parsed.r],
    ];
    for (const [slot, sk] of slots) {
      if (!sk) continue;
      if (!ownedSet.has(sk.card_id)) {
        return {
          valid: false,
          error_code: 'CARD_NOT_OWNED',
          error_message: `Player does not own card '${sk.card_id}'`,
        };
      }
      if (seen.has(sk.card_id)) {
        return {
          valid: false,
          error_code: 'DUPLICATE_CARD_IN_LOADOUT',
          error_message: `Duplicate card '${sk.card_id}'`,
        };
      }
      seen.add(sk.card_id);
      if (sk.computed_power_budget > SLOT_BUDGET_FALLBACK[slot]) {
        return {
          valid: false,
          error_code: 'POWER_BUDGET_EXCEEDED',
          error_message: `Slot ${slot} budget exceeded`,
        };
      }
    }
    return { valid: true };
  } catch (err) {
    return {
      valid: false,
      error_code: 'INVALID_LOADOUT_JSON',
      error_message: err instanceof Error ? err.message : 'Invalid loadout JSON',
    };
  }
}

// ============================================================================
// v4.5 PRO MOBA 2.5D LOADOUT, SKILL CAST, QUICK-BUY & SUMMONER SPELL API
// ============================================================================

/** Return the 18 v4.5 Tier 1->2->3 Branching MOBA Chemical Items catalog. */
export async function mobaBranchingItems(): Promise<BranchingItemDef[]> {
  return callWasmOrFallback<BranchingItemDef[]>('get_moba_branching_items', [], () => []);
}

/** Legacy compatibility shim (skill forge removed). */
export async function mobaEquipLoadout(
  state: MobaMatchState | string,
  heroId: string,
  loadout: CompiledSkillLoadout | { loadout: CompiledSkillLoadout; owned_cards?: string[] } | string,
): Promise<MobaMatchState> {
  const parsedState: MobaMatchState =
    typeof state === 'string' ? (JSON.parse(state) as MobaMatchState) : { ...state };
  const parsed = typeof loadout === 'string' ? JSON.parse(loadout) : loadout;
  const resolvedLoadout: CompiledSkillLoadout =
    parsed && typeof parsed === 'object' && 'loadout' in parsed ? parsed.loadout : parsed;
  parsedState.heroes = parsedState.heroes.map((h) =>
    h.id === heroId ? { ...h, equipped_loadout: resolvedLoadout } : h,
  );
  return parsedState;
}

/** Legacy compatibility shim (skill forge removed). */
export async function mobaCastForgedSkill(
  state: MobaMatchState | string,
  heroId: string,
  slot: SkillSlot,
  _tx: number,
  _ty: number,
): Promise<MobaCastForgedSkillResult> {
  const parsedState: MobaMatchState =
    typeof state === 'string' ? (JSON.parse(state) as MobaMatchState) : { ...state };
  const hero = parsedState.heroes.find((h) => h.id === heroId);
  const slotKey = slot.toLowerCase() as 'q' | 'w' | 'e' | 'r';
  const sk = hero?.equipped_loadout?.[slotKey] ?? null;
  return {
    state: parsedState,
    result: {
      hero_id: heroId,
      slot,
      card_id: sk?.card_id ?? 'fallback_skill',
      skill_name_vi: sk?.name_vi ?? `Kỹ năng ${slot}`,
      projectile_id: null,
      instant_damage_total: 0,
      shield_granted: sk?.shield_amount ?? 0,
      heal_granted: sk?.heal_amount ?? 0,
      reactions: [],
      tower_aggro_swapped: false,
    },
  };
}

/** Compute top-4 1-Tap Quick-Buy branching item recommendations for `heroId`. */
export async function mobaQuickBuy(
  state: MobaMatchState | string,
  heroId: string,
): Promise<QuickBuyOption[]> {
  const stateJson = typeof state === 'string' ? state : JSON.stringify(state);
  return callWasmOrFallback<QuickBuyOption[]>(
    'moba_quick_buy',
    [stateJson, heroId],
    () => [],
  );
}

/** Purchase a Chemical Item (Tier 1->2->3 Branching or core 11 items) for `heroId`. */
export async function mobaBuyItem(
  state: MobaMatchState | string,
  heroId: string,
  itemId: string,
): Promise<MobaBuyItemResult> {
  const stateJson = typeof state === 'string' ? state : JSON.stringify(state);
  return callWasmOrFallback<MobaBuyItemResult>(
    'moba_buy_item',
    [stateJson, heroId, itemId],
    () => {
      const parsedState: MobaMatchState =
        typeof state === 'string' ? (JSON.parse(state) as MobaMatchState) : { ...state };
      return { state: parsedState, item_id: itemId, gold_spent: 0 };
    },
  );
}

/** Cast a Summoner Spell (`Flash`, `Heal`, `Cleanse`, `Smite`, `Ignite`) toward `(tx, ty)`. */
export async function mobaCastSummoner(
  state: MobaMatchState | string,
  heroId: string,
  spell: SummonerSpell | string,
  tx: number,
  ty: number,
): Promise<MobaCastSummonerResult> {
  const stateJson = typeof state === 'string' ? state : JSON.stringify(state);
  return callWasmOrFallback<MobaCastSummonerResult>(
    'moba_cast_summoner',
    [stateJson, heroId, spell, tx, ty],
    () => {
      const parsedState: MobaMatchState =
        typeof state === 'string' ? (JSON.parse(state) as MobaMatchState) : { ...state };
      const hero = parsedState.heroes.find((h) => h.id === heroId);
      const pos = hero?.pos ?? { x: tx, y: ty };
      return {
        state: parsedState,
        result: {
          spell: (spell as SummonerSpell) || 'Flash',
          hero_id: heroId,
          summary_vi: `Kích hoạt phép bổ trợ ${spell}`,
          damage_dealt: 0,
          heal_amount: 0,
          new_pos: pos,
        },
      };
    },
  );
}

/** Deterministic 8-directional corner-safe A* pathfinding on a `NavGrid`. */
export async function mobaFindPath(
  grid: NavGrid | string,
  sx: number,
  sy: number,
  gx: number,
  gy: number,
): Promise<PathfindingResult> {
  const gridJson = typeof grid === 'string' ? grid : JSON.stringify(grid);
  return callWasmOrFallback<PathfindingResult>(
    'moba_find_path',
    [gridJson, sx, sy, gx, gy],
    () => {
      try {
        const parsedGrid = typeof grid === 'string' ? (JSON.parse(grid) as NavGrid) : grid;
        return fallbackAStar(parsedGrid, Math.trunc(sx), Math.trunc(sy), Math.trunc(gx), Math.trunc(gy));
      } catch {
        return { found: false, path: [], length: 0 };
      }
    },
  );
}

/** Deprecated local validation shim (AI Hero Forge removed). */
export async function validateHeroForge(
  blueprint: HeroForgeBlueprint | string,
): Promise<HeroForgeValidationResult> {
  try {
    const parsed =
      typeof blueprint === 'string' ? (JSON.parse(blueprint) as HeroForgeBlueprint) : blueprint;
    return fallbackValidateHeroForge(parsed);
  } catch (err) {
    return {
      valid: false,
      error_code: 'INVALID_BLUEPRINT_JSON',
      error_message: err instanceof Error ? err.message : 'Invalid JSON',
    };
  }
}

/** Compute 60-120 FPS procedural multi-segment kinematics for Living Dragon Avatar Frame. */
export async function computeDragonSpine(
  timeSec: number,
  cx: number,
  cy: number,
  radius: number,
  segments = 24,
): Promise<DragonSpineFrame> {
  return callWasmOrFallback<DragonSpineFrame>(
    'vfx_dragon_spine',
    [timeSec, cx, cy, radius, segments],
    () => fallbackDragonSpine(timeSec, cx, cy, radius, segments),
  );
}

/** Compute 60-120 FPS 3D-projected Bohr/Quantum electron orbits for Living Avatar Frames. */
export async function computeElectronOrbits(
  timeSec: number,
  cx: number,
  cy: number,
  radius: number,
  shells = 3,
): Promise<ElectronOrbitsFrame> {
  return callWasmOrFallback<ElectronOrbitsFrame>(
    'vfx_electron_orbits',
    [timeSec, cx, cy, radius, shells],
    () => fallbackElectronOrbits(timeSec, cx, cy, radius, shells),
  );
}

/** Retrieve the full cached `elementa-core` catalog bundle in a single Worker round-trip. */
export async function getCoreCatalog(): Promise<CoreCatalogBundle> {
  if (cachedCatalog) {
    return cachedCatalog;
  }
  const bundle = await callWasmOrFallback<CoreCatalogBundle>(
    'get_core_catalog',
    [],
    fallbackEmptyCatalog,
  );
  if (isWasmReady()) {
    cachedCatalog = bundle;
  }
  return bundle;
}

export interface TcgChainLinkInput {
  link_number: number;
  player: number;
  card_id: string;
  card_name_vi: string;
  spell_speed: 1 | 2 | 3;
  element_tag?: string;
  negates_previous?: boolean;
  damage?: number;
  heal?: number;
}

export interface TcgChainResolvedStep {
  link_number: number;
  player: number;
  card_id: string;
  card_name_vi: string;
  negated: boolean;
  effective_damage: number;
  effective_heal: number;
  triggered_reaction_id: string | null;
  balanced_equation: string | null;
}

export interface TcgChainResolveOutput {
  valid: boolean;
  error_message: string | null;
  steps: TcgChainResolvedStep[];
  reactions_triggered: string[];
}

export interface ChemicalReactionValidationResult {
  valid: boolean;
  reactants: string[];
  matched_count: number;
  primary_reaction: CoreChemicalReaction | null;
  stoichiometry_verified: boolean;
}

export interface MobaCollisionEntity {
  id: string;
  team: string;
  pos: { x: number; y: number };
  radius: number;
  prev_pos?: { x: number; y: number };
}

export interface MobaCollisionPair {
  source_id: string;
  target_id: string;
  distance: number;
  penetration: number;
  normal: { x: number; y: number };
}

export interface MobaSkillRangeInput {
  caster_pos: { x: number; y: number };
  caster_team: string;
  aim_pos: { x: number; y: number };
  shape: 'circle' | 'line' | 'cone';
  range: number;
  radius_or_width: number;
  cone_angle_deg?: number;
  base_damage?: number;
  damage_kind?: DamageKind;
  armor_pen_pct?: number;
  targets: Array<{
    id: string;
    team: string;
    pos: { x: number; y: number };
    radius: number;
    armor?: number;
    magic_resist?: number;
    elemental_status?: string;
  }>;
}

export interface MobaSkillRangeResult {
  clamped_cast_pos: { x: number; y: number };
  in_range: boolean;
  hit_targets: Array<{
    id: string;
    distance_from_caster: number;
    predicted_damage: number;
  }>;
}

export interface MobaReactionCalcInput {
  actor_element: string;
  target_element_or_status: string;
  field_condition?: string;
  caster_ap?: number;
}

export interface MobaReactionCalcResult {
  triggered: boolean;
  reaction_id: string | null;
  reaction_name_vi: string | null;
  balanced_equation: string | null;
  bonus_aoe_damage: number;
  true_damage: number;
  heal_and_cleanse: number;
  shield_granted: number;
  stun_seconds: number;
  knockback_units: number;
  applied_status: string | null;
  vfx_tag: string | null;
}

export interface SynergyStatusOutput {
  unlocked_heroes: string[];
  unlocked_passives: string[];
  unlocked_skins: string[];
  milestone_unlocks: Array<{
    symbol: string;
    level: number;
    milestone_key: string;
    rare_tcg_card_id: string | null;
    signature_fx_id: string | null;
    bonus_elc: number;
    bonus_dust: number;
  }>;
}

/** Validate Spell Speed progression and resolve a TCG Chain in strict LIFO order off-thread. */
export async function tcgResolveChain(links: TcgChainLinkInput[]): Promise<TcgChainResolveOutput> {
  return callWasmOrFallback<TcgChainResolveOutput>(
    'tcg_resolve_chain',
    [JSON.stringify(links)],
    () => {
      const steps: TcgChainResolvedStep[] = [];
      for (let i = links.length - 1; i >= 0; i--) {
        const l = links[i];
        steps.push({
          link_number: l.link_number,
          player: l.player,
          card_id: l.card_id,
          card_name_vi: l.card_name_vi,
          negated: false,
          effective_damage: l.damage ?? 0,
          effective_heal: l.heal ?? 0,
          triggered_reaction_id: null,
          balanced_equation: null,
        });
      }
      return { valid: true, error_message: null, steps, reactions_triggered: [] };
    },
  );
}

/** Validate whether reactant symbols/formulas trigger a balanced chemical reaction in WASM. */
export async function validateChemicalReaction(
  reactants: string[],
  fieldCondition = '',
): Promise<ChemicalReactionValidationResult> {
  return callWasmOrFallback<ChemicalReactionValidationResult>(
    'validate_chemical_reaction',
    [JSON.stringify(reactants), fieldCondition],
    () => ({
      valid: false,
      reactants,
      matched_count: 0,
      primary_reaction: null,
      stoichiometry_verified: false,
    }),
  );
}

/** Off-thread MOBA circle & swept-segment collision batch check. */
export async function mobaCheckCollisions(
  sources: MobaCollisionEntity[],
  targets: MobaCollisionEntity[],
  ignoreSameTeam = true,
): Promise<{ hits: MobaCollisionPair[] }> {
  return callWasmOrFallback<{ hits: MobaCollisionPair[] }>(
    'moba_check_collisions',
    [JSON.stringify({ sources, targets, ignore_same_team: ignoreSameTeam })],
    () => {
      const hits: MobaCollisionPair[] = [];
      for (const s of sources) {
        for (const t of targets) {
          if (ignoreSameTeam && s.team && s.team === t.team) continue;
          const dx = t.pos.x - s.pos.x;
          const dy = t.pos.y - s.pos.y;
          const dist = Math.hypot(dx, dy);
          const sum = s.radius + t.radius;
          if (dist <= sum) {
            hits.push({
              source_id: s.id,
              target_id: t.id,
              distance: dist,
              penetration: sum - dist,
              normal: dist > 0 ? { x: dx / dist, y: dy / dist } : { x: 1, y: 0 },
            });
          }
        }
      }
      return { hits };
    },
  );
}

/** Off-thread MOBA skill range & AoE shape hit evaluation. */
export async function mobaEvaluateSkillRange(
  input: MobaSkillRangeInput,
): Promise<MobaSkillRangeResult> {
  return callWasmOrFallback<MobaSkillRangeResult>(
    'moba_evaluate_skill_range',
    [JSON.stringify(input)],
    () => ({ clamped_cast_pos: input.aim_pos, in_range: true, hit_targets: [] }),
  );
}

/** Off-thread MOBA inter-hero elemental reaction calculator. */
export async function mobaCalculateReaction(
  input: MobaReactionCalcInput,
): Promise<MobaReactionCalcResult> {
  return callWasmOrFallback<MobaReactionCalcResult>(
    'moba_calculate_reaction',
    [JSON.stringify(input)],
    () => ({
      triggered: false,
      reaction_id: null,
      reaction_name_vi: null,
      balanced_equation: null,
      bonus_aoe_damage: 0,
      true_damage: 0,
      heal_and_cleanse: 0,
      shield_granted: 0,
      stun_seconds: 0,
      knockback_units: 0,
      applied_status: null,
      vfx_tag: null,
    }),
  );
}

/** Off-thread Cross-Mode Synergy unlock evaluator from owned card counts & mastery XP. */
export async function computeSynergyStatus(
  ownedCounts: Record<string, number>,
  masteryXp: Record<string, number> = {},
): Promise<SynergyStatusOutput> {
  return callWasmOrFallback<SynergyStatusOutput>(
    'synergy_status',
    [JSON.stringify(ownedCounts), JSON.stringify(masteryXp)],
    () => ({
      unlocked_heroes: [],
      unlocked_passives: [],
      unlocked_skins: [],
      milestone_unlocks: [],
    }),
  );
}

/** Convenience singleton namespace exporting all WASM bridge operations. */
export const wasmBridge = {
  initWasm,
  isWasmReady,
  getWasmRuntimeMode,
  disposeWasmWorker,
  fuzzySearch,
  resolveReaction,
  validateChemicalReaction,
  tcgNewMatch,
  tcgApplyAction,
  tcgAiChooseMove,
  tcgResolveChain,
  tcgTowerFloor,
  mobaNewMatch,
  mobaStep,
  mobaFindPath,
  mobaCheckCollisions,
  mobaEvaluateSkillRange,
  mobaCalculateReaction,
  mobaBranchingItems,
  mobaEquipLoadout,
  mobaCastForgedSkill,
  mobaQuickBuy,
  mobaBuyItem,
  mobaCastSummoner,
  duelStarterDecks,
  duelSpecialCards,
  duelCardProfile,
  duelNewMatch,
  duelApplyAction,
  duelLegalActions,
  duelAiChoose,
  synergyHeroKits,
  synergySkillBlueprints,
  synergyMasteryTable,
  synergyUnlockedHeroes,
  synergyCompatibleCards,
  synergyCompileSkill,
  synergyValidateLoadout,
  computeSynergyStatus,
  validateHeroForge,
  computeDragonSpine,
  computeElectronOrbits,
  getCoreCatalog,
};

export default wasmBridge;
