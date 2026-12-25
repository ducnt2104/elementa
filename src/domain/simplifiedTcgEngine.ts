// src/domain/simplifiedTcgEngine.ts
// Wave 3: True Chemistry 10-Slot Drag-and-Drop TCG Finite State Machine (FSM)
// - 10 Chemical/Monster Slots per side (2 rows x 5 cols: Frontline 0..4 + Backline/Reaction 5..9)
// - Live Environment Telemetry (Temperature °C, pH 0-14, Pressure atm, Active Catalysts/Conditions)
// - Free Drag-and-Drop Chemistry with Smart Preview (`previewPairReaction`)
// - True Chemical Product Spawning (`Na + H2O -> NaOH + H2`, `Fe + CuSO4 -> FeSO4 + Cu`, `CaCO3 + HCl -> CaCl2 + H2O + CO2`, `Al + Fe2O3 -> Al2O3 + Fe`)
// - Spontaneous Adjacent Auto-Reaction + Chain Reaction (x2, x3, x4...)
// - Condition / Catalyst Gating (`HEAT_2500`, `ELECTROLYSIS`, `UV_LIGHT`, `CATALYST_FE_MNO2`)
// - 100% backwards-compatible with existing simplified TCG test suite & 4000 LP / Mol Energy ruleset.

export type SimplifiedTcgMode = 'NORMAL' | 'TOWER' | 'RANKED';
export type SimplifiedTcgPhase = 'PLAYER_TURN' | 'ENEMY_TURN' | 'FINISHED';
export type TcgTurnSubPhase = 'DRAW' | 'DEPLOY_REACT' | 'COMBAT' | 'END';

export type ReactionConditionTag =
  | 'HEAT_2500'
  | 'ELECTROLYSIS'
  | 'UV_LIGHT'
  | 'CATALYST_FE_MNO2';

export type ElementRoleTag =
  | 'ALKALI'
  | 'HALOGEN'
  | 'HYDROGEN'
  | 'OXYGEN'
  | 'WATER'
  | 'CARBON'
  | 'IRON'
  | 'IRON_OXIDE'
  | 'ALUMINUM'
  | 'ACID'
  | 'BASE'
  | 'SALT_NACL'
  | 'COPPER_SALT'
  | 'CARBONATE'
  | 'METHANE'
  | 'NITROGEN'
  | 'NOBLE'
  | 'SILVER'
  | 'MAGNESIUM'
  | 'PRODUCT'
  | 'CONDITION';

export interface TcgElementTemplate {
  id: string;
  symbol: string;
  nameVi: string;
  cost: number;
  atk: number;
  maxHp: number;
  tag: ElementRoleTag;
  accentHex: string;
  hintVi: string;
  isConditionCard?: boolean;
  conditionTag?: ReactionConditionTag;
  stateOfMatter?: 'SOLID' | 'LIQUID' | 'GAS' | 'ENERGY';
}

export interface TcgCardInstance {
  uid: string;
  templateId: string;
  symbol: string;
  nameVi: string;
  cost: number;
  atk: number;
  hp: number;
  maxHp: number;
  shield: number;
  tag: ElementRoleTag;
  accentHex: string;
  hintVi: string;
  hasAttacked: boolean;
  /** 0..4 = Hàng Tiền Tuyến, 5..9 = Hàng Hậu Tuyến / Phản Ứng (undefined when in hand) */
  slotIndex?: number;
  isConditionCard?: boolean;
  conditionTag?: ReactionConditionTag;
  spawnedByReaction?: boolean;
  stateOfMatter?: 'SOLID' | 'LIQUID' | 'GAS' | 'ENERGY';
}

export interface ChemicalReactionRecipe {
  id: string;
  titleVi: string;
  equation: string;
  shortEffectVi: string;
  energyCost: number;
  reqA: ElementRoleTag | string;
  reqB: ElementRoleTag | string;
  kind: 'SHIELD_HEAL' | 'HEAL_TEAM' | 'BURN_LP' | 'PIERCE_SHIELD' | 'AOE_BLAST' | 'ATK_BUFF';
  power: number;
  /** Real product template IDs spawned onto empty board slots upon reaction */
  productTemplateIds: string[];
  /** Spontaneous adjacent auto-reaction when reactants stand next to each other */
  spontaneous: boolean;
  /** Optional condition/catalyst gate (e.g. Thermite needs HEAT_2500) */
  requiredCondition?: ReactionConditionTag;
  conditionBadgeVi?: string;
  /** Environmental side effects */
  deltaTempC?: number;
  deltaPh?: number;
  activatesCo2Dampen?: boolean;
}

export interface AvailableReactionOption {
  recipe: ChemicalReactionRecipe;
  sourceUidA: string;
  sourceUidB: string;
  sourceSymbols: [string, string];
  isLockedByCondition?: boolean;
  lockedReasonVi?: string;
}

export interface PairReactionPreview {
  recipe: ChemicalReactionRecipe;
  canTrigger: boolean;
  lockedReasonVi?: string;
  spawnsSymbols: string[];
}

export interface ArenaEnvironmentState {
  temperatureC: number;
  ph: number;
  pressureAtm: number;
  activeConditions: ReactionConditionTag[];
  co2FireDampenTurns: number;
}

export interface TcgCombatLogEntry {
  id: string;
  turn: number;
  actor: 'PLAYER' | 'ENEMY' | 'REACTION' | 'SYSTEM';
  message: string;
  equation?: string;
}

export interface SimplifiedTcgSideState {
  name: string;
  lp: number;
  maxLp: number;
  energy: number;
  maxEnergy: number;
  deck: TcgElementTemplate[];
  hand: TcgCardInstance[];
  board: TcgCardInstance[];
  discard: TcgElementTemplate[];
}

export interface SimplifiedTcgState {
  mode: SimplifiedTcgMode;
  towerFloor: number;
  turn: number;
  phase: SimplifiedTcgPhase;
  subPhase: TcgTurnSubPhase;
  winner: 'PLAYER' | 'ENEMY' | null;
  player: SimplifiedTcgSideState;
  enemy: SimplifiedTcgSideState;
  environment: ArenaEnvironmentState;
  usedReactionIdsThisTurn: string[];
  chainCount: number;
  lastChainEquation: string | null;
  totalDamageDealt: number;
  reactionsTriggeredCount: number;
  triggeredEquations: string[];
  lastBanner: {
    title: string;
    detail: string;
    equation?: string;
    tone: 'cyan' | 'amber' | 'emerald' | 'rose';
    chainLevel?: number;
  } | null;
  logs: TcgCombatLogEntry[];
}

export const TCG_STARTING_LP = 4000;
export const TCG_MAX_ENERGY = 10;
export const TCG_MAX_BOARD_SLOTS = 10; // 2 rows x 5 cols per side
export const TCG_BOARD_COLS = 5;
export const TCG_MAX_HAND_SIZE = 8;

export const CONDITION_LABELS_VI: Record<ReactionConditionTag, { badge: string; name: string }> = {
  HEAT_2500: { badge: '🔥 2500°C', name: 'Nhiệt Độ Cao 2500°C' },
  ELECTROLYSIS: { badge: '⚡ Điện Phân', name: 'Điện Phân Nóng Chảy' },
  UV_LIGHT: { badge: '☀️ Tia UV', name: 'Ánh Sáng Tia UV' },
  CATALYST_FE_MNO2: { badge: '🧪 Xúc Tác', name: 'Xúc Tác Fe / MnO₂' },
};

// ============================================================================
// 1. PLAYABLE CHEMICAL & CONDITION CARDS
// ============================================================================
export const TCG_ELEMENT_TEMPLATES: readonly TcgElementTemplate[] = [
  {
    id: 'el_na',
    symbol: 'Na',
    nameVi: 'Natri',
    cost: 2,
    atk: 750,
    maxHp: 650,
    tag: 'ALKALI',
    accentHex: '#F59E0B',
    hintVi: 'Tự nổ cạnh H₂O (sinh NaOH + H₂) hoặc Cl (sinh NaCl)',
    stateOfMatter: 'SOLID',
  },
  {
    id: 'el_h2o',
    symbol: 'H2O',
    nameVi: 'Nước H₂O',
    cost: 1,
    atk: 400,
    maxHp: 850,
    tag: 'WATER',
    accentHex: '#0EA5E9',
    hintVi: 'Tự nổ cạnh Na/K → sinh NaOH & H₂ trên bàn!',
    stateOfMatter: 'LIQUID',
  },
  {
    id: 'el_cl',
    symbol: 'Cl',
    nameVi: 'Clo',
    cost: 2,
    atk: 700,
    maxHp: 600,
    tag: 'HALOGEN',
    accentHex: '#84CC16',
    hintVi: 'Tự phản ứng cạnh Na → sinh NaCl (+Giáp) hoặc CH₄ (cần UV)',
    stateOfMatter: 'GAS',
  },
  {
    id: 'el_h',
    symbol: 'H',
    nameVi: 'Hiđro',
    cost: 1,
    atk: 500,
    maxHp: 500,
    tag: 'HYDROGEN',
    accentHex: '#38BDF8',
    hintVi: 'Ghép O → H₂O (Hồi máu) hoặc N₂ (cần Xúc tác → NH₃)',
    stateOfMatter: 'GAS',
  },
  {
    id: 'el_o',
    symbol: 'O',
    nameVi: 'Oxi',
    cost: 2,
    atk: 650,
    maxHp: 750,
    tag: 'OXYGEN',
    accentHex: '#22D3EE',
    hintVi: 'Ghép H → H₂O, C → CO₂, Mg → MgO (+ATK)',
    stateOfMatter: 'GAS',
  },
  {
    id: 'el_c',
    symbol: 'C',
    nameVi: 'Carbon',
    cost: 2,
    atk: 650,
    maxHp: 900,
    tag: 'CARBON',
    accentHex: '#94A3B8',
    hintVi: 'Ghép O → sinh CO₂ (Thiêu đốt 700 LP địch)',
    stateOfMatter: 'SOLID',
  },
  {
    id: 'el_hcl',
    symbol: 'HCl',
    nameVi: 'Axit HCl',
    cost: 2,
    atk: 800,
    maxHp: 550,
    tag: 'ACID',
    accentHex: '#F43F5E',
    hintVi: 'Tự trung hòa cạnh NaOH (sinh NaCl+H₂O) hoặc ăn mòn CaCO₃',
    stateOfMatter: 'LIQUID',
  },
  {
    id: 'el_naoh',
    symbol: 'NaOH',
    nameVi: 'Bazơ NaOH',
    cost: 2,
    atk: 600,
    maxHp: 950,
    tag: 'BASE',
    accentHex: '#A855F7',
    hintVi: 'Tự trung hòa cạnh HCl → xuyên giáp & sinh NaCl + H₂O',
    stateOfMatter: 'LIQUID',
  },
  {
    id: 'el_fe',
    symbol: 'Fe',
    nameVi: 'Sắt',
    cost: 3,
    atk: 850,
    maxHp: 1100,
    tag: 'IRON',
    accentHex: '#FB923C',
    hintVi: 'Đẩy đồng khỏi CuSO₄ → sinh FeSO₄ + Cu trên bàn!',
    stateOfMatter: 'SOLID',
  },
  {
    id: 'el_cuso4',
    symbol: 'CuSO4',
    nameVi: 'Đồng Sunfat',
    cost: 2,
    atk: 650,
    maxHp: 850,
    tag: 'COPPER_SALT',
    accentHex: '#2563EB',
    hintVi: 'Ghép Fe → đẩy Cu ra khỏi muối, sinh thẻ FeSO₄ & Cu',
    stateOfMatter: 'LIQUID',
  },
  {
    id: 'el_caco3',
    symbol: 'CaCO3',
    nameVi: 'Đá Vôi CaCO₃',
    cost: 2,
    atk: 550,
    maxHp: 1200,
    tag: 'CARBONATE',
    accentHex: '#E2E8F0',
    hintVi: 'Ghép HCl → sủi bọt sinh CaCl₂, H₂O & CO₂ dập lửa',
    stateOfMatter: 'SOLID',
  },
  {
    id: 'el_al',
    symbol: 'Al',
    nameVi: 'Nhôm',
    cost: 3,
    atk: 900,
    maxHp: 850,
    tag: 'ALUMINUM',
    accentHex: '#CBD5E1',
    hintVi: 'Ghép Fe₂O₃ + 🔥 2500°C → Nhiệt Nhôm sinh Al₂O₃ + Fe!',
    stateOfMatter: 'SOLID',
  },
  {
    id: 'el_fe2o3',
    symbol: 'Fe2O3',
    nameVi: 'Oxit Sắt III',
    cost: 2,
    atk: 700,
    maxHp: 1050,
    tag: 'IRON_OXIDE',
    accentHex: '#C2410C',
    hintVi: 'Cần thẻ 🔥 2500°C + Al để kích hoạt Nhiệt Nhôm!',
    stateOfMatter: 'SOLID',
  },
  {
    id: 'el_k',
    symbol: 'K',
    nameVi: 'Kali',
    cost: 3,
    atk: 1050,
    maxHp: 700,
    tag: 'ALKALI',
    accentHex: '#E879F9',
    hintVi: 'Kim loại kiềm cực mạnh • Tự nổ cạnh H₂O hoặc Cl',
    stateOfMatter: 'SOLID',
  },
  {
    id: 'el_he',
    symbol: 'He',
    nameVi: 'Heli',
    cost: 1,
    atk: 350,
    maxHp: 1050,
    tag: 'NOBLE',
    accentHex: '#2DD4BF',
    hintVi: 'Khí hiếm trơ chống chịu chi phí thấp (1 Mol)',
    stateOfMatter: 'GAS',
  },
  {
    id: 'el_ag',
    symbol: 'Ag',
    nameVi: 'Bạc',
    cost: 3,
    atk: 950,
    maxHp: 850,
    tag: 'SILVER',
    accentHex: '#818CF8',
    hintVi: 'Ghép Cl → Kết tủa trắng AgCl↓ (+Giáp)',
    stateOfMatter: 'SOLID',
  },
  {
    id: 'el_mg',
    symbol: 'Mg',
    nameVi: 'Magiê',
    cost: 2,
    atk: 800,
    maxHp: 650,
    tag: 'MAGNESIUM',
    accentHex: '#FACC15',
    hintVi: 'Ghép O → MgO tăng +350 ATK toàn đội',
    stateOfMatter: 'SOLID',
  },
  {
    id: 'el_ch4',
    symbol: 'CH4',
    nameVi: 'Metan CH₄',
    cost: 2,
    atk: 750,
    maxHp: 650,
    tag: 'METHANE',
    accentHex: '#D946EF',
    hintVi: 'Ghép Cl + ☀️ Tia UV → Phản ứng thế phá giáp',
    stateOfMatter: 'GAS',
  },
  {
    id: 'el_n2',
    symbol: 'N2',
    nameVi: 'Nitơ N₂',
    cost: 2,
    atk: 600,
    maxHp: 1000,
    tag: 'NITROGEN',
    accentHex: '#14B8A6',
    hintVi: 'Ghép H + 🧪 Xúc Tác Fe → Haber tổng hợp NH₃',
    stateOfMatter: 'GAS',
  },
  // Condition / Catalyst Cards (unlock special high-activation-energy reactions)
  {
    id: 'cond_heat_2500',
    symbol: '2500°C',
    nameVi: 'Lò Nhiệt 2500°C',
    cost: 1,
    atk: 0,
    maxHp: 0,
    tag: 'CONDITION',
    accentHex: '#EF4444',
    hintVi: 'Kích hoạt nhiệt độ sân 2500°C mở khóa Nhiệt Nhôm (Al + Fe₂O₃)',
    isConditionCard: true,
    conditionTag: 'HEAT_2500',
    stateOfMatter: 'ENERGY',
  },
  {
    id: 'cond_electrolysis',
    symbol: '⚡ĐP',
    nameVi: 'Điện Phân Nóng Chảy',
    cost: 1,
    atk: 0,
    maxHp: 0,
    tag: 'CONDITION',
    accentHex: '#38BDF8',
    hintVi: 'Mở khóa Điện phân NaCl → tái sinh Na + Cl trên sân!',
    isConditionCard: true,
    conditionTag: 'ELECTROLYSIS',
    stateOfMatter: 'ENERGY',
  },
  {
    id: 'cond_catalyst',
    symbol: '🧪XT',
    nameVi: 'Xúc Tác Fe / MnO₂',
    cost: 1,
    atk: 0,
    maxHp: 0,
    tag: 'CONDITION',
    accentHex: '#10B981',
    hintVi: 'Mở khóa tổng hợp Haber N₂ + H₂ → NH₃ & tăng áp suất sân',
    isConditionCard: true,
    conditionTag: 'CATALYST_FE_MNO2',
    stateOfMatter: 'ENERGY',
  },
  {
    id: 'cond_uv',
    symbol: '☀️UV',
    nameVi: 'Chiếu Tia UV',
    cost: 1,
    atk: 0,
    maxHp: 0,
    tag: 'CONDITION',
    accentHex: '#C084FC',
    hintVi: 'Mở khóa phản ứng thế quang hóa CH₄ + Cl₂',
    isConditionCard: true,
    conditionTag: 'UV_LIGHT',
    stateOfMatter: 'ENERGY',
  },
];

// ============================================================================
// 2. SPAWNABLE CHEMICAL PRODUCT CARD TEMPLATES
// ============================================================================
export const TCG_PRODUCT_TEMPLATES: Record<string, TcgElementTemplate> = {
  prod_naoh: {
    id: 'prod_naoh',
    symbol: 'NaOH',
    nameVi: 'Xút NaOH',
    cost: 2,
    atk: 750,
    maxHp: 950,
    tag: 'BASE',
    accentHex: '#A855F7',
    hintVi: 'Sản phẩm từ Na + H₂O · Có thể chuỗi với HCl!',
    stateOfMatter: 'LIQUID',
  },
  prod_h2: {
    id: 'prod_h2',
    symbol: 'H2',
    nameVi: 'Khí Hiđro H₂',
    cost: 1,
    atk: 650,
    maxHp: 550,
    tag: 'HYDROGEN',
    accentHex: '#38BDF8',
    hintVi: 'Khí dễ cháy sinh từ Na + H₂O · Có thể nổ tiếp với O!',
    stateOfMatter: 'GAS',
  },
  prod_nacl: {
    id: 'prod_nacl',
    symbol: 'NaCl',
    nameVi: 'Tinh Thể NaCl',
    cost: 2,
    atk: 700,
    maxHp: 1150,
    tag: 'SALT_NACL',
    accentHex: '#22D3EE',
    hintVi: 'Muối tinh thể siêu bền · Có thể ⚡ Điện phân tách lại Na + Cl',
    stateOfMatter: 'SOLID',
  },
  prod_h2o: {
    id: 'prod_h2o',
    symbol: 'H2O',
    nameVi: 'Nước H₂O',
    cost: 1,
    atk: 450,
    maxHp: 900,
    tag: 'WATER',
    accentHex: '#0EA5E9',
    hintVi: 'Sản phẩm nước · Có thể kích nổ chuỗi nếu gặp Na/K!',
    stateOfMatter: 'LIQUID',
  },
  prod_feso4: {
    id: 'prod_feso4',
    symbol: 'FeSO4',
    nameVi: 'Muối FeSO₄',
    cost: 2,
    atk: 800,
    maxHp: 950,
    tag: 'PRODUCT',
    accentHex: '#4ADE80',
    hintVi: 'Sản phẩm từ Fe đẩy Cu khỏi CuSO₄',
    stateOfMatter: 'LIQUID',
  },
  prod_cu: {
    id: 'prod_cu',
    symbol: 'Cu',
    nameVi: 'Đồng Đỏ Cu',
    cost: 2,
    atk: 950,
    maxHp: 900,
    tag: 'PRODUCT',
    accentHex: '#F97316',
    hintVi: 'Kim loại Đồng nguyên chất kết tinh sau phản ứng thế',
    stateOfMatter: 'SOLID',
  },
  prod_cacl2: {
    id: 'prod_cacl2',
    symbol: 'CaCl2',
    nameVi: 'Muối CaCl₂',
    cost: 2,
    atk: 750,
    maxHp: 900,
    tag: 'PRODUCT',
    accentHex: '#60A5FA',
    hintVi: 'Muối sinh ra từ CaCO₃ + 2HCl',
    stateOfMatter: 'SOLID',
  },
  prod_co2: {
    id: 'prod_co2',
    symbol: 'CO2',
    nameVi: 'Khí CO₂',
    cost: 1,
    atk: 550,
    maxHp: 700,
    tag: 'PRODUCT',
    accentHex: '#94A3B8',
    hintVi: 'Khí dập lửa — giảm sát thương lửa trên sân!',
    stateOfMatter: 'GAS',
  },
  prod_al2o3: {
    id: 'prod_al2o3',
    symbol: 'Al2O3',
    nameVi: 'Giáp Al₂O₃',
    cost: 3,
    atk: 900,
    maxHp: 1450,
    tag: 'PRODUCT',
    accentHex: '#E2E8F0',
    hintVi: 'Corundum siêu cứng từ Nhiệt Nhôm 2500°C (+500 Giáp)',
    stateOfMatter: 'SOLID',
  },
  prod_fe_molten: {
    id: 'prod_fe_molten',
    symbol: 'Fe',
    nameVi: 'Sắt Nóng Chảy',
    cost: 3,
    atk: 1200,
    maxHp: 1050,
    tag: 'IRON',
    accentHex: '#FB923C',
    hintVi: 'Chiến binh Sắt nóng chảy đúc từ Nhiệt Nhôm',
    stateOfMatter: 'SOLID',
  },
  prod_agcl: {
    id: 'prod_agcl',
    symbol: 'AgCl↓',
    nameVi: 'Kết Tủa AgCl↓',
    cost: 2,
    atk: 800,
    maxHp: 1250,
    tag: 'PRODUCT',
    accentHex: '#BAE6FD',
    hintVi: 'Kết tủa trắng đóng băng phòng thủ',
    stateOfMatter: 'SOLID',
  },
  prod_mgo: {
    id: 'prod_mgo',
    symbol: 'MgO',
    nameVi: 'Oxit MgO',
    cost: 2,
    atk: 950,
    maxHp: 1000,
    tag: 'PRODUCT',
    accentHex: '#FDE047',
    hintVi: 'Ánh sáng chói lòa tăng sức tấn công toàn đội',
    stateOfMatter: 'SOLID',
  },
  prod_nh3: {
    id: 'prod_nh3',
    symbol: 'NH3',
    nameVi: 'Amoniac NH₃',
    cost: 2,
    atk: 1050,
    maxHp: 900,
    tag: 'BASE',
    accentHex: '#2DD4BF',
    hintVi: 'Sản phẩm quy trình Haber-Bosch · Có thể trung hòa HCl!',
    stateOfMatter: 'GAS',
  },
  prod_ch3cl: {
    id: 'prod_ch3cl',
    symbol: 'CH3Cl',
    nameVi: 'Clometan CH₃Cl',
    cost: 2,
    atk: 1000,
    maxHp: 850,
    tag: 'PRODUCT',
    accentHex: '#E879F9',
    hintVi: 'Sản phẩm thế quang hóa tia UV',
    stateOfMatter: 'GAS',
  },
  prod_na_reborn: {
    id: 'prod_na_reborn',
    symbol: 'Na',
    nameVi: 'Natri Điện Phân',
    cost: 2,
    atk: 850,
    maxHp: 700,
    tag: 'ALKALI',
    accentHex: '#F59E0B',
    hintVi: 'Tái sinh từ Điện phân NaCl — sẵn sàng nổ chuỗi mới!',
    stateOfMatter: 'SOLID',
  },
  prod_cl_reborn: {
    id: 'prod_cl_reborn',
    symbol: 'Cl',
    nameVi: 'Khí Clo Điện Phân',
    cost: 2,
    atk: 800,
    maxHp: 650,
    tag: 'HALOGEN',
    accentHex: '#84CC16',
    hintVi: 'Tái sinh từ Điện phân NaCl!',
    stateOfMatter: 'GAS',
  },
};

// ============================================================================
// 3. AUTHENTIC CHEMICAL REACTIONS (SPONTANEOUS vs CONDITION-GATED + PRODUCTS)
// ============================================================================
export const CHEMICAL_REACTIONS: readonly ChemicalReactionRecipe[] = [
  {
    id: 'rx_na_h2o',
    titleVi: 'Na + H₂O → Nổ Kiềm (Sinh NaOH + H₂)',
    equation: '2Na + 2H₂O → 2NaOH + H₂↑',
    shortEffectVi: 'Nổ tỏa nhiệt 700 DMG & sinh thẻ NaOH + H₂ lên bàn!',
    energyCost: 1,
    reqA: 'ALKALI',
    reqB: 'WATER',
    kind: 'AOE_BLAST',
    power: 700,
    productTemplateIds: ['prod_naoh', 'prod_h2'],
    spontaneous: true,
    deltaTempC: 180,
    deltaPh: 3.5,
  },
  {
    id: 'rx_nacl',
    titleVi: 'Na + Cl → Kết Tinh NaCl (+Giáp)',
    equation: '2Na + Cl₂ → 2NaCl',
    shortEffectVi: '+400 Giáp, +300 LP & sinh Tinh Thể NaCl!',
    energyCost: 1,
    reqA: 'ALKALI',
    reqB: 'HALOGEN',
    kind: 'SHIELD_HEAL',
    power: 400,
    productTemplateIds: ['prod_nacl'],
    spontaneous: true,
    deltaTempC: 120,
  },
  {
    id: 'rx_acid_base',
    titleVi: 'Axit + Bazơ → Trung Hòa (Sinh NaCl + H₂O)',
    equation: 'HCl + NaOH → NaCl + H₂O',
    shortEffectVi: 'Phá khiên, 850 DMG xuyên giáp & sinh NaCl + H₂O!',
    energyCost: 1,
    reqA: 'ACID',
    reqB: 'BASE',
    kind: 'PIERCE_SHIELD',
    power: 850,
    productTemplateIds: ['prod_nacl', 'prod_h2o'],
    spontaneous: true,
    deltaTempC: 45,
    deltaPh: 0,
  },
  {
    id: 'rx_fe_cuso4',
    titleVi: 'Fe + CuSO₄ → Đẩy Kim Loại (Sinh FeSO₄ + Cu)',
    equation: 'Fe + CuSO₄ → FeSO₄ + Cu↓',
    shortEffectVi: '750 DMG xuyên thủ & sinh thẻ FeSO₄ + Đồng Đỏ Cu!',
    energyCost: 1,
    reqA: 'IRON',
    reqB: 'COPPER_SALT',
    kind: 'PIERCE_SHIELD',
    power: 750,
    productTemplateIds: ['prod_feso4', 'prod_cu'],
    spontaneous: false,
    deltaTempC: 25,
  },
  {
    id: 'rx_caco3_hcl',
    titleVi: 'CaCO₃ + 2HCl → Sủi Bọt (Sinh CaCl₂ + H₂O + CO₂)',
    equation: 'CaCO₃ + 2HCl → CaCl₂ + H₂O + CO₂↑',
    shortEffectVi: 'Phá giáp 680 DMG, dập lửa địch & sinh CaCl₂, H₂O, CO₂!',
    energyCost: 1,
    reqA: 'CARBONATE',
    reqB: 'ACID',
    kind: 'PIERCE_SHIELD',
    power: 680,
    productTemplateIds: ['prod_cacl2', 'prod_h2o', 'prod_co2'],
    spontaneous: false,
    activatesCo2Dampen: true,
    deltaPh: 1.5,
  },
  {
    id: 'rx_thermite_gated',
    titleVi: '2Al + Fe₂O₃ → Nhiệt Nhôm 2500°C (Sinh Al₂O₃ + Fe)',
    equation: '2Al + Fe₂O₃ —(2500°C)→ Al₂O₃ + 2Fe',
    shortEffectVi: 'Siêu xuyên giáp 1150 DMG & sinh Giáp Al₂O₃ + Sắt Nóng Chảy!',
    energyCost: 2,
    reqA: 'ALUMINUM',
    reqB: 'IRON_OXIDE',
    kind: 'AOE_BLAST',
    power: 1150,
    productTemplateIds: ['prod_al2o3', 'prod_fe_molten'],
    spontaneous: false,
    requiredCondition: 'HEAT_2500',
    conditionBadgeVi: '🔥 Cần thẻ Lò Nhiệt 2500°C',
    deltaTempC: 900,
  },
  {
    id: 'rx_h2o',
    titleVi: 'H + O → Tổng Hợp H₂O (Hồi Máu)',
    equation: '2H₂ + O₂ → 2H₂O',
    shortEffectVi: 'Hồi +600 LP, +300 HP & sinh thẻ Nước H₂O!',
    energyCost: 1,
    reqA: 'HYDROGEN',
    reqB: 'OXYGEN',
    kind: 'HEAL_TEAM',
    power: 600,
    productTemplateIds: ['prod_h2o'],
    spontaneous: false,
    deltaTempC: 110,
  },
  {
    id: 'rx_co2',
    titleVi: 'C + O → Thiêu Đốt CO₂',
    equation: 'C + O₂ → CO₂',
    shortEffectVi: 'Đốt 700 LP trực tiếp & sinh Khí CO₂!',
    energyCost: 1,
    reqA: 'CARBON',
    reqB: 'OXYGEN',
    kind: 'BURN_LP',
    power: 700,
    productTemplateIds: ['prod_co2'],
    spontaneous: false,
    activatesCo2Dampen: true,
    deltaTempC: 150,
  },
  {
    id: 'rx_agcl',
    titleVi: 'Ag + Cl → Kết Tủa AgCl↓',
    equation: 'Ag⁺ + Cl⁻ → AgCl↓',
    shortEffectVi: '650 DMG, +300 Giáp & sinh Kết Tủa AgCl↓!',
    energyCost: 1,
    reqA: 'SILVER',
    reqB: 'HALOGEN',
    kind: 'PIERCE_SHIELD',
    power: 650,
    productTemplateIds: ['prod_agcl'],
    spontaneous: false,
  },
  {
    id: 'rx_mgo',
    titleVi: 'Mg + O → Ánh Sáng MgO (+ATK)',
    equation: '2Mg + O₂ → 2MgO',
    shortEffectVi: '+350 ATK toàn đội & sinh Oxit MgO!',
    energyCost: 1,
    reqA: 'MAGNESIUM',
    reqB: 'OXYGEN',
    kind: 'ATK_BUFF',
    power: 350,
    productTemplateIds: ['prod_mgo'],
    spontaneous: false,
    deltaTempC: 200,
  },
  {
    id: 'rx_haber_gated',
    titleVi: 'N₂ + 3H₂ ⇌ 2NH₃ (Haber-Bosch)',
    equation: 'N₂ + 3H₂ —(Fe, t°, p)⇌ 2NH₃',
    shortEffectVi: '+450 ATK toàn đội & sinh Amoniac NH₃!',
    energyCost: 1,
    reqA: 'NITROGEN',
    reqB: 'HYDROGEN',
    kind: 'ATK_BUFF',
    power: 450,
    productTemplateIds: ['prod_nh3'],
    spontaneous: false,
    requiredCondition: 'CATALYST_FE_MNO2',
    conditionBadgeVi: '🧪 Cần thẻ Xúc Tác Fe/MnO₂',
  },
  {
    id: 'rx_methane_uv_gated',
    titleVi: 'CH₄ + Cl₂ —(UV)→ CH₃Cl + HCl',
    equation: 'CH₄ + Cl₂ —(UV)→ CH₃Cl + HCl',
    shortEffectVi: 'Gây 900 DMG quang hóa & sinh CH₃Cl!',
    energyCost: 1,
    reqA: 'METHANE',
    reqB: 'HALOGEN',
    kind: 'BURN_LP',
    power: 900,
    productTemplateIds: ['prod_ch3cl'],
    spontaneous: false,
    requiredCondition: 'UV_LIGHT',
    conditionBadgeVi: '☀️ Cần thẻ Chiếu Tia UV',
  },
  {
    id: 'rx_nacl_electrolysis_gated',
    titleVi: '2NaCl —(đpnc)→ 2Na + Cl₂',
    equation: '2NaCl —(đpnc)→ 2Na + Cl₂↑',
    shortEffectVi: 'Điện phân tách muối, tái sinh Na & Cl lên sân!',
    energyCost: 1,
    reqA: 'SALT_NACL',
    reqB: 'SALT_NACL',
    kind: 'ATK_BUFF',
    power: 250,
    productTemplateIds: ['prod_na_reborn', 'prod_cl_reborn'],
    spontaneous: false,
    requiredCondition: 'ELECTROLYSIS',
    conditionBadgeVi: '⚡ Cần thẻ Điện Phân Nóng Chảy',
  },
];

let uidCounter = 1;
function nextUid(prefix: string): string {
  uidCounter += 1;
  return `${prefix}_${uidCounter}_${Math.random().toString(36).slice(2, 6)}`;
}

function shuffleArray<T>(items: readonly T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function getTemplateById(id: string): TcgElementTemplate | undefined {
  return TCG_PRODUCT_TEMPLATES[id] || TCG_ELEMENT_TEMPLATES.find((t) => t.id === id);
}

function instantiateCard(
  tpl: TcgElementTemplate,
  owner: 'p' | 'e',
  overrides?: Partial<TcgCardInstance>,
): TcgCardInstance {
  return {
    uid: nextUid(owner),
    templateId: tpl.id,
    symbol: tpl.symbol,
    nameVi: tpl.nameVi,
    cost: tpl.cost,
    atk: tpl.atk,
    hp: tpl.maxHp,
    maxHp: tpl.maxHp,
    shield: tpl.id === 'prod_al2o3' ? 500 : 0,
    tag: tpl.tag,
    accentHex: tpl.accentHex,
    hintVi: tpl.hintVi,
    hasAttacked: false,
    isConditionCard: tpl.isConditionCard,
    conditionTag: tpl.conditionTag,
    stateOfMatter: tpl.stateOfMatter,
    ...overrides,
  };
}

/**
 * 2x5 Board Adjacency (Slots 0..4 Frontline, Slots 5..9 Backline):
 * Adjacent if sharing an edge horizontally (same row, |colA - colB| === 1) or vertically (same col, different row).
 */
export function areBoardSlotsAdjacent(slotA?: number, slotB?: number): boolean {
  if (typeof slotA !== 'number' || typeof slotB !== 'number') return false;
  if (slotA < 0 || slotB < 0 || slotA >= TCG_MAX_BOARD_SLOTS || slotB >= TCG_MAX_BOARD_SLOTS) {
    return false;
  }
  const rowA = Math.floor(slotA / TCG_BOARD_COLS);
  const colA = slotA % TCG_BOARD_COLS;
  const rowB = Math.floor(slotB / TCG_BOARD_COLS);
  const colB = slotB % TCG_BOARD_COLS;
  return Math.abs(rowA - rowB) + Math.abs(colA - colB) === 1;
}

export function findEmptyBoardSlots(board: readonly TcgCardInstance[]): number[] {
  const occupied = new Set<number>();
  board.forEach((c, idx) => {
    occupied.add(typeof c.slotIndex === 'number' ? c.slotIndex : idx);
  });
  const empty: number[] = [];
  for (let s = 0; s < TCG_MAX_BOARD_SLOTS; s++) {
    if (!occupied.has(s)) empty.push(s);
  }
  return empty;
}

function pickNearestEmptySlot(board: readonly TcgCardInstance[], anchorSlot?: number): number | null {
  const empty = findEmptyBoardSlots(board);
  if (empty.length === 0) return null;
  if (typeof anchorSlot !== 'number') return empty[0];
  const aRow = Math.floor(anchorSlot / TCG_BOARD_COLS);
  const aCol = anchorSlot % TCG_BOARD_COLS;
  empty.sort((s1, s2) => {
    const d1 =
      Math.abs(Math.floor(s1 / TCG_BOARD_COLS) - aRow) +
      Math.abs((s1 % TCG_BOARD_COLS) - aCol);
    const d2 =
      Math.abs(Math.floor(s2 / TCG_BOARD_COLS) - aRow) +
      Math.abs((s2 % TCG_BOARD_COLS) - aCol);
    return d1 - d2;
  });
  return empty[0];
}

function buildBalancedDeck(owner: 'p' | 'e', powerScale = 1): TcgElementTemplate[] {
  const raw: TcgElementTemplate[] = [];
  for (const tpl of TCG_ELEMENT_TEMPLATES) {
    if (owner === 'e' && tpl.isConditionCard) continue; // AI focuses on core elements
    const scaled: TcgElementTemplate =
      powerScale === 1 || tpl.isConditionCard
        ? tpl
        : {
            ...tpl,
            atk: Math.round(tpl.atk * powerScale),
            maxHp: Math.round(tpl.maxHp * powerScale),
          };
    raw.push(scaled);
    if (!tpl.isConditionCard) raw.push(scaled);
  }
  const shuffled = shuffleArray(raw);
  if (owner === 'p') {
    // Guarantee an intuitive opening hand: Na + H2O + Cl + HCl + 1 random/condition card
    const na = shuffled.find((c) => c.id === 'el_na');
    const h2o = shuffled.find((c) => c.id === 'el_h2o');
    const cl = shuffled.find((c) => c.id === 'el_cl');
    const hcl = shuffled.find((c) => c.id === 'el_hcl');
    const picked = [na, h2o, cl, hcl].filter((c): c is TcgElementTemplate => Boolean(c));
    const rest = shuffled.filter((c) => !picked.includes(c));
    return [...picked, ...rest];
  }
  return shuffled;
}

function drawCardsIntoSide(
  side: SimplifiedTcgSideState,
  count: number,
  owner: 'p' | 'e',
): SimplifiedTcgSideState {
  let deck = [...side.deck];
  let discard = [...side.discard];
  const hand = [...side.hand];

  for (let i = 0; i < count; i++) {
    if (hand.length >= TCG_MAX_HAND_SIZE) break;
    if (deck.length === 0) {
      if (discard.length === 0) break;
      deck = shuffleArray(discard);
      discard = [];
    }
    const top = deck.shift();
    if (top) {
      hand.push(instantiateCard(top, owner));
    }
  }

  return { ...side, deck, discard, hand };
}

function appendLog(
  logs: TcgCombatLogEntry[],
  turn: number,
  actor: TcgCombatLogEntry['actor'],
  message: string,
  equation?: string,
): TcgCombatLogEntry[] {
  const next: TcgCombatLogEntry = {
    id: nextUid('log'),
    turn,
    actor,
    message,
    equation,
  };
  return [next, ...logs].slice(0, 40);
}

export function createInitialTcgMatch(
  mode: SimplifiedTcgMode = 'NORMAL',
  towerFloor = 1,
  playerName = 'Bạn',
): SimplifiedTcgState {
  const safeFloor = Math.min(15, Math.max(1, Math.floor(towerFloor)));
  const enemyLp =
    mode === 'TOWER'
      ? 3200 + (safeFloor - 1) * 300
      : mode === 'RANKED'
        ? 4200
        : TCG_STARTING_LP;
  const enemyPowerScale =
    mode === 'TOWER' ? 0.9 + safeFloor * 0.035 : mode === 'RANKED' ? 1.05 : 0.95;

  const enemyName =
    mode === 'TOWER'
      ? `Boss Tháp Tầng ${safeFloor}`
      : mode === 'RANKED'
        ? 'Kiện Tướng Xếp Hạng AI'
        : 'Đấu Sĩ Nguyên Tố AI';

  let player: SimplifiedTcgSideState = {
    name: playerName,
    lp: TCG_STARTING_LP,
    maxLp: TCG_STARTING_LP,
    energy: 3,
    maxEnergy: 3,
    deck: buildBalancedDeck('p', 1),
    hand: [],
    board: [],
    discard: [],
  };

  let enemy: SimplifiedTcgSideState = {
    name: enemyName,
    lp: enemyLp,
    maxLp: enemyLp,
    energy: 2,
    maxEnergy: 2,
    deck: buildBalancedDeck('e', enemyPowerScale),
    hand: [],
    board: [],
    discard: [],
  };

  player = drawCardsIntoSide(player, 5, 'p');
  enemy = drawCardsIntoSide(enemy, 4, 'e');

  return {
    mode,
    towerFloor: safeFloor,
    turn: 1,
    phase: 'PLAYER_TURN',
    subPhase: 'DEPLOY_REACT',
    winner: null,
    player,
    enemy,
    environment: {
      temperatureC: 25,
      ph: 7.0,
      pressureAtm: 1.0,
      activeConditions: [],
      co2FireDampenTurns: 0,
    },
    usedReactionIdsThisTurn: [],
    chainCount: 0,
    lastChainEquation: null,
    totalDamageDealt: 0,
    reactionsTriggeredCount: 0,
    triggeredEquations: [],
    lastBanner: {
      title: 'Bàn Đấu 10 Ô Hóa Học Đã Sẵn Sàng!',
      detail: 'Kéo thả thẻ bài lên nhau để phản ứng sinh sản phẩm thật, hoặc đặt Na sát H₂O để kích nổ dây chuyền!',
      tone: 'cyan',
    },
    logs: [
      {
        id: nextUid('log'),
        turn: 1,
        actor: 'SYSTEM',
        message: `Khởi tranh vs ${enemyName} (${enemyLp} LP). Bàn đấu 10 ô (2×5) • 25°C • pH 7.0 • 1.0 atm.`,
      },
    ],
  };
}

function matchesRequirement(card: Pick<TcgCardInstance, 'tag' | 'symbol'>, req: string): boolean {
  return card.tag === req || card.symbol.toUpperCase() === req.toUpperCase();
}

export function isReactionConditionSatisfied(
  recipe: ChemicalReactionRecipe,
  env: ArenaEnvironmentState,
): boolean {
  if (!recipe.requiredCondition) return true;
  if (env.activeConditions.includes(recipe.requiredCondition)) return true;
  if (recipe.requiredCondition === 'HEAT_2500' && env.temperatureC >= 500) return true;
  return false;
}

/**
 * Smart Drag-and-Drop Chemistry Preview:
 * Checks whether any two cards (or a single NaCl + Electrolysis) form a valid reaction,
 * returning equation, spawned products, and whether a Condition/Catalyst gate is locked.
 */
export function previewPairReaction(
  cardA: Pick<TcgCardInstance, 'tag' | 'symbol' | 'isConditionCard' | 'conditionTag'>,
  cardB: Pick<TcgCardInstance, 'tag' | 'symbol' | 'isConditionCard' | 'conditionTag'>,
  env: ArenaEnvironmentState,
): PairReactionPreview | null {
  if (cardA.isConditionCard || cardB.isConditionCard) return null;

  for (const recipe of CHEMICAL_REACTIONS) {
    const forward = matchesRequirement(cardA, recipe.reqA) && matchesRequirement(cardB, recipe.reqB);
    const reverse = matchesRequirement(cardA, recipe.reqB) && matchesRequirement(cardB, recipe.reqA);
    if (!forward && !reverse) continue;

    const satisfied = isReactionConditionSatisfied(recipe, env);
    const spawnsSymbols = recipe.productTemplateIds.map(
      (pid) => getTemplateById(pid)?.symbol ?? pid,
    );
    return {
      recipe,
      canTrigger: satisfied,
      lockedReasonVi: satisfied
        ? undefined
        : recipe.conditionBadgeVi ||
          (recipe.requiredCondition ? `Cần ${CONDITION_LABELS_VI[recipe.requiredCondition].name}` : undefined),
      spawnsSymbols,
    };
  }
  return null;
}

/**
 * Inspect both board & hand cards of the given side to detect all triggerable Chemical Reactions.
 */
export function findAvailableReactions(
  side: SimplifiedTcgSideState,
  usedIds: readonly string[],
  env?: ArenaEnvironmentState,
): AvailableReactionOption[] {
  const pool = [...side.board, ...side.hand].filter((c) => !c.isConditionCard);
  const options: AvailableReactionOption[] = [];
  const effectiveEnv: ArenaEnvironmentState = env ?? {
    temperatureC: 25,
    ph: 7.0,
    pressureAtm: 1.0,
    activeConditions: [],
    co2FireDampenTurns: 0,
  };

  for (const recipe of CHEMICAL_REACTIONS) {
    if (usedIds.includes(recipe.id)) continue;

    let cardA: TcgCardInstance | undefined;
    let cardB: TcgCardInstance | undefined;

    for (const c of pool) {
      if (!cardA && matchesRequirement(c, recipe.reqA)) {
        cardA = c;
      }
    }
    if (!cardA) continue;

    // Special single-card Electrolysis allows electrolyzing 1 NaCl when condition is active
    if (recipe.id === 'rx_nacl_electrolysis_gated') {
      cardB = pool.find((c) => c.uid !== cardA!.uid && matchesRequirement(c, recipe.reqB)) ?? cardA;
    } else {
      for (const c of pool) {
        if (c.uid !== cardA.uid && matchesRequirement(c, recipe.reqB)) {
          cardB = c;
          break;
        }
      }
    }
    if (!cardB) continue;

    const condMet = isReactionConditionSatisfied(recipe, effectiveEnv);
    if (!condMet) continue;
    if (side.energy < recipe.energyCost) continue;

    options.push({
      recipe,
      sourceUidA: cardA.uid,
      sourceUidB: cardB.uid,
      sourceSymbols: [cardA.symbol, cardB.symbol],
    });
  }

  return options;
}

export function getHighlightedReactionCardUids(
  options: readonly AvailableReactionOption[],
): Set<string> {
  const set = new Set<string>();
  for (const opt of options) {
    set.add(opt.sourceUidA);
    set.add(opt.sourceUidB);
  }
  return set;
}

/**
 * Detects if any 2 cards standing in ADJACENT slots on the player's 2x5 board
 * trigger a Spontaneous Chemical Reaction (`Na + H2O`, `Na + Cl`, `HCl + NaOH`).
 */
export function findSpontaneousAdjacentPair(
  state: SimplifiedTcgState,
): { cardA: TcgCardInstance; cardB: TcgCardInstance; recipe: ChemicalReactionRecipe } | null {
  if (state.winner) return null;
  const board = state.player.board;
  for (let i = 0; i < board.length; i++) {
    for (let j = i + 1; j < board.length; j++) {
      const a = board[i];
      const b = board[j];
      if (!areBoardSlotsAdjacent(a.slotIndex, b.slotIndex)) continue;
      const preview = previewPairReaction(a, b, state.environment);
      if (preview && preview.recipe.spontaneous && preview.canTrigger) {
        return { cardA: a, cardB: b, recipe: preview.recipe };
      }
    }
  }
  return null;
}

/**
 * Activates a Condition/Catalyst card from the player's hand to modify Arena Environment
 * (e.g. Heat 2500°C unlocks Thermite, Electrolysis unlocks NaCl splitting, UV unlocks CH4+Cl2).
 */
export function activateConditionCard(
  state: SimplifiedTcgState,
  handUid: string,
): SimplifiedTcgState {
  if (state.phase !== 'PLAYER_TURN' || state.winner) return state;
  const card = state.player.hand.find((c) => c.uid === handUid);
  if (!card || !card.isConditionCard || !card.conditionTag) return state;
  if (state.player.energy < card.cost) return state;

  const cond = card.conditionTag;
  const nextConditions = state.environment.activeConditions.includes(cond)
    ? state.environment.activeConditions
    : [...state.environment.activeConditions, cond];

  const nextEnv: ArenaEnvironmentState = {
    ...state.environment,
    activeConditions: nextConditions,
    temperatureC: cond === 'HEAT_2500' ? 2500 : state.environment.temperatureC,
    pressureAtm: cond === 'CATALYST_FE_MNO2' ? 200 : state.environment.pressureAtm,
  };

  const tpl = getTemplateById(card.templateId);
  return {
    ...state,
    subPhase: 'DEPLOY_REACT',
    environment: nextEnv,
    player: {
      ...state.player,
      energy: state.player.energy - card.cost,
      hand: state.player.hand.filter((c) => c.uid !== handUid),
      discard: tpl ? [...state.player.discard, tpl] : state.player.discard,
    },
    lastBanner: {
      title: `Kích Hoạt Điều Kiện: ${card.nameVi}`,
      detail: card.hintVi,
      tone: 'amber',
    },
    logs: appendLog(
      state.logs,
      state.turn,
      'REACTION',
      `Kích hoạt thẻ điều kiện ${card.nameVi} (${CONDITION_LABELS_VI[cond].badge}).`,
    ),
  };
}

export function summonPlayerCard(
  state: SimplifiedTcgState,
  handUid: string,
  preferredSlotIndex?: number,
): SimplifiedTcgState {
  if (state.phase !== 'PLAYER_TURN' || state.winner) return state;

  const idx = state.player.hand.findIndex((c) => c.uid === handUid);
  if (idx < 0) return state;
  const card = state.player.hand[idx];

  // If user plays a Condition/Catalyst card, activate arena condition directly
  if (card.isConditionCard) {
    return activateConditionCard(state, handUid);
  }

  if (state.player.board.length >= TCG_MAX_BOARD_SLOTS) return state;
  if (state.player.energy < card.cost) return state;

  const emptySlots = findEmptyBoardSlots(state.player.board);
  if (emptySlots.length === 0) return state;
  const slotIndex =
    typeof preferredSlotIndex === 'number' && emptySlots.includes(preferredSlotIndex)
      ? preferredSlotIndex
      : emptySlots[0];

  const nextHand = state.player.hand.filter((c) => c.uid !== handUid);
  const summoned: TcgCardInstance = { ...card, hasAttacked: false, slotIndex };
  const nextBoard = [...state.player.board, summoned];

  return {
    ...state,
    subPhase: 'DEPLOY_REACT',
    chainCount: 0,
    player: {
      ...state.player,
      energy: state.player.energy - card.cost,
      hand: nextHand,
      board: nextBoard,
    },
    lastBanner: {
      title: `Triệu Hồi ${card.nameVi} (${card.symbol}) → Ô ${slotIndex + 1}`,
      detail: `ATK ${card.atk} • HP ${card.hp} • Kéo thả vào chất khác hoặc đặt sát chất tương tác để phản ứng!`,
      tone: 'cyan',
    },
    logs: appendLog(
      state.logs,
      state.turn,
      'PLAYER',
      `Triệu hồi ${card.nameVi} (${card.symbol}) vào Ô ${slotIndex + 1} (${card.cost} Mol).`,
    ),
  };
}

/**
 * Core True Chemistry Reaction Resolver:
 * - Consumes participating reactant cards (hand/board)
 * - Applies exothermic/endothermic/pierce/heal/buff effects (scaled by Chain Reaction multiplier & CO2 fire dampen)
 * - Spawns real chemical product cards (`recipe.productTemplateIds`) onto empty board slots
 * - Converts overflow products into bonus DMG / LP / Hand cleanly if board is 10/10 full!
 */
function resolveReactionCore(
  state: SimplifiedTcgState,
  recipe: ChemicalReactionRecipe,
  uidA: string,
  uidB: string,
  opts: {
    consumeReactants: boolean;
    chargeEnergy: boolean;
    isChainStep: boolean;
    anchorSlot?: number;
  },
): SimplifiedTcgState {
  const nextChain = opts.isChainStep ? Math.max(2, state.chainCount + 1) : 1;
  const chainMult = 1 + (nextChain - 1) * 0.25;
  const isFireReaction = (recipe.deltaTempC ?? 0) >= 150;
  const fireMult =
    isFireReaction && state.environment.co2FireDampenTurns > 0 ? 0.8 : 1.0;
  const effectivePower = Math.round(recipe.power * chainMult * fireMult);

  let player: SimplifiedTcgSideState = {
    ...state.player,
    energy: opts.chargeEnergy
      ? Math.max(0, state.player.energy - recipe.energyCost)
      : state.player.energy,
    hand: [...state.player.hand],
    board: state.player.board.map((c) => ({ ...c })),
    discard: [...state.player.discard],
  };

  let enemy: SimplifiedTcgSideState = {
    ...state.enemy,
    board: state.enemy.board.map((c) => ({ ...c })),
    discard: [...state.enemy.discard],
  };

  let anchorSlot = opts.anchorSlot;
  if (opts.consumeReactants) {
    const consumeIds = new Set<string>([uidA, uidB]);
    // Check player board
    const remainingPlayerBoard: TcgCardInstance[] = [];
    for (const c of player.board) {
      if (consumeIds.has(c.uid)) {
        if (anchorSlot === undefined && typeof c.slotIndex === 'number') {
          anchorSlot = c.slotIndex;
        }
        const tpl = getTemplateById(c.templateId);
        if (tpl) player.discard.push(tpl);
      } else {
        remainingPlayerBoard.push(c);
      }
    }
    player.board = remainingPlayerBoard;

    // Check player hand
    const remainingHand: TcgCardInstance[] = [];
    for (const c of player.hand) {
      if (consumeIds.has(c.uid)) {
        const tpl = getTemplateById(c.templateId);
        if (tpl) player.discard.push(tpl);
      } else {
        remainingHand.push(c);
      }
    }
    player.hand = remainingHand;

    // Also allow corrosive/displacement drag onto an enemy board card!
    const remainingEnemyBoard: TcgCardInstance[] = [];
    for (const ec of enemy.board) {
      if (consumeIds.has(ec.uid)) {
        const tpl = getTemplateById(ec.templateId);
        if (tpl) enemy.discard.push(tpl);
      } else {
        remainingEnemyBoard.push(ec);
      }
    }
    enemy.board = remainingEnemyBoard;
  }

  let damageDone = 0;

  switch (recipe.kind) {
    case 'SHIELD_HEAL': {
      player.lp = Math.min(player.maxLp, player.lp + Math.round(300 * chainMult));
      player.board = player.board.map((c) => ({
        ...c,
        shield: c.shield + effectivePower,
      }));
      break;
    }
    case 'HEAL_TEAM': {
      player.lp = Math.min(player.maxLp, player.lp + effectivePower);
      player.board = player.board.map((c) => ({
        ...c,
        hp: Math.min(c.maxHp, c.hp + 300),
      }));
      break;
    }
    case 'BURN_LP': {
      damageDone = effectivePower;
      enemy.lp = Math.max(0, enemy.lp - effectivePower);
      enemy.board = enemy.board.map((c) => ({
        ...c,
        atk: Math.max(150, c.atk - 150),
      }));
      break;
    }
    case 'PIERCE_SHIELD': {
      damageDone = effectivePower;
      enemy.board = enemy.board.map((c) => ({ ...c, shield: 0 }));
      enemy.lp = Math.max(0, enemy.lp - effectivePower);
      if (recipe.id === 'rx_agcl') {
        player.board = player.board.map((c) => ({ ...c, shield: c.shield + 300 }));
      }
      break;
    }
    case 'AOE_BLAST': {
      damageDone = effectivePower;
      if (enemy.board.length > 0) {
        const survivors: TcgCardInstance[] = [];
        const newDiscard = [...enemy.discard];
        for (const ec of enemy.board) {
          const hit = Math.round(effectivePower * 0.65);
          const shieldAbsorb = Math.min(ec.shield, hit);
          const rem = hit - shieldAbsorb;
          const nextHp = ec.hp - rem;
          if (nextHp > 0) {
            survivors.push({ ...ec, shield: ec.shield - shieldAbsorb, hp: nextHp });
          } else {
            const tpl = getTemplateById(ec.templateId);
            if (tpl) newDiscard.push(tpl);
          }
        }
        enemy.board = survivors;
        enemy.discard = newDiscard;
      }
      const lpSplash = Math.round(effectivePower * 0.55);
      enemy.lp = Math.max(0, enemy.lp - lpSplash);
      break;
    }
    case 'ATK_BUFF': {
      player.board = player.board.map((c) => ({
        ...c,
        atk: c.atk + effectivePower,
      }));
      break;
    }
  }

  // TRUE CHEMICAL PRODUCT SPAWNING ONTO 10-SLOT BOARD (+ 10/10 Overflow Protection)
  const spawnedSymbols: string[] = [];
  const overflowNotes: string[] = [];

  for (const prodId of recipe.productTemplateIds) {
    const prodTpl = getTemplateById(prodId);
    if (!prodTpl) continue;

    const slot = pickNearestEmptySlot(player.board, anchorSlot);
    if (slot !== null) {
      const spawned = instantiateCard(prodTpl, 'p', {
        slotIndex: slot,
        spawnedByReaction: true,
        hasAttacked: false,
      });
      player.board.push(spawned);
      spawnedSymbols.push(prodTpl.symbol);
    } else {
      // Board 10/10 full -> Energy Overload conversion by state of matter
      if (prodTpl.stateOfMatter === 'GAS') {
        enemy.lp = Math.max(0, enemy.lp - 240);
        damageDone += 240;
        overflowNotes.push(`${prodTpl.symbol} quá tải nổ +240 DMG`);
      } else if (player.hand.length < TCG_MAX_HAND_SIZE) {
        player.hand.push(instantiateCard(prodTpl, 'p', { spawnedByReaction: true }));
        overflowNotes.push(`${prodTpl.symbol} chuyển vào tay bài`);
      } else {
        player.lp = Math.min(player.maxLp, player.lp + 240);
        overflowNotes.push(`${prodTpl.symbol} hóa năng lượng hồi +240 LP`);
      }
    }
  }

  // Update Arena Environment Telemetry
  const nextEnv: ArenaEnvironmentState = {
    ...state.environment,
    temperatureC: Math.max(
      25,
      Math.min(3000, state.environment.temperatureC + (recipe.deltaTempC ?? 0)),
    ),
    ph:
      recipe.id === 'rx_acid_base'
        ? 7.0
        : Number(
            Math.max(0, Math.min(14, state.environment.ph + (recipe.deltaPh ?? 0))).toFixed(1),
          ),
    co2FireDampenTurns: recipe.activatesCo2Dampen
      ? Math.max(2, state.environment.co2FireDampenTurns)
      : state.environment.co2FireDampenTurns,
  };

  const winner: 'PLAYER' | 'ENEMY' | null = enemy.lp <= 0 ? 'PLAYER' : null;
  const triggeredEquations = state.triggeredEquations.includes(recipe.equation)
    ? state.triggeredEquations
    : [...state.triggeredEquations, recipe.equation];

  const spawnSummary =
    spawnedSymbols.length > 0 ? ` • Sinh thẻ: ${spawnedSymbols.join(' + ')}` : '';
  const overflowSummary = overflowNotes.length > 0 ? ` • ${overflowNotes.join(', ')}` : '';
  const chainPrefix = nextChain >= 2 ? `🔥 CHAIN x${nextChain}! ` : '⚡ PHẢN ỨNG: ';

  return {
    ...state,
    phase: winner ? 'FINISHED' : state.phase,
    subPhase: winner ? 'END' : 'DEPLOY_REACT',
    winner,
    player,
    enemy,
    environment: nextEnv,
    usedReactionIdsThisTurn: opts.isChainStep
      ? state.usedReactionIdsThisTurn
      : [...state.usedReactionIdsThisTurn, recipe.id],
    chainCount: nextChain,
    lastChainEquation: recipe.equation,
    totalDamageDealt: state.totalDamageDealt + damageDone,
    reactionsTriggeredCount: state.reactionsTriggeredCount + 1,
    triggeredEquations,
    lastBanner: {
      title: `${chainPrefix}${recipe.titleVi}`,
      detail: `${recipe.shortEffectVi}${spawnSummary}${overflowSummary}`,
      equation: recipe.equation,
      tone: nextChain >= 2 ? 'rose' : 'amber',
      chainLevel: nextChain,
    },
    logs: appendLog(
      state.logs,
      state.turn,
      'REACTION',
      `${chainPrefix}${recipe.titleVi}${spawnSummary}${overflowSummary}`,
      recipe.equation,
    ),
  };
}

/**
 * Free Drag-and-Drop Pair Reaction (Hand -> Board, Board -> Board, or Player -> Enemy reactant).
 */
export function executePairReaction(
  state: SimplifiedTcgState,
  sourceUid: string,
  targetUid: string,
): { state: SimplifiedTcgState; triggered: boolean; error?: string; equation?: string; recipeId?: string; titleVi?: string } {
  if (state.phase !== 'PLAYER_TURN' || state.winner) {
    return { state, triggered: false, error: 'Chưa đến lượt của bạn.' };
  }
  if (sourceUid === targetUid) {
    return { state, triggered: false };
  }

  const allCards = [...state.player.hand, ...state.player.board, ...state.enemy.board];
  const cardA = allCards.find((c) => c.uid === sourceUid);
  const cardB = allCards.find((c) => c.uid === targetUid);
  if (!cardA || !cardB) return { state, triggered: false };

  const preview = previewPairReaction(cardA, cardB, state.environment);
  if (!preview) {
    return {
      state,
      triggered: false,
      error: `${cardA.symbol} và ${cardB.symbol} không có phản ứng hóa học trực tiếp ở điều kiện hiện tại.`,
    };
  }
  if (!preview.canTrigger) {
    return {
      state,
      triggered: false,
      error: preview.lockedReasonVi || 'Chưa đủ điều kiện phản ứng!',
    };
  }
  if (state.player.energy < preview.recipe.energyCost) {
    return {
      state,
      triggered: false,
      error: `Cần ${preview.recipe.energyCost} Mol năng lượng để kích hoạt ${preview.recipe.equation}.`,
    };
  }

  const anchorSlot =
    typeof cardB.slotIndex === 'number'
      ? cardB.slotIndex
      : typeof cardA.slotIndex === 'number'
        ? cardA.slotIndex
        : undefined;

  const nextState = resolveReactionCore(state, preview.recipe, cardA.uid, cardB.uid, {
    consumeReactants: true,
    chargeEnergy: true,
    isChainStep: false,
    anchorSlot,
  });

  return {
    state: nextState,
    triggered: true,
    equation: preview.recipe.equation,
    recipeId: preview.recipe.id,
    titleVi: preview.recipe.titleVi,
  };
}

/**
 * Resolves 1 Spontaneous Adjacent Auto-Reaction / Chain Reaction step on the player's 2x5 board.
 */
export function resolveSpontaneousAdjacentStep(state: SimplifiedTcgState): {
  state: SimplifiedTcgState;
  triggered: boolean;
  equation?: string;
  recipeId?: string;
  titleVi?: string;
} {
  const pair = findSpontaneousAdjacentPair(state);
  if (!pair) return { state, triggered: false };
  const nextState = resolveReactionCore(state, pair.recipe, pair.cardA.uid, pair.cardB.uid, {
    consumeReactants: true,
    chargeEnergy: false, // Spontaneous exothermic reaction is self-driven!
    isChainStep: state.chainCount > 0,
    anchorSlot: pair.cardA.slotIndex,
  });
  return {
    state: nextState,
    triggered: true,
    equation: pair.recipe.equation,
    recipeId: pair.recipe.id,
    titleVi: pair.recipe.titleVi,
  };
}

/**
 * One-click Chemical Reaction trigger from the floating reaction radar bar.
 */
export function triggerPlayerReaction(
  state: SimplifiedTcgState,
  recipeId: string,
): SimplifiedTcgState {
  if (state.phase !== 'PLAYER_TURN' || state.winner) return state;
  const available = findAvailableReactions(
    state.player,
    state.usedReactionIdsThisTurn,
    state.environment,
  );
  const chosen = available.find((opt) => opt.recipe.id === recipeId);
  if (!chosen) return state;

  // Consume reactants only if both are already deployed on board (preserves opening hand flexibility)
  const bothOnBoard =
    state.player.board.some((c) => c.uid === chosen.sourceUidA) &&
    state.player.board.some((c) => c.uid === chosen.sourceUidB);

  const anchor = state.player.board.find((c) => c.uid === chosen.sourceUidA)?.slotIndex;
  return resolveReactionCore(state, chosen.recipe, chosen.sourceUidA, chosen.sourceUidB, {
    consumeReactants: bothOnBoard,
    chargeEnergy: true,
    isChainStep: false,
    anchorSlot: anchor,
  });
}

export function attackWithPlayerCard(
  state: SimplifiedTcgState,
  attackerUid: string,
  targetUid: string | 'DIRECT',
): SimplifiedTcgState {
  if (state.phase !== 'PLAYER_TURN' || state.winner) return state;
  const attacker = state.player.board.find((c) => c.uid === attackerUid);
  if (!attacker || attacker.hasAttacked) return state;

  if (targetUid === 'DIRECT') {
    if (state.enemy.board.length > 0) return state;
    const dmg = attacker.atk;
    const nextEnemyLp = Math.max(0, state.enemy.lp - dmg);
    const nextPlayerBoard = state.player.board.map((c) =>
      c.uid === attackerUid ? { ...c, hasAttacked: true } : c,
    );
    const winner: 'PLAYER' | 'ENEMY' | null = nextEnemyLp <= 0 ? 'PLAYER' : null;

    return {
      ...state,
      phase: winner ? 'FINISHED' : state.phase,
      subPhase: winner ? 'END' : 'COMBAT',
      winner,
      player: { ...state.player, board: nextPlayerBoard },
      enemy: { ...state.enemy, lp: nextEnemyLp },
      totalDamageDealt: state.totalDamageDealt + dmg,
      lastBanner: {
        title: `${attacker.nameVi} Tấn Công Trực Tiếp!`,
        detail: `Gây ${dmg} sát thương thẳng vào LP đối thủ!`,
        tone: 'emerald',
      },
      logs: appendLog(
        state.logs,
        state.turn,
        'PLAYER',
        `${attacker.nameVi} (${attacker.symbol}) đánh trực tiếp gây ${dmg} LP!`,
      ),
    };
  }

  const defender = state.enemy.board.find((c) => c.uid === targetUid);
  if (!defender) return state;

  const dmgToDef = attacker.atk;
  const defShieldAbsorb = Math.min(defender.shield, dmgToDef);
  const defHpRem = defender.hp - (dmgToDef - defShieldAbsorb);
  const defDestroyed = defHpRem <= 0;

  const counterDmg = Math.round(defender.atk * 0.5);
  const atkShieldAbsorb = Math.min(attacker.shield, counterDmg);
  const atkHpRem = attacker.hp - (counterDmg - atkShieldAbsorb);
  const atkDestroyed = atkHpRem <= 0;

  const overkillLp = defDestroyed
    ? Math.max(0, Math.round((dmgToDef - defender.hp - defender.shield) * 0.5))
    : 0;
  const nextEnemyLp = Math.max(0, state.enemy.lp - overkillLp);

  const nextEnemyBoard = defDestroyed
    ? state.enemy.board.filter((c) => c.uid !== defender.uid)
    : state.enemy.board.map((c) =>
        c.uid === defender.uid
          ? { ...c, shield: c.shield - defShieldAbsorb, hp: defHpRem }
          : c,
      );

  const nextPlayerBoard = atkDestroyed
    ? state.player.board.filter((c) => c.uid !== attacker.uid)
    : state.player.board.map((c) =>
        c.uid === attacker.uid
          ? { ...c, shield: c.shield - atkShieldAbsorb, hp: atkHpRem, hasAttacked: true }
          : c,
      );

  const nextEnemyDiscard = [...state.enemy.discard];
  if (defDestroyed) {
    const tpl = getTemplateById(defender.templateId);
    if (tpl) nextEnemyDiscard.push(tpl);
  }
  const nextPlayerDiscard = [...state.player.discard];
  if (atkDestroyed) {
    const tpl = getTemplateById(attacker.templateId);
    if (tpl) nextPlayerDiscard.push(tpl);
  }

  const winner: 'PLAYER' | 'ENEMY' | null = nextEnemyLp <= 0 ? 'PLAYER' : null;
  const detail = defDestroyed
    ? `Tiêu diệt ${defender.nameVi}${overkillLp > 0 ? ` và xuyên ${overkillLp} LP!` : '!'}`
    : `${defender.nameVi} còn ${defHpRem} HP (phản công ${counterDmg} DMG).`;

  return {
    ...state,
    phase: winner ? 'FINISHED' : state.phase,
    subPhase: winner ? 'END' : 'COMBAT',
    winner,
    player: { ...state.player, board: nextPlayerBoard, discard: nextPlayerDiscard },
    enemy: {
      ...state.enemy,
      lp: nextEnemyLp,
      board: nextEnemyBoard,
      discard: nextEnemyDiscard,
    },
    totalDamageDealt: state.totalDamageDealt + dmgToDef + overkillLp,
    lastBanner: {
      title: `${attacker.symbol} ⚔️ ${defender.symbol}`,
      detail,
      tone: defDestroyed ? 'emerald' : 'cyan',
    },
    logs: appendLog(
      state.logs,
      state.turn,
      'PLAYER',
      `${attacker.nameVi} tấn công ${defender.nameVi}: ${detail}`,
    ),
  };
}

export function endPlayerTurn(state: SimplifiedTcgState): SimplifiedTcgState {
  if (state.phase !== 'PLAYER_TURN' || state.winner) return state;

  const nextMaxEnergy = Math.min(TCG_MAX_ENERGY, state.enemy.maxEnergy + 1);
  let enemy: SimplifiedTcgSideState = {
    ...state.enemy,
    maxEnergy: nextMaxEnergy,
    energy: nextMaxEnergy,
    board: state.enemy.board.map((c) => ({ ...c, hasAttacked: false })),
  };
  enemy = drawCardsIntoSide(enemy, 1, 'e');

  return {
    ...state,
    phase: 'ENEMY_TURN',
    subPhase: 'END',
    enemy,
    usedReactionIdsThisTurn: [],
    chainCount: 0,
    lastBanner: {
      title: `Lượt Của ${enemy.name}`,
      detail: `Đối thủ nạp ${enemy.energy} Mol năng lượng và chuẩn bị hành động...`,
      tone: 'rose',
    },
    logs: appendLog(
      state.logs,
      state.turn,
      'SYSTEM',
      `Kết thúc lượt bạn. Chuyển sang ${enemy.name}.`,
    ),
  };
}

/**
 * Executes ONE deterministic enemy action step and returns updated state.
 */
export function runSingleEnemyAiStep(state: SimplifiedTcgState): SimplifiedTcgState {
  if (state.phase !== 'ENEMY_TURN' || state.winner) return state;

  // 1. Summon strongest affordable card onto next open slot in enemy's 2x5 board
  if (state.enemy.board.length < TCG_MAX_BOARD_SLOTS) {
    const affordable = state.enemy.hand
      .filter((c) => !c.isConditionCard && c.cost <= state.enemy.energy)
      .sort((a, b) => b.atk - a.atk);
    const emptySlots = findEmptyBoardSlots(state.enemy.board);
    if (affordable.length > 0 && emptySlots.length > 0) {
      const pick = affordable[0];
      const slotIndex = emptySlots[0];
      return {
        ...state,
        enemy: {
          ...state.enemy,
          energy: state.enemy.energy - pick.cost,
          hand: state.enemy.hand.filter((c) => c.uid !== pick.uid),
          board: [...state.enemy.board, { ...pick, hasAttacked: false, slotIndex }],
        },
        lastBanner: {
          title: `${state.enemy.name} Triệu Hồi ${pick.nameVi} (${pick.symbol})`,
          detail: `Ô ${slotIndex + 1} • ATK ${pick.atk} • HP ${pick.hp}`,
          tone: 'rose',
        },
        logs: appendLog(
          state.logs,
          state.turn,
          'ENEMY',
          `${state.enemy.name} triệu hồi ${pick.nameVi} (${pick.symbol}) vào Ô ${slotIndex + 1}.`,
        ),
      };
    }
  }

  // 2. Attack with next ready enemy element
  const readyAttacker = state.enemy.board.find((c) => !c.hasAttacked);
  if (readyAttacker) {
    if (state.player.board.length === 0) {
      const dmg = readyAttacker.atk;
      const nextPlayerLp = Math.max(0, state.player.lp - dmg);
      const winner: 'PLAYER' | 'ENEMY' | null = nextPlayerLp <= 0 ? 'ENEMY' : null;
      return {
        ...state,
        phase: winner ? 'FINISHED' : 'ENEMY_TURN',
        winner,
        player: { ...state.player, lp: nextPlayerLp },
        enemy: {
          ...state.enemy,
          board: state.enemy.board.map((c) =>
            c.uid === readyAttacker.uid ? { ...c, hasAttacked: true } : c,
          ),
        },
        lastBanner: {
          title: `${readyAttacker.nameVi} Tấn Công Trực Tiếp!`,
          detail: `Bạn mất ${dmg} LP!`,
          tone: 'rose',
        },
        logs: appendLog(
          state.logs,
          state.turn,
          'ENEMY',
          `${readyAttacker.nameVi} đánh trực tiếp gây ${dmg} sát thương lên bạn.`,
        ),
      };
    }

    const target = [...state.player.board].sort((a, b) => a.hp - b.hp)[0];
    const dmg = readyAttacker.atk;
    const shieldAbsorb = Math.min(target.shield, dmg);
    const nextHp = target.hp - (dmg - shieldAbsorb);
    const destroyed = nextHp <= 0;

    const counterDmg = Math.round(target.atk * 0.5);
    const atkNextHp = readyAttacker.hp - counterDmg;
    const atkDestroyed = atkNextHp <= 0;

    const nextPlayerBoard = destroyed
      ? state.player.board.filter((c) => c.uid !== target.uid)
      : state.player.board.map((c) =>
          c.uid === target.uid
            ? { ...c, shield: c.shield - shieldAbsorb, hp: nextHp }
            : c,
        );

    const nextEnemyBoard = atkDestroyed
      ? state.enemy.board.filter((c) => c.uid !== readyAttacker.uid)
      : state.enemy.board.map((c) =>
          c.uid === readyAttacker.uid
            ? { ...c, hp: atkNextHp, hasAttacked: true }
            : c,
        );

    return {
      ...state,
      player: { ...state.player, board: nextPlayerBoard },
      enemy: { ...state.enemy, board: nextEnemyBoard },
      lastBanner: {
        title: `Đối Thủ: ${readyAttacker.symbol} ⚔️ ${target.symbol}`,
        detail: destroyed
          ? `${target.nameVi} bị tiêu diệt!`
          : `${target.nameVi} chống đỡ (còn ${nextHp} HP).`,
        tone: 'rose',
      },
      logs: appendLog(
        state.logs,
        state.turn,
        'ENEMY',
        `${readyAttacker.nameVi} tấn công ${target.nameVi} (${dmg} DMG).`,
      ),
    };
  }

  // 3. Return turn to Player (+1 max Mol, draw 1 card, cool down CO2 dampen)
  const nextTurn = state.turn + 1;
  const nextPlayerMaxEnergy = Math.min(TCG_MAX_ENERGY, state.player.maxEnergy + 1);
  let nextPlayer: SimplifiedTcgSideState = {
    ...state.player,
    maxEnergy: nextPlayerMaxEnergy,
    energy: nextPlayerMaxEnergy,
    board: state.player.board.map((c) => ({ ...c, hasAttacked: false })),
  };
  nextPlayer = drawCardsIntoSide(nextPlayer, 1, 'p');

  return {
    ...state,
    turn: nextTurn,
    phase: 'PLAYER_TURN',
    subPhase: 'DEPLOY_REACT',
    player: nextPlayer,
    environment: {
      ...state.environment,
      co2FireDampenTurns: Math.max(0, state.environment.co2FireDampenTurns - 1),
    },
    usedReactionIdsThisTurn: [],
    chainCount: 0,
    lastBanner: {
      title: `Lượt ${nextTurn} — Đến Lượt Bạn!`,
      detail: `Hồi đầy ${nextPlayer.energy}/${nextPlayer.maxEnergy} Mol năng lượng và rút thêm 1 thẻ bài.`,
      tone: 'cyan',
    },
    logs: appendLog(
      state.logs,
      nextTurn,
      'SYSTEM',
      `Lượt ${nextTurn}: Hồi ${nextPlayer.energy} Mol năng lượng, rút 1 lá bài.`,
    ),
  };
}

export function surrenderTcgMatch(state: SimplifiedTcgState): SimplifiedTcgState {
  if (state.winner) return state;
  return {
    ...state,
    phase: 'FINISHED',
    subPhase: 'END',
    winner: 'ENEMY',
    lastBanner: {
      title: 'Bạn Đã Đầu Hàng',
      detail: 'Trận đấu kết thúc.',
      tone: 'rose',
    },
  };
}
