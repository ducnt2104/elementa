// src/domain/simplifiedTcgEngine.ts
// Pure, Deterministic Finite State Machine (FSM) for Simplified ELEMENTA TCG (P4)
// 30-Second Ruleset: 4000 LP, Auto-Refilling Mol Energy (+1/turn, max 10), 5 Element Slots,
// Zero Complex Tribute Traps, Auto-Highlighted Chemical Reactions, Anti-Stuck Turn Loop.

export type SimplifiedTcgMode = 'NORMAL' | 'TOWER' | 'RANKED';
export type SimplifiedTcgPhase = 'PLAYER_TURN' | 'ENEMY_TURN' | 'FINISHED';

export type ElementRoleTag =
  | 'ALKALI'
  | 'HALOGEN'
  | 'HYDROGEN'
  | 'OXYGEN'
  | 'CARBON'
  | 'IRON'
  | 'ALUMINUM'
  | 'ACID'
  | 'BASE'
  | 'NOBLE'
  | 'SILVER'
  | 'MAGNESIUM';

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
}

export interface AvailableReactionOption {
  recipe: ChemicalReactionRecipe;
  sourceUidA: string;
  sourceUidB: string;
  sourceSymbols: [string, string];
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
  winner: 'PLAYER' | 'ENEMY' | null;
  player: SimplifiedTcgSideState;
  enemy: SimplifiedTcgSideState;
  usedReactionIdsThisTurn: string[];
  totalDamageDealt: number;
  reactionsTriggeredCount: number;
  triggeredEquations: string[];
  lastBanner: {
    title: string;
    detail: string;
    equation?: string;
    tone: 'cyan' | 'amber' | 'emerald' | 'rose';
  } | null;
  logs: TcgCombatLogEntry[];
}

export const TCG_STARTING_LP = 4000;
export const TCG_MAX_ENERGY = 10;
export const TCG_MAX_BOARD_SLOTS = 5;
export const TCG_MAX_HAND_SIZE = 7;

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
    hintVi: 'Ghép Cl → NaCl (+Giáp) hoặc O → Nổ nhiệt',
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
    hintVi: 'Ghép Na → NaCl (+Giáp) hoặc Ag → Kết tủa',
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
    hintVi: 'Ghép O → H₂O (Hồi máu toàn đội)',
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
    hintVi: 'Ghép H → H₂O, C → CO₂, Mg → Tăng ATK',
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
    hintVi: 'Ghép O → CO₂ (Thiêu đốt 700 LP địch)',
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
    hintVi: 'Ghép NaOH → Trung hòa xuyên giáp 850 DMG',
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
    hintVi: 'Ghép HCl → Trung hòa phá khiên xuyên giáp',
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
    hintVi: 'Ghép Al → Phản ứng Nhiệt Nhôm 950 DMG',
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
    hintVi: 'Ghép Fe → Nhiệt Nhôm 2500°C xuyên giáp',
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
    hintVi: 'Kim loại kiềm cực mạnh • Ghép Cl hoặc O',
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
    hintVi: 'Khí hiếm chống chịu chi phí thấp (1 Mol)',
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
    hintVi: 'Ghép Cl → Kết tủa trắng AgCl↓',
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
  },
];

export const CHEMICAL_REACTIONS: readonly ChemicalReactionRecipe[] = [
  {
    id: 'rx_nacl',
    titleVi: 'Na + Cl → NaCl (Tăng Giáp)',
    equation: '2Na + Cl₂ → 2NaCl',
    shortEffectVi: '+400 Giáp toàn sân & +300 LP',
    energyCost: 1,
    reqA: 'ALKALI',
    reqB: 'HALOGEN',
    kind: 'SHIELD_HEAL',
    power: 400,
  },
  {
    id: 'rx_h2o',
    titleVi: 'H + O → H₂O (Hồi Máu)',
    equation: '2H₂ + O₂ → 2H₂O',
    shortEffectVi: 'Hồi +600 LP & +300 HP toàn sân',
    energyCost: 1,
    reqA: 'HYDROGEN',
    reqB: 'OXYGEN',
    kind: 'HEAL_TEAM',
    power: 600,
  },
  {
    id: 'rx_co2',
    titleVi: 'C + O → CO₂ (Thiêu Đốt)',
    equation: 'C + O₂ → CO₂',
    shortEffectVi: 'Đốt 700 LP trực tiếp lên địch',
    energyCost: 1,
    reqA: 'CARBON',
    reqB: 'OXYGEN',
    kind: 'BURN_LP',
    power: 700,
  },
  {
    id: 'rx_acid_base',
    titleVi: 'Axit + Bazơ → Trung Hòa',
    equation: 'HCl + NaOH → NaCl + H₂O',
    shortEffectVi: 'Phá khiên & gây 850 DMG xuyên giáp',
    energyCost: 1,
    reqA: 'ACID',
    reqB: 'BASE',
    kind: 'PIERCE_SHIELD',
    power: 850,
  },
  {
    id: 'rx_thermite',
    titleVi: 'Al + Fe → Nhiệt Nhôm',
    equation: '2Al + Fe₂O₃ → Al₂O₃ + 2Fe',
    shortEffectVi: 'Gây 950 DMG xuyên thủ lên địch',
    energyCost: 2,
    reqA: 'ALUMINUM',
    reqB: 'IRON',
    kind: 'AOE_BLAST',
    power: 950,
  },
  {
    id: 'rx_alkali_o2',
    titleVi: 'Kim Loại Kiềm + O₂ → Nổ Nhiệt',
    equation: '4Na + O₂ → 2Na₂O',
    shortEffectVi: 'Bùng nổ 800 DMG lên phe địch',
    energyCost: 2,
    reqA: 'ALKALI',
    reqB: 'OXYGEN',
    kind: 'AOE_BLAST',
    power: 800,
  },
  {
    id: 'rx_agcl',
    titleVi: 'Ag + Cl → AgCl↓ (Kết Tủa)',
    equation: 'Ag⁺ + Cl⁻ → AgCl↓',
    shortEffectVi: '650 DMG & +300 Giáp toàn sân',
    energyCost: 1,
    reqA: 'SILVER',
    reqB: 'HALOGEN',
    kind: 'PIERCE_SHIELD',
    power: 650,
  },
  {
    id: 'rx_mgo',
    titleVi: 'Mg + O → MgO (Chói Lòa)',
    equation: '2Mg + O₂ → 2MgO',
    shortEffectVi: '+350 ATK cho mọi thẻ phe ta',
    energyCost: 1,
    reqA: 'MAGNESIUM',
    reqB: 'OXYGEN',
    kind: 'ATK_BUFF',
    power: 350,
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

function instantiateCard(tpl: TcgElementTemplate, owner: 'p' | 'e'): TcgCardInstance {
  return {
    uid: nextUid(owner),
    templateId: tpl.id,
    symbol: tpl.symbol,
    nameVi: tpl.nameVi,
    cost: tpl.cost,
    atk: tpl.atk,
    hp: tpl.maxHp,
    maxHp: tpl.maxHp,
    shield: 0,
    tag: tpl.tag,
    accentHex: tpl.accentHex,
    hintVi: tpl.hintVi,
    hasAttacked: false,
  };
}

function buildBalancedDeck(owner: 'p' | 'e', powerScale = 1): TcgElementTemplate[] {
  // 26-card balanced deck with rich reaction pairs (2 copies of each element)
  const raw: TcgElementTemplate[] = [];
  for (const tpl of TCG_ELEMENT_TEMPLATES) {
    const scaled: TcgElementTemplate =
      powerScale === 1
        ? tpl
        : {
            ...tpl,
            atk: Math.round(tpl.atk * powerScale),
            maxHp: Math.round(tpl.maxHp * powerScale),
          };
    raw.push(scaled, scaled);
  }
  // Ensure opening hand has at least 1 low-cost & reaction-friendly cards
  const shuffled = shuffleArray(raw);
  if (owner === 'p') {
    const starterGuaranteed = shuffled.filter((c) => c.symbol === 'Na' || c.symbol === 'Cl');
    if (starterGuaranteed.length >= 2) {
      const rest = shuffled.filter((c) => c !== starterGuaranteed[0] && c !== starterGuaranteed[1]);
      return [starterGuaranteed[0], starterGuaranteed[1], ...rest];
    }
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
  return [next, ...logs].slice(0, 30);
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

  player = drawCardsIntoSide(player, 4, 'p');
  enemy = drawCardsIntoSide(enemy, 4, 'e');

  return {
    mode,
    towerFloor: safeFloor,
    turn: 1,
    phase: 'PLAYER_TURN',
    winner: null,
    player,
    enemy,
    usedReactionIdsThisTurn: [],
    totalDamageDealt: 0,
    reactionsTriggeredCount: 0,
    triggeredEquations: [],
    lastBanner: {
      title: 'Trận Đấu Bắt Đầu!',
      detail: 'Triệu hồi nguyên tố xuống sân hoặc kết hợp phản ứng hóa học đang phát sáng.',
      tone: 'cyan',
    },
    logs: [
      {
        id: nextUid('log'),
        turn: 1,
        actor: 'SYSTEM',
        message: `Khởi tranh vs ${enemyName} (${enemyLp} LP). Lượt 1 bắt đầu với 3 Mol năng lượng!`,
      },
    ],
  };
}

function matchesRequirement(card: TcgCardInstance, req: string): boolean {
  return card.tag === req || card.symbol.toUpperCase() === req.toUpperCase();
}

/**
 * Inspect both board & hand cards of the given side to detect all triggerable Chemical Reactions.
 * Players never need to memorize formulas — valid pairs glow automatically.
 */
export function findAvailableReactions(
  side: SimplifiedTcgSideState,
  usedIds: readonly string[],
): AvailableReactionOption[] {
  const pool = [...side.board, ...side.hand];
  const options: AvailableReactionOption[] = [];

  for (const recipe of CHEMICAL_REACTIONS) {
    if (usedIds.includes(recipe.id)) continue;
    if (side.energy < recipe.energyCost) continue;

    let cardA: TcgCardInstance | undefined;
    let cardB: TcgCardInstance | undefined;

    for (const c of pool) {
      if (!cardA && matchesRequirement(c, recipe.reqA)) {
        cardA = c;
      }
    }
    if (!cardA) continue;

    for (const c of pool) {
      if (c.uid !== cardA.uid && matchesRequirement(c, recipe.reqB)) {
        cardB = c;
        break;
      }
    }
    if (!cardB) continue;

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

export function summonPlayerCard(
  state: SimplifiedTcgState,
  handUid: string,
): SimplifiedTcgState {
  if (state.phase !== 'PLAYER_TURN' || state.winner) return state;
  if (state.player.board.length >= TCG_MAX_BOARD_SLOTS) return state;

  const idx = state.player.hand.findIndex((c) => c.uid === handUid);
  if (idx < 0) return state;
  const card = state.player.hand[idx];
  if (state.player.energy < card.cost) return state;

  const nextHand = state.player.hand.filter((c) => c.uid !== handUid);
  const summoned: TcgCardInstance = { ...card, hasAttacked: false };
  const nextBoard = [...state.player.board, summoned];

  return {
    ...state,
    player: {
      ...state.player,
      energy: state.player.energy - card.cost,
      hand: nextHand,
      board: nextBoard,
    },
    lastBanner: {
      title: `Triệu Hồi ${card.nameVi} (${card.symbol})`,
      detail: `ATK ${card.atk} • HP ${card.hp} • Sẵn sàng tấn công hoặc kích hoạt phản ứng!`,
      tone: 'cyan',
    },
    logs: appendLog(
      state.logs,
      state.turn,
      'PLAYER',
      `Triệu hồi ${card.nameVi} (${card.symbol}) tốn ${card.cost} Mol.`,
    ),
  };
}

export function triggerPlayerReaction(
  state: SimplifiedTcgState,
  recipeId: string,
): SimplifiedTcgState {
  if (state.phase !== 'PLAYER_TURN' || state.winner) return state;
  const available = findAvailableReactions(state.player, state.usedReactionIdsThisTurn);
  const chosen = available.find((opt) => opt.recipe.id === recipeId);
  if (!chosen) return state;

  const { recipe } = chosen;
  let player = {
    ...state.player,
    energy: Math.max(0, state.player.energy - recipe.energyCost),
    board: state.player.board.map((c) => ({ ...c })),
  };
  let enemy = {
    ...state.enemy,
    board: state.enemy.board.map((c) => ({ ...c })),
  };

  let damageDone = 0;

  switch (recipe.kind) {
    case 'SHIELD_HEAL': {
      player.lp = Math.min(player.maxLp, player.lp + 300);
      player.board = player.board.map((c) => ({
        ...c,
        shield: c.shield + recipe.power,
      }));
      break;
    }
    case 'HEAL_TEAM': {
      player.lp = Math.min(player.maxLp, player.lp + recipe.power);
      player.board = player.board.map((c) => ({
        ...c,
        hp: Math.min(c.maxHp, c.hp + 300),
      }));
      break;
    }
    case 'BURN_LP': {
      damageDone = recipe.power;
      enemy.lp = Math.max(0, enemy.lp - recipe.power);
      enemy.board = enemy.board.map((c) => ({
        ...c,
        atk: Math.max(150, c.atk - 150),
      }));
      break;
    }
    case 'PIERCE_SHIELD': {
      damageDone = recipe.power;
      // Strip enemy shields first and deal direct piercing damage
      enemy.board = enemy.board.map((c) => ({ ...c, shield: 0 }));
      enemy.lp = Math.max(0, enemy.lp - recipe.power);
      if (recipe.id === 'rx_agcl') {
        player.board = player.board.map((c) => ({ ...c, shield: c.shield + 300 }));
      }
      break;
    }
    case 'AOE_BLAST': {
      damageDone = recipe.power;
      if (enemy.board.length > 0) {
        const survivors: TcgCardInstance[] = [];
        const newDiscard = [...enemy.discard];
        for (const ec of enemy.board) {
          const hit = Math.round(recipe.power * 0.65);
          const shieldAbsorb = Math.min(ec.shield, hit);
          const rem = hit - shieldAbsorb;
          const nextHp = ec.hp - rem;
          if (nextHp > 0) {
            survivors.push({ ...ec, shield: ec.shield - shieldAbsorb, hp: nextHp });
          } else {
            const tpl = TCG_ELEMENT_TEMPLATES.find((t) => t.id === ec.templateId);
            if (tpl) newDiscard.push(tpl);
          }
        }
        enemy.board = survivors;
        enemy.discard = newDiscard;
      }
      const lpSplash = Math.round(recipe.power * 0.55);
      enemy.lp = Math.max(0, enemy.lp - lpSplash);
      break;
    }
    case 'ATK_BUFF': {
      player.board = player.board.map((c) => ({
        ...c,
        atk: c.atk + recipe.power,
      }));
      break;
    }
  }

  const winner: 'PLAYER' | 'ENEMY' | null = enemy.lp <= 0 ? 'PLAYER' : null;
  const triggeredEquations = state.triggeredEquations.includes(recipe.equation)
    ? state.triggeredEquations
    : [...state.triggeredEquations, recipe.equation];

  return {
    ...state,
    phase: winner ? 'FINISHED' : state.phase,
    winner,
    player,
    enemy,
    usedReactionIdsThisTurn: [...state.usedReactionIdsThisTurn, recipe.id],
    totalDamageDealt: state.totalDamageDealt + damageDone,
    reactionsTriggeredCount: state.reactionsTriggeredCount + 1,
    triggeredEquations,
    lastBanner: {
      title: `⚡ PHẢN ỨNG: ${recipe.titleVi}`,
      detail: recipe.shortEffectVi,
      equation: recipe.equation,
      tone: 'amber',
    },
    logs: appendLog(
      state.logs,
      state.turn,
      'REACTION',
      `${recipe.titleVi} — ${recipe.shortEffectVi}`,
      recipe.equation,
    ),
  };
}

export function attackWithPlayerCard(
  state: SimplifiedTcgState,
  attackerUid: string,
  targetUid: string | 'DIRECT',
): SimplifiedTcgState {
  if (state.phase !== 'PLAYER_TURN' || state.winner) return state;
  const attacker = state.player.board.find((c) => c.uid === attackerUid);
  if (!attacker || attacker.hasAttacked) return state;

  // Direct LP attack (allowed when enemy has no element defenders on board)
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

  // Board-vs-Board combat
  const defender = state.enemy.board.find((c) => c.uid === targetUid);
  if (!defender) return state;

  const dmgToDef = attacker.atk;
  const defShieldAbsorb = Math.min(defender.shield, dmgToDef);
  const defHpRem = defender.hp - (dmgToDef - defShieldAbsorb);
  const defDestroyed = defHpRem <= 0;

  // Defender deals 50% counter-attack damage so offense feels snappy and strategic
  const counterDmg = Math.round(defender.atk * 0.5);
  const atkShieldAbsorb = Math.min(attacker.shield, counterDmg);
  const atkHpRem = attacker.hp - (counterDmg - atkShieldAbsorb);
  const atkDestroyed = atkHpRem <= 0;

  // Overkill splash damage to enemy LP if defender is destroyed
  const overkillLp = defDestroyed ? Math.max(0, Math.round((dmgToDef - defender.hp - defender.shield) * 0.5)) : 0;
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
    const tpl = TCG_ELEMENT_TEMPLATES.find((t) => t.id === defender.templateId);
    if (tpl) nextEnemyDiscard.push(tpl);
  }
  const nextPlayerDiscard = [...state.player.discard];
  if (atkDestroyed) {
    const tpl = TCG_ELEMENT_TEMPLATES.find((t) => t.id === attacker.templateId);
    if (tpl) nextPlayerDiscard.push(tpl);
  }

  const winner: 'PLAYER' | 'ENEMY' | null = nextEnemyLp <= 0 ? 'PLAYER' : null;
  const detail = defDestroyed
    ? `Tiêu diệt ${defender.nameVi}${overkillLp > 0 ? ` và xuyên ${overkillLp} LP!` : '!'}`
    : `${defender.nameVi} còn ${defHpRem} HP (phản công ${counterDmg} DMG).`;

  return {
    ...state,
    phase: winner ? 'FINISHED' : state.phase,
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
    enemy,
    usedReactionIdsThisTurn: [],
    lastBanner: {
      title: `Lượt Của ${enemy.name}`,
      detail: `Đối thủ nạp ${enemy.energy} Mol năng lượng và chuẩn bị hành động...`,
      tone: 'rose',
    },
    logs: appendLog(state.logs, state.turn, 'SYSTEM', `Kết thúc lượt bạn. Chuyển sang ${enemy.name}.`),
  };
}

/**
 * Executes ONE deterministic enemy action step and returns updated state.
 * Calling repeatedly until `phase !== 'ENEMY_TURN'` guarantees smooth animated AI turns that never freeze.
 */
export function runSingleEnemyAiStep(state: SimplifiedTcgState): SimplifiedTcgState {
  if (state.phase !== 'ENEMY_TURN' || state.winner) return state;

  // 1. Summon strongest affordable card if board has room
  if (state.enemy.board.length < TCG_MAX_BOARD_SLOTS) {
    const affordable = state.enemy.hand
      .filter((c) => c.cost <= state.enemy.energy)
      .sort((a, b) => b.atk - a.atk);
    if (affordable.length > 0) {
      const pick = affordable[0];
      return {
        ...state,
        enemy: {
          ...state.enemy,
          energy: state.enemy.energy - pick.cost,
          hand: state.enemy.hand.filter((c) => c.uid !== pick.uid),
          board: [...state.enemy.board, { ...pick, hasAttacked: false }],
        },
        lastBanner: {
          title: `${state.enemy.name} Triệu Hồi ${pick.nameVi} (${pick.symbol})`,
          detail: `ATK ${pick.atk} • HP ${pick.hp}`,
          tone: 'rose',
        },
        logs: appendLog(
          state.logs,
          state.turn,
          'ENEMY',
          `${state.enemy.name} triệu hồi ${pick.nameVi} (${pick.symbol}).`,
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

    // Target lowest-HP player element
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

  // 3. No more enemy moves -> cleanly return turn to Player (+1 max Mol & draw 1 card)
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
    player: nextPlayer,
    usedReactionIdsThisTurn: [],
    lastBanner: {
      title: `Lượt ${nextTurn} — Đến Lượt Bạn!`,
      detail: `Hồi đầy ${nextPlayer.energy}/${nextPlayer.maxEnergy} Mol năng lượng và rút thêm 1 nguyên tố.`,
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
    winner: 'ENEMY',
    lastBanner: {
      title: 'Bạn Đã Đầu Hàng',
      detail: 'Trận đấu kết thúc.',
      tone: 'rose',
    },
  };
}
