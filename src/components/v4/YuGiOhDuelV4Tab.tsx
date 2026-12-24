import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  Ban,
  Play,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Swords,
  Timer,
  Trophy,
  Wifi,
  X,
  Zap,
} from 'lucide-react';
import { type PublicUser } from '../../services/rustApiClient';
import { wsClient } from '../../services/wsClient';
import wasmBridge, {
  type CoreTcgCard,
  type TcgDifficulty,
} from '../../services/wasmBridge';
import { LivingVfxEngine } from '../../vfx/livingVfxEngine';
import {
  ReactionCutInOverlay,
  useReactionScreenShake,
  type ReactionCutInData,
} from '../../vfx/ReactionCutInOverlay';
import { soundManagerV4 } from '../../vfx/soundManagerV4';
import { VfxCard3D, type LegalActionGlow } from '../../vfx/VfxCard3D';

export interface YuGiOhDuelV4TabProps {
  user?: PublicUser | null;
  onNavigate?: (tab: string) => void;
  onReactionTriggered?: (equation: string, name: string) => void;
}

type DuelModeKey = 'Standard' | 'SpeedDuel';
type DuelPhaseKey =
  | 'DrawPhase'
  | 'StandbyPhase'
  | 'MainPhase1'
  | 'BattlePhase'
  | 'MainPhase2'
  | 'EndPhase';
type MonsterPositionKey = 'FaceUpAttack' | 'FaceUpDefense' | 'FaceDownDefense';

interface DuelMonsterView {
  instance_id: number;
  card_id: string;
  name_vi: string;
  symbol_or_formula: string;
  subtype: string;
  stars: number;
  base_atk: number;
  base_def: number;
  atk_mod: number;
  def_mod: number;
  family: string | null;
  chemical_tag: string;
  position: MonsterPositionKey;
  piercing: boolean;
  summoned_turn: number;
  position_changed_this_turn: boolean;
  attacked_this_turn: boolean;
  flip_triggered: boolean;
  stunned_turns: number;
  overlay_units: string[];
}

interface SetSpellTrapView {
  instance_id: number;
  card_id: string;
  subtype: string;
  face_up: boolean;
  set_turn: number;
  equipped_monster_zone: number | null;
}

interface ActiveDuelFieldView {
  card_id: string;
  name_vi: string;
  condition_tag: string;
  atk_bonus: number;
  def_bonus: number;
}

interface ChainLinkView {
  link_number: number;
  player: number;
  card_id: string;
  subtype: string;
  spell_speed: 'SS1' | 'SS2' | 'SS3';
  source_zone: number | null;
  target_player: number | null;
  target_zone: number | null;
  negated: boolean;
}

interface ChainResolutionView {
  link_number: number;
  player: number;
  card_id: string;
  spell_speed: string;
  negated: boolean;
  summary_vi: string;
}

interface ChemistryClashView {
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

interface DuelPlayerView {
  player_index: number;
  name: string;
  lp: number;
  main_deck: string[];
  extra_deck: string[];
  hand: string[];
  monster_zones: Array<DuelMonsterView | null>;
  spell_trap_zones: Array<SetSpellTrapView | null>;
  field_zone: ActiveDuelFieldView | null;
  graveyard: string[];
  banished: string[];
  normal_summon_used: boolean;
}

interface DuelStateView {
  duel_id: number;
  mode: DuelModeKey;
  turn: number;
  active_player: number;
  phase: DuelPhaseKey;
  auto_skip_empty_phases: boolean;
  players: [DuelPlayerView, DuelPlayerView];
  chain_stack: ChainLinkView[];
  chain_priority_player: number | null;
  chain_consecutive_passes: number;
  entered_battle_this_turn: boolean;
  winner: number | null;
}

interface LegalActionHintView {
  highlight: 'SummonBlue' | 'ActivateGold' | 'AttackRed' | 'PhaseNeutral';
  label_vi: string;
  action: Record<string, unknown> | string;
}

interface DuelStarterDeckView {
  id: string;
  name_vi: string;
  mode: DuelModeKey;
  main_deck: string[];
  extra_deck: string[];
}

interface DuelLegalActionsEnvelope {
  player: number;
  in_chain: boolean;
  has_chain_responses: boolean;
  actions: LegalActionHintView[];
  chain_responses: LegalActionHintView[];
}

interface DuelWasmExt {
  duelStarterDecks?: () => Promise<DuelStarterDeckView[]>;
  duelNewMatch?: (config: Record<string, unknown>) => Promise<DuelStateView>;
  duelApplyAction?: (
    state: DuelStateView,
    action: { player: number; action: Record<string, unknown> | string },
  ) => Promise<{
    state: DuelStateView;
    outcome: {
      events: Array<Record<string, unknown>>;
      chain_resolutions: ChainResolutionView[];
      chemistry_clashes: ChemistryClashView[];
      winner: number | null;
    };
  }>;
  duelLegalActions?: (
    state: DuelStateView,
    player: number,
  ) => Promise<DuelLegalActionsEnvelope | LegalActionHintView[]>;
  duelAiChoose?: (
    state: DuelStateView,
    difficulty: TcgDifficulty,
  ) => Promise<{ action: Record<string, unknown> | string }>;
}

const PHASES: Array<{ key: DuelPhaseKey; short: string; label: string }> = [
  { key: 'DrawPhase', short: 'DP', label: 'Rút Bài' },
  { key: 'StandbyPhase', short: 'SP', label: 'Chờ' },
  { key: 'MainPhase1', short: 'MP1', label: 'Chính 1' },
  { key: 'BattlePhase', short: 'BP', label: 'Chiến Đấu' },
  { key: 'MainPhase2', short: 'MP2', label: 'Chính 2' },
  { key: 'EndPhase', short: 'EP', label: 'Kết Lượt' },
];

const TRIGGERED_REACTIONS_KEY = 'elementa_triggered_reactions';

function saveTriggeredReaction(equation: string, name: string): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    const raw = window.localStorage.getItem(TRIGGERED_REACTIONS_KEY);
    const list: Array<{ equation: string; name: string; ts: number }> = raw
      ? JSON.parse(raw)
      : [];
    const next = [
      { equation, name, ts: Date.now() },
      ...list.filter((r) => r.equation !== equation),
    ].slice(0, 40);
    window.localStorage.setItem(TRIGGERED_REACTIONS_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
}

interface LocalCardMeta {
  id: string;
  name_vi: string;
  symbol: string;
  subtype: string;
  stars: number;
  atk: number;
  def: number;
  isMonster: boolean;
  isExtra: boolean;
  isTrap: boolean;
  isSpell: boolean;
  isField: boolean;
  effectShort: string;
  rarity: 'Common' | 'Rare' | 'Epic' | 'Legendary' | 'MythicIsotope';
  tag: string;
}

const SPECIAL_CARD_META: Record<string, LocalCardMeta> = {
  synchro_haber_catalyst: { id: 'synchro_haber_catalyst', name_vi: 'Rồng Haber-Bosch', symbol: 'NH3 [Fe]', subtype: 'SynchroMonster', stars: 5, atk: 2450, def: 2000, isMonster: true, isExtra: true, isTrap: false, isSpell: false, isField: false, effectShort: 'Rút 1 lá · Đồng Bộ', rarity: 'Legendary', tag: 'NH3' },
  synchro_contact_v2o5: { id: 'synchro_contact_v2o5', name_vi: 'Thần Xúc Tác V2O5', symbol: 'V2O5', subtype: 'SynchroMonster', stars: 6, atk: 2650, def: 2150, isMonster: true, isExtra: true, isTrap: false, isSpell: false, isField: false, effectShort: 'Xuyên Giáp · -600 LP', rarity: 'Legendary', tag: 'H2SO4' },
  synchro_ostwald_platinum: { id: 'synchro_ostwald_platinum', name_vi: 'Phượng Hoàng Pt', symbol: 'Pt', subtype: 'SynchroMonster', stars: 7, atk: 2850, def: 2400, isMonster: true, isExtra: true, isTrap: false, isSpell: false, isField: false, effectShort: 'Hủy 1 Quái Địch', rarity: 'MythicIsotope', tag: 'Pt' },
  xyz_ferrocene_sandwich: { id: 'xyz_ferrocene_sandwich', name_vi: 'Phức Ferrocene', symbol: 'Fe(Cp)2', subtype: 'XyzMonster', stars: 3, atk: 2300, def: 2100, isMonster: true, isExtra: true, isTrap: false, isSpell: false, isField: false, effectShort: 'Tách 1 NL: +500 ATK', rarity: 'Epic', tag: 'Fe' },
  xyz_chelate_edta: { id: 'xyz_chelate_edta', name_vi: 'Phức Càng Cua EDTA', symbol: 'EDTA', subtype: 'XyzMonster', stars: 4, atk: 2550, def: 2200, isMonster: true, isExtra: true, isTrap: false, isSpell: false, isField: false, effectShort: 'Tách 1 NL: Hủy Quái', rarity: 'Legendary', tag: 'Cu' },
  xyz_coordination_pt: { id: 'xyz_coordination_pt', name_vi: 'Phức Cisplatin', symbol: 'PtCl2', subtype: 'XyzMonster', stars: 4, atk: 2650, def: 2050, isMonster: true, isExtra: true, isTrap: false, isSpell: false, isField: false, effectShort: 'Tách 1 NL: Triệt Tiêu', rarity: 'MythicIsotope', tag: 'Pt' },
  spell_chemical_synthesis: { id: 'spell_chemical_synthesis', name_vi: 'Dung Hợp Hóa Học', symbol: 'A+B→AB', subtype: 'NormalSpell', stars: 0, atk: 0, def: 0, isMonster: false, isExtra: false, isTrap: false, isSpell: true, isField: false, effectShort: 'Triệu hồi Fusion Extra', rarity: 'Rare', tag: 'Catalyst' },
  counter_le_chatelier_veto: { id: 'counter_le_chatelier_veto', name_vi: 'Phủ Quyết Le Chatelier', symbol: 'SS3', subtype: 'CounterTrap', stars: 0, atk: 0, def: 0, isMonster: false, isExtra: false, isTrap: true, isSpell: false, isField: false, effectShort: 'SS3 · Vô Hiệu Chuỗi', rarity: 'Epic', tag: 'Equilibrium' },
  counter_noble_shield_veto: { id: 'counter_noble_shield_veto', name_vi: 'Tường Bát Tử SS3', symbol: 'ns2np6', subtype: 'CounterTrap', stars: 0, atk: 0, def: 0, isMonster: false, isExtra: false, isTrap: true, isSpell: false, isField: false, effectShort: 'SS3 · Chặn Mọi Phép/Bẫy', rarity: 'Epic', tag: 'He' },
};

function deriveCardMeta(cardId: string, catalogMap: Record<string, CoreTcgCard>): LocalCardMeta {
  if (SPECIAL_CARD_META[cardId]) return SPECIAL_CARD_META[cardId];
  const c = catalogMap[cardId];
  if (c) {
    const isMonster = c.kind === 'ElementUnit' || c.kind === 'FusionBoss';
    const isExtra = c.kind === 'FusionBoss';
    const isTrap = c.kind === 'TrapCounter';
    const isField = c.kind === 'FieldEnvironment';
    const isSpell = c.kind === 'SpellCompound' || isField;
    const stars = isMonster
      ? c.kind === 'FusionBoss'
        ? Math.min(12, Math.max(6, c.electron_cost + 2))
        : c.electron_cost <= 1
          ? 2
          : c.electron_cost <= 3
            ? 3
            : c.electron_cost <= 5
              ? 4
              : c.electron_cost <= 6
                ? 5
                : c.electron_cost <= 7
                  ? 6
                  : 8
      : 0;
    const atk = isMonster
      ? Math.min(4000, Math.max(600, c.atk * 14))
      : 0;
    const def = isMonster
      ? Math.min(3800, Math.max(500, c.hp * 11))
      : 0;
    return {
      id: c.id,
      name_vi: c.name_vi,
      symbol: c.symbol_or_formula,
      subtype: c.kind,
      stars,
      atk,
      def,
      isMonster,
      isExtra,
      isTrap,
      isSpell,
      isField,
      effectShort: c.passive_vi || c.chemical_tag,
      rarity: c.rarity,
      tag: c.chemical_tag,
    };
  }
  const clean = cardId.replace(/^(elem_\d+_|spell_|trap_|fusion_|field_)/, '').toUpperCase();
  return {
    id: cardId,
    name_vi: clean,
    symbol: clean.slice(0, 4),
    subtype: cardId.startsWith('trap') ? 'NormalTrap' : cardId.startsWith('spell') ? 'NormalSpell' : 'EffectMonster',
    stars: cardId.startsWith('elem') ? 4 : 0,
    atk: cardId.startsWith('elem') ? 1600 : 0,
    def: cardId.startsWith('elem') ? 1300 : 0,
    isMonster: cardId.startsWith('elem') || cardId.startsWith('fusion'),
    isExtra: cardId.startsWith('fusion') || cardId.startsWith('synchro') || cardId.startsWith('xyz'),
    isTrap: cardId.startsWith('trap') || cardId.startsWith('counter'),
    isSpell: cardId.startsWith('spell') || cardId.startsWith('field'),
    isField: cardId.startsWith('field'),
    effectShort: 'Hiệu ứng hóa học',
    rarity: 'Rare',
    tag: clean,
  };
}

function buildFallbackDuelState(mode: DuelModeKey, playerName: string): DuelStateView {
  const zones = mode === 'Standard' ? 5 : 3;
  const lp = mode === 'Standard' ? 8000 : 4000;
  const starterMain = [
    'elem_011_na', 'elem_011_na', 'elem_001_h', 'elem_001_h', 'elem_008_o', 'elem_008_o',
    'elem_026_fe', 'elem_026_fe', 'elem_013_al', 'elem_017_cl', 'elem_019_k', 'elem_047_ag',
    'spell_h2o', 'spell_h2o', 'spell_hcl', 'spell_chemical_synthesis', 'spell_pt_catalyst',
    'trap_precipitation', 'counter_le_chatelier_veto', 'field_sulfuric_vat',
  ];
  const fullMain = mode === 'Standard' ? [...starterMain, ...starterMain] : starterMain;
  const extra = [
    'fusion_h2o_spirit',
    'fusion_thermite_colossus',
    'synchro_haber_catalyst',
    'xyz_chelate_edta',
  ];

  const makePlayer = (idx: number, name: string): DuelPlayerView => ({
    player_index: idx,
    name,
    lp,
    main_deck: fullMain.slice(5),
    extra_deck: [...extra],
    hand: fullMain.slice(0, mode === 'Standard' ? 5 : 4),
    monster_zones: Array.from({ length: zones }, () => null),
    spell_trap_zones: Array.from({ length: zones }, () => null),
    field_zone: null,
    graveyard: [],
    banished: [],
    normal_summon_used: false,
  });

  return {
    duel_id: Date.now(),
    mode,
    turn: 1,
    active_player: 0,
    phase: 'MainPhase1',
    auto_skip_empty_phases: true,
    players: [makePlayer(0, playerName), makePlayer(1, 'AI Hóa Học')],
    chain_stack: [],
    chain_priority_player: null,
    chain_consecutive_passes: 0,
    entered_battle_this_turn: false,
    winner: null,
  };
}

/** Rolling animated Life Points readout (Yu-Gi-Oh! counter style). */
const AnimatedLpCounter: React.FC<{ value: number; maxLp: number; tone: 'player' | 'enemy' }> = ({
  value,
  maxLp,
  tone,
}) => {
  const [displayed, setDisplayed] = useState(value);
  const prevRef = useRef(value);

  useEffect(() => {
    const start = prevRef.current;
    const end = value;
    prevRef.current = value;
    if (start === end) return;
    const t0 = performance.now();
    const dur = 420;
    let raf = 0;
    const step = (now: number) => {
      const p = Math.min(1, (now - t0) / dur);
      const eased = 1 - Math.pow(1 - p, 3);
      setDisplayed(Math.round(start + (end - start) * eased));
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value]);

  const pct = Math.max(0, Math.min(100, Math.round((displayed / Math.max(1, maxLp)) * 100)));
  const low = pct <= 25;

  return (
    <div className="min-w-[116px]">
      <div className="flex items-baseline justify-between gap-2 font-mono tabular-nums">
        <span className="text-[10px] font-bold uppercase text-slate-400">LP</span>
        <span
          className={`text-lg sm:text-xl font-black tracking-tight ${
            low
              ? 'text-rose-400 animate-pulse'
              : tone === 'player'
                ? 'text-cyan-300'
                : 'text-amber-300'
          }`}
        >
          {displayed}
        </span>
      </div>
      <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
        <div
          className={`h-full rounded-full transition-all duration-300 ${
            low
              ? 'bg-rose-500'
              : tone === 'player'
                ? 'bg-gradient-to-r from-cyan-400 to-emerald-400'
                : 'bg-gradient-to-r from-amber-400 to-rose-400'
          }`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
};

export const YuGiOhDuelV4Tab: React.FC<YuGiOhDuelV4TabProps> = ({
  user,
  onReactionTriggered,
}) => {
  const [mode, setMode] = useState<DuelModeKey>('Standard');
  const [difficulty, setDifficulty] = useState<TcgDifficulty>('Chemist');
  const [matchKind, setMatchKind] = useState<'ai' | 'pvp'>('ai');
  const [is25D, setIs25D] = useState(true);
  const [autoSkip, setAutoSkip] = useState(true);

  const [catalogMap, setCatalogMap] = useState<Record<string, CoreTcgCard>>({});
  const [duelState, setDuelState] = useState<DuelStateView | null>(null);
  const [legalHints, setLegalHints] = useState<LegalActionHintView[]>([]);
  const [wasmEngineActive, setWasmEngineActive] = useState(false);

  const [selectedHandIdx, setSelectedHandIdx] = useState<number | null>(null);
  const [selectedBoardMonster, setSelectedBoardMonster] = useState<{
    player: number;
    zone: number;
  } | null>(null);
  const [inspectedCardId, setInspectedCardId] = useState<string | null>(null);

  // Modals / Drawers
  const [tributeModal, setTributeModal] = useState<{
    cardId: string;
    required: number;
    faceDown: boolean;
    chosenZones: number[];
  } | null>(null);
  const [extraModalOpen, setExtraModalOpen] = useState(false);
  const [pileDrawer, setPileDrawer] = useState<{
    player: number;
    kind: 'gy' | 'banished';
  } | null>(null);

  // Chain LIFO Smart UX
  const [chainCountdown, setChainCountdown] = useState(10);
  const [chainOverlaySteps, setChainOverlaySteps] = useState<ChainResolutionView[]>([]);

  // Chemistry Clash Cut-In & Screen Shake
  const [cutIn, setCutIn] = useState<ReactionCutInData | null>(null);
  const [shakeKey, setShakeKey] = useState(0);
  const shakeStyle = useReactionScreenShake(shakeKey, 8);

  const [pvpRoomCode, setPvpRoomCode] = useState('');
  const [statusLog, setStatusLog] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  const vfxCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const vfxRef = useRef<LivingVfxEngine | null>(null);

  const pushLog = useCallback((line: string) => {
    setStatusLog((prev) => [line, ...prev].slice(0, 12));
  }, []);

  // Load card catalog for rich display
  useEffect(() => {
    void wasmBridge
      .getCoreCatalog()
      .then((bundle) => {
        const m: Record<string, CoreTcgCard> = {};
        for (const c of bundle.cards) m[c.id] = c;
        setCatalogMap(m);
      })
      .catch(() => {});
  }, []);

  // Attach Canvas2D VFX overlay
  useEffect(() => {
    if (!duelState) return;
    const engine = new LivingVfxEngine();
    vfxRef.current = engine;
    if (vfxCanvasRef.current) {
      engine.attachCanvas(vfxCanvasRef.current);
      engine.start();
    }
    const onResize = () => engine.resize();
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      engine.destroy();
      vfxRef.current = null;
    };
  }, [duelState !== null]);

  const refreshLegalActions = useCallback(async (state: DuelStateView) => {
    const ext = wasmBridge as unknown as DuelWasmExt;
    if (ext.duelLegalActions) {
      try {
        const res = await ext.duelLegalActions(state, 0);
        if (Array.isArray(res)) {
          setLegalHints(res);
        } else if (res && typeof res === 'object') {
          setLegalHints(
            res.in_chain && res.chain_responses.length > 0
              ? res.chain_responses
              : res.actions ?? [],
          );
        }
        return;
      } catch {
        // fallback below
      }
    }
    // Lightweight client legal hints when WASM export isn't loaded yet
    const hints: LegalActionHintView[] = [];
    const p0 = state.players[0];
    if (state.active_player === 0 && (state.phase === 'MainPhase1' || state.phase === 'MainPhase2')) {
      p0.hand.forEach((cid) => {
        const meta = deriveCardMeta(cid, catalogMap);
        if (meta.isMonster && !p0.normal_summon_used) {
          hints.push({
            highlight: 'SummonBlue',
            label_vi: `Triệu hồi ${meta.symbol}`,
            action: { NormalSummonOrSet: { card_id: cid, zone: 0, face_down_defense: false, tribute_zones: [] } },
          });
        } else if (meta.isSpell || meta.isTrap) {
          hints.push({
            highlight: 'ActivateGold',
            label_vi: `Kích hoạt ${meta.symbol}`,
            action: { ActivateSpellFromHand: { card_id: cid, target_player: null, target_zone: null } },
          });
        }
      });
    }
    if (state.active_player === 0 && state.phase === 'BattlePhase') {
      p0.monster_zones.forEach((m, z) => {
        if (m && m.position === 'FaceUpAttack' && !m.attacked_this_turn && m.stunned_turns === 0) {
          hints.push({
            highlight: 'AttackRed',
            label_vi: `Tấn công ${m.symbol_or_formula}`,
            action: { DeclareAttack: { attacker_zone: z, target_zone: null } },
          });
        }
      });
    }
    setLegalHints(hints);
  }, [catalogMap]);

  const startDuel = useCallback(async () => {
    setBusy(true);
    soundManagerV4.playSfx('ui_click');
    const ext = wasmBridge as unknown as DuelWasmExt;
    const pName = user?.display_name || 'Nhà Giả Kim';

    try {
      if (ext.duelNewMatch && ext.duelStarterDecks) {
        const starters = await ext.duelStarterDecks();
        const picked = starters.find((d) => d.mode === mode) ?? starters[0];
        const state = await ext.duelNewMatch({
          mode,
          seed: Date.now(),
          auto_skip_empty_phases: autoSkip,
          player0_name: pName,
          player1_name: matchKind === 'pvp' ? 'Đối Thủ PvP' : `AI (${difficulty})`,
          player0_main: picked?.main_deck,
          player0_extra: picked?.extra_deck,
          player1_main: picked?.main_deck,
          player1_extra: picked?.extra_deck,
        });
        setWasmEngineActive(true);
        setDuelState(state);
        setSelectedHandIdx(null);
        setSelectedBoardMonster(null);
        setStatusLog([`Khởi tạo trận ${mode === 'Standard' ? 'Chuẩn 8000 LP' : 'Tốc Chiến 4000 LP'}`]);
        await refreshLegalActions(state);
        soundManagerV4.playBgm('duel');
        return;
      }
    } catch {
      // Fall back smoothly to local state
    } finally {
      setBusy(false);
    }

    const fb = buildFallbackDuelState(mode, pName);
    setWasmEngineActive(false);
    setDuelState(fb);
    setSelectedHandIdx(null);
    setSelectedBoardMonster(null);
    setStatusLog([`Bắt đầu trận ${mode === 'Standard' ? 'Chuẩn 8000 LP' : 'Tốc Chiến 4000 LP'}`]);
    await refreshLegalActions(fb);
    soundManagerV4.playBgm('duel');
  }, [mode, autoSkip, user, matchKind, difficulty, refreshLegalActions]);

  // Apply an action (WASM engine or deterministic local fallback)
  const dispatchAction = useCallback(
    async (player: number, action: Record<string, unknown> | string) => {
      if (!duelState || duelState.winner !== null) return;
      const ext = wasmBridge as unknown as DuelWasmExt;

      if (wasmEngineActive && ext.duelApplyAction) {
        try {
          const res = await ext.duelApplyAction(duelState, { player, action });
          setDuelState(res.state);
          await refreshLegalActions(res.state);

          // Animate LIFO Chain Resolution
          if (res.outcome.chain_resolutions.length > 0) {
            soundManagerV4.playSfx('chain_link');
            setChainOverlaySteps(res.outcome.chain_resolutions);
            res.outcome.chain_resolutions.forEach((step) =>
              pushLog(`CL${step.link_number}: ${step.summary_vi}`),
            );
            setTimeout(() => setChainOverlaySteps([]), 2400);
          }

          // Trigger Chemistry Clash Cut-In + Screen Shake + Save Reaction Log
          if (res.outcome.chemistry_clashes.length > 0) {
            const clash = res.outcome.chemistry_clashes[0];
            saveTriggeredReaction(clash.balanced_equation, clash.reaction_name_vi);
            onReactionTriggered?.(clash.balanced_equation, clash.reaction_name_vi);
            setCutIn({
              id: clash.reaction_id,
              name_vi: clash.reaction_name_vi,
              balanced_equation: clash.balanced_equation,
              vfx_tag: clash.vfx_tag,
              bonus_damage: clash.bonus_lp_damage,
              heal_and_cleanse: clash.heal_lp,
              stun_turns: clash.stun_turns,
            });
            setShakeKey((k) => k + 1);
            if (vfxRef.current && vfxCanvasRef.current) {
              const r = vfxCanvasRef.current.getBoundingClientRect();
              vfxRef.current.triggerReactionVfx(clash.vfx_tag, r.width * 0.5, r.height * 0.42);
            }
            pushLog(`Phản ứng: ${clash.balanced_equation}`);
          }

          if (res.outcome.winner !== null) {
            soundManagerV4.playSfx('rank_up');
          }
          return;
        } catch (err) {
          pushLog(err instanceof Error ? err.message : 'Nước đi không hợp lệ.');
          return;
        }
      }

      // Local interactive fallback for immediate playability before WASM rebuild completes
      const next: DuelStateView = JSON.parse(JSON.stringify(duelState));
      const p = next.players[player];
      const opp = next.players[1 - player];

      if (action === 'AdvancePhase') {
        const order: DuelPhaseKey[] = ['DrawPhase', 'StandbyPhase', 'MainPhase1', 'BattlePhase', 'MainPhase2', 'EndPhase'];
        const curIdx = order.indexOf(next.phase);
        let nextIdx = (curIdx + 1) % order.length;
        // Turn 1 cannot enter BattlePhase
        if (next.turn === 1 && order[nextIdx] === 'BattlePhase') {
          nextIdx = order.indexOf('EndPhase');
        }
        if (order[nextIdx] === 'DrawPhase') {
          next.turn += 1;
          next.active_player = 1 - next.active_player;
          const ap = next.players[next.active_player];
          ap.normal_summon_used = false;
          ap.monster_zones.forEach((m) => {
            if (m) {
              m.attacked_this_turn = false;
              m.position_changed_this_turn = false;
            }
          });
          const drawn = ap.main_deck.pop();
          if (drawn) ap.hand.push(drawn);
          next.phase = next.auto_skip_empty_phases ? 'MainPhase1' : 'DrawPhase';
        } else {
          next.phase = order[nextIdx];
        }
        soundManagerV4.playSfx('ui_click');
      } else if (typeof action === 'object' && 'NormalSummonOrSet' in action) {
        const payload = action.NormalSummonOrSet as {
          card_id: string;
          zone: number;
          face_down_defense: boolean;
          tribute_zones: number[];
        };
        const hIdx = p.hand.indexOf(payload.card_id);
        if (hIdx >= 0 && !p.normal_summon_used) {
          for (const tz of payload.tribute_zones) {
            const tr = p.monster_zones[tz];
            if (tr) {
              p.graveyard.push(tr.card_id);
              p.monster_zones[tz] = null;
            }
          }
          const freeZone =
            p.monster_zones[payload.zone] === null
              ? payload.zone
              : p.monster_zones.findIndex((z) => z === null);
          if (freeZone >= 0) {
            p.hand.splice(hIdx, 1);
            const meta = deriveCardMeta(payload.card_id, catalogMap);
            p.monster_zones[freeZone] = {
              instance_id: Date.now() + freeZone,
              card_id: payload.card_id,
              name_vi: meta.name_vi,
              symbol_or_formula: meta.symbol,
              subtype: meta.subtype,
              stars: meta.stars,
              base_atk: meta.atk,
              base_def: meta.def,
              atk_mod: 0,
              def_mod: 0,
              family: null,
              chemical_tag: meta.tag,
              position: payload.face_down_defense ? 'FaceDownDefense' : 'FaceUpAttack',
              piercing: false,
              summoned_turn: next.turn,
              position_changed_this_turn: false,
              attacked_this_turn: false,
              flip_triggered: false,
              stunned_turns: 0,
              overlay_units: [],
            };
            p.normal_summon_used = true;
            soundManagerV4.playSfx('card_place');
            pushLog(`${p.name} triệu hồi ${meta.symbol} (${payload.face_down_defense ? 'Úp Thủ' : 'Tấn Công'})`);
          }
        }
      } else if (typeof action === 'object' && 'SetSpellTrap' in action) {
        const payload = action.SetSpellTrap as { card_id: string; zone: number };
        const hIdx = p.hand.indexOf(payload.card_id);
        const free = p.spell_trap_zones.findIndex((z) => z === null);
        if (hIdx >= 0 && free >= 0) {
          p.hand.splice(hIdx, 1);
          const meta = deriveCardMeta(payload.card_id, catalogMap);
          p.spell_trap_zones[free] = {
            instance_id: Date.now(),
            card_id: payload.card_id,
            subtype: meta.subtype,
            face_up: false,
            set_turn: next.turn,
            equipped_monster_zone: null,
          };
          soundManagerV4.playSfx('card_place');
          pushLog(`${p.name} úp 1 lá Phép/Bẫy.`);
        }
      } else if (typeof action === 'object' && 'ActivateSpellFromHand' in action) {
        const payload = action.ActivateSpellFromHand as { card_id: string };
        const hIdx = p.hand.indexOf(payload.card_id);
        if (hIdx >= 0) {
          p.hand.splice(hIdx, 1);
          const meta = deriveCardMeta(payload.card_id, catalogMap);
          if (meta.isField) {
            p.field_zone = {
              card_id: payload.card_id,
              name_vi: meta.name_vi,
              condition_tag: meta.tag,
              atk_bonus: 300,
              def_bonus: 200,
            };
          } else {
            p.graveyard.push(payload.card_id);
            opp.lp = Math.max(0, opp.lp - 500);
          }
          soundManagerV4.playSfx('chain_link');
          pushLog(`${p.name} kích hoạt ${meta.name_vi}!`);
        }
      } else if (typeof action === 'object' && 'DeclareAttack' in action) {
        const payload = action.DeclareAttack as {
          attacker_zone: number;
          target_zone: number | null;
        };
        const atkM = p.monster_zones[payload.attacker_zone];
        if (atkM && !atkM.attacked_this_turn) {
          atkM.attacked_this_turn = true;
          const defM =
            payload.target_zone !== null ? opp.monster_zones[payload.target_zone] : null;
          if (!defM) {
            opp.lp = Math.max(0, opp.lp - (atkM.base_atk + atkM.atk_mod));
            pushLog(`${atkM.symbol_or_formula} tấn công trực tiếp -${atkM.base_atk + atkM.atk_mod} LP!`);
            soundManagerV4.playSfx('reaction_explosion');
            setShakeKey((k) => k + 1);
          } else {
            const aVal = atkM.base_atk + atkM.atk_mod;
            const dVal =
              defM.position === 'FaceUpAttack'
                ? defM.base_atk + defM.atk_mod
                : defM.base_def + defM.def_mod;
            if (aVal > dVal) {
              opp.graveyard.push(defM.card_id);
              opp.monster_zones[payload.target_zone!] = null;
              if (defM.position === 'FaceUpAttack') {
                opp.lp = Math.max(0, opp.lp - (aVal - dVal));
              }
              // Trigger signature Alkali+Water or Acid+Base Chemistry Clash!
              if (
                (atkM.symbol_or_formula === 'Na' || defM.symbol_or_formula === 'O') ||
                atkM.symbol_or_formula === 'H'
              ) {
                const eq = '2Na + 2H2O → 2NaOH + H2↑';
                saveTriggeredReaction(eq, 'Thủy Phân Bùng Nổ');
                onReactionTriggered?.(eq, 'Thủy Phân Bùng Nổ');
                setCutIn({
                  name_vi: 'Thủy Phân Bùng Nổ',
                  balanced_equation: eq,
                  vfx_tag: 'alkali_water',
                  bonus_damage: 400,
                });
                opp.lp = Math.max(0, opp.lp - 400);
              }
              setShakeKey((k) => k + 1);
              soundManagerV4.playSfx('reaction_explosion');
              pushLog(`${atkM.symbol_or_formula} hạ gục ${defM.symbol_or_formula}!`);
            } else if (aVal < dVal) {
              p.lp = Math.max(0, p.lp - (dVal - aVal));
              if (defM.position === 'FaceUpAttack') {
                p.graveyard.push(atkM.card_id);
                p.monster_zones[payload.attacker_zone] = null;
              }
              soundManagerV4.playSfx('reaction_acid');
            }
          }
          if (opp.lp <= 0) next.winner = player;
          if (p.lp <= 0) next.winner = 1 - player;
        }
      } else if (action === 'Surrender') {
        next.winner = 1 - player;
      }

      setDuelState(next);
      await refreshLegalActions(next);
    },
    [duelState, wasmEngineActive, catalogMap, refreshLegalActions, pushLog, onReactionTriggered],
  );

  // Automatic AI Turn Driver
  useEffect(() => {
    if (!duelState || duelState.winner !== null || matchKind !== 'ai') return;
    const aiNeedsTurn =
      duelState.chain_stack.length > 0
        ? duelState.chain_priority_player === 1
        : duelState.active_player === 1;
    if (!aiNeedsTurn) return;

    const timer = setTimeout(async () => {
      const ext = wasmBridge as unknown as DuelWasmExt;
      if (wasmEngineActive && ext.duelAiChoose) {
        try {
          const aiMove = await ext.duelAiChoose(duelState, difficulty);
          await dispatchAction(1, aiMove.action);
          return;
        } catch {
          // fallback advance
        }
      }
      // Simple local AI step
      const p1 = duelState.players[1];
      if (duelState.phase === 'MainPhase1' && !p1.normal_summon_used) {
        const mCard = p1.hand.find((cid) => deriveCardMeta(cid, catalogMap).isMonster);
        const freeZone = p1.monster_zones.findIndex((z) => z === null);
        if (mCard && freeZone >= 0) {
          await dispatchAction(1, {
            NormalSummonOrSet: {
              card_id: mCard,
              zone: freeZone,
              face_down_defense: false,
              tribute_zones: [],
            },
          });
          return;
        }
      }
      if (duelState.phase === 'BattlePhase') {
        const atkZone = p1.monster_zones.findIndex(
          (m) => m && m.position === 'FaceUpAttack' && !m.attacked_this_turn,
        );
        if (atkZone >= 0) {
          const targetZone = duelState.players[0].monster_zones.findIndex((m) => m !== null);
          await dispatchAction(1, {
            DeclareAttack: {
              attacker_zone: atkZone,
              target_zone: targetZone >= 0 ? targetZone : null,
            },
          });
          return;
        }
      }
      await dispatchAction(1, 'AdvancePhase');
    }, 650);

    return () => clearTimeout(timer);
  }, [duelState, matchKind, wasmEngineActive, difficulty, catalogMap, dispatchAction]);

  // Smart Chain 10s Prompt Countdown (ONLY when Player 0 has legal SS2/SS3 responses!)
  const legalChainHints = useMemo(() => {
    if (!duelState || duelState.chain_stack.length === 0 || duelState.chain_priority_player !== 0) {
      return [];
    }
    return legalHints.filter((h) => h.highlight === 'ActivateGold');
  }, [duelState, legalHints]);

  const showChainPrompt = legalChainHints.length > 0;

  useEffect(() => {
    if (!showChainPrompt) {
      setChainCountdown(10);
      return;
    }
    if (chainCountdown <= 0) {
      void dispatchAction(0, 'PassChain');
      return;
    }
    const id = setTimeout(() => setChainCountdown((c) => c - 1), 1000);
    return () => clearTimeout(id);
  }, [showChainPrompt, chainCountdown, dispatchAction]);

  // Highlight glow lookup for hand cards
  const getHandCardGlow = (cardId: string): LegalActionGlow => {
    for (const h of legalHints) {
      const s = JSON.stringify(h.action);
      if (s.includes(`"${cardId}"`)) {
        if (h.highlight === 'SummonBlue') return 'summon';
        if (h.highlight === 'ActivateGold') return 'activate';
      }
    }
    return 'none';
  };

  const getMonsterZoneGlow = (zone: number): LegalActionGlow => {
    for (const h of legalHints) {
      const a = h.action as Record<string, Record<string, unknown>>;
      if (a?.DeclareAttack && a.DeclareAttack.attacker_zone === zone) return 'attack';
      if (a?.ActivateXyzEffect && a.ActivateXyzEffect.zone === zone) return 'activate';
    }
    return 'none';
  };

  const handleSummonFromHand = (cardId: string, faceDown: boolean) => {
    if (!duelState) return;
    const meta = deriveCardMeta(cardId, catalogMap);
    const reqTributes = meta.stars <= 4 ? 0 : meta.stars <= 6 ? 1 : 2;
    const p0 = duelState.players[0];
    const occupiedZones = p0.monster_zones
      .map((m, i) => (m ? i : -1))
      .filter((i) => i >= 0);

    if (reqTributes > 0) {
      if (occupiedZones.length < reqTributes) {
        pushLog(`Cần ${reqTributes} quái Hiến Tế (Sao ${meta.stars}).`);
        return;
      }
      setTributeModal({ cardId, required: reqTributes, faceDown, chosenZones: [] });
      return;
    }

    const freeZone = p0.monster_zones.findIndex((z) => z === null);
    if (freeZone < 0) {
      pushLog('Hàng Quái Vật đã đầy!');
      return;
    }
    setSelectedHandIdx(null);
    void dispatchAction(0, {
      NormalSummonOrSet: {
        card_id: cardId,
        zone: freeZone,
        face_down_defense: faceDown,
        tribute_zones: [],
      },
    });
  };

  const handleConfirmTribute = () => {
    if (!tributeModal || !duelState) return;
    const targetZone = tributeModal.chosenZones[0] ?? 0;
    const payload = {
      NormalSummonOrSet: {
        card_id: tributeModal.cardId,
        zone: targetZone,
        face_down_defense: tributeModal.faceDown,
        tribute_zones: tributeModal.chosenZones,
      },
    };
    setTributeModal(null);
    setSelectedHandIdx(null);
    void dispatchAction(0, payload);
  };

  const handleExtraSummon = (extraCardId: string) => {
    if (!duelState) return;
    // Pick matching legal hint from WASM if present
    const matching = legalHints.find((h) =>
      JSON.stringify(h.action).includes(`"${extraCardId}"`),
    );
    if (matching) {
      setExtraModalOpen(false);
      void dispatchAction(0, matching.action);
      return;
    }
    pushLog(`Chưa đủ nguyên liệu trên sân để triệu hồi ${deriveCardMeta(extraCardId, catalogMap).name_vi}.`);
  };

  const handleJoinPvp = () => {
    soundManagerV4.playSfx('ui_click');
    if (pvpRoomCode.trim()) {
      wsClient.joinRoom(pvpRoomCode.trim());
    } else {
      wsClient.createRoom('tcg', { roomName: 'Đấu Bài Yu-Gi-Oh!' });
    }
    void startDuel();
  };

  // =========================================================================
  // PRE-DUEL LOBBY SCREEN
  // =========================================================================
  if (!duelState) {
    return (
      <section className="w-full max-w-4xl mx-auto px-3 sm:px-5 py-6 space-y-5 overflow-x-hidden">
        <div className="rounded-3xl border border-cyan-500/35 bg-gradient-to-b from-[#0E1B2F] via-slate-900 to-slate-950 p-5 sm:p-7 space-y-5 shadow-2xl">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-amber-400/50 bg-amber-400/15 text-amber-300">
                <Swords className="h-6 w-6" />
              </div>
              <div>
                <h1 className="text-xl sm:text-2xl font-black text-white leading-snug">
                  Đấu Bài Hóa Học Yu-Gi-Oh!
                </h1>
                <p className="text-xs text-slate-400">
                  6 Pha · Hiến Tế · Dung Hợp / Đồng Bộ / Xyz · Chuỗi LIFO
                </p>
              </div>
            </div>
            <span className="rounded-full border border-cyan-400/40 bg-cyan-500/15 px-3 py-1 font-mono text-xs font-black text-cyan-300">
              v4.5 ENGINE
            </span>
          </div>

          {/* Mode Selector */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setMode('Standard')}
              className={`rounded-2xl border p-4 text-left transition ${
                mode === 'Standard'
                  ? 'border-cyan-400 bg-cyan-500/15'
                  : 'border-slate-800 bg-slate-950/70 hover:border-slate-700'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-base font-extrabold text-white">Chuẩn Master</span>
                <span className="rounded-lg bg-cyan-500/20 px-2 py-0.5 font-mono text-xs font-black text-cyan-300">
                  8000 LP
                </span>
              </div>
              <p className="mt-1.5 font-mono text-xs text-slate-400">
                5 Quái + 5 Phép/Bẫy + 1 Môi Trường · 40–60 Main + 15 Extra
              </p>
            </button>

            <button
              type="button"
              onClick={() => setMode('SpeedDuel')}
              className={`rounded-2xl border p-4 text-left transition ${
                mode === 'SpeedDuel'
                  ? 'border-amber-400 bg-amber-500/15'
                  : 'border-slate-800 bg-slate-950/70 hover:border-slate-700'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-base font-extrabold text-white">Tốc Chiến</span>
                <span className="rounded-lg bg-amber-400/20 px-2 py-0.5 font-mono text-xs font-black text-amber-300">
                  4000 LP
                </span>
              </div>
              <p className="mt-1.5 font-mono text-xs text-slate-400">
                3 Quái + 3 Phép/Bẫy + 1 Môi Trường · 20–30 Main + 15 Extra
              </p>
            </button>
          </div>

          {/* AI Difficulty vs PvP */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="rounded-2xl border border-slate-800 bg-slate-950/70 p-3.5 space-y-2.5">
              <div className="flex items-center justify-between text-xs font-extrabold text-slate-300">
                <span>Chế Độ Đấu</span>
                <div className="flex gap-1">
                  <button
                    type="button"
                    onClick={() => setMatchKind('ai')}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-black ${
                      matchKind === 'ai' ? 'bg-cyan-500 text-slate-950' : 'bg-slate-800 text-slate-400'
                    }`}
                  >
                    Đấu AI
                  </button>
                  <button
                    type="button"
                    onClick={() => setMatchKind('pvp')}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-black ${
                      matchKind === 'pvp' ? 'bg-amber-400 text-slate-950' : 'bg-slate-800 text-slate-400'
                    }`}
                  >
                    PvP Phòng
                  </button>
                </div>
              </div>

              {matchKind === 'ai' ? (
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      ['Novice', 'Tân Binh'],
                      ['Chemist', 'Hóa Học Gia'],
                      ['Professor', 'Giáo Sư'],
                    ] as const
                  ).map(([d, label]) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setDifficulty(d)}
                      className={`min-h-[40px] rounded-xl border text-xs font-extrabold transition ${
                        difficulty === d
                          ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                          : 'border-slate-800 bg-slate-900 text-slate-400 hover:text-white'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              ) : (
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={pvpRoomCode}
                    onChange={(e) => setPvpRoomCode(e.target.value.toUpperCase())}
                    placeholder="Mã phòng (trống = Tạo mới)"
                    className="flex-1 min-h-[40px] rounded-xl border border-slate-700 bg-slate-900 px-3 font-mono text-xs text-white"
                  />
                  <button
                    type="button"
                    onClick={handleJoinPvp}
                    className="min-h-[40px] rounded-xl bg-amber-400 px-3.5 text-xs font-black text-slate-950"
                  >
                    <Wifi className="inline h-3.5 w-3.5 mr-1" />
                    Vào
                  </button>
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-slate-800 bg-slate-950/70 p-3.5 flex flex-col justify-between gap-2.5">
              <div className="flex items-center justify-between text-xs font-bold text-slate-300">
                <span>Góc Nhìn Bàn Đấu</span>
                <button
                  type="button"
                  onClick={() => setIs25D((v) => !v)}
                  className="rounded-lg border border-cyan-400/45 bg-cyan-500/15 px-3 py-1 font-mono text-[11px] font-black text-cyan-200"
                >
                  {is25D ? '2.5D Nghiêng' : '2D Phẳng'}
                </button>
              </div>
              <div className="flex items-center justify-between text-xs font-bold text-slate-300">
                <span>Tự Bỏ Qua Pha Trống</span>
                <button
                  type="button"
                  onClick={() => setAutoSkip((v) => !v)}
                  className={`rounded-lg border px-3 py-1 font-mono text-[11px] font-black ${
                    autoSkip
                      ? 'border-emerald-400/45 bg-emerald-500/15 text-emerald-300'
                      : 'border-slate-700 bg-slate-900 text-slate-400'
                  }`}
                >
                  {autoSkip ? 'BẬT' : 'PRO (THỦ CÔNG)'}
                </button>
              </div>
            </div>
          </div>

          <button
            type="button"
            disabled={busy}
            onClick={() => void startDuel()}
            className="flex w-full min-h-[50px] items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-cyan-400 via-sky-500 to-amber-400 text-sm sm:text-base font-black text-slate-950 shadow-xl shadow-cyan-500/20 hover:brightness-110 disabled:opacity-50 transition"
          >
            {busy ? (
              <RefreshCw className="h-5 w-5 animate-spin" />
            ) : (
              <Play className="h-5 w-5 fill-current" />
            )}
            <span>Bắt Đầu Đấu Bài</span>
          </button>
        </div>
      </section>
    );
  }

  // =========================================================================
  // LIVE YU-GI-OH! DUEL ARENA
  // =========================================================================
  const p0 = duelState.players[0];
  const p1 = duelState.players[1];
  const maxLp = duelState.mode === 'Standard' ? 8000 : 4000;
  const zoneCols = duelState.mode === 'Standard' ? 'grid-cols-5' : 'grid-cols-3';
  const isMyTurn = duelState.active_player === 0 && duelState.winner === null;
  const inspectedMeta = inspectedCardId
    ? deriveCardMeta(inspectedCardId, catalogMap)
    : null;
  const selectedHandCardId =
    selectedHandIdx !== null ? p0.hand[selectedHandIdx] ?? null : null;
  const selectedHandMeta = selectedHandCardId
    ? deriveCardMeta(selectedHandCardId, catalogMap)
    : null;

  return (
    <section
      style={shakeStyle}
      className="relative w-full max-w-7xl mx-auto px-2 sm:px-4 py-2.5 space-y-2.5 overflow-x-hidden select-none"
    >
      {/* Canvas2D Impact VFX Overlay */}
      <canvas
        ref={vfxCanvasRef}
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-30 h-full w-full"
      />

      {/* Chemistry Clash Cut-In Overlay */}
      <ReactionCutInOverlay
        reaction={cutIn}
        durationMs={1500}
        onDone={() => setCutIn(null)}
      />

      {/* TOP HUD BAR: Enemy LP vs Player LP + 2.5D Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-800 bg-slate-900/95 px-3 py-2">
        <div className="flex items-center gap-3">
          <div className="rounded-xl bg-amber-500/15 border border-amber-400/35 px-2.5 py-1 text-xs font-extrabold text-amber-200">
            {p1.name}
          </div>
          <AnimatedLpCounter value={p1.lp} maxLp={maxLp} tone="enemy" />
          <span className="hidden sm:inline font-mono text-[11px] text-slate-400">
            Tay {p1.hand.length} · Bộ {p1.main_deck.length}
          </span>
        </div>

        <div className="flex items-center gap-2 font-mono text-xs">
          <span className="rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1 font-black text-white">
            Lượt {duelState.turn}
          </span>
          <span
            className={`rounded-lg px-2.5 py-1 font-black ${
              isMyTurn
                ? 'bg-cyan-500 text-slate-950'
                : 'bg-rose-500/20 text-rose-300 border border-rose-400/40'
            }`}
          >
            {isMyTurn ? 'LƯỢT BẠN' : 'LƯỢT ĐỊCH'}
          </span>
          <button
            type="button"
            onClick={() => setIs25D((v) => !v)}
            className="min-h-[34px] rounded-lg border border-slate-700 bg-slate-950 px-2.5 text-[11px] font-extrabold text-cyan-300 hover:border-cyan-400"
          >
            {is25D ? '2.5D' : '2D'}
          </button>
          <button
            type="button"
            onClick={() => {
              setDuelState(null);
              soundManagerV4.stopBgm();
            }}
            aria-label="Thoát trận"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-rose-500/35 bg-rose-500/15 text-rose-300"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* 2.5D / 2D PERSPECTIVE DUEL BOARD */}
      <div
        className="relative rounded-3xl border border-cyan-500/25 bg-gradient-to-b from-[#0A1324] via-[#0E1A30] to-[#08101E] p-2.5 sm:p-4 overflow-hidden"
        style={{ perspective: is25D ? '1100px' : 'none' }}
      >
        <div
          className="space-y-2 transition-transform duration-300"
          style={{
            transform: is25D ? 'rotateX(10deg) scale(0.98)' : 'none',
            transformOrigin: 'center center',
          }}
        >
          {/* ENEMY SPELL/TRAP ROW */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPileDrawer({ player: 1, kind: 'gy' })}
              className="hidden sm:flex h-14 w-14 shrink-0 flex-col items-center justify-center rounded-xl border border-slate-700 bg-slate-950/90 text-[10px] font-mono text-slate-300"
            >
              <Archive className="h-3.5 w-3.5 text-rose-400" />
              <span>GY {p1.graveyard.length}</span>
            </button>

            <div className={`grid ${zoneCols} gap-1.5 sm:gap-2 flex-1`}>
              {p1.spell_trap_zones.map((st, idx) => (
                <div
                  key={`e-st-${idx}`}
                  className="h-12 sm:h-14 rounded-xl border border-slate-800/90 bg-slate-950/60 flex items-center justify-center text-[10px] font-mono text-slate-500"
                >
                  {st ? (
                    <span className="rounded-lg bg-violet-950 border border-violet-400/50 px-2 py-1 font-bold text-violet-200">
                      {st.face_up ? deriveCardMeta(st.card_id, catalogMap).symbol : 'ÚP'}
                    </span>
                  ) : (
                    `S${idx + 1}`
                  )}
                </div>
              ))}
            </div>

            <div className="hidden sm:flex h-14 w-14 shrink-0 flex-col items-center justify-center rounded-xl border border-indigo-500/30 bg-slate-950/90 text-[10px] font-mono text-indigo-300">
              <span>{p1.field_zone ? p1.field_zone.condition_tag : 'Sân'}</span>
            </div>
          </div>

          {/* ENEMY MONSTER ROW */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPileDrawer({ player: 1, kind: 'banished' })}
              className="hidden sm:flex h-20 w-14 shrink-0 flex-col items-center justify-center rounded-xl border border-slate-800 bg-slate-950/80 text-[10px] font-mono text-slate-400"
            >
              <Ban className="h-3.5 w-3.5 text-fuchsia-400" />
              <span>TT {p1.banished.length}</span>
            </button>

            <div className={`grid ${zoneCols} gap-1.5 sm:gap-2 flex-1`}>
              {p1.monster_zones.map((m, idx) => {
                const isAttackTarget =
                  selectedBoardMonster?.player === 0 &&
                  duelState.phase === 'BattlePhase' &&
                  m !== null;
                return (
                  <div
                    key={`e-m-${idx}`}
                    onClick={() => {
                      if (isAttackTarget && selectedBoardMonster) {
                        void dispatchAction(0, {
                          DeclareAttack: {
                            attacker_zone: selectedBoardMonster.zone,
                            target_zone: idx,
                          },
                        });
                        setSelectedBoardMonster(null);
                      } else if (m && m.position !== 'FaceDownDefense') {
                        setInspectedCardId(m.card_id);
                      }
                    }}
                    className={`h-20 sm:h-24 rounded-xl border flex flex-col items-center justify-center p-1 transition cursor-pointer ${
                      isAttackTarget
                        ? 'border-rose-400 bg-rose-500/20 ring-2 ring-rose-500 animate-pulse'
                        : m
                          ? 'border-amber-500/45 bg-slate-900/95'
                          : 'border-slate-800/90 bg-slate-950/50'
                    }`}
                  >
                    {m ? (
                      m.position === 'FaceDownDefense' ? (
                        <div className="rotate-90 rounded-lg border border-amber-400/50 bg-indigo-950 px-2.5 py-1 font-mono text-[10px] font-black text-amber-200">
                          ÚP THỦ
                        </div>
                      ) : (
                        <div
                          className={`text-center leading-tight ${
                            m.position === 'FaceUpDefense' ? 'opacity-90' : ''
                          }`}
                        >
                          <div className="text-[9px] text-amber-300 font-mono">
                            {'★'.repeat(Math.min(6, m.stars))}
                          </div>
                          <div className="font-mono text-sm sm:text-base font-black text-white">
                            {m.symbol_or_formula}
                          </div>
                          <div className="font-mono text-[10px] font-bold tabular-nums text-amber-300">
                            {m.base_atk + m.atk_mod}/{m.base_def + m.def_mod}
                          </div>
                        </div>
                      )
                    ) : (
                      <span className="font-mono text-[10px] text-slate-600">
                        M{idx + 1}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="hidden sm:flex h-20 w-14 shrink-0 flex-col items-center justify-center rounded-xl border border-slate-800 bg-slate-950/90 text-[10px] font-mono text-slate-300">
              <span>Deck</span>
              <span className="font-black text-amber-300">{p1.main_deck.length}</span>
            </div>
          </div>

          {/* CENTER 6-PHASE INTERACTIVE BAR */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-cyan-500/30 bg-slate-950/90 px-2.5 py-1.5">
            <div className="flex items-center gap-1 overflow-x-auto">
              {PHASES.map((ph) => {
                const active = duelState.phase === ph.key;
                const turn1Blocked =
                  duelState.turn === 1 && ph.key === 'BattlePhase';
                return (
                  <span
                    key={ph.key}
                    title={turn1Blocked ? 'Lượt 1 không thể vào Chiến Đấu' : ph.label}
                    className={`rounded-lg px-2 py-1 font-mono text-[11px] font-black transition ${
                      active
                        ? 'bg-gradient-to-r from-cyan-400 to-amber-400 text-slate-950 shadow'
                        : turn1Blocked
                          ? 'bg-slate-900 text-slate-600 line-through'
                          : 'bg-slate-900 text-slate-400'
                    }`}
                  >
                    {ph.short}
                  </span>
                );
              })}
            </div>

            <div className="flex items-center gap-1.5">
              {selectedBoardMonster?.player === 0 &&
                duelState.phase === 'BattlePhase' &&
                p1.monster_zones.every((m) => m === null) && (
                  <button
                    type="button"
                    onClick={() => {
                      void dispatchAction(0, {
                        DeclareAttack: {
                          attacker_zone: selectedBoardMonster.zone,
                          target_zone: null,
                        },
                      });
                      setSelectedBoardMonster(null);
                    }}
                    className="min-h-[34px] rounded-xl bg-rose-500 px-3 text-xs font-black text-white animate-pulse"
                  >
                    Đánh Trực Tiếp!
                  </button>
                )}

              <button
                type="button"
                disabled={!isMyTurn || duelState.chain_stack.length > 0}
                onClick={() => void dispatchAction(0, 'AdvancePhase')}
                className="min-h-[34px] rounded-xl bg-cyan-500 px-3.5 text-xs font-black text-slate-950 hover:brightness-110 disabled:opacity-40 transition"
              >
                Pha Tiếp →
              </button>
            </div>
          </div>

          {/* PLAYER MONSTER ROW */}
          <div className="flex items-center gap-2">
            <div className="hidden sm:flex h-20 w-14 shrink-0 flex-col items-center justify-center rounded-xl border border-cyan-500/35 bg-slate-950/90 text-[10px] font-mono text-cyan-300">
              <span className="truncate px-1">
                {p0.field_zone ? p0.field_zone.condition_tag : 'Sân'}
              </span>
            </div>

            <div className={`grid ${zoneCols} gap-1.5 sm:gap-2 flex-1`}>
              {p0.monster_zones.map((m, idx) => {
                const glow = getMonsterZoneGlow(idx);
                const selected =
                  selectedBoardMonster?.player === 0 &&
                  selectedBoardMonster.zone === idx;

                return (
                  <div
                    key={`p-m-${idx}`}
                    onClick={() => {
                      if (!m) return;
                      soundManagerV4.playSfx('ui_click');
                      setInspectedCardId(m.card_id);
                      setSelectedBoardMonster(
                        selected ? null : { player: 0, zone: idx },
                      );
                    }}
                    className={`relative h-20 sm:h-24 rounded-xl border flex flex-col items-center justify-center p-1 cursor-pointer transition ${
                      selected
                        ? 'border-amber-400 bg-amber-500/15 ring-2 ring-amber-400'
                        : glow === 'attack'
                          ? 'border-rose-400 bg-rose-950/40 ring-2 ring-rose-500/80'
                          : glow === 'activate'
                            ? 'border-amber-400 bg-amber-950/35 ring-2 ring-amber-400/75'
                            : m
                              ? 'border-cyan-400/50 bg-slate-900/95'
                              : 'border-slate-800 bg-slate-950/55'
                    }`}
                  >
                    {m ? (
                      <>
                        <div className="flex items-center gap-0.5 text-[9px] text-amber-300 font-mono">
                          {'★'.repeat(Math.min(6, m.stars))}
                          {m.overlay_units.length > 0 && (
                            <span className="ml-1 rounded bg-violet-500 px-1 text-[8px] font-black text-white">
                              XYZ:{m.overlay_units.length}
                            </span>
                          )}
                        </div>
                        <div className="font-mono text-sm sm:text-base font-black text-white">
                          {m.symbol_or_formula}
                        </div>
                        <div className="font-mono text-[10px] font-bold tabular-nums text-cyan-300">
                          {m.base_atk + m.atk_mod}/{m.base_def + m.def_mod}
                        </div>
                        <span className="text-[9px] font-mono text-slate-400">
                          {m.position === 'FaceUpAttack'
                            ? 'CÔNG'
                            : m.position === 'FaceUpDefense'
                              ? 'THỦ'
                              : 'ÚP THỦ'}
                        </span>
                      </>
                    ) : (
                      <span className="font-mono text-[10px] text-slate-600">
                        M{idx + 1}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => setPileDrawer({ player: 0, kind: 'gy' })}
              className="hidden sm:flex h-20 w-14 shrink-0 flex-col items-center justify-center rounded-xl border border-slate-700 bg-slate-950/90 text-[10px] font-mono text-slate-200 hover:border-cyan-400"
            >
              <Archive className="h-3.5 w-3.5 text-cyan-400" />
              <span>GY {p0.graveyard.length}</span>
            </button>
          </div>

          {/* PLAYER SPELL/TRAP ROW */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                soundManagerV4.playSfx('ui_click');
                setExtraModalOpen(true);
              }}
              className="flex h-12 sm:h-14 w-14 shrink-0 flex-col items-center justify-center rounded-xl border border-fuchsia-400/50 bg-fuchsia-950/45 text-[10px] font-mono font-black text-fuchsia-200 hover:brightness-110"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>EX {p0.extra_deck.length}</span>
            </button>

            <div className={`grid ${zoneCols} gap-1.5 sm:gap-2 flex-1`}>
              {p0.spell_trap_zones.map((st, idx) => (
                <button
                  key={`p-st-${idx}`}
                  type="button"
                  onClick={() => {
                    if (!st) return;
                    setInspectedCardId(st.card_id);
                    if (isMyTurn || duelState.chain_priority_player === 0) {
                      void dispatchAction(0, {
                        ActivateSetSpellTrap: {
                          zone: idx,
                          target_player: 1,
                          target_zone: p1.monster_zones.findIndex((m) => m !== null),
                        },
                      });
                    }
                  }}
                  className={`h-12 sm:h-14 rounded-xl border flex items-center justify-center text-[10px] font-mono transition ${
                    st
                      ? 'border-amber-400/50 bg-amber-950/35 text-amber-200 font-bold hover:border-amber-300'
                      : 'border-slate-800 bg-slate-950/55 text-slate-600'
                  }`}
                >
                  {st ? deriveCardMeta(st.card_id, catalogMap).symbol : `S${idx + 1}`}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setPileDrawer({ player: 0, kind: 'banished' })}
              className="flex h-12 sm:h-14 w-14 shrink-0 flex-col items-center justify-center rounded-xl border border-slate-700 bg-slate-950/90 text-[10px] font-mono text-slate-300 hover:border-fuchsia-400"
            >
              <span>Bộ {p0.main_deck.length}</span>
              <span className="text-[9px] text-fuchsia-300">TT {p0.banished.length}</span>
            </button>
          </div>
        </div>
      </div>

      {/* BOARD MONSTER QUICK ACTION BAR */}
      {selectedBoardMonster?.player === 0 && p0.monster_zones[selectedBoardMonster.zone] && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-400/40 bg-slate-900/95 px-3.5 py-2.5 text-xs animate-fadeIn">
          <div className="font-bold text-white">
            {p0.monster_zones[selectedBoardMonster.zone]!.name_vi}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {(duelState.phase === 'MainPhase1' || duelState.phase === 'MainPhase2') && (
              <button
                type="button"
                onClick={() => {
                  void dispatchAction(0, {
                    ChangePosition: { zone: selectedBoardMonster.zone },
                  });
                  setSelectedBoardMonster(null);
                }}
                className="min-h-[36px] rounded-xl border border-cyan-400/45 bg-cyan-500/15 px-3 font-extrabold text-cyan-200"
              >
                Đổi Tư Thế
              </button>
            )}
            {p0.monster_zones[selectedBoardMonster.zone]!.overlay_units.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  void dispatchAction(0, {
                    ActivateXyzEffect: {
                      zone: selectedBoardMonster.zone,
                      target_zone: p1.monster_zones.findIndex((m) => m !== null),
                    },
                  });
                  setSelectedBoardMonster(null);
                }}
                className="min-h-[36px] rounded-xl bg-violet-500 px-3 font-extrabold text-white"
              >
                Tách Xyz (Detach)
              </button>
            )}
            {duelState.phase === 'BattlePhase' && (
              <span className="text-rose-300 font-bold">
                Chạm Quái Địch hoặc Đánh Trực Tiếp
              </span>
            )}
          </div>
        </div>
      )}

      {/* PLAYER HAND + LP FOOTER + INSPECTOR */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
        {/* Hand Strip */}
        <div className="lg:col-span-8 rounded-2xl border border-slate-800 bg-slate-900/95 p-3 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-3">
              <AnimatedLpCounter value={p0.lp} maxLp={maxLp} tone="player" />
              <div className="flex items-center gap-1.5 text-[10px] font-mono">
                <span className="rounded bg-sky-500/20 px-1.5 py-0.5 text-sky-300">Xanh: Triệu Hồi</span>
                <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-amber-300">Vàng: Kích Hoạt</span>
                <span className="rounded bg-rose-500/20 px-1.5 py-0.5 text-rose-300">Đỏ: Tấn Công</span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setExtraModalOpen(true)}
              className="min-h-[36px] rounded-xl border border-fuchsia-400/45 bg-fuchsia-500/15 px-3 text-xs font-extrabold text-fuchsia-200"
            >
              Extra Deck ({p0.extra_deck.length})
            </button>
          </div>

          {/* Hand Cards */}
          <div className="flex items-stretch gap-2 overflow-x-auto pb-1">
            {p0.hand.map((cid, idx) => {
              const meta = deriveCardMeta(cid, catalogMap);
              const glow = getHandCardGlow(cid);
              const selected = selectedHandIdx === idx;
              return (
                <VfxCard3D
                  key={`${cid}-${idx}`}
                  rarity={meta.rarity}
                  actionGlow={glow}
                  selected={selected}
                  onClick={() => {
                    soundManagerV4.playSfx('ui_click');
                    setSelectedHandIdx(selected ? null : idx);
                    setInspectedCardId(cid);
                  }}
                  className="w-24 sm:w-28 shrink-0 p-2 text-left"
                >
                  <div className="flex items-center justify-between text-[9px] font-mono">
                    <span className="text-amber-300">
                      {meta.stars > 0 ? `★${meta.stars}` : meta.isTrap ? 'BẪY' : 'PHÉP'}
                    </span>
                    <span className="text-cyan-300 truncate max-w-[46px]">
                      {meta.tag}
                    </span>
                  </div>
                  <div className="my-2 text-center font-mono text-lg font-black text-white">
                    {meta.symbol}
                  </div>
                  <div className="truncate text-[10px] font-extrabold text-slate-200">
                    {meta.name_vi}
                  </div>
                  {meta.isMonster && (
                    <div className="mt-1 font-mono text-[9px] font-bold tabular-nums text-amber-300">
                      {meta.atk}/{meta.def}
                    </div>
                  )}
                </VfxCard3D>
              );
            })}
          </div>

          {/* Selected Hand Card Action Strip */}
          {selectedHandCardId && selectedHandMeta && isMyTurn && (
            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-800">
              {selectedHandMeta.isMonster ? (
                <>
                  <button
                    type="button"
                    disabled={p0.normal_summon_used}
                    onClick={() => handleSummonFromHand(selectedHandCardId, false)}
                    className="min-h-[40px] rounded-xl bg-sky-400 px-3.5 text-xs font-black text-slate-950 disabled:opacity-40"
                  >
                    Triệu Hồi Công
                  </button>
                  <button
                    type="button"
                    disabled={p0.normal_summon_used}
                    onClick={() => handleSummonFromHand(selectedHandCardId, true)}
                    className="min-h-[40px] rounded-xl border border-sky-400/50 bg-sky-500/15 px-3.5 text-xs font-extrabold text-sky-200 disabled:opacity-40"
                  >
                    Úp Phòng Thủ
                  </button>
                </>
              ) : (
                <>
                  {!selectedHandMeta.isTrap && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedHandIdx(null);
                        void dispatchAction(0, {
                          ActivateSpellFromHand: {
                            card_id: selectedHandCardId,
                            target_player: 1,
                            target_zone: p1.monster_zones.findIndex((m) => m !== null),
                          },
                        });
                      }}
                      className="min-h-[40px] rounded-xl bg-amber-400 px-3.5 text-xs font-black text-slate-950"
                    >
                      Kích Hoạt
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      const free = p0.spell_trap_zones.findIndex((z) => z === null);
                      if (free < 0) return;
                      setSelectedHandIdx(null);
                      void dispatchAction(0, {
                        SetSpellTrap: { card_id: selectedHandCardId, zone: free },
                      });
                    }}
                    className="min-h-[40px] rounded-xl border border-violet-400/50 bg-violet-500/15 px-3.5 text-xs font-extrabold text-violet-200"
                  >
                    Úp Xuống Sân
                  </button>
                </>
              )}
            </div>
          )}
        </div>

        {/* Crisp 2-Part Card Inspector + Compact Battle Log */}
        <div className="lg:col-span-4 rounded-2xl border border-slate-800 bg-slate-900/95 p-3 space-y-2.5">
          {inspectedMeta ? (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2 border-b border-slate-800 pb-2">
                <div className="min-w-0">
                  <div className="truncate text-sm font-extrabold text-white">
                    {inspectedMeta.name_vi}
                  </div>
                  <div className="font-mono text-[11px] text-cyan-300">
                    {inspectedMeta.symbol} · {inspectedMeta.stars > 0 ? `★${inspectedMeta.stars}` : inspectedMeta.subtype}
                  </div>
                </div>
                {inspectedMeta.isMonster && (
                  <div className="shrink-0 font-mono text-xs font-black tabular-nums text-amber-300">
                    {inspectedMeta.atk}/{inspectedMeta.def}
                  </div>
                )}
              </div>
              <div className="rounded-xl bg-slate-950/80 border border-slate-800 px-3 py-2 text-xs font-semibold text-slate-200">
                <Zap className="inline h-3.5 w-3.5 mr-1 text-amber-400" />
                {inspectedMeta.effectShort}
              </div>
            </div>
          ) : (
            <div className="text-xs text-slate-400 py-2">
              Chạm bất kỳ lá bài nào để xem thông số.
            </div>
          )}

          <div className="border-t border-slate-800 pt-2 space-y-1 max-h-24 overflow-y-auto font-mono text-[10px] text-slate-400">
            {statusLog.map((line, i) => (
              <div key={i} className="truncate">
                • {line}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* LIFO CHAIN STACK OVERLAY (CL3 -> CL2 -> CL1) */}
      {(duelState.chain_stack.length > 0 || chainOverlaySteps.length > 0) && (
        <div className="fixed top-20 right-3 z-40 w-64 rounded-2xl border border-amber-400/60 bg-slate-950/95 p-3 shadow-2xl space-y-2 animate-fadeIn">
          <div className="flex items-center justify-between text-xs font-black text-amber-300">
            <span>CHUỖI LIFO (NGƯỢC)</span>
            <Sparkles className="h-4 w-4" />
          </div>
          {duelState.chain_stack.length > 0
            ? [...duelState.chain_stack].reverse().map((cl) => (
                <div
                  key={cl.link_number}
                  className="flex items-center justify-between rounded-lg border border-cyan-400/35 bg-cyan-500/10 px-2.5 py-1.5 font-mono text-xs"
                >
                  <span className="font-black text-amber-300">CL{cl.link_number}</span>
                  <span className="truncate text-white mx-1.5">
                    {deriveCardMeta(cl.card_id, catalogMap).symbol}
                  </span>
                  <span className="text-[10px] text-cyan-300">{cl.spell_speed}</span>
                </div>
              ))
            : chainOverlaySteps.map((s) => (
                <div
                  key={s.link_number}
                  className="rounded-lg border border-emerald-400/40 bg-emerald-500/15 px-2.5 py-1.5 text-[11px] font-bold text-emerald-100"
                >
                  CL{s.link_number}: {s.summary_vi}
                </div>
              ))}
        </div>
      )}

      {/* SMART CHAIN 10s RESPONSE PROMPT (ONLY WHEN PLAYER HAS LEGAL SS2/SS3) */}
      {showChainPrompt && (
        <div className="fixed inset-x-3 bottom-4 z-50 mx-auto max-w-lg rounded-2xl border-2 border-amber-400 bg-slate-950/95 p-4 shadow-2xl space-y-3 animate-fadeIn">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-black text-amber-300">
              <Zap className="h-4 w-4" />
              <span>Nối Chuỗi Phản Đòn?</span>
            </div>
            <span className="inline-flex items-center gap-1 rounded-lg bg-rose-500/20 px-2.5 py-0.5 font-mono text-xs font-black text-rose-300">
              <Timer className="h-3.5 w-3.5" /> {chainCountdown}s
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            {legalChainHints.map((h, i) => (
              <button
                key={i}
                type="button"
                onClick={() => void dispatchAction(0, h.action)}
                className="min-h-[42px] rounded-xl bg-amber-400 px-4 text-xs font-black text-slate-950"
              >
                {h.label_vi}
              </button>
            ))}
            <button
              type="button"
              onClick={() => void dispatchAction(0, 'PassChain')}
              className="min-h-[42px] rounded-xl border border-slate-700 bg-slate-900 px-4 text-xs font-bold text-slate-200"
            >
              Bỏ Qua (Giải Chuỗi)
            </button>
          </div>
        </div>
      )}

      {/* TRIBUTE PICKER MODAL (STARS 5-6: 1, STARS 7-12: 2) */}
      {tributeModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-4">
          <div className="w-full max-w-md rounded-2xl border border-amber-400/50 bg-slate-900 p-4 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-white">
                Chọn {tributeModal.required} Quái Hiến Tế
              </h3>
              <button
                type="button"
                onClick={() => setTributeModal(null)}
                className="text-slate-400 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {p0.monster_zones.map((m, idx) => {
                if (!m) return null;
                const picked = tributeModal.chosenZones.includes(idx);
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => {
                      setTributeModal((prev) => {
                        if (!prev) return null;
                        const exists = prev.chosenZones.includes(idx);
                        const next = exists
                          ? prev.chosenZones.filter((z) => z !== idx)
                          : [...prev.chosenZones, idx].slice(0, prev.required);
                        return { ...prev, chosenZones: next };
                      });
                    }}
                    className={`rounded-xl border p-3 text-center font-mono ${
                      picked
                        ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                        : 'border-slate-700 bg-slate-950 text-white'
                    }`}
                  >
                    <div className="text-base font-black">{m.symbol_or_formula}</div>
                    <div className="text-[10px] text-slate-400">Zone {idx + 1}</div>
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              disabled={tributeModal.chosenZones.length !== tributeModal.required}
              onClick={handleConfirmTribute}
              className="w-full min-h-[44px] rounded-xl bg-amber-400 text-xs font-black text-slate-950 disabled:opacity-40"
            >
              Xác Nhận Hiến Tế
            </button>
          </div>
        </div>
      )}

      {/* EXTRA DECK SUMMONING CIRCLE MODAL (FUSION / SYNCHRO / XYZ) */}
      {extraModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setExtraModalOpen(false);
          }}
        >
          <div className="w-full max-w-2xl rounded-3xl border border-fuchsia-400/50 bg-slate-900 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sparkles className="h-5 w-5 text-fuchsia-400" />
                <h3 className="text-base font-extrabold text-white">
                  Extra Deck · Dung Hợp / Đồng Bộ / Xyz
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setExtraModalOpen(false)}
                className="text-slate-400 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-[60vh] overflow-y-auto">
              {p0.extra_deck.map((cid, i) => {
                const meta = deriveCardMeta(cid, catalogMap);
                const ready = legalHints.some((h) =>
                  JSON.stringify(h.action).includes(`"${cid}"`),
                );
                return (
                  <button
                    key={`${cid}-${i}`}
                    type="button"
                    onClick={() => handleExtraSummon(cid)}
                    className={`rounded-2xl border p-3.5 text-left transition ${
                      ready
                        ? 'border-fuchsia-400 bg-fuchsia-500/20 shadow-[0_0_20px_rgba(232,121,249,0.25)]'
                        : 'border-slate-800 bg-slate-950/80 opacity-75'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-extrabold text-sm text-white">
                        {meta.name_vi}
                      </span>
                      <span className="font-mono text-xs font-black text-amber-300">
                        ★{meta.stars}
                      </span>
                    </div>
                    <div className="mt-1 flex items-center justify-between font-mono text-xs">
                      <span className="text-fuchsia-300">{meta.symbol}</span>
                      <span className="text-cyan-300">
                        {meta.atk}/{meta.def}
                      </span>
                    </div>
                    <div className="mt-1.5 text-[11px] text-slate-300">
                      {meta.effectShort}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* GRAVEYARD / BANISHED DRAWER */}
      {pileDrawer && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPileDrawer(null);
          }}
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-700 bg-slate-900 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-white">
                {pileDrawer.kind === 'gy' ? 'Phòng Phân Hủy (GY)' : 'Triệt Tiêu (Banished)'}
              </h3>
              <button
                type="button"
                onClick={() => setPileDrawer(null)}
                className="text-slate-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-1.5 max-h-64 overflow-y-auto">
              {(pileDrawer.kind === 'gy'
                ? duelState.players[pileDrawer.player].graveyard
                : duelState.players[pileDrawer.player].banished
              ).map((cid, idx) => {
                const meta = deriveCardMeta(cid, catalogMap);
                return (
                  <div
                    key={`${cid}-${idx}`}
                    className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-xs"
                  >
                    <span className="font-bold text-white">{meta.name_vi}</span>
                    <span className="font-mono text-cyan-300">{meta.symbol}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* VICTORY / DEFEAT OVERLAY */}
      {duelState.winner !== null && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/90 p-4">
          <div className="w-full max-w-sm rounded-3xl border border-amber-400/50 bg-slate-900 p-6 text-center space-y-4">
            <Trophy
              className={`mx-auto h-12 w-12 ${
                duelState.winner === 0 ? 'text-amber-400' : 'text-rose-400'
              }`}
            />
            <h2 className="text-2xl font-black text-white">
              {duelState.winner === 0 ? 'CHIẾN THẮNG!' : 'THẤT BẠI'}
            </h2>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => void startDuel()}
                className="flex-1 min-h-[44px] rounded-xl bg-cyan-500 text-xs font-black text-slate-950"
              >
                <RotateCcw className="inline h-4 w-4 mr-1" />
                Đấu Lại
              </button>
              <button
                type="button"
                onClick={() => setDuelState(null)}
                className="flex-1 min-h-[44px] rounded-xl border border-slate-700 bg-slate-950 text-xs font-bold text-white"
              >
                Sảnh Đấu
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};

export default YuGiOhDuelV4Tab;
