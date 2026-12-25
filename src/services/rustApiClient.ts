// Strict TypeScript REST client for ELEMENTA v4.0 / v4.5 Rust Axum Backend
// Supports JWT auth (`elementa_v4_jwt`), automatic UUID idempotency keys,
// 403 Ownership Lock surfacing, `/healthz` auto-detection, and offline WASM/localStorage fallbacks.

import wasmBridge, {
  type CardRarity,
  type CoreChemicalReaction,
  type CoreElement,
  type CorePresetDeck,
  type CoreTcgCard,
  type ElementFamily,
  type FuzzySearchHit,
  type HeroForgeBlueprint,
  type TcgAction,
  type TcgMatchState,
} from './wasmBridge';

// ============================================================================
// CONSTANTS & ERROR TYPE
// ============================================================================

export const RUST_JWT_STORAGE_KEY = 'elementa_v4_jwt';
const LOCAL_SKILL_LOADOUTS_KEY = 'elementa_v45_skill_loadouts';
const LOCAL_ELEMENT_VAULT_KEY = 'elementa_v45_element_vault';

/** Default starter cosmetics every player may equip without purchase (matches Rust `models.rs`). */
export const DEFAULT_FREE_COSMETIC_IDS: readonly string[] = [
  'theme_default',
  'playmat_default',
  'cardback_default',
  'frame_default',
  'skin_default',
  'fx_recall_default',
  'fx_kill_default',
  'title_default',
  'banner_default',
  'emote_default',
  'audio_default',
] as const;

export function isDefaultFreeCosmetic(itemId: string): boolean {
  return DEFAULT_FREE_COSMETIC_IDS.includes(itemId);
}

export class RustApiError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly isOwnershipLock: boolean;
  public readonly isOffline: boolean;
  public readonly isUnauthorized: boolean;

  constructor(options: {
    status: number;
    code: string;
    message: string;
    isOffline?: boolean;
  }) {
    super(options.message);
    this.name = 'RustApiError';
    this.status = options.status;
    this.code = options.code;
    this.isOffline = Boolean(options.isOffline);
    this.isUnauthorized = options.status === 401;
    this.isOwnershipLock =
      options.status === 403 &&
      (options.code === 'ITEM_NOT_OWNED' || options.code === 'CARD_NOT_OWNED');
  }
}

// ============================================================================
// SHARED DOMAIN & API DTO TYPES (MATCHING `crates/elementa-server/src/*.rs`)
// ============================================================================

export type UserRole = 'user' | 'moderator' | 'admin' | 'super_admin';

export type CosmeticSlot =
  | 'theme'
  | 'playmat'
  | 'card_back'
  | 'avatar_frame'
  | 'moba_skin'
  | 'recall_fx'
  | 'kill_fx'
  | 'title'
  | 'banner'
  | 'emote_pack'
  | 'audio_pack';

export interface EquippedCosmetics {
  theme: string;
  playmat: string;
  card_back: string;
  avatar_frame: string;
  moba_skin: string;
  recall_fx: string;
  kill_fx: string;
  title: string;
  banner: string;
  emote_pack: string;
  audio_pack: string;
}

export type QuestCadence = 'Daily' | 'Weekly';

export interface QuestProgress {
  quest_id: string;
  cadence: QuestCadence;
  title_vi: string;
  metric_key: string;
  progress: number;
  target: number;
  reward_elc: number;
  reward_dust: number;
  reward_xp: number;
  claimed: boolean;
}

export interface SavedDeck {
  id: string;
  name: string;
  card_ids: string[];
  updated_at: string;
}

export interface PublicUser {
  id: string;
  email: string;
  display_name: string;
  role: UserRole;
  banned: boolean;
  ban_reason: string | null;
  muted_until: string | null;
  elc: number;
  atm: number;
  atom_dust: number;
  xp: number;
  level: number;
  pity_counter: number;
  pack_pity_counters?: Record<string, number>;
  owned_cards: Record<string, number>;
  owned_items: string[];
  unlocked_heroes?: string[];
  unlocked_skins?: string[];
  unlocked_passives?: string[];
  unlocked_signature_fx?: string[];
  claimed_mastery_milestones?: string[];
  element_mastery_xp?: Record<string, number>;
  warnings?: UserWarning[];
  equipped: EquippedCosmetics;
  decks: SavedDeck[];
  unlocked_elements: number[];
  claimed_dex_groups: string[];
  quests: QuestProgress[];
  quest_milestones_claimed: number[];
  checkin_streak: number;
  last_checkin_date: string | null;
  last_spin_date: string | null;
  tower_floor: number;
  tower_best_floor: number;
  rank_mmr: number;
  rank_tier: string;
  win_streak: number;
  wins: number;
  losses: number;
  tutorialCompleted?: boolean;
  tutorialCompletedAt?: string | null;
  created_at: string;
  updated_at: string;
}

export interface AuthResponse {
  token: string;
  user: PublicUser;
}

export interface MeResponse {
  user: PublicUser;
}

export interface RewardBundle {
  elc: number;
  atm: number;
  atom_dust: number;
  cards: string[];
  items: string[];
}

export interface EconomyTransaction {
  id: string;
  user_id: string;
  idempotency_key: string;
  kind: string;
  delta_elc: number;
  delta_atm: number;
  delta_dust: number;
  balance_elc: number;
  balance_atm: number;
  balance_dust: number;
  ref_id: string | null;
  note: string;
  created_at: string;
}

export interface BoosterDropRates {
  common_bps: number;
  rare_bps: number;
  epic_bps: number;
  legendary_bps: number;
  mythic_bps: number;
}

export interface BoosterOpenResult {
  pack_id: string;
  cards: string[];
  rarities: CardRarity[];
  pity_triggered: boolean;
  fakeOutUpgrade?: boolean;
  fake_out_upgrade?: boolean;
  new_pity_counter: number;
}

export type ShopCurrency = 'Atoms' | 'QuantumCrystals' | 'AtomDust';

export type ShopCategory =
  | 'BoosterPack'
  | 'UiTheme'
  | 'InteractivePlaymat'
  | 'AnimatedCardBack'
  | 'MobaSkin'
  | 'RecallKillFx'
  | 'LivingAvatarFrame'
  | 'Title'
  | 'Banner'
  | 'Emote'
  | 'AudioPack';

export interface ShopCatalogItem {
  id: string;
  name_vi: string;
  name_en: string;
  category: ShopCategory | string;
  rarity: CardRarity;
  currency: ShopCurrency;
  base_price?: number;
  price: number;
  description_vi: string;
  css_or_vfx_key: string;
}

export interface RankTierInfo {
  tier: number;
  name_vi: string;
  name_en: string;
  min_elo: number;
  season_atoms?: number;
  season_crystals?: number;
}

export interface PeriodicDexMilestone {
  family: ElementFamily;
  required_count: number;
  reward_atoms: number;
  reward_dust: number;
  unlock_title_vi: string;
}

export interface CatalogSummaryResponse {
  summary: Record<string, unknown>;
  atom_dust_table: Array<Record<string, unknown>>;
  rank_tiers: RankTierInfo[];
  dex_milestones: PeriodicDexMilestone[];
}

export interface ShopCatalogResponse {
  count: number;
  items: ShopCatalogItem[];
  standard_drop_rates: BoosterDropRates;
  quantum_drop_rates: BoosterDropRates;
  x2_reward_event: boolean;
  x2_event_label: string;
}

export interface ShopBuyResponse {
  item: ShopCatalogItem;
  quantity: number;
  total_cost: number;
  idempotent_replay: boolean;
  transaction: EconomyTransaction;
  user: PublicUser;
}

export interface OpenPackResponse {
  pack_id: string;
  count: number;
  packs: BoosterOpenResult[];
  fakeOutUpgrade?: boolean;
  fake_out_upgrade?: boolean;
  duplicate_dust_gained: number;
  duplicate_shards_gained?: number;
  duplicate_conversions?: Array<{ card_id: string; rarity: CardRarity; shards_gained: number }>;
  pity_counter: number;
  pity_threshold?: number;
  pack_pity_counters?: Record<string, number>;
  drop_rates_used?: BoosterDropRates;
  idempotent_replay: boolean;
  transaction: EconomyTransaction;
  user: PublicUser;
}

export interface PackPityInfo {
  pack_id: string;
  name_vi: string;
  current_pity: number;
  pity_threshold: number;
  remaining_to_guarantee: number;
  drop_rates: BoosterDropRates;
}

export interface PityStatusResponse {
  global_pity_counter: number;
  pity_threshold: number;
  packs: PackPityInfo[];
}

export interface UserWarning {
  id: string;
  reason: string;
  issued_by: string;
  created_at: string;
}

export interface MatchSnapshotRecord {
  id: string;
  user_id: string;
  match_id: string;
  mode: 'tcg' | 'moba' | string;
  turn_or_tick: number;
  state: unknown;
  metadata?: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

export interface SaveSnapshotInput {
  match_id: string;
  mode: 'tcg' | 'moba';
  turn_or_tick: number;
  state: unknown;
  metadata?: Record<string, unknown>;
}

export interface MatchReplaySummary {
  id: string;
  match_id: string;
  user_id: string;
  display_name: string;
  mode: 'tcg' | 'moba' | string;
  title: string;
  opponent_name: string;
  result: 'win' | 'loss' | 'draw' | string;
  duration_secs: number;
  format: 'json' | 'binary_b64' | string;
  event_count: number;
  summary?: Record<string, unknown>;
  is_public: boolean;
  created_at: string;
}

export interface MatchReplayRecord extends Omit<MatchReplaySummary, 'event_count'> {
  events: unknown;
}

export interface SaveReplayInput {
  match_id?: string;
  mode: 'tcg' | 'moba';
  title?: string;
  opponent_name?: string;
  result?: 'win' | 'loss' | 'draw';
  duration_secs?: number;
  format?: 'json' | 'binary_b64';
  events: unknown;
  summary?: Record<string, unknown>;
  is_public?: boolean;
}

export interface MatchHistoryRecord {
  id: string;
  match_id: string;
  mode: 'tcg' | 'moba' | string;
  ranked: boolean;
  player_ids: string[];
  winner_id: string | null;
  summary: Record<string, unknown>;
  started_at: string;
  ended_at: string;
}

export interface MatchmakingStartInput {
  game_mode: 'tcg' | 'moba';
  queue_type: 'ai' | 'ranked' | 'casual' | 'custom';
  ai_difficulty?: 'easy' | 'medium' | 'hard' | 'master';
  moba_format?: '3v3' | '5v5';
  hero_id?: string;
  deck_card_ids?: string[];
  auto_bot_fill?: boolean;
  bot_timeout_secs?: number;
  room_name?: string;
}

export interface BroadcastBanner {
  id: string;
  message: string;
  severity: 'info' | 'warning' | 'event' | 'maintenance' | string;
  created_by: string;
  created_at: string;
  expires_at: string | null;
}

export interface CardBalanceOverride {
  atk?: number | null;
  hp?: number | null;
  electron_cost?: number | null;
}

export interface HeroBalanceOverride {
  max_hp?: number | null;
  attack_damage?: number | null;
  ability_power?: number | null;
  armor?: number | null;
  magic_resist?: number | null;
  move_speed?: number | null;
  skill_cooldown_mult?: number | null;
}

export interface LiveCardRecord {
  id: string;
  name_vi: string;
  name_en?: string;
  symbol_or_formula: string;
  kind: string;
  rarity: string;
  electron_cost: number;
  atk: number;
  hp: number;
  atomic_number?: number | null;
  family?: string | null;
  chemical_tag?: string;
  passive_vi?: string;
  educational_note_vi?: string;
  active?: boolean;
  updated_at?: string;
}

export interface LiveDeckRecord {
  id: string;
  owner_id?: string | null;
  name_vi: string;
  name_en?: string;
  archetype: string;
  description_vi?: string;
  card_ids: string[];
  extra_card_ids?: string[];
  active?: boolean;
  updated_at?: string;
}

export interface LiveHeroRecord {
  id: string;
  symbol: string;
  name_vi: string;
  name_en?: string;
  role: string;
  max_hp: number;
  max_mana: number;
  attack_damage: number;
  ability_power: number;
  armor: number;
  magic_resist: number;
  move_speed: number;
  attack_range: number;
  skills?: unknown;
  active?: boolean;
  updated_at?: string;
}

export interface LiveShopItemRecord {
  id: string;
  name_vi: string;
  name_en?: string;
  category: string;
  rarity: string;
  currency: 'Atoms' | 'QuantumCrystals' | 'AtomDust' | string;
  price: number;
  description_vi?: string;
  css_or_vfx_key?: string;
  active?: boolean;
  updated_at?: string;
}

export interface GiftcodeRedemption {
  id: string;
  code: string;
  user_id: string;
  redemption_seq: number;
  user_email: string;
  display_name: string;
  redeemed_at: string;
}

export interface AdminMetricsResponse {
  timestamp: string;
  online_ccu: number;
  ccu: number;
  active_matches: number;
  active_rooms: number;
  api_avg_latency_ms: number;
  ws_avg_latency_ms: number;
  total_api_requests: number;
  total_ws_messages: number;
  uptime_secs: number;
  storage_backend: string;
  storage_health?: HealthzResponse['storage_health'];
  active_broadcast: BroadcastBanner | null;
  economy: EconomyStats;
}

export interface AdminInspectUserResponse {
  user: PublicUser;
  inventory: {
    owned_cards: Record<string, number>;
    owned_items: string[];
    unlocked_heroes: string[];
    unlocked_skins: string[];
    unlocked_passives: string[];
    unlocked_signature_fx: string[];
    decks: SavedDeck[];
  };
  warnings: UserWarning[];
  recent_transactions: EconomyTransaction[];
  match_history: MatchHistoryRecord[];
  replays_count: number;
  has_active_snapshot: boolean;
}

export interface SynergySyncResponse {
  synced: boolean;
  newly_unlocked_heroes: string[];
  newly_unlocked_passives: string[];
  newly_unlocked_skins: string[];
  newly_granted_cards: string[];
  newly_granted_fx: string[];
  newly_claimed_milestones: string[];
  rewards_applied: RewardBundle;
  status: ElementVaultResponse & {
    unlocked_heroes?: string[];
    unlocked_passives?: string[];
    unlocked_skins?: string[];
    unlocked_signature_fx?: string[];
    claimed_mastery_milestones?: string[];
  };
  user: PublicUser;
}

export interface EquipResponse {
  equipped: EquippedCosmetics;
  user: PublicUser;
}

export interface CraftCardResponse {
  card_id: string;
  dust_spent: number;
  transaction: EconomyTransaction;
  user: PublicUser;
}

export interface DisenchantCardResponse {
  card_id: string;
  quantity: number;
  dust_gained: number;
  transaction: EconomyTransaction;
  user: PublicUser;
}

export interface DecksResponse {
  decks: SavedDeck[];
  presets: CorePresetDeck[];
}

export interface SaveDeckResponse {
  deck: SavedDeck;
  decks: SavedDeck[];
}

export interface CheckinResponse {
  streak: number;
  date: string;
  multiplier: number;
  rewards: {
    elc: number;
    atm: number;
    atom_dust: number;
    bonus_cards: string[];
  };
  user: PublicUser;
}

export interface QuestMilestoneView {
  threshold: number;
  eligible: boolean;
  claimed: boolean;
  rewards: { elc: number; atm: number; atom_dust: number };
}

export interface QuestsResponse {
  completion_pct: number;
  quests: QuestProgress[];
  milestones: QuestMilestoneView[];
}

export interface ClaimQuestResponse {
  quest_id?: string;
  milestone?: number;
  rewards: { elc: number; atm?: number; atom_dust: number; xp?: number };
  user: PublicUser;
}

export interface ClaimAllQuestsResponse {
  claimed_quests: string[];
  claimed_milestones: number[];
  rewards: { elc: number; atm: number; atom_dust: number; xp: number };
  user: PublicUser;
}

export interface LuckySpinSlice {
  id: string;
  label_vi: string;
  weight: number;
  atoms: number;
  atom_dust: number;
  quantum_crystals: number;
  pack_id: string | null;
}

export interface DailySpinResponse {
  slice: LuckySpinSlice;
  multiplier: number;
  rewards: {
    elc: number;
    atm: number;
    atom_dust: number;
    bonus_cards: string[];
  };
  user: PublicUser;
}

export interface FlashLabClientQuestion {
  id: string;
  prompt_vi: string;
  choices: [string, string, string, string];
  difficulty: number;
}

export interface FlashLabStartResponse {
  session_id: string;
  duration_secs: number;
  expires_at: string;
  questions: FlashLabClientQuestion[];
}

export interface FlashLabAnswerInput {
  question_id: string;
  choice_index: number;
}

export interface FlashLabGradedItem {
  question_id: string;
  correct: boolean;
  correct_index: number;
  explanation_vi: string;
}

export interface FlashLabSubmitResponse {
  correct_count: number;
  total_questions: number;
  graded: FlashLabGradedItem[];
  rewards: { elc: number; atom_dust: number; xp: number };
  user: PublicUser;
}

export interface DexClaimResponse {
  family: ElementFamily;
  unlocked_title_id: string;
  unlocked_title_vi: string;
  rewards: { elc: number; atm: number; atom_dust: number };
  user: PublicUser;
}

export interface TowerStartResponse {
  run: Record<string, unknown>;
  boss: Record<string, unknown>;
  match_state: TcgMatchState;
}

export interface TowerActionResponse {
  player_outcome: Record<string, unknown>;
  ai_events: Array<Record<string, unknown>>;
  run: Record<string, unknown>;
  match_state: TcgMatchState;
  floor_reward_elc: number;
  user: PublicUser;
}

export interface TowerPickRewardResponse {
  run: Record<string, unknown>;
  boss: Record<string, unknown>;
  match_state: TcgMatchState;
}

export interface MatchRewardInput {
  mode: 'tcg' | 'moba' | 'ranked' | 'blitz';
  won: boolean;
  reactions_triggered?: number;
  fusions_synthesized?: number;
  valence_boosts?: number;
  idempotency_key?: string;
}

export interface MatchRewardResponse {
  won: boolean;
  ranked_up: boolean;
  new_rank_tier: string;
  win_streak: number;
  idempotent_replay: boolean;
  rewards: { elc: number; atm: number; atom_dust: number; xp: number };
  user: PublicUser;
}

export interface LeaderboardEntry {
  rank: number;
  user_id: string;
  display_name: string;
  rank_mmr: number;
  rank_tier: string;
  wins: number;
  losses: number;
  win_streak: number;
  tower_best_floor: number;
  equipped_title: string;
  equipped_frame: string;
}

export interface LeaderboardResponse {
  page: number;
  limit: number;
  total: number;
  entries: LeaderboardEntry[];
}

export interface InboxItemView {
  id: string;
  is_global: boolean;
  title: string;
  body: string;
  sender_name: string;
  rewards: RewardBundle;
  claimed: boolean;
  claimed_at: string | null;
  created_at: string;
  expires_at: string | null;
}

export interface InboxResponse {
  count: number;
  unclaimed_count: number;
  items: InboxItemView[];
}

export interface ClaimMailResponse {
  mail_id: string;
  is_global: boolean;
  rewards_applied: RewardBundle;
  transaction: EconomyTransaction;
  user: PublicUser;
}

export interface ClaimAllMailResponse {
  claimed_count: number;
  claimed_mail_ids: string[];
  total_rewards: RewardBundle;
  user: PublicUser;
}

export interface RedeemGiftcodeResponse {
  code: string;
  title: string;
  rewards_applied: RewardBundle;
  transaction: EconomyTransaction;
  user: PublicUser;
}

// --- Admin DTOs ---

export interface GeminiKeySlotStatus {
  index: number;
  masked_key: string;
  healthy: boolean;
  consecutive_failures: number;
  backoff_remaining_secs: number;
  total_requests: number;
  total_errors: number;
  last_error: string | null;
}

export interface GeminiPoolHealth {
  configured: boolean;
  total_keys: number;
  healthy_keys: number;
  backing_off_keys: number;
  slots: GeminiKeySlotStatus[];
}

export interface EconomyStats {
  total_users: number;
  banned_users: number;
  total_elc_circulation: number;
  total_atm_circulation: number;
  total_dust_circulation: number;
  total_transactions: number;
  total_giftcodes: number;
  total_global_mails: number;
}

export interface AdminOverviewResponse {
  storage_backend: string;
  storage_health?: HealthzResponse['storage_health'];
  uptime_secs: number;
  online_ccu: number;
  active_matches: number;
  active_rooms: number;
  api_avg_latency_ms?: number;
  ws_avg_latency_ms?: number;
  total_api_requests?: number;
  total_ws_messages?: number;
  active_broadcast?: BroadcastBanner | null;
  gemini_pool?: GeminiPoolHealth;
  x2_reward_event: boolean;
  x2_event_label: string;
  economy: EconomyStats;
}

export interface AdminListUsersQuery {
  search?: string;
  role?: UserRole | '';
  banned?: boolean;
  page?: number;
  limit?: number;
}

export interface AdminListUsersResponse {
  page: number;
  limit: number;
  total: number;
  users: PublicUser[];
}

export interface AdminCreateUserInput {
  email: string;
  password: string;
  display_name: string;
  role?: UserRole;
  elc?: number;
  atm?: number;
  atom_dust?: number;
}

export interface AdminUpdateUserInput {
  display_name?: string;
  role?: UserRole;
  reset_password?: string;
  banned?: boolean;
  ban_reason?: string;
  muted_until?: string | null;
  mute_minutes?: number;
}

export interface AdminAdjustCurrencyInput {
  mode: 'add' | 'subtract' | 'set';
  elc?: number;
  atm?: number;
  atom_dust?: number;
  note?: string;
}

export interface AdminGrantItemInput {
  action: 'grant' | 'revoke';
  target_type: 'card' | 'hero' | 'skin' | 'theme' | 'avatar_frame' | 'item' | 'element';
  target_id: string;
  quantity?: number;
  note?: string;
}

export interface AdminSendMailInput {
  is_global: boolean;
  target_type?: 'user' | 'rank_tier' | 'all';
  user_ids?: string[];
  rank_tier?: string;
  min_mmr?: number;
  max_mmr?: number;
  title: string;
  body: string;
  rewards?: Partial<RewardBundle>;
  expires_in_hours?: number;
}

export interface GiftcodeRecord {
  code: string;
  title: string;
  rewards: RewardBundle;
  max_uses: number;
  per_user_limit?: number;
  used_count: number;
  active: boolean;
  expires_at: string | null;
  created_by: string;
  created_at: string;
}

export interface AdminListGiftcodesResponse {
  page: number;
  limit: number;
  total: number;
  giftcodes: GiftcodeRecord[];
}

export interface AdminCreateGiftcodeInput {
  code?: string;
  auto_generate?: boolean;
  code_length?: number;
  batch_count?: number;
  prefix?: string;
  title?: string;
  rewards: Partial<RewardBundle>;
  max_uses?: number;
  per_user_limit?: number;
  expires_at?: string;
  expires_in_hours?: number;
}

export interface AdminCreateGiftcodeResponse {
  count: number;
  giftcodes: GiftcodeRecord[];
  csv: string;
}

export interface AdminUpdateGiftcodeInput {
  active?: boolean;
  max_uses?: number;
  expires_at?: string | null;
}

export interface ServerRuntimeConfig {
  x2_reward_event: boolean;
  x2_event_label: string;
  shop_price_overrides: Record<string, number>;
  booster_rate_override: BoosterDropRates | null;
  maintenance_notice: string | null;
  updated_at: string;
}

export interface AdminAuditLog {
  id: string;
  actor_id: string;
  actor_email: string;
  actor_role: UserRole;
  action: string;
  target_id: string | null;
  details: Record<string, unknown>;
  created_at: string;
}

export interface AdminAuditLogsResponse {
  page: number;
  limit: number;
  total: number;
  logs: AdminAuditLog[];
}

export interface HeroForgeResponse {
  blueprint: HeroForgeBlueprint;
  validated: boolean;
  model: string;
}

export interface HealthzResponse {
  status: string;
  service: string;
  version: string;
  storage: string;
  storage_health?: {
    backend: string;
    mongodb_configured: boolean;
    mongodb_connected: boolean;
    degraded: boolean;
    reconnect_attempts: number;
    last_error?: string;
    hint?: string;
  };
  ccu?: number;
  online_ccu?: number;
  active_rooms?: number;
  active_matches?: number;
  api_avg_latency_ms?: number;
  ws_avg_latency_ms?: number;
  total_api_requests?: number;
  uptime_secs: number;
  catalog?: Record<string, unknown>;
}

// --- Cross-Mode v4.5 Skill Loadouts & Element Vault ---

export type MobaSkillKey = 'Q' | 'W' | 'E' | 'R';

export interface CrossModeSkillSlot {
  slot: MobaSkillKey;
  card_id: string;
  reaction_id?: string;
  skill_name_vi: string;
  formula_tag: string;
  cooldown_secs?: number;
}

export interface HeroSkillLoadout {
  hero_symbol: string;
  hero_id: string;
  slots: CrossModeSkillSlot[];
  updated_at: string;
}

export interface ElementVaultEntry {
  atomic_number: number;
  symbol: string;
  unlocked: boolean;
  card_copies: number;
  moba_hero_unlocked: boolean;
  mastery_level: number;
  mastery_xp: number;
}

export interface ElementVaultResponse {
  source: 'server' | 'local';
  entries: ElementVaultEntry[];
  unlocked_count: number;
}

// ============================================================================
// INTERNAL HELPERS
// ============================================================================

function getEnvVar(key: string): string | undefined {
  try {
    const meta = import.meta as unknown as { env?: Record<string, string | undefined> };
    return meta?.env?.[key];
  } catch {
    return undefined;
  }
}

function resolveDefaultBaseUrl(): string {
  const fromRust = getEnvVar('VITE_RUST_API_URL')?.trim();
  if (fromRust) return fromRust.replace(/\/+$/, '');
  const fromApi = getEnvVar('VITE_API_BASE_URL')?.trim();
  if (fromApi) return fromApi.replace(/\/+$/, '');
  return '';
}

function safeStorageGet(key: string): string | null {
  if (typeof window === 'undefined' || typeof window.localStorage === 'undefined') {
    return null;
  }
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeStorageSet(key: string, value: string | null): void {
  if (typeof window === 'undefined' || typeof window.localStorage === 'undefined') {
    return;
  }
  try {
    if (value === null) {
      window.localStorage.removeItem(key);
    } else {
      window.localStorage.setItem(key, value);
    }
  } catch {
    // Ignore storage quota or private mode errors
  }
}

export function generateIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  const rand = Math.random().toString(36).slice(2, 12);
  return `idem-${Date.now()}-${rand}`;
}

function normalizeRewardBundle(partial?: Partial<RewardBundle>): RewardBundle {
  return {
    elc: partial?.elc ?? 0,
    atm: partial?.atm ?? 0,
    atom_dust: partial?.atom_dust ?? 0,
    cards: partial?.cards ?? [],
    items: partial?.items ?? [],
  };
}

function isNetworkFailure(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  const msg = err.message.toLowerCase();
  return (
    err.name === 'TypeError' ||
    msg.includes('failed to fetch') ||
    msg.includes('networkerror') ||
    msg.includes('network request failed') ||
    msg.includes('econnrefused') ||
    msg.includes('load failed')
  );
}

const DEFAULT_STANDARD_DROP_RATES: BoosterDropRates = {
  common_bps: 5500,
  rare_bps: 3000,
  epic_bps: 1100,
  legendary_bps: 350,
  mythic_bps: 50,
};

const DEFAULT_QUANTUM_DROP_RATES: BoosterDropRates = {
  common_bps: 3000,
  rare_bps: 4000,
  epic_bps: 2000,
  legendary_bps: 850,
  mythic_bps: 150,
};

// ============================================================================
// RUST API CLIENT IMPLEMENTATION
// ============================================================================

type UserSubscriber = (user: PublicUser | null) => void;

export class RustApiClient {
  private baseUrl: string;
  private token: string | null;
  private cachedUser: PublicUser | null = null;
  private serverReachable: boolean | null = null;
  private lastHealthCheckMs = 0;
  private readonly userListeners = new Set<UserSubscriber>();

  constructor(baseUrl?: string) {
    this.baseUrl = (baseUrl ?? resolveDefaultBaseUrl()).replace(/\/+$/, '');
    this.token = safeStorageGet(RUST_JWT_STORAGE_KEY);
  }

  public getBaseUrl(): string {
    return this.baseUrl;
  }

  public setBaseUrl(url: string): void {
    this.baseUrl = url.trim().replace(/\/+$/, '');
    this.serverReachable = null;
  }

  public getToken(): string | null {
    return this.token;
  }

  public setToken(token: string | null): void {
    this.token = token;
    safeStorageSet(RUST_JWT_STORAGE_KEY, token);
  }

  public getCachedUser(): PublicUser | null {
    return this.cachedUser;
  }

  public subscribeUser(listener: UserSubscriber): () => void {
    this.userListeners.add(listener);
    return () => {
      this.userListeners.delete(listener);
    };
  }

  private setCachedUser(user: PublicUser | null): void {
    this.cachedUser = user;
    for (const cb of this.userListeners) {
      try {
        cb(user);
      } catch {
        // Isolate subscriber errors
      }
    }
  }

  public isServerReachable(): boolean {
    return this.serverReachable !== false;
  }

  /** Probe `/healthz` with short timeout; caches result for 15s to prevent spam. */
  public async checkHealth(force = false): Promise<HealthzResponse | null> {
    const now = Date.now();
    if (!force && this.serverReachable !== null && now - this.lastHealthCheckMs < 15_000) {
      return this.serverReachable
        ? {
            status: 'ok',
            service: 'elementa-server',
            version: '4.0.0',
            storage: 'cached',
            uptime_secs: 0,
          }
        : null;
    }

    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timeoutId = controller ? setTimeout(() => controller.abort(), 3_500) : null;

    try {
      const res = await fetch(`${this.baseUrl}/healthz`, {
        method: 'GET',
        signal: controller?.signal,
      });
      this.lastHealthCheckMs = Date.now();
      if (!res.ok) {
        this.serverReachable = false;
        return null;
      }
      const data = (await res.json()) as HealthzResponse;
      this.serverReachable = data.status === 'ok' || data.status === 'degraded';
      return data;
    } catch {
      this.lastHealthCheckMs = Date.now();
      this.serverReachable = false;
      return null;
    } finally {
      if (timeoutId !== null) clearTimeout(timeoutId);
    }
  }

  private async requestJson<T>(
    path: string,
    init: RequestInit & { idempotencyKey?: string; skipAuth?: boolean } = {},
  ): Promise<T> {
    const url = `${this.baseUrl}${path}`;
    const headers: Record<string, string> = {
      Accept: 'application/json',
      ...((init.headers as Record<string, string> | undefined) ?? {}),
    };

    if (init.body !== undefined && !headers['Content-Type']) {
      headers['Content-Type'] = 'application/json';
    }
    if (!init.skipAuth && this.token) {
      headers['Authorization'] = `Bearer ${this.token}`;
    }
    if (init.idempotencyKey) {
      headers['X-Idempotency-Key'] = init.idempotencyKey;
    }

    let response: Response;
    try {
      response = await fetch(url, {
        ...init,
        headers,
      });
      this.serverReachable = true;
    } catch (err) {
      if (isNetworkFailure(err)) {
        this.serverReachable = false;
        throw new RustApiError({
          status: 0,
          code: 'SERVER_UNREACHABLE',
          message: 'Không kết nối được máy chủ — đang dùng chế độ Offline',
          isOffline: true,
        });
      }
      throw err;
    }

    const rawText = await response.text();
    let parsed: unknown = null;
    if (rawText) {
      try {
        parsed = JSON.parse(rawText);
      } catch {
        parsed = null;
      }
    }

    if (!response.ok) {
      const errObj = (parsed && typeof parsed === 'object' ? parsed : {}) as {
        code?: string;
        message?: string;
        error?: string | boolean;
      };
      const code =
        errObj.code ??
        (response.status === 403
          ? 'FORBIDDEN'
          : response.status === 401
            ? 'UNAUTHORIZED'
            : `HTTP_${response.status}`);
      let message =
        errObj.message ??
        (typeof errObj.error === 'string' ? errObj.error : `Lỗi máy chủ (${response.status})`);

      if (response.status === 403 && code === 'ITEM_NOT_OWNED') {
        message = 'Vật phẩm chưa sở hữu — hãy mua trước khi trang bị!';
      }

      if (response.status === 401 && !init.skipAuth && path === '/api/v4/auth/me') {
        this.setToken(null);
        this.setCachedUser(null);
      }

      throw new RustApiError({
        status: response.status,
        code,
        message,
      });
    }

    return parsed as T;
  }

  // ==========================================================================
  // 1. AUTHENTICATION
  // ==========================================================================

  public async register(
    email: string,
    password: string,
    displayName?: string,
  ): Promise<AuthResponse> {
    const res = await this.requestJson<AuthResponse>('/api/v4/auth/register', {
      method: 'POST',
      skipAuth: true,
      body: JSON.stringify({
        email,
        password,
        display_name: displayName?.trim() || undefined,
      }),
    });
    this.setToken(res.token);
    this.setCachedUser(res.user);
    return res;
  }

  public async login(email: string, password: string): Promise<AuthResponse> {
    const res = await this.requestJson<AuthResponse>('/api/v4/auth/login', {
      method: 'POST',
      skipAuth: true,
      body: JSON.stringify({ email, password }),
    });
    this.setToken(res.token);
    this.setCachedUser(res.user);
    return res;
  }

  public async me(): Promise<MeResponse> {
    const res = await this.requestJson<MeResponse>('/api/v4/auth/me', {
      method: 'GET',
    });
    this.setCachedUser(res.user);
    return res;
  }

  /**
   * Persist `tutorialCompleted = true` to the server with light retry for flaky connections.
   * Immediately updates cached user state so the onboarding modal cannot re-open.
   */
  public async completeTutorial(): Promise<MeResponse | null> {
    if (this.cachedUser && this.cachedUser.tutorialCompleted !== true) {
      this.setCachedUser({
        ...this.cachedUser,
        tutorialCompleted: true,
        tutorialCompletedAt: new Date().toISOString(),
      });
    }
    if (!this.token) return null;

    let lastErr: unknown = null;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const res = await this.requestJson<MeResponse>('/api/users/me/tutorial-complete', {
          method: 'PATCH',
        });
        this.setCachedUser(res.user);
        return res;
      } catch (err) {
        lastErr = err;
        if (err instanceof RustApiError && (err.status === 401 || err.status === 403)) {
          break;
        }
        if (attempt < 2) {
          await new Promise((resolve) => setTimeout(resolve, 500 * (attempt + 1)));
        }
      }
    }
    if (lastErr) {
      console.warn('[ELEMENTA] Failed to sync tutorial completion to server:', lastErr);
    }
    return null;
  }

  public logout(): void {
    // Only remove JWT session & cached user — NEVER erase `elementa_tutorial_done_*` flags.
    this.setToken(null);
    this.setCachedUser(null);
  }

  // ==========================================================================
  // 2. CATALOG & SEARCH (WITH GRACEFUL WASM OFFLINE FALLBACK)
  // ==========================================================================

  public async getSummary(): Promise<CatalogSummaryResponse> {
    try {
      return await this.requestJson<CatalogSummaryResponse>('/api/v4/catalog/summary', {
        method: 'GET',
        skipAuth: true,
      });
    } catch (err) {
      if (err instanceof RustApiError && err.isOffline) {
        const bundle = await wasmBridge.getCoreCatalog();
        return {
          summary: bundle.summary as unknown as Record<string, unknown>,
          atom_dust_table: [],
          rank_tiers: [],
          dex_milestones: [],
        };
      }
      throw err;
    }
  }

  public async getElements(): Promise<{ count: number; elements: CoreElement[] }> {
    try {
      return await this.requestJson<{ count: number; elements: CoreElement[] }>(
        '/api/v4/catalog/elements',
        { method: 'GET', skipAuth: true },
      );
    } catch (err) {
      if (err instanceof RustApiError && err.isOffline) {
        const bundle = await wasmBridge.getCoreCatalog();
        return { count: bundle.elements.length, elements: bundle.elements };
      }
      throw err;
    }
  }

  public async getCards(): Promise<{ count: number; cards: CoreTcgCard[] }> {
    try {
      return await this.requestJson<{ count: number; cards: CoreTcgCard[] }>(
        '/api/v4/catalog/cards',
        { method: 'GET', skipAuth: true },
      );
    } catch (err) {
      if (err instanceof RustApiError && err.isOffline) {
        const bundle = await wasmBridge.getCoreCatalog();
        return { count: bundle.cards.length, cards: bundle.cards };
      }
      throw err;
    }
  }

  public async getReactions(): Promise<{ count: number; reactions: CoreChemicalReaction[] }> {
    try {
      return await this.requestJson<{ count: number; reactions: CoreChemicalReaction[] }>(
        '/api/v4/catalog/reactions',
        { method: 'GET', skipAuth: true },
      );
    } catch (err) {
      if (err instanceof RustApiError && err.isOffline) {
        const bundle = await wasmBridge.getCoreCatalog();
        return { count: bundle.reactions.length, reactions: bundle.reactions };
      }
      throw err;
    }
  }

  public async getShop(): Promise<ShopCatalogResponse> {
    try {
      return await this.requestJson<ShopCatalogResponse>('/api/v4/catalog/shop', {
        method: 'GET',
        skipAuth: true,
      });
    } catch (err) {
      if (err instanceof RustApiError && err.isOffline) {
        const bundle = await wasmBridge.getCoreCatalog();
        const items: ShopCatalogItem[] = bundle.shop.map((item) => ({
          ...item,
          base_price: item.price,
        }));
        return {
          count: items.length,
          items,
          standard_drop_rates: DEFAULT_STANDARD_DROP_RATES,
          quantum_drop_rates: DEFAULT_QUANTUM_DROP_RATES,
          x2_reward_event: false,
          x2_event_label: 'Offline Lab',
        };
      }
      throw err;
    }
  }

  public async getPresetDecks(): Promise<{ count: number; presets: CorePresetDeck[] }> {
    try {
      return await this.requestJson<{ count: number; presets: CorePresetDeck[] }>(
        '/api/v4/catalog/decks/presets',
        { method: 'GET', skipAuth: true },
      );
    } catch (err) {
      if (err instanceof RustApiError && err.isOffline) {
        const bundle = await wasmBridge.getCoreCatalog();
        return { count: bundle.presetDecks.length, presets: bundle.presetDecks };
      }
      throw err;
    }
  }

  public async searchCatalog(
    q: string,
    domain?: 'element' | 'card' | 'reaction',
    limit = 25,
  ): Promise<{ query: string; count: number; hits: FuzzySearchHit[] }> {
    const params = new URLSearchParams({ q, limit: String(limit) });
    if (domain) params.set('domain', domain);

    try {
      return await this.requestJson<{ query: string; count: number; hits: FuzzySearchHit[] }>(
        `/api/v4/catalog/search?${params.toString()}`,
        { method: 'GET', skipAuth: true },
      );
    } catch (err) {
      if (err instanceof RustApiError && err.isOffline) {
        const hits = await wasmBridge.fuzzySearch(q, limit);
        const filtered = domain
          ? hits.filter((h) => h.domain.toLowerCase() === domain)
          : hits;
        return { query: q, count: filtered.length, hits: filtered };
      }
      throw err;
    }
  }

  // ==========================================================================
  // 3. ECONOMY, SHOP, OWNERSHIP LOCK, CRAFTING & DECKS
  // ==========================================================================

  public async buyShopItem(
    itemId: string,
    quantity = 1,
    idempotencyKey = generateIdempotencyKey(),
    extendedMeta?: {
      price?: number;
      currency?: 'ELC' | 'ATM';
      name_vi?: string;
      bonus_atm?: number;
    },
  ): Promise<ShopBuyResponse> {
    const safePrice =
      extendedMeta?.price !== undefined
        ? Math.max(0, Math.trunc(Number(extendedMeta.price)))
        : undefined;
    const res = await this.requestJson<ShopBuyResponse>('/api/v4/shop/buy', {
      method: 'POST',
      idempotencyKey,
      body: JSON.stringify({
        item_id: itemId,
        quantity: Math.max(1, Math.trunc(quantity)),
        idempotency_key: idempotencyKey,
        ...(safePrice !== undefined ? { price: safePrice } : {}),
        ...(extendedMeta?.currency ? { currency: extendedMeta.currency } : {}),
        ...(extendedMeta?.name_vi ? { name_vi: extendedMeta.name_vi } : {}),
        ...(extendedMeta?.bonus_atm !== undefined
          ? { bonus_atm: Math.max(0, Math.trunc(extendedMeta.bonus_atm)) }
          : {}),
      }),
    });
    this.setCachedUser(res.user);
    return res;
  }

  public async openBoosterPack(
    packId: string,
    count = 1,
    idempotencyKey = generateIdempotencyKey(),
  ): Promise<OpenPackResponse> {
    const res = await this.requestJson<OpenPackResponse>('/api/v4/shop/open-pack', {
      method: 'POST',
      idempotencyKey,
      body: JSON.stringify({
        pack_id: packId,
        count,
        idempotency_key: idempotencyKey,
      }),
    });
    this.setCachedUser(res.user);
    return res;
  }

  /**
   * Equip a cosmetic into a slot. Enforces strict Ownership Lock:
   * server returns 403 `ITEM_NOT_OWNED` if the player does not own `itemId`,
   * surfaced as `RustApiError` with `isOwnershipLock === true`.
   */
  public async equipItem(slot: CosmeticSlot, itemId: string): Promise<EquipResponse> {
    const res = await this.requestJson<EquipResponse>('/api/v4/shop/equip', {
      method: 'POST',
      body: JSON.stringify({
        slot,
        item_id: itemId,
      }),
    });
    this.setCachedUser(res.user);
    return res;
  }

  public async craftCard(
    cardId: string,
    idempotencyKey = generateIdempotencyKey(),
  ): Promise<CraftCardResponse> {
    const res = await this.requestJson<CraftCardResponse>('/api/v4/cards/craft', {
      method: 'POST',
      idempotencyKey,
      body: JSON.stringify({
        card_id: cardId,
        idempotency_key: idempotencyKey,
      }),
    });
    this.setCachedUser(res.user);
    return res;
  }

  public async disenchantCard(
    cardId: string,
    quantity = 1,
    idempotencyKey = generateIdempotencyKey(),
  ): Promise<DisenchantCardResponse> {
    const res = await this.requestJson<DisenchantCardResponse>('/api/v4/cards/disenchant', {
      method: 'POST',
      idempotencyKey,
      body: JSON.stringify({
        card_id: cardId,
        quantity,
        idempotency_key: idempotencyKey,
      }),
    });
    this.setCachedUser(res.user);
    return res;
  }

  public async getDecks(): Promise<DecksResponse> {
    return this.requestJson<DecksResponse>('/api/v4/decks', { method: 'GET' });
  }

  public async saveDeck(
    name: string,
    cardIds: string[],
    deckId?: string,
  ): Promise<SaveDeckResponse> {
    const res = await this.requestJson<SaveDeckResponse>('/api/v4/decks/save', {
      method: 'POST',
      body: JSON.stringify({
        deck_id: deckId,
        name,
        card_ids: cardIds,
      }),
    });
    if (this.cachedUser) {
      this.setCachedUser({ ...this.cachedUser, decks: res.decks });
    }
    return res;
  }

  // ==========================================================================
  // 4. PROGRESSION (10 INCOME SOURCES) & LEADERBOARD
  // ==========================================================================

  public async checkin(): Promise<CheckinResponse> {
    const res = await this.requestJson<CheckinResponse>('/api/v4/progression/checkin', {
      method: 'POST',
      idempotencyKey: generateIdempotencyKey(),
    });
    this.setCachedUser(res.user);
    return res;
  }

  public async getQuests(): Promise<QuestsResponse> {
    return this.requestJson<QuestsResponse>('/api/v4/progression/quests', {
      method: 'GET',
    });
  }

  public async claimQuest(
    target: string | { quest_id?: string; milestone?: number },
  ): Promise<ClaimQuestResponse> {
    const body = typeof target === 'string' ? { quest_id: target } : target;
    const res = await this.requestJson<ClaimQuestResponse>('/api/v4/progression/quests/claim', {
      method: 'POST',
      idempotencyKey: generateIdempotencyKey(),
      body: JSON.stringify(body),
    });
    this.setCachedUser(res.user);
    return res;
  }

  public async claimAllQuests(): Promise<ClaimAllQuestsResponse> {
    const res = await this.requestJson<ClaimAllQuestsResponse>(
      '/api/v4/progression/quests/claim-all',
      {
        method: 'POST',
        idempotencyKey: generateIdempotencyKey(),
      },
    );
    this.setCachedUser(res.user);
    return res;
  }

  public async dailySpin(): Promise<DailySpinResponse> {
    const res = await this.requestJson<DailySpinResponse>('/api/v4/progression/spin', {
      method: 'POST',
      idempotencyKey: generateIdempotencyKey(),
    });
    this.setCachedUser(res.user);
    return res;
  }

  public async startFlashLab(): Promise<FlashLabStartResponse> {
    return this.requestJson<FlashLabStartResponse>('/api/v4/progression/flash-lab/start', {
      method: 'GET',
    });
  }

  public async submitFlashLab(
    sessionId: string,
    answers: FlashLabAnswerInput[],
  ): Promise<FlashLabSubmitResponse> {
    const res = await this.requestJson<FlashLabSubmitResponse>(
      '/api/v4/progression/flash-lab/submit',
      {
        method: 'POST',
        idempotencyKey: generateIdempotencyKey(),
        body: JSON.stringify({
          session_id: sessionId,
          answers,
        }),
      },
    );
    this.setCachedUser(res.user);
    return res;
  }

  public async claimDexGroup(family: ElementFamily): Promise<DexClaimResponse> {
    const res = await this.requestJson<DexClaimResponse>('/api/v4/progression/dex/claim', {
      method: 'POST',
      idempotencyKey: generateIdempotencyKey(),
      body: JSON.stringify({ family }),
    });
    this.setCachedUser(res.user);
    return res;
  }

  public async towerStart(deckId?: string, seed?: number): Promise<TowerStartResponse> {
    return this.requestJson<TowerStartResponse>('/api/v4/progression/tower/start', {
      method: 'POST',
      body: JSON.stringify({
        deck_id: deckId,
        seed,
      }),
    });
  }

  public async towerAction(action: TcgAction): Promise<TowerActionResponse> {
    const res = await this.requestJson<TowerActionResponse>('/api/v4/progression/tower/action', {
      method: 'POST',
      body: JSON.stringify({ action }),
    });
    this.setCachedUser(res.user);
    return res;
  }

  public async towerPickReward(choiceIndex: number): Promise<TowerPickRewardResponse> {
    return this.requestJson<TowerPickRewardResponse>('/api/v4/progression/tower/pick-reward', {
      method: 'POST',
      body: JSON.stringify({ choice_index: choiceIndex }),
    });
  }

  public async claimMatchReward(payload: MatchRewardInput): Promise<MatchRewardResponse> {
    const idempotencyKey = payload.idempotency_key || generateIdempotencyKey();
    const res = await this.requestJson<MatchRewardResponse>('/api/v4/progression/match-reward', {
      method: 'POST',
      idempotencyKey,
      body: JSON.stringify({
        ...payload,
        idempotency_key: idempotencyKey,
      }),
    });
    this.setCachedUser(res.user);
    return res;
  }

  public async getLeaderboard(page = 1, limit = 20): Promise<LeaderboardResponse> {
    const params = new URLSearchParams({ page: String(page), limit: String(limit) });
    return this.requestJson<LeaderboardResponse>(`/api/v4/leaderboard?${params.toString()}`, {
      method: 'GET',
      skipAuth: true,
    });
  }

  // ==========================================================================
  // 5. INBOX & GIFTCODES
  // ==========================================================================

  public async getInbox(): Promise<InboxResponse> {
    return this.requestJson<InboxResponse>('/api/v4/inbox', { method: 'GET' });
  }

  public async claimMail(
    mailId: string,
    idempotencyKey = generateIdempotencyKey(),
  ): Promise<ClaimMailResponse> {
    const res = await this.requestJson<ClaimMailResponse>(
      `/api/v4/inbox/${encodeURIComponent(mailId)}/claim`,
      {
        method: 'POST',
        idempotencyKey,
        body: JSON.stringify({ idempotency_key: idempotencyKey }),
      },
    );
    this.setCachedUser(res.user);
    return res;
  }

  public async claimAllMail(): Promise<ClaimAllMailResponse> {
    const res = await this.requestJson<ClaimAllMailResponse>('/api/v4/inbox/claim-all', {
      method: 'POST',
      idempotencyKey: generateIdempotencyKey(),
    });
    this.setCachedUser(res.user);
    return res;
  }

  public async redeemGiftcode(code: string): Promise<RedeemGiftcodeResponse> {
    const idempotencyKey = generateIdempotencyKey();
    const res = await this.requestJson<RedeemGiftcodeResponse>('/api/v4/giftcodes/redeem', {
      method: 'POST',
      idempotencyKey,
      body: JSON.stringify({ code: code.trim().toUpperCase() }),
    });
    this.setCachedUser(res.user);
    return res;
  }

  // ==========================================================================
  // 6. ADMIN GOVERNANCE PANEL (`/api/v4/admin/**`)
  // ==========================================================================

  public async adminOverview(): Promise<AdminOverviewResponse> {
    return this.requestJson<AdminOverviewResponse>('/api/v4/admin/overview', {
      method: 'GET',
    });
  }

  public async adminListUsers(query: AdminListUsersQuery = {}): Promise<AdminListUsersResponse> {
    const params = new URLSearchParams();
    if (query.search?.trim()) params.set('search', query.search.trim());
    if (query.role) params.set('role', query.role);
    if (query.banned !== undefined) params.set('banned', String(query.banned));
    if (query.page !== undefined) params.set('page', String(query.page));
    if (query.limit !== undefined) params.set('limit', String(query.limit));
    const qs = params.toString();
    return this.requestJson<AdminListUsersResponse>(
      `/api/v4/admin/users${qs ? `?${qs}` : ''}`,
      { method: 'GET' },
    );
  }

  public async adminCreateUser(payload: AdminCreateUserInput): Promise<{ user: PublicUser }> {
    return this.requestJson<{ user: PublicUser }>('/api/v4/admin/users', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  public async adminUpdateUser(
    userId: string,
    payload: AdminUpdateUserInput,
  ): Promise<{ user: PublicUser }> {
    return this.requestJson<{ user: PublicUser }>(
      `/api/v4/admin/users/${encodeURIComponent(userId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      },
    );
  }

  public async adminAdjustCurrency(
    userId: string,
    payload: AdminAdjustCurrencyInput,
  ): Promise<{ transaction: EconomyTransaction; user: PublicUser }> {
    return this.requestJson<{ transaction: EconomyTransaction; user: PublicUser }>(
      `/api/v4/admin/users/${encodeURIComponent(userId)}/currency`,
      {
        method: 'POST',
        idempotencyKey: generateIdempotencyKey(),
        body: JSON.stringify(payload),
      },
    );
  }

  public async adminGrantItem(
    userId: string,
    payload: AdminGrantItemInput,
  ): Promise<{ user: PublicUser }> {
    return this.requestJson<{ user: PublicUser }>(
      `/api/v4/admin/users/${encodeURIComponent(userId)}/grant`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    );
  }

  public async adminSendMail(payload: AdminSendMailInput): Promise<Record<string, unknown>> {
    return this.requestJson<Record<string, unknown>>('/api/v4/admin/mail/send', {
      method: 'POST',
      idempotencyKey: generateIdempotencyKey(),
      body: JSON.stringify({
        ...payload,
        rewards: payload.rewards ? normalizeRewardBundle(payload.rewards) : undefined,
      }),
    });
  }

  public async adminListGiftcodes(page = 1, limit = 50): Promise<AdminListGiftcodesResponse> {
    const params = new URLSearchParams({ page: String(page), limit: String(limit) });
    return this.requestJson<AdminListGiftcodesResponse>(
      `/api/v4/admin/giftcodes?${params.toString()}`,
      { method: 'GET' },
    );
  }

  public async adminCreateGiftcode(
    payload: AdminCreateGiftcodeInput,
  ): Promise<AdminCreateGiftcodeResponse> {
    return this.requestJson<AdminCreateGiftcodeResponse>('/api/v4/admin/giftcodes', {
      method: 'POST',
      idempotencyKey: generateIdempotencyKey(),
      body: JSON.stringify({
        ...payload,
        rewards: normalizeRewardBundle(payload.rewards),
      }),
    });
  }

  public async adminUpdateGiftcode(
    code: string,
    payload: AdminUpdateGiftcodeInput,
  ): Promise<{ giftcode: GiftcodeRecord }> {
    return this.requestJson<{ giftcode: GiftcodeRecord }>(
      `/api/v4/admin/giftcodes/${encodeURIComponent(code)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      },
    );
  }

  public async adminGetConfig(): Promise<{ config: ServerRuntimeConfig }> {
    return this.requestJson<{ config: ServerRuntimeConfig }>('/api/v4/admin/config', {
      method: 'GET',
    });
  }

  public async adminUpdateConfig(
    payload: Partial<
      Pick<
        ServerRuntimeConfig,
        | 'x2_reward_event'
        | 'x2_event_label'
        | 'shop_price_overrides'
        | 'booster_rate_override'
        | 'maintenance_notice'
      >
    >,
  ): Promise<{ config: ServerRuntimeConfig }> {
    return this.requestJson<{ config: ServerRuntimeConfig }>('/api/v4/admin/config', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  }

  public async adminGetAuditLogs(
    page = 1,
    limit = 50,
    filters?: { action?: string; actor?: string },
  ): Promise<AdminAuditLogsResponse> {
    const params = new URLSearchParams({ page: String(page), limit: String(limit) });
    if (filters?.action?.trim()) params.set('action', filters.action.trim());
    if (filters?.actor?.trim()) params.set('actor', filters.actor.trim());
    return this.requestJson<AdminAuditLogsResponse>(
      `/api/admin/audit-logs?${params.toString()}`,
      { method: 'GET' },
    );
  }

  public async adminGetMetrics(): Promise<AdminMetricsResponse> {
    return this.requestJson<AdminMetricsResponse>('/api/admin/metrics', { method: 'GET' });
  }

  public async adminInspectUser(userId: string): Promise<AdminInspectUserResponse> {
    return this.requestJson<AdminInspectUserResponse>(
      `/api/admin/users/${encodeURIComponent(userId)}`,
      { method: 'GET' },
    );
  }

  public async adminWarnUser(
    userId: string,
    reason: string,
    sendMail = true,
  ): Promise<{ warning: UserWarning; user: PublicUser }> {
    return this.requestJson<{ warning: UserWarning; user: PublicUser }>(
      `/api/admin/users/${encodeURIComponent(userId)}/warn`,
      {
        method: 'POST',
        body: JSON.stringify({ reason, send_mail: sendMail }),
      },
    );
  }

  public async adminSendBroadcast(payload: {
    message?: string;
    severity?: 'info' | 'warning' | 'event' | 'maintenance';
    duration_secs?: number;
    clear?: boolean;
  }): Promise<{ sent?: boolean; cleared?: boolean; banner: BroadcastBanner | null }> {
    return this.requestJson('/api/admin/broadcast', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  public async adminGetGiftcodeRedemptions(
    code: string,
    page = 1,
    limit = 50,
  ): Promise<{
    code: string;
    page: number;
    limit: number;
    total: number;
    redemptions: GiftcodeRedemption[];
  }> {
    const params = new URLSearchParams({ page: String(page), limit: String(limit) });
    return this.requestJson(
      `/api/admin/giftcodes/${encodeURIComponent(code)}/redemptions?${params.toString()}`,
      { method: 'GET' },
    );
  }

  // Live-Ops Content & Balance Overrides CRUD
  public async adminListLiveCards(): Promise<{ count: number; cards: LiveCardRecord[] }> {
    return this.requestJson('/api/admin/content/cards', { method: 'GET' });
  }

  public async adminUpsertLiveCard(card: LiveCardRecord): Promise<{ card: LiveCardRecord }> {
    return this.requestJson('/api/admin/content/cards', {
      method: 'POST',
      body: JSON.stringify(card),
    });
  }

  public async adminDeleteLiveCard(cardId: string): Promise<{ deleted: boolean; id: string }> {
    return this.requestJson(`/api/admin/content/cards/${encodeURIComponent(cardId)}`, {
      method: 'DELETE',
    });
  }

  public async adminListLiveDecks(): Promise<{ count: number; decks: LiveDeckRecord[] }> {
    return this.requestJson('/api/admin/content/decks', { method: 'GET' });
  }

  public async adminUpsertLiveDeck(deck: LiveDeckRecord): Promise<{ deck: LiveDeckRecord }> {
    return this.requestJson('/api/admin/content/decks', {
      method: 'POST',
      body: JSON.stringify(deck),
    });
  }

  public async adminDeleteLiveDeck(deckId: string): Promise<{ deleted: boolean; id: string }> {
    return this.requestJson(`/api/admin/content/decks/${encodeURIComponent(deckId)}`, {
      method: 'DELETE',
    });
  }

  public async adminListLiveHeroes(): Promise<{ count: number; heroes: LiveHeroRecord[] }> {
    return this.requestJson('/api/admin/content/heroes', { method: 'GET' });
  }

  public async adminUpsertLiveHero(hero: LiveHeroRecord): Promise<{ hero: LiveHeroRecord }> {
    return this.requestJson('/api/admin/content/heroes', {
      method: 'POST',
      body: JSON.stringify(hero),
    });
  }

  public async adminDeleteLiveHero(heroId: string): Promise<{ deleted: boolean; id: string }> {
    return this.requestJson(`/api/admin/content/heroes/${encodeURIComponent(heroId)}`, {
      method: 'DELETE',
    });
  }

  public async adminListLiveShopItems(): Promise<{ count: number; items: LiveShopItemRecord[] }> {
    return this.requestJson('/api/admin/content/shop-items', { method: 'GET' });
  }

  public async adminUpsertLiveShopItem(
    item: LiveShopItemRecord,
  ): Promise<{ item: LiveShopItemRecord }> {
    return this.requestJson('/api/admin/content/shop-items', {
      method: 'POST',
      body: JSON.stringify(item),
    });
  }

  public async adminDeleteLiveShopItem(itemId: string): Promise<{ deleted: boolean; id: string }> {
    return this.requestJson(`/api/admin/content/shop-items/${encodeURIComponent(itemId)}`, {
      method: 'DELETE',
    });
  }

  public async adminGetBalance(): Promise<{
    card_balance_overrides: Record<string, CardBalanceOverride>;
    hero_balance_overrides: Record<string, HeroBalanceOverride>;
    pack_rate_overrides: Record<string, BoosterDropRates>;
    booster_rate_override: BoosterDropRates | null;
    shop_price_overrides: Record<string, number>;
    updated_at: string;
  }> {
    return this.requestJson('/api/admin/balance', { method: 'GET' });
  }

  public async adminUpdateBalance(payload: {
    card_balance_overrides?: Record<string, CardBalanceOverride>;
    hero_balance_overrides?: Record<string, HeroBalanceOverride>;
    pack_rate_overrides?: Record<string, BoosterDropRates>;
    booster_rate_override?: BoosterDropRates | null;
    shop_price_overrides?: Record<string, number>;
  }): Promise<Record<string, unknown>> {
    return this.requestJson('/api/admin/balance', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  }

  // ==========================================================================
  // 7. MATCHMAKING, SNAPSHOTS (AUTO-RECONNECT), REPLAYS, PITY & BROADCAST
  // ==========================================================================

  public async getPityStatus(): Promise<PityStatusResponse> {
    return this.requestJson<PityStatusResponse>('/api/v4/shop/pity', { method: 'GET' });
  }

  public async getActiveBroadcast(): Promise<{ active: boolean; banner: BroadcastBanner | null }> {
    return this.requestJson('/api/broadcast/active', { method: 'GET', skipAuth: true });
  }

  public async saveMatchSnapshot(
    payload: SaveSnapshotInput,
  ): Promise<{ saved: boolean; snapshot: MatchSnapshotRecord }> {
    return this.requestJson('/api/matches/snapshot', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  public async getMatchSnapshot(
    mode?: 'tcg' | 'moba',
  ): Promise<{ has_snapshot: boolean; snapshot: MatchSnapshotRecord | null }> {
    const qs = mode ? `?mode=${encodeURIComponent(mode)}` : '';
    return this.requestJson(`/api/matches/snapshot${qs}`, { method: 'GET' });
  }

  public async clearMatchSnapshot(
    mode?: 'tcg' | 'moba',
  ): Promise<{ cleared: boolean; deleted_count: number }> {
    const qs = mode ? `?mode=${encodeURIComponent(mode)}` : '';
    return this.requestJson(`/api/matches/snapshot${qs}`, { method: 'DELETE' });
  }

  public async saveMatchReplay(payload: SaveReplayInput): Promise<{ replay: MatchReplayRecord }> {
    return this.requestJson('/api/matches/replays', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  public async listMatchReplays(
    mode?: 'tcg' | 'moba',
    page = 1,
    limit = 20,
  ): Promise<{ page: number; limit: number; total: number; replays: MatchReplaySummary[] }> {
    const params = new URLSearchParams({ page: String(page), limit: String(limit) });
    if (mode) params.set('mode', mode);
    return this.requestJson(`/api/matches/replays?${params.toString()}`, { method: 'GET' });
  }

  public async getMatchReplay(replayId: string): Promise<{ replay: MatchReplayRecord }> {
    return this.requestJson(`/api/matches/replays/${encodeURIComponent(replayId)}`, {
      method: 'GET',
    });
  }

  public async deleteMatchReplay(replayId: string): Promise<{ deleted: boolean; id: string }> {
    return this.requestJson(`/api/matches/replays/${encodeURIComponent(replayId)}`, {
      method: 'DELETE',
    });
  }

  public async startMatchmaking(
    payload: MatchmakingStartInput,
  ): Promise<Record<string, unknown>> {
    return this.requestJson('/api/matches/matchmaking/start', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  public async createCustomRoom(
    gameMode: 'tcg' | 'moba',
    roomName?: string,
    deckCardIds?: string[],
  ): Promise<{ room_code: string; game_mode: string; host_user_id: string; host_name: string }> {
    return this.requestJson('/api/matches/rooms', {
      method: 'POST',
      body: JSON.stringify({ game_mode: gameMode, room_name: roomName, deck_card_ids: deckCardIds }),
    });
  }

  public async joinCustomRoom(
    roomCode: string,
    deckCardIds?: string[],
  ): Promise<{
    room_code: string;
    game_mode: string;
    host_user_id: string;
    members: Array<{ user_id: string; display_name: string; rank_mmr: number }>;
  }> {
    return this.requestJson(`/api/matches/rooms/${encodeURIComponent(roomCode)}/join`, {
      method: 'POST',
      body: JSON.stringify({ deck_card_ids: deckCardIds }),
    });
  }

  public async getMatchHistory(
    limit = 20,
  ): Promise<{ count: number; matches: MatchHistoryRecord[] }> {
    return this.requestJson(`/api/matches/history?limit=${limit}`, { method: 'GET' });
  }

  public async recordMatchHistory(payload: {
    match_id?: string;
    mode: 'tcg' | 'moba';
    ranked?: boolean;
    opponent_id?: string;
    won: boolean;
    summary?: Record<string, unknown>;
  }): Promise<{ match: MatchHistoryRecord }> {
    return this.requestJson('/api/matches/record', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  public async getSynergyStatus(): Promise<ElementVaultResponse & Record<string, unknown>> {
    return this.requestJson('/api/synergy/status', { method: 'GET' });
  }

  public async syncSynergy(payload?: {
    moba_mastery_gains?: Array<{ symbol?: string; hero_id?: string; xp: number }>;
    symbol?: string;
    hero_id?: string;
    xp_gained?: number;
  }): Promise<SynergySyncResponse> {
    const res = await this.requestJson<SynergySyncResponse>('/api/synergy/sync', {
      method: 'POST',
      idempotencyKey: generateIdempotencyKey(),
      body: JSON.stringify(payload ?? {}),
    });
    if (res.user) this.setCachedUser(res.user);
    return res;
  }

  /**
   * Build the SSRF-hardened backend audio proxy URL for external `https://` audio tracks.
   * Rejects non-HTTPS schemes immediately on the client before constructing the URL.
   */
  public getAudioProxyUrl(httpsUrl: string): string {
    const trimmed = httpsUrl.trim();
    if (!/^https:\/\//i.test(trimmed)) {
      throw new RustApiError({
        status: 400,
        code: 'INVALID_AUDIO_URL',
        message: 'Chỉ hỗ trợ liên kết âm thanh HTTPS an toàn',
      });
    }
    return `${this.baseUrl}/api/v4/audio/proxy?url=${encodeURIComponent(trimmed)}`;
  }

  // ==========================================================================
  // 8. CROSS-MODE v4.5 SKILL LOADOUTS & ELEMENT VAULT (SERVER + LOCAL FALLBACK)
  // ==========================================================================

  public async getSkillLoadouts(): Promise<HeroSkillLoadout[]> {
    try {
      const res = await this.requestJson<{ loadouts: HeroSkillLoadout[] }>(
        '/api/v4/v45/skill-loadouts',
        { method: 'GET' },
      );
      safeStorageSet(LOCAL_SKILL_LOADOUTS_KEY, JSON.stringify(res.loadouts));
      return res.loadouts;
    } catch (err) {
      if (
        err instanceof RustApiError &&
        (err.isOffline || err.status === 404 || err.status === 401)
      ) {
        return this.readLocalSkillLoadouts();
      }
      return this.readLocalSkillLoadouts();
    }
  }

  public async saveSkillLoadout(loadout: HeroSkillLoadout): Promise<HeroSkillLoadout[]> {
    const stamped: HeroSkillLoadout = {
      ...loadout,
      updated_at: new Date().toISOString(),
    };

    try {
      const res = await this.requestJson<{ loadouts: HeroSkillLoadout[] }>(
        '/api/v4/v45/skill-loadouts',
        {
          method: 'POST',
          idempotencyKey: generateIdempotencyKey(),
          body: JSON.stringify(stamped),
        },
      );
      safeStorageSet(LOCAL_SKILL_LOADOUTS_KEY, JSON.stringify(res.loadouts));
      return res.loadouts;
    } catch {
      const existing = this.readLocalSkillLoadouts();
      const idx = existing.findIndex(
        (l) => l.hero_id === stamped.hero_id || l.hero_symbol === stamped.hero_symbol,
      );
      if (idx >= 0) {
        existing[idx] = stamped;
      } else {
        existing.push(stamped);
      }
      safeStorageSet(LOCAL_SKILL_LOADOUTS_KEY, JSON.stringify(existing));
      return existing;
    }
  }

  public async getElementVault(): Promise<ElementVaultResponse> {
    try {
      const res = await this.requestJson<{ entries: ElementVaultEntry[] }>(
        '/api/v4/v45/element-vault',
        { method: 'GET' },
      );
      safeStorageSet(LOCAL_ELEMENT_VAULT_KEY, JSON.stringify(res.entries));
      return {
        source: 'server',
        entries: res.entries,
        unlocked_count: res.entries.filter((e) => e.unlocked).length,
      };
    } catch {
      const entries = this.buildLocalElementVault();
      return {
        source: 'local',
        entries,
        unlocked_count: entries.filter((e) => e.unlocked).length,
      };
    }
  }

  private readLocalSkillLoadouts(): HeroSkillLoadout[] {
    const raw = safeStorageGet(LOCAL_SKILL_LOADOUTS_KEY);
    if (raw) {
      try {
        const parsed = JSON.parse(raw) as HeroSkillLoadout[];
        if (Array.isArray(parsed)) return parsed;
      } catch {
        // Fall through to default starter loadout
      }
    }
    return [
      {
        hero_symbol: 'Na',
        hero_id: 'hero_na_brawler',
        updated_at: new Date().toISOString(),
        slots: [
          {
            slot: 'Q',
            card_id: 'spell_h2o',
            reaction_id: 'rx_na_h2o',
            skill_name_vi: 'Thủy Phân Bùng Nổ',
            formula_tag: '2Na + 2H2O → 2NaOH + H2↑',
            cooldown_secs: 6,
          },
        ],
      },
    ];
  }

  private buildLocalElementVault(): ElementVaultEntry[] {
    const raw = safeStorageGet(LOCAL_ELEMENT_VAULT_KEY);
    if (raw) {
      try {
        const parsed = JSON.parse(raw) as ElementVaultEntry[];
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      } catch {
        // Recompute from cached user
      }
    }

    const user = this.cachedUser;
    const unlockedSet = new Set<number>(
      user?.unlocked_elements ?? [1, 2, 3, 6, 7, 8, 11, 17, 19, 26],
    );
    const starterSymbols: Array<[number, string]> = [
      [1, 'H'],
      [2, 'He'],
      [3, 'Li'],
      [6, 'C'],
      [7, 'N'],
      [8, 'O'],
      [11, 'Na'],
      [12, 'Mg'],
      [13, 'Al'],
      [17, 'Cl'],
      [19, 'K'],
      [20, 'Ca'],
      [26, 'Fe'],
      [29, 'Cu'],
      [47, 'Ag'],
      [79, 'Au'],
      [92, 'U'],
    ];

    return starterSymbols.map(([z, sym]) => {
      const unlocked = unlockedSet.has(z);
      const cardId = `el_${sym.toLowerCase()}`;
      const copies = user?.owned_cards?.[cardId] ?? (unlocked ? 1 : 0);
      return {
        atomic_number: z,
        symbol: sym,
        unlocked,
        card_copies: copies,
        moba_hero_unlocked: unlocked,
        mastery_level: unlocked ? Math.min(10, 1 + Math.floor(copies / 2)) : 0,
        mastery_xp: unlocked ? copies * 120 : 0,
      };
    });
  }
}

export const rustApiClient = new RustApiClient();
export default rustApiClient;
