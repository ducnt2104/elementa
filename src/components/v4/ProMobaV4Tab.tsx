import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Coins,
  Hammer,
  Play,
  RotateCcw,
  ShoppingBag,
  Swords,
  Trophy,
  X,
  Zap,
} from 'lucide-react';
import {
  type MobaSkillKey,
  type PublicUser,
} from '../../services/rustApiClient';
import wasmBridge, {
  type CoreMobaHeroDef,
  type MobaMatchState,
} from '../../services/wasmBridge';
import { LivingVfxEngine } from '../../vfx/livingVfxEngine';
import {
  ReactionCutInOverlay,
  useReactionScreenShake,
  type ReactionCutInData,
} from '../../vfx/ReactionCutInOverlay';
import { soundManagerV4 } from '../../vfx/soundManagerV4';
import type {
  CompiledMobaSkillView,
  StoredHeroLoadoutSet,
} from './SkillForgeLoadoutTab';

export interface ProMobaV4TabProps {
  user?: PublicUser | null;
  initialHeroId?: string;
  forgedHero?: unknown;
  onNavigate?: (tab: string) => void;
}

type MobaMapChoice = 'ThreeVsThree' | 'FiveVsFive';
type SummonerSpellId = 'Flash' | 'Heal' | 'Cleanse' | 'Smite' | 'Ignite';

interface CcState {
  stun: number;
  petrify: number;
  slow: number;
  silence: number;
  corrosion: number;
}

interface BranchingItemUi {
  id: string;
  name_vi: string;
  formula: string;
  tier: 1 | 2 | 3;
  cost: number;
  recipe: string[];
  ad: number;
  ap: number;
  hp: number;
  armor: number;
  speed: number;
}

interface LiveHero {
  id: string;
  symbol: string;
  name_vi: string;
  team: 'Blue' | 'Red';
  isPlayer: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  level: number;
  xp: number;
  hp: number;
  maxHp: number;
  shield: number;
  mana: number;
  maxMana: number;
  ad: number;
  ap: number;
  armor: number;
  speed: number;
  range: number;
  gold: number;
  kills: number;
  deaths: number;
  assists: number;
  alive: boolean;
  respawn: number;
  inBush: boolean;
  stealthed: boolean;
  stealthBreak: number;
  cc: CcState;
  buffs: { catalyst: number; heat: number; dragon: number };
  skillCd: [number, number, number, number];
  summonerCd: number;
  attackCd: number;
  recallTimer: number;
  items: string[];
  elementalTag: string;
  aiGoalX: number;
  aiGoalY: number;
}

interface LiveTower {
  id: string;
  team: 'Blue' | 'Red';
  isNexus: boolean;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  range: number;
  aggroTargetId: string | null;
  aggroIsHero: boolean;
  escalationStacks: number;
  fireCd: number;
}

interface LiveMinion {
  id: number;
  team: 'Blue' | 'Red';
  lane: 'Top' | 'Mid' | 'Bot';
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  ad: number;
  isSuper: boolean;
  goldValue: number;
  atkCd: number;
}

interface LiveCamp {
  id: string;
  name_vi: string;
  buffKind: 'catalyst' | 'heat' | 'dragon';
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  respawn: number;
  gold: number;
}

interface LiveProjectile {
  id: number;
  ownerId: string;
  team: 'Blue' | 'Red';
  x: number;
  y: number;
  vx: number;
  vy: number;
  distLeft: number;
  radius: number;
  damage: number;
  color: string;
  tag: string;
  ccKind?: keyof CcState;
  ccSecs?: number;
}

interface LiveBush {
  id: string;
  x: number;
  y: number;
  r: number;
}

interface FloatingBanner {
  id: number;
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
}

interface MobaRuntime {
  mode: MobaMapChoice;
  mapSize: number;
  elapsed: number;
  waveTimer: number;
  nextId: number;
  heroes: LiveHero[];
  towers: LiveTower[];
  minions: LiveMinion[];
  camps: LiveCamp[];
  projectiles: LiveProjectile[];
  bushes: LiveBush[];
  popups: FloatingBanner[];
  pings: Array<{ x: number; y: number; label: string; color: string; life: number }>;
  winner: 'Blue' | 'Red' | null;
  cameraX: number;
  cameraY: number;
  manualPanTimer: number;
  moveTarget: { x: number; y: number } | null;
  wasmState: MobaMatchState | null;
}

const LOCAL_LOADOUT_SETS_KEY = 'elementa_v45_hero_loadout_sets';
const MAP_SIZE = 2400;

const SUMMONER_SPELLS: Array<{
  id: SummonerSpellId;
  name_vi: string;
  cd: number;
  badge: string;
  color: string;
}> = [
  { id: 'Flash', name_vi: 'Tốc Biến', cd: 45, badge: 'Dịch chuyển 340', color: 'border-amber-400/60 bg-amber-500/20 text-amber-200' },
  { id: 'Heal', name_vi: 'Hồi Máu', cd: 35, badge: '+220 HP + Tốc', color: 'border-emerald-400/60 bg-emerald-500/20 text-emerald-200' },
  { id: 'Cleanse', name_vi: 'Thanh Tẩy', cd: 35, badge: 'Giải mọi CC', color: 'border-cyan-400/60 bg-cyan-500/20 text-cyan-200' },
  { id: 'Smite', name_vi: 'Trừng Trị', cd: 20, badge: '600 Sát thương chuẩn', color: 'border-orange-400/60 bg-orange-500/20 text-orange-200' },
  { id: 'Ignite', name_vi: 'Thiêu Đốt', cd: 30, badge: '260 Chuẩn + Cháy', color: 'border-rose-400/60 bg-rose-500/20 text-rose-200' },
];

const BRANCHING_ITEMS: BranchingItemUi[] = [
  // Tier 1
  { id: 't1_al_powder', name_vi: 'Bột Nhôm Al', formula: 'Al(s)', tier: 1, cost: 350, recipe: [], ad: 14, ap: 0, hp: 0, armor: 0, speed: 0 },
  { id: 't1_hematite_ore', name_vi: 'Quặng Sắt Fe2O3', formula: 'Fe2O3', tier: 1, cost: 400, recipe: [], ad: 8, ap: 0, hp: 110, armor: 10, speed: 0 },
  { id: 't1_electrolyte_drop', name_vi: 'Điện Giải NaCl', formula: 'NaCl', tier: 1, cost: 350, recipe: [], ad: 0, ap: 18, hp: 0, armor: 0, speed: 12 },
  { id: 't1_pt_grain', name_vi: 'Hạt Xúc Tác Pt', formula: 'Pt', tier: 1, cost: 450, recipe: [], ad: 0, ap: 22, hp: 60, armor: 0, speed: 0 },
  { id: 't1_bauxite_shard', name_vi: 'Mảnh Bauxit', formula: 'Al2O3', tier: 1, cost: 350, recipe: [], ad: 0, ap: 0, hp: 130, armor: 16, speed: 0 },
  { id: 't1_argon_vial', name_vi: 'Ống Khí Argon', formula: 'Ar', tier: 1, cost: 400, recipe: [], ad: 0, ap: 0, hp: 90, armor: 10, speed: 24 },
  // Tier 2
  { id: 't2_thermite_core', name_vi: 'Lõi Nhiệt Nhôm', formula: '2Al+Fe2O3', tier: 2, cost: 1150, recipe: ['t1_al_powder', 't1_hematite_ore'], ad: 38, ap: 0, hp: 160, armor: 14, speed: 10 },
  { id: 't2_catalyst_reactor', name_vi: 'Bầu Xúc Tác Pt', formula: 'Pt/NaCl', tier: 2, cost: 1200, recipe: ['t1_electrolyte_drop', 't1_pt_grain'], ad: 0, ap: 52, hp: 100, armor: 0, speed: 18 },
  { id: 't2_passivation_plate', name_vi: 'Giáp Thụ Động', formula: 'Al2O3/Ar', tier: 2, cost: 1200, recipe: ['t1_bauxite_shard', 't1_argon_vial'], ad: 0, ap: 0, hp: 280, armor: 34, speed: 28 },
  // Tier 3
  { id: 't3_thermite_executioner', name_vi: 'Đại Đao Nhiệt Nhôm', formula: '2500°C', tier: 3, cost: 2500, recipe: ['t2_thermite_core', 't1_al_powder'], ad: 78, ap: 0, hp: 240, armor: 20, speed: 20 },
  { id: 't3_quantum_ozone_scepter', name_vi: 'Trượng Ozon O3', formula: 'O3+Pt', tier: 3, cost: 2600, recipe: ['t2_catalyst_reactor', 't1_pt_grain'], ad: 0, ap: 105, hp: 160, armor: 12, speed: 24 },
  { id: 't3_stainless_citadel', name_vi: 'Pháo Đài Inox', formula: 'Fe-Cr-Ni', tier: 3, cost: 2500, recipe: ['t2_passivation_plate', 't1_hematite_ore'], ad: 16, ap: 0, hp: 580, armor: 70, speed: 35 },
];

const FALLBACK_HEROES: CoreMobaHeroDef[] = [
  { id: 'hero_na_brawler', symbol: 'Na', name_vi: 'Natri — Hiệp Sĩ Kiềm', name_en: 'Sodium', role: 'Tank', max_hp: 850, max_mana: 320, attack_damage: 60, ability_power: 18, armor: 38, magic_resist: 32, move_speed: 320, attack_range: 145, skills: [] },
  { id: 'hero_fe_warden', symbol: 'Fe', name_vi: 'Sắt — Giám Ngục Thép', name_en: 'Iron', role: 'Fighter', max_hp: 860, max_mana: 280, attack_damage: 64, ability_power: 12, armor: 42, magic_resist: 32, move_speed: 315, attack_range: 150, skills: [] },
  { id: 'hero_cl_toxic', symbol: 'Cl', name_vi: 'Clo — Thích Khách Halogen', name_en: 'Chlorine', role: 'Mage', max_hp: 650, max_mana: 440, attack_damage: 48, ability_power: 46, armor: 24, magic_resist: 34, move_speed: 315, attack_range: 330, skills: [] },
  { id: 'hero_cu_striker', symbol: 'Cu', name_vi: 'Đồng — Xạ Thủ Dẫn Điện', name_en: 'Copper', role: 'Marksman', max_hp: 630, max_mana: 340, attack_damage: 68, ability_power: 14, armor: 26, magic_resist: 28, move_speed: 320, attack_range: 360, skills: [] },
  { id: 'hero_al_vanguard', symbol: 'Al', name_vi: 'Nhôm — Tiên Phong Lưỡng Tính', name_en: 'Aluminium', role: 'Tank', max_hp: 900, max_mana: 310, attack_damage: 58, ability_power: 18, armor: 44, magic_resist: 36, move_speed: 312, attack_range: 145, skills: [] },
  { id: 'hero_o_arsonist', symbol: 'O', name_vi: 'Oxi — Pháp Sư Thiêu Đốt', name_en: 'Oxygen', role: 'Mage', max_hp: 640, max_mana: 460, attack_damage: 46, ability_power: 50, armor: 22, magic_resist: 34, move_speed: 318, attack_range: 340, skills: [] },
];

function readLoadoutSetForHero(heroId: string): StoredHeroLoadoutSet | null {
  if (typeof window === 'undefined' || !window.localStorage) return null;
  try {
    const raw = window.localStorage.getItem(LOCAL_LOADOUT_SETS_KEY);
    if (!raw) return null;
    const map = JSON.parse(raw) as Record<string, StoredHeroLoadoutSet>;
    return map[heroId] ?? null;
  } catch {
    return null;
  }
}

function effectiveItemCost(item: BranchingItemUi, ownedItems: string[]): { cost: number; matched: string[] } {
  let discount = 0;
  const matched: string[] = [];
  const pool = [...ownedItems];
  for (const req of item.recipe) {
    const idx = pool.indexOf(req);
    if (idx >= 0) {
      pool.splice(idx, 1);
      matched.push(req);
      const comp = BRANCHING_ITEMS.find((b) => b.id === req);
      if (comp) discount += comp.cost;
    }
  }
  return { cost: Math.max(0, item.cost - discount), matched };
}

function createMobaRuntime(
  mode: MobaMapChoice,
  playerHero: CoreMobaHeroDef,
  allHeroes: CoreMobaHeroDef[],
): MobaRuntime {
  const teamSize = mode === 'ThreeVsThree' ? 3 : 5;
  const others = allHeroes.filter((h) => h.id !== playerHero.id);
  const pickDef = (idx: number) => others[idx % Math.max(1, others.length)] ?? playerHero;

  const makeHero = (
    def: CoreMobaHeroDef,
    team: 'Blue' | 'Red',
    idx: number,
    isPlayer: boolean,
  ): LiveHero => {
    const x = team === 'Blue' ? 240 + idx * 55 : MAP_SIZE - 240 - idx * 55;
    const y = team === 'Blue' ? MAP_SIZE - 240 - idx * 55 : 240 + idx * 55;
    return {
      id: `${team}_${def.symbol}_${idx}`,
      symbol: def.symbol,
      name_vi: def.name_vi,
      team,
      isPlayer,
      x,
      y,
      vx: 0,
      vy: 0,
      level: 1,
      xp: 0,
      hp: def.max_hp,
      maxHp: def.max_hp,
      shield: 0,
      mana: def.max_mana,
      maxMana: def.max_mana,
      ad: def.attack_damage,
      ap: def.ability_power,
      armor: def.armor,
      speed: Math.min(340, Math.max(260, def.move_speed * 0.92)),
      range: Math.min(370, Math.max(140, def.attack_range * 0.65)),
      gold: 500,
      kills: 0,
      deaths: 0,
      assists: 0,
      alive: true,
      respawn: 0,
      inBush: false,
      stealthed: false,
      stealthBreak: 0,
      cc: { stun: 0, petrify: 0, slow: 0, silence: 0, corrosion: 0 },
      buffs: { catalyst: 0, heat: 0, dragon: 0 },
      skillCd: [0, 0, 0, 0],
      summonerCd: 0,
      attackCd: 0,
      recallTimer: 0,
      items: [],
      elementalTag: def.symbol,
      aiGoalX: MAP_SIZE * 0.5,
      aiGoalY: MAP_SIZE * 0.5,
    };
  };

  const heroes: LiveHero[] = [makeHero(playerHero, 'Blue', 0, true)];
  for (let i = 1; i < teamSize; i++) {
    heroes.push(makeHero(pickDef(i - 1), 'Blue', i, false));
  }
  for (let i = 0; i < teamSize; i++) {
    heroes.push(makeHero(pickDef(i + 2), 'Red', i, false));
  }

  const towers: LiveTower[] = [
    { id: 'blue_nexus', team: 'Blue', isNexus: true, x: 220, y: MAP_SIZE - 220, hp: 3600, maxHp: 3600, range: 320, aggroTargetId: null, aggroIsHero: false, escalationStacks: 0, fireCd: 0 },
    { id: 'red_nexus', team: 'Red', isNexus: true, x: MAP_SIZE - 220, y: 220, hp: 3600, maxHp: 3600, range: 320, aggroTargetId: null, aggroIsHero: false, escalationStacks: 0, fireCd: 0 },
    { id: 'blue_mid_t1', team: 'Blue', isNexus: false, x: 820, y: 1580, hp: 2000, maxHp: 2000, range: 290, aggroTargetId: null, aggroIsHero: false, escalationStacks: 0, fireCd: 0 },
    { id: 'red_mid_t1', team: 'Red', isNexus: false, x: 1580, y: 820, hp: 2000, maxHp: 2000, range: 290, aggroTargetId: null, aggroIsHero: false, escalationStacks: 0, fireCd: 0 },
  ];
  if (mode === 'FiveVsFive') {
    towers.push(
      { id: 'blue_top_t1', team: 'Blue', isNexus: false, x: 340, y: 1080, hp: 2000, maxHp: 2000, range: 290, aggroTargetId: null, aggroIsHero: false, escalationStacks: 0, fireCd: 0 },
      { id: 'red_top_t1', team: 'Red', isNexus: false, x: 1320, y: 340, hp: 2000, maxHp: 2000, range: 290, aggroTargetId: null, aggroIsHero: false, escalationStacks: 0, fireCd: 0 },
      { id: 'blue_bot_t1', team: 'Blue', isNexus: false, x: 1080, y: 2060, hp: 2000, maxHp: 2000, range: 290, aggroTargetId: null, aggroIsHero: false, escalationStacks: 0, fireCd: 0 },
      { id: 'red_bot_t1', team: 'Red', isNexus: false, x: 2060, y: 1320, hp: 2000, maxHp: 2000, range: 290, aggroTargetId: null, aggroIsHero: false, escalationStacks: 0, fireCd: 0 },
    );
  }

  const camps: LiveCamp[] = [
    { id: 'camp_catalyst', name_vi: 'Bùa Xúc Tác Pt', buffKind: 'catalyst', x: 740, y: 1760, hp: 1100, maxHp: 1100, alive: true, respawn: 0, gold: 150 },
    { id: 'camp_heat', name_vi: 'Bùa Nhiệt Hạch', buffKind: 'heat', x: 880, y: 880, hp: 1200, maxHp: 1200, alive: true, respawn: 0, gold: 160 },
    { id: 'camp_dragon', name_vi: 'Rồng Plasma', buffKind: 'dragon', x: 1540, y: 1540, hp: 2600, maxHp: 2600, alive: true, respawn: 0, gold: 350 },
  ];

  const bushes: LiveBush[] = [
    { id: 'b1', x: 1020, y: 1320, r: 95 },
    { id: 'b2', x: 1380, y: 1080, r: 95 },
    { id: 'b3', x: 1640, y: 1620, r: 85 },
    { id: 'b4', x: 460, y: 540, r: 85 },
    { id: 'b5', x: 1940, y: 1860, r: 85 },
  ];

  const rt: MobaRuntime = {
    mode,
    mapSize: MAP_SIZE,
    elapsed: 0,
    waveTimer: 27, // First wave spawns quickly (3s after match starts), then every 30s!
    nextId: 1,
    heroes,
    towers,
    minions: [],
    camps,
    projectiles: [],
    bushes,
    popups: [],
    pings: [],
    winner: null,
    cameraX: heroes[0].x,
    cameraY: heroes[0].y,
    manualPanTimer: 0,
    moveTarget: null,
    wasmState: null,
  };
  return rt;
}

export const ProMobaV4Tab: React.FC<ProMobaV4TabProps> = ({
  initialHeroId,
  forgedHero,
}) => {
  const [heroes, setHeroes] = useState<CoreMobaHeroDef[]>(FALLBACK_HEROES);
  const [mapMode, setMapMode] = useState<MobaMapChoice>('ThreeVsThree');
  const [selectedHeroId, setSelectedHeroId] = useState<string>(
    initialHeroId ?? 'hero_na_brawler',
  );
  const [selectedLoadoutIdx, setSelectedLoadoutIdx] = useState<number>(0);
  const [summonerSpell, setSummonerSpell] = useState<SummonerSpellId>('Flash');
  const [inMatch, setInMatch] = useState(false);

  // HUD Reactive Snapshot (throttled ~10Hz so Canvas runs silky 60FPS!)
  const [hud, setHud] = useState<{
    elapsed: number;
    hp: number;
    maxHp: number;
    mana: number;
    maxMana: number;
    level: number;
    gold: number;
    kills: number;
    deaths: number;
    assists: number;
    items: string[];
    skillCd: [number, number, number, number];
    summonerCd: number;
    stealthed: boolean;
    turretWarning: boolean;
    buffs: { catalyst: number; heat: number; dragon: number };
    cc: CcState;
    blueKills: number;
    redKills: number;
    winner: 'Blue' | 'Red' | null;
    scoreboard: LiveHero[];
  } | null>(null);

  const [shopOpen, setShopOpen] = useState(false);
  const [scoreboardOpen, setScoreboardOpen] = useState(false);
  const [aimingSlot, setAimingSlot] = useState<MobaSkillKey | null>(null);
  const [cancelZoneHover, setCancelZoneHover] = useState(false);
  const [isPortraitMobile, setIsPortraitMobile] = useState(false);
  const [cutIn, setCutIn] = useState<ReactionCutInData | null>(null);
  const [shakeKey, setShakeKey] = useState(0);
  const shakeStyle = useReactionScreenShake(shakeKey, 7);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const vfxCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const vfxRef = useRef<LivingVfxEngine | null>(null);
  const runtimeRef = useRef<MobaRuntime | null>(null);
  const keysRef = useRef<Set<string>>(new Set());
  const joystickVecRef = useRef<{ x: number; y: number; active: boolean }>({
    x: 0,
    y: 0,
    active: false,
  });
  const [joyKnob, setJoyKnob] = useState({ x: 0, y: 0 });
  const joyCenterRef = useRef<{ x: number; y: number } | null>(null);
  const mouseWorldRef = useRef<{ x: number; y: number }>({ x: 1200, y: 1200 });

  // Load 12 heroes + optional AI forged hero
  useEffect(() => {
    void wasmBridge
      .getCoreCatalog()
      .then((bundle) => {
        const list =
          bundle.mobaHeroes.length > 0 ? [...bundle.mobaHeroes] : [...FALLBACK_HEROES];
        if (forgedHero && typeof forgedHero === 'object') {
          const fh = forgedHero as Partial<CoreMobaHeroDef> & {
            element_symbol?: string;
            hero_name_vi?: string;
          };
          const customDef: CoreMobaHeroDef = {
            id: 'hero_ai_forged',
            symbol: fh.symbol ?? fh.element_symbol ?? 'U',
            name_vi: fh.name_vi ?? fh.hero_name_vi ?? 'Tướng AI Lượng Tử',
            name_en: fh.name_en ?? 'Forged Hero',
            role: fh.role ?? 'Fighter',
            max_hp: fh.max_hp ?? 780,
            max_mana: fh.max_mana ?? 360,
            attack_damage: fh.attack_damage ?? 64,
            ability_power: fh.ability_power ?? 36,
            armor: fh.armor ?? 32,
            magic_resist: fh.magic_resist ?? 30,
            move_speed: fh.move_speed ?? 340,
            attack_range: fh.attack_range ?? 280,
            skills: [],
          };
          list.unshift(customDef);
          setSelectedHeroId('hero_ai_forged');
        }
        setHeroes(list);
      })
      .catch(() => {});
  }, [forgedHero]);

  useEffect(() => {
    if (initialHeroId) setSelectedHeroId(initialHeroId);
  }, [initialHeroId]);

  useEffect(() => {
    const checkOrient = () => {
      setIsPortraitMobile(window.innerWidth < 680 && window.innerHeight > window.innerWidth);
    };
    checkOrient();
    window.addEventListener('resize', checkOrient);
    return () => window.removeEventListener('resize', checkOrient);
  }, []);

  const selectedHero = useMemo(
    () => heroes.find((h) => h.id === selectedHeroId) ?? heroes[0],
    [heroes, selectedHeroId],
  );

  const heroLoadoutSet = useMemo(
    () => readLoadoutSetForHero(selectedHero.id),
    [selectedHero.id, inMatch],
  );

  // Compiled Card-to-MOBA Q/W/E/R skills active in this match!
  const activeSkillDefs = useMemo(() => {
    const lo = heroLoadoutSet?.loadouts[selectedLoadoutIdx];
    const mkDef = (slot: MobaSkillKey, fallbackName: string, dmg: number, cd: number, mana: number, range: number) => {
      const f: CompiledMobaSkillView | undefined = lo?.slots?.[slot];
      return {
        slot,
        name_vi: f?.name_vi ?? fallbackName,
        formula: f?.formula ?? selectedHero.symbol,
        damage: f?.damage ?? dmg,
        cd: f?.cooldown_secs ?? cd,
        mana: f?.mana_cost ?? mana,
        range: f?.range ?? range,
        ccSecs: f?.cc_duration_secs ?? (slot === 'R' ? 1.2 : 0.4),
        shield: f?.shield_amount ?? (slot === 'W' ? 110 : 0),
        heal: f?.heal_amount ?? 0,
        tag: f?.chemical_tag ?? selectedHero.symbol,
        isForged: Boolean(f),
      };
    };
    return {
      Q: mkDef('Q', `Xung Kích ${selectedHero.symbol}`, 95, 5.5, 40, 560),
      W: mkDef('W', `Hào Quang ${selectedHero.symbol}`, 72, 8.5, 50, 320),
      E: mkDef('E', `Đột Phá ${selectedHero.symbol}`, 86, 9.0, 45, 440),
      R: mkDef('R', `Cực Hạn ${selectedHero.symbol}`, 225, 38.0, 95, 680),
    };
  }, [heroLoadoutSet, selectedLoadoutIdx, selectedHero]);

  const startMatch = useCallback(async () => {
    soundManagerV4.playSfx('ui_click');
    const rt = createMobaRuntime(mapMode, selectedHero, heroes);
    try {
      const wasmMatch = await wasmBridge.mobaNewMatch(mapMode, selectedHero.id, Date.now());
      rt.wasmState = wasmMatch;
    } catch {
      // Pure 60FPS local deterministic simulation continues seamlessly
    }
    runtimeRef.current = rt;
    setInMatch(true);
    setShopOpen(false);
    setScoreboardOpen(false);
    soundManagerV4.playBgm('moba');
  }, [mapMode, selectedHero, heroes]);

  // Cast Q / W / E / R Skill (default or Card-Forged!)
  const castPlayerSkill = useCallback(
    (slot: MobaSkillKey, aimX?: number, aimY?: number) => {
      const rt = runtimeRef.current;
      if (!rt || rt.winner) return;
      const p = rt.heroes[0];
      const slotIdx = slot === 'Q' ? 0 : slot === 'W' ? 1 : slot === 'E' ? 2 : 3;
      if (!p.alive || p.skillCd[slotIdx] > 0 || p.cc.stun > 0 || p.cc.petrify > 0 || p.cc.silence > 0) {
        return;
      }
      const def = activeSkillDefs[slot];
      if (p.mana < def.mana) return;

      const cdr = p.buffs.catalyst > 0 ? 0.8 : 1.0;
      p.mana -= def.mana;
      p.skillCd[slotIdx] = Number((def.cd * cdr).toFixed(1));
      p.stealthBreak = 2.5;
      p.stealthed = false;
      p.recallTimer = 0;

      // Determine aim target (provided world coords -> mouse -> nearest enemy)
      let tx = aimX ?? mouseWorldRef.current.x;
      let ty = aimY ?? mouseWorldRef.current.y;
      if (aimX === undefined) {
        const nearest = rt.heroes
          .filter((e) => e.team !== p.team && e.alive)
          .sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0];
        if (nearest && Math.hypot(nearest.x - p.x, nearest.y - p.y) < def.range + 160) {
          tx = nearest.x;
          ty = nearest.y;
        }
      }

      const dx = tx - p.x;
      const dy = ty - p.y;
      const len = Math.hypot(dx, dy) || 1;
      const nx = dx / len;
      const ny = dy / len;

      if (def.shield > 0) p.shield += def.shield;
      if (def.heal > 0) p.hp = Math.min(p.maxHp, p.hp + def.heal);

      // E Dash mobility
      if (slot === 'E') {
        p.x = Math.max(80, Math.min(MAP_SIZE - 80, p.x + nx * 190));
        p.y = Math.max(80, Math.min(MAP_SIZE - 80, p.y + ny * 190));
      }

      const color =
        slot === 'R' ? '#f43f5e' : slot === 'E' ? '#fbbf24' : slot === 'W' ? '#34d399' : '#38bdf8';

      rt.projectiles.push({
        id: rt.nextId++,
        ownerId: p.id,
        team: p.team,
        x: p.x,
        y: p.y,
        vx: nx * (slot === 'R' ? 760 : 680),
        vy: ny * (slot === 'R' ? 760 : 680),
        distLeft: def.range,
        radius: slot === 'R' ? 46 : 26,
        damage: def.damage + p.ap * 0.65 + p.ad * 0.35,
        color,
        tag: def.tag,
        ccKind: slot === 'R' ? 'petrify' : slot === 'W' ? 'slow' : 'corrosion',
        ccSecs: def.ccSecs,
      });

      soundManagerV4.playSfx(slot === 'R' ? 'reaction_explosion' : 'moba_skill');
      rt.popups.push({
        id: rt.nextId++,
        x: p.x,
        y: p.y - 38,
        text: `${slot}: ${def.name_vi}`,
        color,
        life: 0.9,
      });
    },
    [activeSkillDefs],
  );

  // Player Basic Attack (Hero / Minion / Tower priority)
  const triggerBasicAttack = useCallback((prefer: 'hero' | 'minion' | 'tower') => {
    const rt = runtimeRef.current;
    if (!rt || rt.winner) return;
    const p = rt.heroes[0];
    if (!p.alive || p.attackCd > 0 || p.cc.stun > 0 || p.cc.petrify > 0) return;

    p.attackCd = 0.72;
    p.stealthBreak = 2.5;
    p.stealthed = false;
    p.recallTimer = 0;

    const dmg = p.ad + (p.buffs.dragon > 0 ? p.ad * 0.15 : 0);

    const hitHero = () => {
      const target = rt.heroes
        .filter((e) => e.team !== p.team && e.alive && Math.hypot(e.x - p.x, e.y - p.y) <= p.range + 90)
        .sort((a, b) => a.hp - b.hp)[0];
      if (!target) return false;
      const mit = dmg * (100 / (100 + Math.max(0, target.armor)));
      target.hp -= mit;
      rt.popups.push({ id: rt.nextId++, x: target.x, y: target.y - 26, text: `-${Math.round(mit)}`, color: '#f8fafc', life: 0.65 });
      if (p.buffs.heat > 0) target.cc.slow = Math.max(target.cc.slow, 1.4);

      // Tower Aggro Swap: damaging an enemy hero inside enemy turret range IMMEDIATELY locks turret onto player!
      for (const tw of rt.towers) {
        if (tw.team !== p.team && tw.hp > 0 && Math.hypot(p.x - tw.x, p.y - tw.y) <= tw.range) {
          tw.aggroTargetId = p.id;
          tw.aggroIsHero = true;
          soundManagerV4.playSfx('chain_link');
        }
      }

      if (target.hp <= 0) {
        target.alive = false;
        target.hp = 0;
        target.deaths += 1;
        target.respawn = 12;
        p.kills += 1;
        p.gold += 300;
        p.xp += 220;
        soundManagerV4.playSfx('moba_kill');
        rt.popups.push({ id: rt.nextId++, x: target.x, y: target.y - 45, text: '+300G HẠ GỤC!', color: '#fbbf24', life: 1.4 });
      }
      return true;
    };

    const hitMinionOrCamp = () => {
      const m = rt.minions
        .filter((mn) => mn.team !== p.team && mn.hp > 0 && Math.hypot(mn.x - p.x, mn.y - p.y) <= p.range + 85)
        .sort((a, b) => a.hp - b.hp)[0];
      if (m) {
        m.hp -= dmg;
        if (m.hp <= 0) {
          // +35% Last-Hit Gold Bonus!
          const bonusGold = Math.round(m.goldValue * 1.35);
          p.gold += bonusGold;
          p.xp += 65;
          soundManagerV4.playSfx('coin_drop');
          rt.popups.push({ id: rt.nextId++, x: m.x, y: m.y - 24, text: `+${bonusGold}G (+35% LH)`, color: '#fde047', life: 1.1 });
        }
        return true;
      }
      const c = rt.camps.find(
        (cp) => cp.alive && Math.hypot(cp.x - p.x, cp.y - p.y) <= p.range + 100,
      );
      if (c) {
        c.hp -= dmg;
        rt.popups.push({ id: rt.nextId++, x: c.x, y: c.y - 26, text: `-${Math.round(dmg)}`, color: '#fb923c', life: 0.65 });
        if (c.hp <= 0) {
          c.alive = false;
          c.respawn = c.buffKind === 'dragon' ? 75 : 50;
          p.gold += c.gold;
          p.xp += 180;
          if (c.buffKind === 'catalyst') p.buffs.catalyst = 60;
          if (c.buffKind === 'heat') p.buffs.heat = 60;
          if (c.buffKind === 'dragon') {
            rt.heroes.filter((h) => h.team === p.team).forEach((h) => {
              h.buffs.dragon = 90;
            });
          }
          soundManagerV4.playSfx('rank_up');
          rt.popups.push({ id: rt.nextId++, x: c.x, y: c.y - 45, text: `+${c.gold}G ${c.name_vi}!`, color: '#22d3ee', life: 1.5 });
        }
        return true;
      }
      return false;
    };

    const hitTower = () => {
      const tw = rt.towers.find(
        (t) => t.team !== p.team && t.hp > 0 && Math.hypot(t.x - p.x, t.y - p.y) <= p.range + 115,
      );
      if (!tw) return false;
      tw.hp = Math.max(0, tw.hp - dmg * 0.85);
      rt.popups.push({ id: rt.nextId++, x: tw.x, y: tw.y - 40, text: `-${Math.round(dmg * 0.85)}`, color: '#f97316', life: 0.7 });
      if (tw.hp <= 0) {
        p.gold += 400;
        soundManagerV4.playSfx('reaction_explosion');
        setShakeKey((k) => k + 1);
        if (tw.isNexus) {
          rt.winner = p.team;
          soundManagerV4.playBgm('victory');
        }
      }
      return true;
    };

    if (prefer === 'hero') {
      if (!hitHero() && !hitMinionOrCamp()) hitTower();
    } else if (prefer === 'minion') {
      if (!hitMinionOrCamp() && !hitHero()) hitTower();
    } else {
      if (!hitTower() && !hitMinionOrCamp()) hitHero();
    }
    soundManagerV4.playSfx('card_place');
  }, []);

  // Summoner Spell Cast (D / F)
  const castSummonerSpell = useCallback(() => {
    const rt = runtimeRef.current;
    if (!rt || rt.winner) return;
    const p = rt.heroes[0];
    const spec = SUMMONER_SPELLS.find((s) => s.id === summonerSpell)!;
    if (!p.alive || p.summonerCd > 0) return;

    p.summonerCd = spec.cd;
    soundManagerV4.playSfx('chain_link');

    if (summonerSpell === 'Flash') {
      const dx = mouseWorldRef.current.x - p.x;
      const dy = mouseWorldRef.current.y - p.y;
      const len = Math.hypot(dx, dy) || 1;
      p.x = Math.max(80, Math.min(MAP_SIZE - 80, p.x + (dx / len) * 320));
      p.y = Math.max(80, Math.min(MAP_SIZE - 80, p.y + (dy / len) * 320));
    } else if (summonerSpell === 'Heal') {
      p.hp = Math.min(p.maxHp, p.hp + 240);
    } else if (summonerSpell === 'Cleanse') {
      p.cc = { stun: 0, petrify: 0, slow: 0, silence: 0, corrosion: 0 };
    } else if (summonerSpell === 'Smite') {
      const camp = rt.camps.find((c) => c.alive && Math.hypot(c.x - p.x, c.y - p.y) < 520);
      if (camp) {
        camp.hp = Math.max(0, camp.hp - 600);
        rt.popups.push({ id: rt.nextId++, x: camp.x, y: camp.y - 36, text: '-600 TRỪNG TRỊ', color: '#f97316', life: 1.1 });
      }
    } else if (summonerSpell === 'Ignite') {
      const enemy = rt.heroes.find((e) => e.team !== p.team && e.alive && Math.hypot(e.x - p.x, e.y - p.y) < 480);
      if (enemy) {
        enemy.hp = Math.max(0, enemy.hp - 240);
        enemy.cc.corrosion = 3;
        rt.popups.push({ id: rt.nextId++, x: enemy.x, y: enemy.y - 36, text: '-240 THIÊU ĐỐT', color: '#f43f5e', life: 1.1 });
      }
    }
    rt.popups.push({ id: rt.nextId++, x: p.x, y: p.y - 42, text: spec.name_vi, color: '#fbbf24', life: 1.0 });
  }, [summonerSpell]);

  // Buy Branching Item (Tier 1 -> Tier 2 -> Tier 3 with recipe discount)
  const buyBranchingItem = useCallback((item: BranchingItemUi) => {
    const rt = runtimeRef.current;
    if (!rt) return;
    const p = rt.heroes[0];
    const { cost, matched } = effectiveItemCost(item, p.items);
    if (p.gold < cost) return;
    if (p.items.length - matched.length + 1 > 6) return;

    for (const mId of matched) {
      const idx = p.items.indexOf(mId);
      if (idx >= 0) {
        p.items.splice(idx, 1);
        const comp = BRANCHING_ITEMS.find((b) => b.id === mId);
        if (comp) {
          p.ad -= comp.ad;
          p.ap -= comp.ap;
          p.maxHp -= comp.hp;
          p.armor -= comp.armor;
          p.speed -= comp.speed;
        }
      }
    }

    p.gold -= cost;
    p.items.push(item.id);
    p.ad += item.ad;
    p.ap += item.ap;
    p.maxHp += item.hp;
    p.hp = Math.min(p.maxHp, p.hp + item.hp);
    p.armor += item.armor;
    p.speed += item.speed;
    soundManagerV4.playSfx('coin_drop');
    rt.popups.push({ id: rt.nextId++, x: p.x, y: p.y - 44, text: `Đã mua ${item.name_vi}`, color: '#34d399', life: 1.2 });
  }, []);

  const triggerPing = useCallback((label: string, color: string) => {
    const rt = runtimeRef.current;
    if (!rt) return;
    const p = rt.heroes[0];
    rt.pings.push({ x: p.x, y: p.y, label, color, life: 2.5 });
    soundManagerV4.playSfx('ui_click');
  }, []);

  // PC Keyboard controls (WASD, Q/W/E/R, D/F, B Recall, Space Attack, Tab Scoreboard)
  useEffect(() => {
    if (!inMatch) return;
    const onDown = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      keysRef.current.add(k);
      if (k === 'q') castPlayerSkill('Q');
      if (k === 'w') castPlayerSkill('W');
      if (k === 'e') castPlayerSkill('E');
      if (k === 'r') castPlayerSkill('R');
      if (k === 'd' || k === 'f') castSummonerSpell();
      if (k === ' ') {
        e.preventDefault();
        triggerBasicAttack('hero');
      }
      if (k === 'b' && runtimeRef.current) {
        runtimeRef.current.heroes[0].recallTimer = 4.0;
        soundManagerV4.playSfx('chain_link');
      }
      if (k === 'tab') {
        e.preventDefault();
        setScoreboardOpen(true);
      }
    };
    const onUp = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      keysRef.current.delete(k);
      if (k === 'tab') setScoreboardOpen(false);
    };
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
    };
  }, [inMatch, castPlayerSkill, castSummonerSpell, triggerBasicAttack]);

  // 60FPS Simulation & Canvas2D Render Loop
  useEffect(() => {
    if (!inMatch) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const vfx = new LivingVfxEngine();
    vfxRef.current = vfx;
    if (vfxCanvasRef.current) {
      vfx.attachCanvas(vfxCanvasRef.current);
      vfx.start();
    }

    let alive = true;
    let rafId = 0;
    let lastTime = performance.now();
    let hudAccum = 0;

    const spawnWave = (rt: MobaRuntime) => {
      const lanes: Array<'Top' | 'Mid' | 'Bot'> =
        rt.mode === 'ThreeVsThree' ? ['Mid'] : ['Top', 'Mid', 'Bot'];
      for (const lane of lanes) {
        for (const team of ['Blue', 'Red'] as const) {
          const sx = team === 'Blue' ? 320 : MAP_SIZE - 320;
          const sy = team === 'Blue' ? MAP_SIZE - 320 : 320;
          const hasDragon = rt.heroes.some((h) => h.team === team && h.buffs.dragon > 0);
          for (let i = 0; i < 3; i++) {
            const isSuper = hasDragon && i === 0;
            const hp = isSuper ? 780 : 340;
            rt.minions.push({
              id: rt.nextId++,
              team,
              lane,
              x: sx + (i - 1) * 28,
              y: sy + (i - 1) * 28,
              hp,
              maxHp: hp,
              ad: isSuper ? 42 : 20,
              isSuper,
              goldValue: isSuper ? 90 : 40,
              atkCd: 0,
            });
          }
        }
      }
    };

    const tick = (now: number) => {
      if (!alive) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      const rt = runtimeRef.current;
      if (!rt) {
        rafId = requestAnimationFrame(tick);
        return;
      }

      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const cw = Math.max(320, Math.round(rect.width));
      const ch = Math.max(260, Math.round(rect.height));
      if (canvas.width !== Math.round(cw * dpr) || canvas.height !== Math.round(ch * dpr)) {
        canvas.width = Math.round(cw * dpr);
        canvas.height = Math.round(ch * dpr);
      }

      if (!rt.winner) {
        rt.elapsed += dt;
        rt.waveTimer += dt;
        if (rt.waveTimer >= 30) {
          rt.waveTimer = 0;
          spawnWave(rt);
        }

        // Update Heroes
        const player = rt.heroes[0];
        for (const h of rt.heroes) {
          h.attackCd = Math.max(0, h.attackCd - dt);
          h.summonerCd = Math.max(0, h.summonerCd - dt);
          h.stealthBreak = Math.max(0, h.stealthBreak - dt);
          for (let i = 0; i < 4; i++) h.skillCd[i] = Math.max(0, h.skillCd[i] - dt);
          h.cc.stun = Math.max(0, h.cc.stun - dt);
          h.cc.petrify = Math.max(0, h.cc.petrify - dt);
          h.cc.slow = Math.max(0, h.cc.slow - dt);
          h.cc.silence = Math.max(0, h.cc.silence - dt);
          h.cc.corrosion = Math.max(0, h.cc.corrosion - dt);
          h.buffs.catalyst = Math.max(0, h.buffs.catalyst - dt);
          h.buffs.heat = Math.max(0, h.buffs.heat - dt);
          h.buffs.dragon = Math.max(0, h.buffs.dragon - dt);

          // Level up (1..15)
          const nextLvlXp = h.level * h.level * 110 + h.level * 120;
          if (h.level < 15 && h.xp >= nextLvlXp) {
            h.level += 1;
            h.maxHp += 85;
            h.hp += 85;
            h.ad += 4;
            h.ap += 3;
            h.armor += 2.5;
          }

          if (!h.alive) {
            h.respawn -= dt;
            if (h.respawn <= 0) {
              h.alive = true;
              h.hp = h.maxHp;
              h.mana = h.maxMana;
              h.x = h.team === 'Blue' ? 250 : MAP_SIZE - 250;
              h.y = h.team === 'Blue' ? MAP_SIZE - 250 : 250;
            }
            continue;
          }

          // Passive regen + fountain heal + passive gold
          h.mana = Math.min(h.maxMana, h.mana + (h.buffs.catalyst > 0 ? 12 : 6) * dt);
          h.gold += dt * 3;
          const baseDist = Math.hypot(
            h.x - (h.team === 'Blue' ? 220 : MAP_SIZE - 220),
            h.y - (h.team === 'Blue' ? MAP_SIZE - 220 : 220),
          );
          if (baseDist < 220) {
            h.hp = Math.min(h.maxHp, h.hp + 120 * dt);
            h.mana = Math.min(h.maxMana, h.mana + 100 * dt);
          }

          // Recall channel
          if (h.recallTimer > 0) {
            h.recallTimer -= dt;
            if (h.recallTimer <= 0) {
              h.x = h.team === 'Blue' ? 240 : MAP_SIZE - 240;
              h.y = h.team === 'Blue' ? MAP_SIZE - 240 : 240;
              h.hp = h.maxHp;
              h.mana = h.maxMana;
            }
          }

          // Bush Stealth Check
          h.inBush = rt.bushes.some((b) => Math.hypot(h.x - b.x, h.y - b.y) <= b.r);
          h.stealthed = h.inBush && h.stealthBreak <= 0;

          if (h.cc.stun > 0 || h.cc.petrify > 0) continue;
          const effSpeed = h.speed * (h.cc.slow > 0 ? 0.65 : 1);

          if (h.isPlayer) {
            let mx = 0;
            let my = 0;
            if (keysRef.current.has('w') || keysRef.current.has('arrowup')) my -= 1;
            if (keysRef.current.has('s') || keysRef.current.has('arrowdown')) my += 1;
            if (keysRef.current.has('a') || keysRef.current.has('arrowleft')) mx -= 1;
            if (keysRef.current.has('d') || keysRef.current.has('arrowright')) mx += 1;
            if (joystickVecRef.current.active) {
              mx = joystickVecRef.current.x;
              my = joystickVecRef.current.y;
            }
            if (mx !== 0 || my !== 0) {
              rt.moveTarget = null;
              h.recallTimer = 0;
              const l = Math.hypot(mx, my) || 1;
              h.x = Math.max(70, Math.min(MAP_SIZE - 70, h.x + (mx / l) * effSpeed * dt));
              h.y = Math.max(70, Math.min(MAP_SIZE - 70, h.y + (my / l) * effSpeed * dt));
            } else if (rt.moveTarget) {
              const dx = rt.moveTarget.x - h.x;
              const dy = rt.moveTarget.y - h.y;
              const dist = Math.hypot(dx, dy);
              if (dist > 10) {
                h.recallTimer = 0;
                h.x = Math.max(70, Math.min(MAP_SIZE - 70, h.x + (dx / dist) * effSpeed * dt));
                h.y = Math.max(70, Math.min(MAP_SIZE - 70, h.y + (dy / dist) * effSpeed * dt));
              } else {
                rt.moveTarget = null;
              }
            }
          } else {
            // Simple tactical lane AI bot
            const enemy = rt.heroes.find(
              (e) =>
                e.team !== h.team &&
                e.alive &&
                !e.stealthed &&
                Math.hypot(e.x - h.x, e.y - h.y) < 380,
            );
            const gx = enemy ? enemy.x : h.team === 'Blue' ? MAP_SIZE - 260 : 260;
            const gy = enemy ? enemy.y : h.team === 'Blue' ? 260 : MAP_SIZE - 260;
            const dist = Math.hypot(gx - h.x, gy - h.y);
            if (enemy && dist <= h.range) {
              if (h.attackCd <= 0) {
                h.attackCd = 1.1;
                enemy.hp -= h.ad * 0.72;
                if (enemy.hp <= 0) {
                  enemy.alive = false;
                  enemy.deaths += 1;
                  enemy.respawn = 12;
                  h.kills += 1;
                }
              }
            } else if (dist > 25) {
              h.x += ((gx - h.x) / dist) * effSpeed * 0.78 * dt;
              h.y += ((gy - h.y) / dist) * effSpeed * 0.78 * dt;
            }
          }
        }

        // Update Minions
        for (const m of rt.minions) {
          if (m.hp <= 0) continue;
          m.atkCd = Math.max(0, m.atkCd - dt);
          const targetM = rt.minions.find(
            (o) => o.team !== m.team && o.hp > 0 && Math.hypot(o.x - m.x, o.y - m.y) < 110,
          );
          const targetT = rt.towers.find(
            (t) => t.team !== m.team && t.hp > 0 && Math.hypot(t.x - m.x, t.y - m.y) < 150,
          );
          if (targetM) {
            if (m.atkCd <= 0) {
              m.atkCd = 1.15;
              targetM.hp -= m.ad;
            }
          } else if (targetT) {
            if (m.atkCd <= 0) {
              m.atkCd = 1.15;
              targetT.hp = Math.max(0, targetT.hp - m.ad * 0.8);
            }
          } else {
            const gx = m.team === 'Blue' ? MAP_SIZE - 220 : 220;
            const gy = m.team === 'Blue' ? 220 : MAP_SIZE - 220;
            const d = Math.hypot(gx - m.x, gy - m.y) || 1;
            m.x += ((gx - m.x) / d) * 145 * dt;
            m.y += ((gy - m.y) / d) * 145 * dt;
          }
        }
        rt.minions = rt.minions.filter((m) => m.hp > 0);

        // Update Towers & Tower Aggro (Minions first; escalates +25%/shot on Hero)
        for (const tw of rt.towers) {
          if (tw.hp <= 0) continue;
          tw.fireCd = Math.max(0, tw.fireCd - dt);

          // Validate current hero aggro target
          const lockedHero = tw.aggroIsHero
            ? rt.heroes.find(
                (h) =>
                  h.id === tw.aggroTargetId &&
                  h.alive &&
                  Math.hypot(h.x - tw.x, h.y - tw.y) <= tw.range,
              )
            : null;

          if (lockedHero) {
            if (tw.fireCd <= 0) {
              tw.fireCd = 1.15;
              tw.escalationStacks = Math.min(5, tw.escalationStacks + 1);
              const shotDmg = 105 * (1 + tw.escalationStacks * 0.25);
              lockedHero.hp -= shotDmg;
              rt.popups.push({
                id: rt.nextId++,
                x: lockedHero.x,
                y: lockedHero.y - 30,
                text: `-${Math.round(shotDmg)} TRỤ x${tw.escalationStacks}`,
                color: '#ef4444',
                life: 0.9,
              });
              if (lockedHero.hp <= 0) {
                lockedHero.alive = false;
                lockedHero.deaths += 1;
                lockedHero.respawn = 12;
                tw.aggroTargetId = null;
                tw.aggroIsHero = false;
                tw.escalationStacks = 0;
              }
            }
          } else {
            tw.aggroIsHero = false;
            tw.escalationStacks = 0;
            const inRangeMinion = rt.minions.find(
              (m) => m.team !== tw.team && Math.hypot(m.x - tw.x, m.y - tw.y) <= tw.range,
            );
            const inRangeHero = rt.heroes.find(
              (h) => h.team !== tw.team && h.alive && Math.hypot(h.x - tw.x, h.y - tw.y) <= tw.range,
            );
            if (inRangeMinion) {
              tw.aggroTargetId = String(inRangeMinion.id);
              if (tw.fireCd <= 0) {
                tw.fireCd = 1.1;
                inRangeMinion.hp -= 120;
              }
            } else if (inRangeHero) {
              tw.aggroTargetId = inRangeHero.id;
              tw.aggroIsHero = true;
            } else {
              tw.aggroTargetId = null;
            }
          }
        }

        // Update Projectiles & Inter-Hero Chemistry Reactions!
        for (const pr of rt.projectiles) {
          pr.x += pr.vx * dt;
          pr.y += pr.vy * dt;
          pr.distLeft -= Math.hypot(pr.vx * dt, pr.vy * dt);

          const victim = rt.heroes.find(
            (h) =>
              h.team !== pr.team &&
              h.alive &&
              Math.hypot(h.x - pr.x, h.y - pr.y) <= pr.radius + 26,
          );
          if (victim) {
            const mit = pr.damage * (100 / (100 + Math.max(0, victim.armor - (victim.cc.corrosion > 0 ? 15 : 0))));
            victim.hp -= mit;
            if (pr.ccKind && pr.ccSecs) {
              victim.cc[pr.ccKind] = Math.max(victim.cc[pr.ccKind], pr.ccSecs);
            }
            pr.distLeft = -1;

            // Chemistry Reaction Cut-In when player skill triggers elemental reaction!
            if (pr.ownerId === player.id) {
              const eq =
                pr.tag === 'H2O' || player.symbol === 'Na'
                  ? '2Na + 2H2O → 2NaOH + H2↑'
                  : `${player.symbol} + ${victim.symbol} → Phản Ứng Hóa Học`;
              setCutIn({
                name_vi: `Phản Ứng ${pr.tag}`,
                balanced_equation: eq,
                vfx_tag: pr.tag === 'H2O' ? 'alkali_water' : 'electrolysis',
                bonus_damage: Math.round(mit * 0.25),
              });
              setShakeKey((k) => k + 1);
              vfx.triggerReactionVfx(pr.tag === 'H2O' ? 'alkali_water' : 'electrolysis', cw * 0.5, ch * 0.45);
            }

            if (victim.hp <= 0) {
              victim.alive = false;
              victim.hp = 0;
              victim.deaths += 1;
              victim.respawn = 12;
              const killer = rt.heroes.find((h) => h.id === pr.ownerId);
              if (killer) {
                killer.kills += 1;
                killer.gold += 300;
                killer.xp += 220;
              }
              soundManagerV4.playSfx('moba_kill');
            }
          }
        }
        rt.projectiles = rt.projectiles.filter((p) => p.distLeft > 0);

        // Respawn camps
        for (const c of rt.camps) {
          if (!c.alive) {
            c.respawn -= dt;
            if (c.respawn <= 0) {
              c.alive = true;
              c.hp = c.maxHp;
            }
          }
        }

        // Update popups & pings
        rt.popups.forEach((p) => {
          p.y -= 28 * dt;
          p.life -= dt;
        });
        rt.popups = rt.popups.filter((p) => p.life > 0);
        rt.pings.forEach((pg) => {
          pg.life -= dt;
        });
        rt.pings = rt.pings.filter((pg) => pg.life > 0);

        // Smooth camera follow (unless manually panned via minimap)
        if (rt.manualPanTimer > 0) {
          rt.manualPanTimer -= dt;
        } else {
          rt.cameraX += (player.x - rt.cameraX) * Math.min(1, dt * 8);
          rt.cameraY += (player.y - rt.cameraY) * Math.min(1, dt * 8);
        }
      }

      // =====================================================================
      // CANVAS2D 60FPS RENDER
      // =====================================================================
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = '#070E1A';
      ctx.fillRect(0, 0, cw, ch);

      const camLeft = rt.cameraX - cw / 2;
      const camTop = rt.cameraY - ch / 2;

      ctx.save();
      ctx.translate(-camLeft, -camTop);

      // Arena Grid & Diagonal Periodic Rift Lane
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.08)';
      ctx.lineWidth = 1;
      for (let gx = 0; gx <= MAP_SIZE; gx += 120) {
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, MAP_SIZE);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, gx);
        ctx.lineTo(MAP_SIZE, gx);
        ctx.stroke();
      }

      // Mid Lane Road
      ctx.strokeStyle = 'rgba(30, 58, 95, 0.55)';
      ctx.lineWidth = 130;
      ctx.beginPath();
      ctx.moveTo(220, MAP_SIZE - 220);
      ctx.lineTo(MAP_SIZE - 220, 220);
      ctx.stroke();

      if (rt.mode === 'FiveVsFive') {
        ctx.lineWidth = 96;
        ctx.beginPath();
        ctx.moveTo(220, MAP_SIZE - 220);
        ctx.lineTo(280, 280);
        ctx.lineTo(MAP_SIZE - 220, 220);
        ctx.moveTo(220, MAP_SIZE - 220);
        ctx.lineTo(MAP_SIZE - 280, MAP_SIZE - 280);
        ctx.lineTo(MAP_SIZE - 220, 220);
        ctx.stroke();
      }

      // River Strip
      ctx.strokeStyle = 'rgba(14, 165, 233, 0.16)';
      ctx.lineWidth = 110;
      ctx.beginPath();
      ctx.moveTo(260, 260);
      ctx.lineTo(MAP_SIZE - 260, MAP_SIZE - 260);
      ctx.stroke();

      // Bush Stealth Zones
      for (const b of rt.bushes) {
        ctx.fillStyle = 'rgba(16, 185, 129, 0.18)';
        ctx.strokeStyle = 'rgba(52, 211, 153, 0.45)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      // Jungle Camps & Plasma Dragon
      for (const c of rt.camps) {
        if (!c.alive) continue;
        ctx.fillStyle = c.buffKind === 'dragon' ? '#c026d3' : c.buffKind === 'heat' ? '#f97316' : '#06b6d4';
        ctx.beginPath();
        ctx.arc(c.x, c.y, c.buffKind === 'dragon' ? 32 : 22, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 11px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(c.name_vi, c.x, c.y - 38);
      }

      // Towers + Green Safe / Red Aggro Range Rings
      const player = rt.heroes[0];
      for (const tw of rt.towers) {
        if (tw.hp <= 0) continue;
        const lockingPlayer = tw.aggroTargetId === player.id && tw.aggroIsHero;
        const playerNear = Math.hypot(player.x - tw.x, player.y - tw.y) <= tw.range + 180;

        if (tw.team === 'Red' && playerNear) {
          ctx.save();
          ctx.strokeStyle = lockingPlayer
            ? 'rgba(244, 63, 94, 0.9)'
            : 'rgba(52, 211, 153, 0.45)';
          ctx.lineWidth = lockingPlayer ? 3.5 : 2;
          ctx.setLineDash([10, 6]);
          ctx.beginPath();
          ctx.arc(tw.x, tw.y, tw.range, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }

        // Turret Body
        ctx.fillStyle = tw.team === 'Blue' ? '#0284c7' : '#e11d48';
        ctx.strokeStyle = lockingPlayer ? '#fde047' : '#e2e8f0';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(tw.x, tw.y, tw.isNexus ? 40 : 28, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Tower HP bar
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(tw.x - 32, tw.y - 46, 64, 7);
        ctx.fillStyle = tw.team === 'Blue' ? '#38bdf8' : '#fb7185';
        ctx.fillRect(tw.x - 32, tw.y - 46, 64 * (tw.hp / tw.maxHp), 7);
      }

      // Minions
      for (const m of rt.minions) {
        ctx.fillStyle = m.team === 'Blue' ? '#38bdf8' : '#fb7185';
        ctx.beginPath();
        ctx.arc(m.x, m.y, m.isSuper ? 14 : 9, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(m.x - 12, m.y - 18, 24, 4);
        ctx.fillStyle = m.team === 'Blue' ? '#7dd3fc' : '#fda4af';
        ctx.fillRect(m.x - 12, m.y - 18, 24 * (m.hp / m.maxHp), 4);
      }

      // Heroes (with Bush Stealth transparency, segmented HP bars, overhead CC bars)
      for (const h of rt.heroes) {
        if (!h.alive) continue;
        // Enemy stealthed in bush is hidden unless player is close!
        if (h.team === 'Red' && h.stealthed && Math.hypot(h.x - player.x, h.y - player.y) > 220) {
          continue;
        }
        ctx.save();
        ctx.globalAlpha = h.stealthed ? 0.5 : 1;

        ctx.fillStyle = h.isPlayer ? '#06b6d4' : h.team === 'Blue' ? '#2563eb' : '#dc2626';
        ctx.strokeStyle = h.isPlayer ? '#fde047' : '#ffffff';
        ctx.lineWidth = h.isPlayer ? 3.5 : 2;
        ctx.beginPath();
        ctx.arc(h.x, h.y, 24, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 14px monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(h.symbol, h.x, h.y);

        // Segmented HP Bar
        const bw = 58;
        ctx.fillStyle = '#090d16';
        ctx.fillRect(h.x - bw / 2, h.y - 40, bw, 8);
        ctx.fillStyle = h.isPlayer ? '#22d3ee' : h.team === 'Blue' ? '#60a5fa' : '#f43f5e';
        ctx.fillRect(h.x - bw / 2, h.y - 40, bw * Math.max(0, h.hp / h.maxHp), 8);

        // Overhead CC Duration Bar
        const activeCc =
          h.cc.petrify > 0
            ? { label: 'HÓA ĐÁ', color: '#38bdf8' }
            : h.cc.stun > 0
              ? { label: 'CHOÁNG', color: '#fbbf24' }
              : h.cc.silence > 0
                ? { label: 'CÂM LẶNG', color: '#c084fc' }
                : h.cc.corrosion > 0
                  ? { label: 'ĂN MÒN', color: '#84cc16' }
                  : h.cc.slow > 0
                    ? { label: 'LÀM CHẬM', color: '#7dd3fc' }
                    : null;
        if (activeCc) {
          ctx.fillStyle = activeCc.color;
          ctx.font = 'bold 10px monospace';
          ctx.fillText(activeCc.label, h.x, h.y - 50);
        }

        ctx.restore();
      }

      // Projectiles
      for (const pr of rt.projectiles) {
        ctx.save();
        ctx.fillStyle = pr.color;
        ctx.shadowColor = pr.color;
        ctx.shadowBlur = 14;
        ctx.beginPath();
        ctx.arc(pr.x, pr.y, pr.radius * 0.55, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Floating Gold / Damage Popups
      for (const pop of rt.popups) {
        ctx.save();
        ctx.globalAlpha = Math.min(1, pop.life);
        ctx.fillStyle = pop.color;
        ctx.font = 'bold 12px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(pop.text, pop.x, pop.y);
        ctx.restore();
      }

      // Pings
      for (const pg of rt.pings) {
        ctx.save();
        ctx.strokeStyle = pg.color;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(pg.x, pg.y, 28 + (2.5 - pg.life) * 20, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = pg.color;
        ctx.font = 'bold 12px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(pg.label, pg.x, pg.y - 36);
        ctx.restore();
      }

      ctx.restore();

      // Throttle HUD updates (~10Hz)
      hudAccum += dt;
      if (hudAccum >= 0.1) {
        hudAccum = 0;
        const blueKills = rt.heroes
          .filter((h) => h.team === 'Blue')
          .reduce((s, h) => s + h.kills, 0);
        const redKills = rt.heroes
          .filter((h) => h.team === 'Red')
          .reduce((s, h) => s + h.kills, 0);
        const turretWarning = rt.towers.some(
          (t) => t.team === 'Red' && t.hp > 0 && t.aggroTargetId === player.id && t.aggroIsHero,
        );
        setHud({
          elapsed: rt.elapsed,
          hp: Math.max(0, Math.round(player.hp)),
          maxHp: Math.round(player.maxHp),
          mana: Math.max(0, Math.round(player.mana)),
          maxMana: Math.round(player.maxMana),
          level: player.level,
          gold: Math.floor(player.gold),
          kills: player.kills,
          deaths: player.deaths,
          assists: player.assists,
          items: [...player.items],
          skillCd: [...player.skillCd] as [number, number, number, number],
          summonerCd: player.summonerCd,
          stealthed: player.stealthed,
          turretWarning,
          buffs: { ...player.buffs },
          cc: { ...player.cc },
          blueKills,
          redKills,
          winner: rt.winner,
          scoreboard: rt.heroes.map((h) => ({ ...h })),
        });
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      alive = false;
      cancelAnimationFrame(rafId);
      vfx.destroy();
      vfxRef.current = null;
    };
  }, [inMatch]);

  // Quick-buy recommendation (top affordable upgrade!)
  const quickBuyItem = useMemo(() => {
    if (!hud) return null;
    const candidates = BRANCHING_ITEMS.map((item) => {
      const { cost, matched } = effectiveItemCost(item, hud.items);
      return { item, cost, matchedCount: matched.length, affordable: hud.gold >= cost };
    }).filter((c) => c.affordable && hud.items.length - c.matchedCount + 1 <= 6);
    candidates.sort((a, b) => b.item.tier - a.item.tier || b.matchedCount - a.matchedCount);
    return candidates[0] ?? null;
  }, [hud]);

  // =========================================================================
  // PRE-MATCH SELECTOR
  // =========================================================================
  if (!inMatch) {
    return (
      <section className="w-full max-w-5xl mx-auto px-3 sm:px-5 py-5 space-y-4 overflow-x-hidden">
        <div className="rounded-3xl border border-cyan-500/35 bg-gradient-to-b from-[#0D1A2E] via-slate-900 to-slate-950 p-5 sm:p-6 space-y-5 shadow-2xl">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-orange-400/50 bg-orange-500/15 text-orange-300">
                <Swords className="h-6 w-6" />
              </div>
              <div>
                <h1 className="text-xl sm:text-2xl font-black text-white leading-snug">
                  Đấu Trường MOBA 2.5D
                </h1>
                <p className="text-xs text-slate-400">
                  Trụ Aggro · Last-Hit +35% · Rồng Plasma · Chiêu Ghép Từ Thẻ
                </p>
              </div>
            </div>
            <span className="rounded-full border border-emerald-400/40 bg-emerald-500/15 px-3 py-1 font-mono text-xs font-black text-emerald-300">
              60 FPS ENGINE
            </span>
          </div>

          {/* Map Selector */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setMapMode('ThreeVsThree')}
              className={`rounded-2xl border p-4 text-left transition ${
                mapMode === 'ThreeVsThree'
                  ? 'border-cyan-400 bg-cyan-500/15'
                  : 'border-slate-800 bg-slate-950/75'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-base font-extrabold text-white">3v3 · 1 Đường</span>
                <span className="rounded-lg bg-cyan-500/20 px-2 py-0.5 font-mono text-xs font-black text-cyan-300">
                  5 Phút
                </span>
              </div>
              <p className="mt-1 font-mono text-xs text-slate-400">
                Giao tranh liên tục · 2 Bùa Rừng + Rồng Plasma
              </p>
            </button>

            <button
              type="button"
              onClick={() => setMapMode('FiveVsFive')}
              className={`rounded-2xl border p-4 text-left transition ${
                mapMode === 'FiveVsFive'
                  ? 'border-amber-400 bg-amber-500/15'
                  : 'border-slate-800 bg-slate-950/75'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-base font-extrabold text-white">5v5 · 3 Đường + Rừng</span>
                <span className="rounded-lg bg-amber-400/20 px-2 py-0.5 font-mono text-xs font-black text-amber-300">
                  10 Phút
                </span>
              </div>
              <p className="mt-1 font-mono text-xs text-slate-400">
                Top / Mid / Bot · Đầy đủ Bụi Ẩn Thân & Sương Mù
              </p>
            </button>
          </div>

          {/* Hero Picker */}
          <div className="space-y-2">
            <div className="text-xs font-extrabold uppercase tracking-wider text-slate-300">
              Chọn Tướng Nguyên Tố
            </div>
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              {heroes.map((h) => (
                <button
                  key={h.id}
                  type="button"
                  onClick={() => setSelectedHeroId(h.id)}
                  className={`flex min-h-[54px] shrink-0 items-center gap-2 rounded-2xl border px-3 py-2 transition ${
                    selectedHero.id === h.id
                      ? 'border-amber-400 bg-amber-400/15'
                      : 'border-slate-800 bg-slate-950/80'
                  }`}
                >
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-cyan-500/20 font-mono text-sm font-black text-cyan-200">
                    {h.symbol}
                  </span>
                  <div className="text-left">
                    <div className="text-xs font-extrabold text-white whitespace-nowrap">
                      {h.name_vi.split('—')[0]?.trim()}
                    </div>
                    <div className="font-mono text-[10px] text-slate-400">{h.role}</div>
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Loadout 1-3 + Summoner Spell Picker */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="rounded-2xl border border-slate-800 bg-slate-950/75 p-3.5 space-y-2.5">
              <div className="flex items-center justify-between text-xs font-extrabold text-cyan-200">
                <span className="flex items-center gap-1.5">
                  <Hammer className="h-4 w-4 text-amber-400" /> Bộ Kỹ Năng Ghép (1–3)
                </span>
                <div className="flex gap-1">
                  {[0, 1, 2].map((idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setSelectedLoadoutIdx(idx)}
                      className={`rounded-lg px-2.5 py-1 font-mono text-[11px] font-black ${
                        selectedLoadoutIdx === idx
                          ? 'bg-cyan-500 text-slate-950'
                          : 'bg-slate-800 text-slate-400'
                      }`}
                    >
                      Bộ {idx + 1}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-1.5 font-mono text-[11px]">
                {(['Q', 'W', 'E', 'R'] as const).map((sk) => (
                  <div
                    key={sk}
                    className={`rounded-lg border px-2.5 py-1.5 truncate ${
                      activeSkillDefs[sk].isForged
                        ? 'border-amber-400/45 bg-amber-500/10 text-amber-200'
                        : 'border-slate-800 bg-slate-900 text-slate-300'
                    }`}
                  >
                    <span className="font-black mr-1">{sk}:</span>
                    {activeSkillDefs[sk].name_vi}
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-800 bg-slate-950/75 p-3.5 space-y-2.5">
              <div className="text-xs font-extrabold text-amber-200">
                Phép Bổ Trợ (D / F)
              </div>
              <div className="flex flex-wrap gap-1.5">
                {SUMMONER_SPELLS.map((sp) => (
                  <button
                    key={sp.id}
                    type="button"
                    onClick={() => setSummonerSpell(sp.id)}
                    className={`min-h-[38px] rounded-xl border px-3 text-xs font-extrabold transition ${
                      summonerSpell === sp.id
                        ? sp.color
                        : 'border-slate-800 bg-slate-900 text-slate-400'
                    }`}
                  >
                    {sp.name_vi}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void startMatch()}
            className="flex w-full min-h-[50px] items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-amber-400 via-orange-400 to-rose-500 text-sm sm:text-base font-black text-slate-950 shadow-xl shadow-orange-500/20 hover:brightness-110 transition"
          >
            <Play className="h-5 w-5 fill-current" />
            <span>Vào Đấu Trường Ngay</span>
          </button>
        </div>
      </section>
    );
  }

  // =========================================================================
  // LIVE 60FPS MOBA 2.5D ARENA VIEWPORT + DUAL PC/MOBILE HUD
  // =========================================================================
  const mm = String(Math.floor((hud?.elapsed ?? 0) / 60)).padStart(2, '0');
  const ss = String(Math.floor((hud?.elapsed ?? 0) % 60)).padStart(2, '0');

  return (
    <section
      style={shakeStyle}
      className="relative w-full h-[calc(100vh-56px)] min-h-[480px] bg-slate-950 overflow-hidden select-none"
    >
      {/* Main 60FPS Arena Canvas */}
      <canvas
        ref={canvasRef}
        onContextMenu={(e) => {
          e.preventDefault();
          const rt = runtimeRef.current;
          const c = canvasRef.current;
          if (!rt || !c) return;
          const r = c.getBoundingClientRect();
          const wx = rt.cameraX - r.width / 2 + (e.clientX - r.left);
          const wy = rt.cameraY - r.height / 2 + (e.clientY - r.top);
          rt.moveTarget = { x: wx, y: wy };
        }}
        onMouseMove={(e) => {
          const rt = runtimeRef.current;
          const c = canvasRef.current;
          if (!rt || !c) return;
          const r = c.getBoundingClientRect();
          mouseWorldRef.current = {
            x: rt.cameraX - r.width / 2 + (e.clientX - r.left),
            y: rt.cameraY - r.height / 2 + (e.clientY - r.top),
          };
        }}
        onClick={(e) => {
          if (aimingSlot) {
            const rt = runtimeRef.current;
            const c = canvasRef.current;
            if (rt && c) {
              const r = c.getBoundingClientRect();
              const wx = rt.cameraX - r.width / 2 + (e.clientX - r.left);
              const wy = rt.cameraY - r.height / 2 + (e.clientY - r.top);
              castPlayerSkill(aimingSlot, wx, wy);
            }
            setAimingSlot(null);
          }
        }}
        className="block h-full w-full cursor-crosshair"
      />

      {/* Particle VFX Canvas */}
      <canvas
        ref={vfxCanvasRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full z-10"
      />

      {/* Chemistry Reaction Cut-In */}
      <ReactionCutInOverlay
        reaction={cutIn}
        durationMs={1500}
        onDone={() => setCutIn(null)}
      />

      {/* Non-blocking Landscape Hint on Portrait Mobile */}
      {isPortraitMobile && (
        <div className="pointer-events-none absolute top-14 left-1/2 -translate-x-1/2 z-30 rounded-full border border-cyan-400/50 bg-slate-950/85 px-3 py-1 text-[11px] font-bold text-cyan-200">
          Xoay ngang để tầm nhìn rộng hơn
        </div>
      )}

      {/* TOP SCOREBOARD BAR */}
      <div className="absolute top-2 left-1/2 -translate-x-1/2 z-20 flex items-center gap-3 rounded-2xl border border-slate-700/80 bg-slate-950/90 px-3.5 py-1.5 font-mono text-xs backdrop-blur-md">
        <span className="font-black text-cyan-400">{hud?.blueKills ?? 0}</span>
        <span className="text-slate-400">
          {mm}:{ss}
        </span>
        <span className="font-black text-rose-400">{hud?.redKills ?? 0}</span>
        <span className="hidden sm:inline text-amber-300 font-bold">
          {hud?.kills ?? 0}/{hud?.deaths ?? 0}/{hud?.assists ?? 0}
        </span>
        <button
          type="button"
          onClick={() => setScoreboardOpen((v) => !v)}
          className="rounded-lg bg-slate-800 px-2 py-0.5 text-[10px] font-bold text-slate-200"
        >
          TAB
        </button>
        <button
          type="button"
          onClick={() => {
            setInMatch(false);
            soundManagerV4.stopBgm();
          }}
          aria-label="Thoát MOBA"
          className="text-rose-400 hover:text-rose-300"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* TURRET AGGRO WARNING BANNER */}
      {hud?.turretWarning && (
        <div className="pointer-events-none absolute top-14 left-1/2 -translate-x-1/2 z-20 inline-flex items-center gap-1.5 rounded-xl border border-rose-400 bg-rose-600/90 px-3.5 py-1 text-xs font-black text-white animate-pulse">
          <AlertTriangle className="h-4 w-4" />
          <span>TRỤ ĐANG KHÓA MỤC TIÊU!</span>
        </div>
      )}

      {/* TOP-LEFT INTERACTIVE TAP-TO-PAN MINIMAP */}
      <div
        onClick={(e) => {
          const rt = runtimeRef.current;
          if (!rt) return;
          const r = e.currentTarget.getBoundingClientRect();
          rt.cameraX = ((e.clientX - r.left) / r.width) * MAP_SIZE;
          rt.cameraY = ((e.clientY - r.top) / r.height) * MAP_SIZE;
          rt.manualPanTimer = 2.5;
        }}
        className="absolute top-2 left-2 z-20 h-24 w-24 sm:h-32 sm:w-32 rounded-2xl border border-cyan-400/45 bg-slate-950/90 overflow-hidden cursor-pointer shadow-lg"
        title="Chạm để soi bản đồ"
      >
        <div className="absolute inset-0 bg-gradient-to-tr from-blue-950/40 via-transparent to-rose-950/40" />
        {runtimeRef.current?.towers
          .filter((t) => t.hp > 0)
          .map((t) => (
            <span
              key={t.id}
              className={`absolute h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-sm ${
                t.team === 'Blue' ? 'bg-cyan-400' : 'bg-rose-500'
              }`}
              style={{
                left: `${(t.x / MAP_SIZE) * 100}%`,
                top: `${(t.y / MAP_SIZE) * 100}%`,
              }}
            />
          ))}
        {runtimeRef.current?.heroes
          .filter((h) => h.alive)
          .map((h) => (
            <span
              key={h.id}
              className={`absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full ${
                h.isPlayer
                  ? 'bg-amber-300 ring-2 ring-white'
                  : h.team === 'Blue'
                    ? 'bg-sky-400'
                    : 'bg-rose-400'
              }`}
              style={{
                left: `${(h.x / MAP_SIZE) * 100}%`,
                top: `${(h.y / MAP_SIZE) * 100}%`,
              }}
            />
          ))}
      </div>

      {/* TOP-RIGHT QUICK-BUY 1-TAP + SHOP + QUICK PINGS */}
      <div className="absolute top-2 right-2 z-20 flex flex-col items-end gap-1.5">
        <div className="flex items-center gap-1.5">
          {quickBuyItem && (
            <button
              type="button"
              onClick={() => buyBranchingItem(quickBuyItem.item)}
              className="flex min-h-[38px] items-center gap-1.5 rounded-xl border border-amber-400/60 bg-amber-500/25 px-2.5 text-[11px] font-black text-amber-200 backdrop-blur-md hover:bg-amber-500/35"
            >
              <Zap className="h-3.5 w-3.5 text-amber-300" />
              <span className="max-w-[96px] truncate">{quickBuyItem.item.name_vi}</span>
              <span className="font-mono text-amber-300">{quickBuyItem.cost}G</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setShopOpen((v) => !v)}
            className="flex min-h-[38px] items-center gap-1.5 rounded-xl border border-cyan-400/50 bg-slate-950/90 px-3 font-mono text-xs font-black text-amber-300"
          >
            <Coins className="h-3.5 w-3.5" />
            <span>{hud?.gold ?? 0}G</span>
          </button>
        </div>

        {/* Quick Pings */}
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => triggerPing('TẤN CÔNG!', '#f43f5e')}
            className="rounded-lg border border-rose-500/40 bg-slate-950/85 px-2 py-1 text-[10px] font-bold text-rose-300"
          >
            Công
          </button>
          <button
            type="button"
            onClick={() => triggerPing('RÚT LUI!', '#fbbf24')}
            className="rounded-lg border border-amber-500/40 bg-slate-950/85 px-2 py-1 text-[10px] font-bold text-amber-300"
          >
            Lùi
          </button>
          <button
            type="button"
            onClick={() => triggerPing('RỒNG!', '#c084fc')}
            className="rounded-lg border border-fuchsia-500/40 bg-slate-950/85 px-2 py-1 text-[10px] font-bold text-fuchsia-300"
          >
            Rồng
          </button>
        </div>
      </div>

      {/* BOTTOM-LEFT VIRTUAL JOYSTICK (MOBILE TOUCH) */}
      <div
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          const r = e.currentTarget.getBoundingClientRect();
          joyCenterRef.current = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
          joystickVecRef.current.active = true;
        }}
        onPointerMove={(e) => {
          if (!joystickVecRef.current.active || !joyCenterRef.current) return;
          const dx = e.clientX - joyCenterRef.current.x;
          const dy = e.clientY - joyCenterRef.current.y;
          const maxR = 40;
          const dist = Math.hypot(dx, dy);
          const clamped = Math.min(maxR, dist);
          const nx = dist > 0 ? dx / dist : 0;
          const ny = dist > 0 ? dy / dist : 0;
          joystickVecRef.current = { x: nx, y: ny, active: true };
          setJoyKnob({ x: nx * clamped, y: ny * clamped });
        }}
        onPointerUp={() => {
          joystickVecRef.current = { x: 0, y: 0, active: false };
          setJoyKnob({ x: 0, y: 0 });
        }}
        className="absolute bottom-4 left-4 z-20 flex h-28 w-28 items-center justify-center rounded-full border-2 border-cyan-400/40 bg-slate-950/60 backdrop-blur-sm touch-none"
      >
        <div
          className="h-12 w-12 rounded-full bg-gradient-to-br from-cyan-400 to-sky-500 opacity-85 shadow-lg"
          style={{ transform: `translate(${joyKnob.x}px, ${joyKnob.y}px)` }}
        />
      </div>

      {/* BOTTOM-CENTER PLAYER STATUS (HP / MANA / BUFFS / RECALL) */}
      <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-20 hidden sm:flex flex-col items-center gap-1.5 rounded-2xl border border-slate-700/80 bg-slate-950/90 px-4 py-2 backdrop-blur-md">
        <div className="flex items-center gap-2 text-[11px] font-mono">
          <span className="rounded bg-cyan-500/20 px-1.5 py-0.5 font-black text-cyan-200">
            Lv.{hud?.level ?? 1}
          </span>
          {hud?.stealthed && (
            <span className="rounded bg-emerald-500/25 px-1.5 py-0.5 font-bold text-emerald-300">
              ẨN THÂN
            </span>
          )}
          {(hud?.buffs.catalyst ?? 0) > 0 && (
            <span className="rounded bg-cyan-500/25 px-1.5 py-0.5 text-cyan-200">Xúc Tác</span>
          )}
          {(hud?.buffs.heat ?? 0) > 0 && (
            <span className="rounded bg-orange-500/25 px-1.5 py-0.5 text-orange-200">Nhiệt Hạch</span>
          )}
          {(hud?.buffs.dragon ?? 0) > 0 && (
            <span className="rounded bg-fuchsia-500/25 px-1.5 py-0.5 text-fuchsia-200">Rồng Plasma</span>
          )}
        </div>
        <div className="w-56 space-y-1 font-mono text-[10px]">
          <div className="relative h-3.5 rounded-full bg-slate-800 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-emerald-500 to-cyan-400"
              style={{
                width: `${Math.round(((hud?.hp ?? 0) / Math.max(1, hud?.maxHp ?? 1)) * 100)}%`,
              }}
            />
            <span className="absolute inset-0 flex items-center justify-center font-black text-white">
              {hud?.hp ?? 0}/{hud?.maxHp ?? 0}
            </span>
          </div>
          <div className="relative h-2.5 rounded-full bg-slate-800 overflow-hidden">
            <div
              className="h-full bg-sky-500"
              style={{
                width: `${Math.round(((hud?.mana ?? 0) / Math.max(1, hud?.maxMana ?? 1)) * 100)}%`,
              }}
            />
          </div>
        </div>
      </div>

      {/* BOTTOM-RIGHT SKILLS Q/W/E/R + SUMMONER + HERO/MINION/TOWER ATTACK + CANCEL ZONE */}
      <div className="absolute bottom-3 right-3 z-20 flex flex-col items-end gap-2">
        {aimingSlot && (
          <button
            type="button"
            onPointerEnter={() => setCancelZoneHover(true)}
            onPointerLeave={() => setCancelZoneHover(false)}
            onClick={() => {
              setAimingSlot(null);
              setCancelZoneHover(false);
            }}
            className={`rounded-xl border px-3 py-1.5 text-xs font-black transition ${
              cancelZoneHover
                ? 'border-rose-400 bg-rose-500 text-white'
                : 'border-rose-400/60 bg-rose-950/90 text-rose-200'
            }`}
          >
            Vùng Hủy Chiêu ({aimingSlot})
          </button>
        )}

        {/* Q W E R + D/F + B */}
        <div className="flex items-center gap-1.5">
          {(['Q', 'W', 'E', 'R'] as const).map((sk, idx) => {
            const cd = hud?.skillCd[idx] ?? 0;
            const onCd = cd > 0.1;
            const def = activeSkillDefs[sk];
            return (
              <button
                key={sk}
                type="button"
                disabled={onCd}
                onClick={() => castPlayerSkill(sk)}
                onContextMenu={(e) => {
                  e.preventDefault();
                  setAimingSlot(sk);
                }}
                title={`${def.name_vi} (${def.formula})`}
                className={`relative flex h-12 w-12 sm:h-14 sm:w-14 flex-col items-center justify-center rounded-2xl border font-mono font-black transition ${
                  onCd
                    ? 'border-slate-700 bg-slate-900/90 text-slate-500'
                    : sk === 'R'
                      ? 'border-rose-400 bg-gradient-to-br from-rose-500/40 to-amber-500/30 text-amber-200'
                      : def.isForged
                        ? 'border-amber-400 bg-amber-500/25 text-amber-200'
                        : 'border-cyan-400/70 bg-cyan-500/25 text-white'
                }`}
              >
                <span className="text-sm">{sk}</span>
                <span className="text-[9px] truncate max-w-[44px]">
                  {onCd ? `${cd.toFixed(1)}s` : def.tag.slice(0, 4)}
                </span>
              </button>
            );
          })}

          <button
            type="button"
            disabled={(hud?.summonerCd ?? 0) > 0.1}
            onClick={castSummonerSpell}
            className="flex h-11 w-11 flex-col items-center justify-center rounded-xl border border-amber-400/60 bg-amber-500/20 font-mono text-[10px] font-black text-amber-200 disabled:opacity-45"
          >
            <span>D</span>
            <span>{(hud?.summonerCd ?? 0) > 0.1 ? `${Math.ceil(hud!.summonerCd)}s` : summonerSpell.slice(0, 4)}</span>
          </button>
        </div>

        {/* Dedicated Target Attack Cluster: Hero / Minion (LH) / Tower */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => triggerBasicAttack('minion')}
            className="flex h-11 items-center gap-1 rounded-xl border border-amber-400/50 bg-slate-950/90 px-3 text-[11px] font-extrabold text-amber-200"
          >
            <span>Lính</span>
          </button>
          <button
            type="button"
            onClick={() => triggerBasicAttack('tower')}
            className="flex h-11 items-center gap-1 rounded-xl border border-orange-400/50 bg-slate-950/90 px-3 text-[11px] font-extrabold text-orange-200"
          >
            <span>Trụ</span>
          </button>
          <button
            type="button"
            onClick={() => triggerBasicAttack('hero')}
            className="flex h-14 w-14 items-center justify-center rounded-full border-2 border-rose-400 bg-gradient-to-br from-rose-500 to-orange-500 text-white shadow-lg shadow-rose-500/35"
            aria-label="Đánh Tướng"
          >
            <Swords className="h-6 w-6" />
          </button>
        </div>
      </div>

      {/* BRANCHING CHEMICAL ITEM SHOP MODAL (TIER 1 -> TIER 2 -> TIER 3) */}
      {shopOpen && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/85 p-3"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShopOpen(false);
          }}
        >
          <div className="w-full max-w-2xl rounded-3xl border border-cyan-500/40 bg-slate-900 p-4 space-y-3 max-h-[82vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShoppingBag className="h-5 w-5 text-amber-400" />
                <h3 className="text-base font-extrabold text-white">
                  Trang Bị Hóa Học (Tier 1 → 2 → 3)
                </h3>
              </div>
              <div className="flex items-center gap-3">
                <span className="font-mono text-sm font-black text-amber-300">
                  {hud?.gold ?? 0}G
                </span>
                <button
                  type="button"
                  onClick={() => setShopOpen(false)}
                  className="text-slate-400 hover:text-white"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            {([1, 2, 3] as const).map((tier) => (
              <div key={tier} className="space-y-1.5">
                <div className="font-mono text-[11px] font-black uppercase text-cyan-300">
                  Bậc {tier} {tier === 3 ? '· Huyền Thoại' : tier === 2 ? '· Hợp Chất' : '· Nguyên Liệu'}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {BRANCHING_ITEMS.filter((i) => i.tier === tier).map((item) => {
                    const { cost, matched } = effectiveItemCost(item, hud?.items ?? []);
                    const canBuy = (hud?.gold ?? 0) >= cost;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        disabled={!canBuy}
                        onClick={() => buyBranchingItem(item)}
                        className={`rounded-xl border p-2.5 text-left transition ${
                          canBuy
                            ? 'border-amber-400/50 bg-slate-950 hover:bg-amber-500/15'
                            : 'border-slate-800 bg-slate-950/50 opacity-55'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1 text-xs font-extrabold text-white">
                          <span className="truncate">{item.name_vi}</span>
                          <span className="font-mono text-amber-300 shrink-0">{cost}G</span>
                        </div>
                        <div className="mt-0.5 font-mono text-[10px] text-cyan-300">
                          {item.formula} {matched.length > 0 ? `(Giảm từ ${matched.length} mảnh)` : ''}
                        </div>
                        <div className="mt-1 font-mono text-[10px] text-slate-400">
                          {item.ad > 0 ? `+${item.ad}AD ` : ''}
                          {item.ap > 0 ? `+${item.ap}AP ` : ''}
                          {item.hp > 0 ? `+${item.hp}HP ` : ''}
                          {item.armor > 0 ? `+${item.armor}Giáp ` : ''}
                          {item.speed > 0 ? `+${item.speed}Tốc` : ''}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB SCOREBOARD OVERLAY */}
      {scoreboardOpen && hud && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/80 p-4"
          onClick={() => setScoreboardOpen(false)}
        >
          <div className="w-full max-w-xl rounded-2xl border border-slate-700 bg-slate-900 p-4 space-y-2">
            <h3 className="text-sm font-extrabold text-white">Bảng Điểm K/D/A</h3>
            <div className="space-y-1.5">
              {hud.scoreboard.map((h) => (
                <div
                  key={h.id}
                  className={`flex items-center justify-between rounded-xl border px-3 py-2 text-xs font-mono ${
                    h.team === 'Blue'
                      ? 'border-cyan-500/30 bg-cyan-950/30'
                      : 'border-rose-500/30 bg-rose-950/30'
                  }`}
                >
                  <span className="font-bold text-white">
                    [{h.symbol}] Lv.{h.level} {h.isPlayer ? '(Bạn)' : ''}
                  </span>
                  <span className="text-amber-300">
                    {h.kills}/{h.deaths}/{h.assists} · {Math.floor(h.gold)}G
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* VICTORY / DEFEAT OVERLAY */}
      {hud?.winner && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/90 p-4">
          <div className="w-full max-w-sm rounded-3xl border border-amber-400/50 bg-slate-900 p-6 text-center space-y-4">
            <Trophy
              className={`mx-auto h-12 w-12 ${
                hud.winner === 'Blue' ? 'text-amber-400' : 'text-rose-400'
              }`}
            />
            <h2 className="text-2xl font-black text-white">
              {hud.winner === 'Blue' ? 'CHIẾN THẮNG!' : 'THẤT BẠI'}
            </h2>
            <div className="font-mono text-xs text-slate-300">
              K/D/A: {hud.kills}/{hud.deaths}/{hud.assists} · {hud.gold}G
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => void startMatch()}
                className="flex-1 min-h-[44px] rounded-xl bg-amber-400 text-xs font-black text-slate-950"
              >
                <RotateCcw className="inline h-4 w-4 mr-1" />
                Đấu Lại
              </button>
              <button
                type="button"
                onClick={() => setInMatch(false)}
                className="flex-1 min-h-[44px] rounded-xl border border-slate-700 bg-slate-950 text-xs font-bold text-white"
              >
                Sảnh MOBA
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};

export default ProMobaV4Tab;
