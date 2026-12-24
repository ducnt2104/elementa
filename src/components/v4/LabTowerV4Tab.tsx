import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Award,
  CheckCircle2,
  Coins,
  Crown,
  Flame,
  FlaskConical,
  Gift,
  Heart,
  Layers,
  Lock,
  Play,
  RotateCcw,
  Shield,
  Skull,
  Sparkles,
  Swords,
  Zap,
} from 'lucide-react';
import { rustApiClient, RustApiError } from '../../services/rustApiClient';
import {
  CoreTcgCard,
  CoreTowerFloorBoss,
  TcgAction,
  TcgBoardUnit,
  TcgMatchState,
  TcgReactionTriggerEvent,
  TowerDraftOption,
  wasmBridge,
} from '../../services/wasmBridge';
import { soundManagerV4 } from '../../vfx/soundManagerV4';

export interface LabTowerV4TabProps {
  onNavigate?: (tab: string) => void;
}

interface TowerRunView {
  currentFloor: number;
  clearedFloors: number;
  relics: string[];
  bonusHp: number;
  bonusElectrons: number;
  pendingDraft: [TowerDraftOption, TowerDraftOption, TowerDraftOption] | null;
  completed: boolean;
  deckSize: number;
}

const DEFAULT_TOWER_FLOORS: CoreTowerFloorBoss[] = Array.from({ length: 15 }, (_, idx) => {
  const floor = idx + 1;
  const bossMap: Record<number, string> = {
    5: 'Boss: H₂O Tinh Linh Thủy Phân',
    10: 'Boss: Đại Lò Nhiệt Nhôm Thermite',
    15: 'Trùm Cuối: Lõi Phân Hạch U-235',
  };
  return {
    floor,
    boss_name_vi: bossMap[floor] ?? `Hợp Chất Canh Gác Tầng ${floor}`,
    boss_title_en: `Lab Tower Floor ${floor}`,
    boss_hp: 540 + floor * 60,
    signature_card_id: floor === 15 ? 'fusion_u235_chain' : floor === 10 ? 'fusion_thermite_colossus' : 'fusion_h2o_spirit',
    field_card_id: null,
    deck_preset_id: 'deck_alkali_water_burst',
    atom_reward: 50 + floor * 20,
  };
});

const FALLBACK_DRAFT_CHOICES: [TowerDraftOption, TowerDraftOption, TowerDraftOption] = [
  {
    id: 'relic_pt_catalyst',
    title_vi: 'Di Vật: Lưới Xúc Tác Pt (+25% Phản Ứng)',
    is_relic: true,
    card_id: null,
    bonus_hp: 0,
    bonus_starting_electrons: 0,
    bonus_reaction_pct: 25,
  },
  {
    id: 'relic_electron_cell',
    title_vi: 'Di Vật: Pin Li-Ion (+1 e⁻ Khởi Đầu)',
    is_relic: true,
    card_id: null,
    bonus_hp: 0,
    bonus_starting_electrons: 1,
    bonus_reaction_pct: 0,
  },
  {
    id: 'relic_titanium_hull',
    title_vi: 'Di Vật: Vỏ Giáp Titan (+200 HP Tối Đa)',
    is_relic: true,
    card_id: null,
    bonus_hp: 200,
    bonus_starting_electrons: 0,
    bonus_reaction_pct: 0,
  },
];

function parseTowerRun(raw: Record<string, unknown> | undefined, fallbackFloor = 1): TowerRunView {
  const obj = raw ?? {};
  const draftRaw = obj.pending_draft;
  const pendingDraft =
    Array.isArray(draftRaw) && draftRaw.length === 3
      ? (draftRaw as [TowerDraftOption, TowerDraftOption, TowerDraftOption])
      : null;

  return {
    currentFloor: Math.max(1, Math.min(15, Number(obj.current_floor) || fallbackFloor)),
    clearedFloors: Math.max(0, Math.min(15, Number(obj.cleared_floors) || 0)),
    relics: Array.isArray(obj.relics) ? obj.relics.map(String) : [],
    bonusHp: Number(obj.bonus_hp) || 0,
    bonusElectrons: Number(obj.bonus_starting_electrons) || 0,
    pendingDraft,
    completed: Boolean(obj.completed),
    deckSize: Array.isArray(obj.player_deck) ? obj.player_deck.length : 30,
  };
}

function parseBossInfo(
  raw: Record<string, unknown> | undefined,
  floor: number,
  floorsList: CoreTowerFloorBoss[],
): CoreTowerFloorBoss {
  const fallback = floorsList[Math.max(0, Math.min(14, floor - 1))] ?? DEFAULT_TOWER_FLOORS[0];
  if (!raw || typeof raw !== 'object') return fallback;
  return {
    floor: Number(raw.floor) || fallback.floor,
    boss_name_vi: String(raw.boss_name_vi ?? fallback.boss_name_vi),
    boss_title_en: String(raw.boss_title_en ?? fallback.boss_title_en),
    boss_hp: Number(raw.boss_hp) || fallback.boss_hp,
    signature_card_id: String(raw.signature_card_id ?? fallback.signature_card_id),
    field_card_id: raw.field_card_id ? String(raw.field_card_id) : null,
    deck_preset_id: String(raw.deck_preset_id ?? fallback.deck_preset_id),
    atom_reward: Number(raw.atom_reward) || fallback.atom_reward,
  };
}

export const LabTowerV4Tab: React.FC<LabTowerV4TabProps> = ({ onNavigate }) => {
  const [floorsCatalog, setFloorsCatalog] = useState<CoreTowerFloorBoss[]>(DEFAULT_TOWER_FLOORS);
  const [cardMap, setCardMap] = useState<Record<string, CoreTcgCard>>({});
  const [modeSource, setModeSource] = useState<'server' | 'offline'>('offline');
  const [run, setRun] = useState<TowerRunView>({
    currentFloor: 1,
    clearedFloors: 0,
    relics: [],
    bonusHp: 0,
    bonusElectrons: 0,
    pendingDraft: null,
    completed: false,
    deckSize: 30,
  });
  const [boss, setBoss] = useState<CoreTowerFloorBoss>(DEFAULT_TOWER_FLOORS[0]);
  const [matchState, setMatchState] = useState<TcgMatchState | null>(null);
  const [selectedHandIdx, setSelectedHandIdx] = useState<number | null>(null);
  const [selectedAttackerSlot, setSelectedAttackerSlot] = useState<number | null>(null);
  const [recentReaction, setRecentReaction] = useState<TcgReactionTriggerEvent | null>(null);
  const [lastRewardElc, setLastRewardElc] = useState<number>(0);
  const [statusBanner, setStatusBanner] = useState<string>('Bấm Bắt Đầu Leo Tháp để chinh phục 15 Tầng Thí Nghiệm.');
  const [busy, setBusy] = useState<boolean>(false);

  // Hydrate floors & card dictionary from Rust WASM core catalog
  useEffect(() => {
    let alive = true;
    wasmBridge
      .getCoreCatalog()
      .then((bundle) => {
        if (!alive) return;
        if (bundle.towerFloors && bundle.towerFloors.length === 15) {
          setFloorsCatalog(bundle.towerFloors);
          setBoss(bundle.towerFloors[0]);
        }
        if (bundle.cards && bundle.cards.length > 0) {
          const dict: Record<string, CoreTcgCard> = {};
          for (const c of bundle.cards) {
            dict[c.id] = c;
          }
          setCardMap(dict);
        }
      })
      .catch(() => {
        // Fallback already initialized
      });
    return () => {
      alive = false;
    };
  }, []);

  const loadOfflineFloor = useCallback(
    async (floorNum: number, prevRun?: Partial<TowerRunView>) => {
      const seed = Math.floor(Date.now() % 1_000_000) + floorNum * 17;
      const payload = await wasmBridge.tcgTowerFloor(floorNum, seed);
      setModeSource('offline');
      setBoss(payload.boss);
      setMatchState(payload.match_state);
      setRun((cur) => ({
        ...cur,
        ...prevRun,
        currentFloor: payload.floor,
        pendingDraft: null,
        completed: false,
      }));
      setSelectedHandIdx(null);
      setSelectedAttackerSlot(null);
      setRecentReaction(null);
      setStatusBanner(`Tầng ${payload.floor}/15 • ${payload.boss.boss_name_vi}`);
    },
    [],
  );

  const handleStartTower = async () => {
    if (busy) return;
    soundManagerV4.playSfx('ui_click');
    setBusy(true);
    setLastRewardElc(0);

    try {
      const res = await rustApiClient.towerStart();
      const parsedRun = parseTowerRun(res.run, 1);
      setModeSource('server');
      setRun(parsedRun);
      setBoss(parseBossInfo(res.boss, parsedRun.currentFloor, floorsCatalog));
      setMatchState(res.match_state);
      setSelectedHandIdx(null);
      setSelectedAttackerSlot(null);
      setRecentReaction(null);
      setStatusBanner(`Đang leo Tầng ${parsedRun.currentFloor}/15 • Chế độ Trực Tuyến`);
      soundManagerV4.playSfx('card_draw');
    } catch (err) {
      // Clean offline fallback to deterministic Rust WASM tower engine
      const isAuthOrOffline =
        err instanceof RustApiError &&
        (err.isOffline || err.isUnauthorized || err.status === 401 || err.status === 0);
      await loadOfflineFloor(1, {
        clearedFloors: 0,
        relics: [],
        bonusHp: 0,
        bonusElectrons: 0,
      });
      setStatusBanner(
        isAuthOrOffline
          ? 'Tầng 1/15 • Chế độ Thử Thách Ngoại Tuyến'
          : 'Tầng 1/15 • Đã khởi tạo trận chiến',
      );
      soundManagerV4.playSfx('card_draw');
    } finally {
      setBusy(false);
    }
  };

  const dispatchAction = async (action: TcgAction) => {
    if (!matchState || busy || matchState.winner !== null) return;
    setBusy(true);

    try {
      if (modeSource === 'server') {
        const res = await rustApiClient.towerAction(action);
        const parsedRun = parseTowerRun(res.run, run.currentFloor);
        setRun(parsedRun);
        setMatchState(res.match_state);
        if (res.floor_reward_elc > 0) {
          setLastRewardElc(res.floor_reward_elc);
          soundManagerV4.playSfx('coin_drop');
        }
        const rxList = res.match_state.recent_reactions;
        if (rxList && rxList.length > 0) {
          setRecentReaction(rxList[rxList.length - 1]);
          soundManagerV4.playSfx('reaction_explosion');
        }
        if (res.match_state.winner === 0) {
          soundManagerV4.playSfx('rank_up');
          setStatusBanner(`Chiến thắng Tầng ${run.currentFloor}! Chọn 1 trong 3 Di Vật / Thẻ Bài.`);
        } else if (res.match_state.winner === 1) {
          setStatusBanner(`Thất bại tại Tầng ${run.currentFloor}. Nhấn Leo Lại để phục thù!`);
        }
      } else {
        // Offline WASM deterministic match step
        let res = await wasmBridge.tcgApplyAction(matchState, action);
        let nextState = res.state;
        const triggered = res.outcome.reactions_triggered;
        if (triggered.length > 0) {
          setRecentReaction(triggered[triggered.length - 1]);
          soundManagerV4.playSfx('reaction_explosion');
        }

        // If turn passed to AI Boss (player 1), execute AI moves automatically
        let safetySteps = 0;
        while (nextState.winner === null && nextState.active_player === 1 && safetySteps < 8) {
          safetySteps += 1;
          const aiMove = await wasmBridge.tcgAiChooseMove(
            nextState,
            run.currentFloor >= 10 ? 'Professor' : run.currentFloor >= 5 ? 'Chemist' : 'Novice',
          );
          const aiRes = await wasmBridge.tcgApplyAction(nextState, aiMove.action);
          nextState = aiRes.state;
          if (aiRes.outcome.reactions_triggered.length > 0) {
            setRecentReaction(aiRes.outcome.reactions_triggered[0]);
          }
          if (aiMove.action === 'EndTurn') break;
        }

        setMatchState(nextState);
        if (nextState.winner === 0) {
          soundManagerV4.playSfx('rank_up');
          const reward = 80 + run.currentFloor * 25;
          setLastRewardElc(reward);
          const isFinal = run.currentFloor >= 15;
          const nextFloorPayload = isFinal
            ? null
            : await wasmBridge.tcgTowerFloor(run.currentFloor + 1, run.currentFloor * 91 + 7);
          setRun((cur) => ({
            ...cur,
            clearedFloors: Math.max(cur.clearedFloors, cur.currentFloor),
            completed: isFinal,
            pendingDraft: isFinal
              ? null
              : nextFloorPayload?.draft_preview ?? FALLBACK_DRAFT_CHOICES,
          }));
          setStatusBanner(
            isFinal
              ? 'CHINH PHỤC ĐỈNH THÁP 15/15!'
              : `Hạ gục Boss Tầng ${run.currentFloor}! (+${reward} ELC)`,
          );
        } else if (nextState.winner === 1) {
          setStatusBanner(`Thất bại tại Tầng ${run.currentFloor}. Thử lại chiến thuật mới!`);
        }
      }
      setSelectedHandIdx(null);
      setSelectedAttackerSlot(null);
    } catch (err) {
      setStatusBanner(err instanceof Error ? err.message : 'Thao tác chưa hợp lệ ở lượt này.');
    } finally {
      setBusy(false);
    }
  };

  const handlePickDraft = async (choiceIndex: number) => {
    if (busy || !run.pendingDraft) return;
    soundManagerV4.playSfx('pack_reveal_legendary');
    setBusy(true);
    const picked = run.pendingDraft[choiceIndex];

    try {
      if (modeSource === 'server') {
        const res = await rustApiClient.towerPickReward(choiceIndex);
        const parsedRun = parseTowerRun(res.run, run.currentFloor + 1);
        setRun(parsedRun);
        setBoss(parseBossInfo(res.boss, parsedRun.currentFloor, floorsCatalog));
        setMatchState(res.match_state);
        setRecentReaction(null);
        setStatusBanner(`Tiến lên Tầng ${parsedRun.currentFloor}/15!`);
      } else {
        const nextFloor = Math.min(15, run.currentFloor + 1);
        await loadOfflineFloor(nextFloor, {
          relics: [...run.relics, picked.title_vi],
          bonusHp: run.bonusHp + picked.bonus_hp,
          bonusElectrons: run.bonusElectrons + picked.bonus_starting_electrons,
        });
      }
    } catch {
      const nextFloor = Math.min(15, run.currentFloor + 1);
      await loadOfflineFloor(nextFloor, {
        relics: [...run.relics, picked.title_vi],
      });
    } finally {
      setBusy(false);
    }
  };

  const playerState = matchState?.players[0] ?? null;
  const enemyState = matchState?.players[1] ?? null;

  const selectedHandCardId =
    playerState && selectedHandIdx !== null ? playerState.hand[selectedHandIdx] ?? null : null;
  const selectedHandCard = selectedHandCardId ? cardMap[selectedHandCardId] ?? null : null;

  const handlePlaySelectedCard = (slotIdx?: number) => {
    if (!selectedHandCardId || !playerState) return;
    const card = cardMap[selectedHandCardId];
    const kind = card?.kind ?? 'ElementUnit';

    if (kind === 'SpellCompound') {
      soundManagerV4.playSfx('moba_skill');
      const targetEnemySlot =
        enemyState?.board.findIndex((u) => u !== null) ?? -1;
      void dispatchAction({
        PlaySpell: {
          card_id: selectedHandCardId,
          target_slot: targetEnemySlot >= 0 ? targetEnemySlot : null,
          target_friendly: false,
        },
      });
      return;
    }

    if (kind === 'FieldEnvironment' || kind === 'TrapCounter') {
      soundManagerV4.playSfx('card_place');
      void dispatchAction({ PlayFieldOrTrap: { card_id: selectedHandCardId } });
      return;
    }

    const openSlot =
      slotIdx !== undefined && playerState.board[slotIdx] === null
        ? slotIdx
        : playerState.board.findIndex((u) => u === null);
    if (openSlot < 0) {
      setStatusBanner('Sân đã đầy 5/5 ô Quái Thú!');
      return;
    }
    soundManagerV4.playSfx('card_place');
    void dispatchAction({ PlayUnit: { card_id: selectedHandCardId, slot: openSlot } });
  };

  const handleUnitAttackEnemy = (defenderSlot: number) => {
    if (selectedAttackerSlot === null) return;
    soundManagerV4.playSfx('moba_skill');
    void dispatchAction({
      AttackUnit: { attacker_slot: selectedAttackerSlot, defender_slot: defenderSlot },
    });
  };

  const handleDirectAttackBoss = () => {
    if (selectedAttackerSlot === null) return;
    soundManagerV4.playSfx('reaction_explosion');
    void dispatchAction({ AttackPlayer: { attacker_slot: selectedAttackerSlot } });
  };

  const orderedFloorsDesc = useMemo(() => [...floorsCatalog].reverse(), [floorsCatalog]);

  const canUnitAttack = (unit: TcgBoardUnit | null): boolean =>
    Boolean(unit && !unit.summoning_sick && !unit.has_attacked && unit.stunned_turns === 0);

  return (
    <div className="w-full max-w-6xl mx-auto px-3 sm:px-6 pb-14 pt-3 sm:pt-5 space-y-4 overflow-x-hidden">
      {/* Top Banner */}
      <section className="rounded-2xl border border-coral-reaction/40 bg-gradient-to-r from-navy-dark via-navy to-obsidian p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-11 h-11 rounded-xl bg-coral-reaction/15 border border-coral-reaction/50 flex items-center justify-center shrink-0">
            <Flame className="w-5 h-5 text-coral-reaction" />
          </div>
          <div className="min-w-0">
            <h1 className="text-base sm:text-xl font-black text-ivory leading-snug truncate">
              Tháp Thí Nghiệm 15 Tầng
            </h1>
            <div className="flex flex-wrap items-center gap-2 text-xs text-ivory-muted">
              <span className="font-mono text-amber-300 font-bold">Boss Tầng 5 • 10 • 15</span>
              <span>•</span>
              <span className="font-mono text-lime-mineral font-bold">ELC + ATM + Di Vật</span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={handleStartTower}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-gradient-to-r from-coral-reaction to-amber-400 text-obsidian font-black text-xs sm:text-sm flex items-center gap-2 hover:brightness-105 disabled:opacity-50"
          >
            {matchState ? <RotateCcw className="w-4 h-4" /> : <Play className="w-4 h-4 fill-current" />}
            <span>{matchState ? 'Leo Lại Tầng 1' : 'Bắt Đầu Leo Tháp'}</span>
          </button>
          {onNavigate && (
            <button
              type="button"
              onClick={() => {
                soundManagerV4.playSfx('ui_click');
                onNavigate('DECK');
              }}
              className="min-h-[44px] px-3.5 py-2 rounded-xl border border-navy-light bg-navy text-ivory font-bold text-xs flex items-center gap-1.5 hover:border-cyan-ion/50"
            >
              <Layers className="w-4 h-4 text-cyan-ion" />
              <span>Bộ Bài</span>
            </button>
          )}
        </div>
      </section>

      {/* Main Responsive Grid: Left 15-Floor Map + Right Encounter Arena */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left: 15-Floor Vertical Climb Map + Current Relics */}
        <aside className="lg:col-span-4 space-y-3">
          {/* Active Relics & Deck Strip */}
          <div className="rounded-2xl border border-navy-light/80 bg-navy-dark/95 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between text-xs font-extrabold text-ivory">
              <span className="flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-cyan-ion" />
                <span>Di Vật &amp; Bộ Bài</span>
              </span>
              <span className="font-mono text-cyan-ion tabular-nums">
                Tầng {run.currentFloor}/15 • {run.deckSize} lá
              </span>
            </div>

            <div className="flex flex-wrap gap-1.5 text-[11px] font-mono">
              <span className="px-2 py-0.5 rounded bg-lime-mineral/15 border border-lime-mineral/40 text-lime-mineral font-bold">
                +{run.bonusHp} HP
              </span>
              <span className="px-2 py-0.5 rounded bg-amber-400/15 border border-amber-400/40 text-amber-300 font-bold">
                +{run.bonusElectrons} e⁻
              </span>
              <span className="px-2 py-0.5 rounded bg-purple-400/15 border border-purple-400/40 text-purple-200 font-bold">
                {run.relics.length} Di Vật
              </span>
            </div>

            {run.relics.length > 0 && (
              <div className="flex flex-wrap gap-1">
                {run.relics.slice(-4).map((rel, i) => (
                  <span
                    key={`${rel}-${i}`}
                    className="px-2 py-0.5 rounded bg-obsidian border border-navy-light text-[10px] text-ivory truncate max-w-full"
                  >
                    {rel}
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* 15-Floor Climb Ladder */}
          <div className="rounded-2xl border border-navy-light/80 bg-navy-dark/95 p-3.5 space-y-2">
            <div className="flex items-center justify-between text-xs font-extrabold text-ivory">
              <span>Bản Đồ 15 Tầng</span>
              <span className="text-[11px] font-mono text-ivory-muted">Đã vượt: {run.clearedFloors}/15</span>
            </div>

            <div className="space-y-1.5 max-h-[430px] overflow-y-auto pr-1">
              {orderedFloorsDesc.map((fl) => {
                const isBoss = fl.floor === 5 || fl.floor === 10 || fl.floor === 15;
                const isCurrent = fl.floor === run.currentFloor;
                const isCleared = fl.floor <= run.clearedFloors;
                const isLocked = fl.floor > run.currentFloor && !isCleared;

                return (
                  <div
                    key={fl.floor}
                    className={`rounded-xl border px-3 py-2 flex items-center justify-between gap-2 transition-colors ${
                      isCurrent
                        ? 'border-cyan-ion bg-cyan-ion/15 ring-1 ring-cyan-ion'
                        : isCleared
                          ? 'border-lime-mineral/40 bg-lime-mineral/10'
                          : isBoss
                            ? 'border-coral-reaction/50 bg-coral-reaction/10'
                            : 'border-navy-light/60 bg-obsidian/70 opacity-80'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`w-7 h-7 rounded-lg font-mono font-black text-xs flex items-center justify-center shrink-0 ${
                          isCurrent
                            ? 'bg-cyan-ion text-obsidian'
                            : isCleared
                              ? 'bg-lime-mineral text-obsidian'
                              : isBoss
                                ? 'bg-coral-reaction text-obsidian'
                                : 'bg-navy text-ivory-muted'
                        }`}
                      >
                        {isCleared ? '✓' : fl.floor}
                      </span>
                      <div className="min-w-0">
                        <div className="text-xs font-extrabold text-ivory truncate flex items-center gap-1">
                          {isBoss && <Crown className="w-3.5 h-3.5 text-amber-300 shrink-0" />}
                          <span className="truncate">{fl.boss_name_vi}</span>
                        </div>
                        <div className="text-[10px] font-mono text-ivory-muted tabular-nums">
                          HP {fl.boss_hp} • +{80 + fl.floor * 25} ELC{isBoss ? ` • +${fl.atom_reward} ATM` : ''}
                        </div>
                      </div>
                    </div>

                    <div className="shrink-0">
                      {isCleared ? (
                        <CheckCircle2 className="w-4 h-4 text-lime-mineral" />
                      ) : isLocked ? (
                        <Lock className="w-3.5 h-3.5 text-ivory-muted/60" />
                      ) : (
                        <Swords className="w-4 h-4 text-cyan-ion" />
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </aside>

        {/* Right: Playable Floor Encounter Arena */}
        <section className="lg:col-span-8 rounded-2xl border border-navy-light/80 bg-navy-dark/95 p-3.5 sm:p-5 space-y-3.5 flex flex-col justify-between">
          {/* Live Status Pill */}
          <div className="rounded-xl border border-cyan-ion/30 bg-cyan-ion/10 px-3 py-2 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs sm:text-sm font-bold text-ivory">{statusBanner}</span>
            {lastRewardElc > 0 && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-lime-mineral/20 font-mono font-black text-xs text-lime-mineral">
                <Coins className="w-3.5 h-3.5" />+{lastRewardElc} ELC
              </span>
            )}
          </div>

          {!matchState || !playerState || !enemyState ? (
            <div className="rounded-xl border border-dashed border-navy-light bg-obsidian/70 p-8 text-center space-y-3 my-auto">
              <FlaskConical className="w-10 h-10 text-cyan-ion mx-auto" />
              <div className="text-base font-black text-ivory">Sẵn Sàng Chinh Phục 15 Tầng?</div>
              <p className="text-xs text-ivory-muted max-w-md mx-auto">
                Đánh bại Boss Hợp Chất từng tầng, chọn Di Vật tăng sức mạnh phản ứng và gom kho báu ELC + ATM.
              </p>
              <button
                type="button"
                disabled={busy}
                onClick={handleStartTower}
                className="min-h-[46px] px-6 py-2.5 rounded-xl bg-cyan-ion text-obsidian font-black text-sm inline-flex items-center gap-2 hover:brightness-105"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>Vào Tầng 1 Ngay</span>
              </button>
            </div>
          ) : (
            <div className="space-y-3.5">
              {/* Boss HUD */}
              <div className="rounded-xl border border-coral-reaction/40 bg-obsidian/90 p-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Skull className="w-5 h-5 text-coral-reaction shrink-0" />
                  <div className="min-w-0">
                    <div className="text-xs sm:text-sm font-black text-ivory truncate">
                      Tầng {run.currentFloor} — {boss.boss_name_vi}
                    </div>
                    <div className="text-[10px] font-mono text-ivory-muted">
                      Lượt {matchState.turn} • {enemyState.electrons}/{enemyState.max_electrons} e⁻
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <div className="w-28 sm:w-40 h-2.5 rounded-full bg-navy overflow-hidden border border-navy-light">
                    <div
                      className="h-full bg-gradient-to-r from-coral-reaction to-amber-400 transition-all"
                      style={{
                        width: `${Math.max(0, Math.min(100, (enemyState.hp / Math.max(1, enemyState.max_hp)) * 100))}%`,
                      }}
                    />
                  </div>
                  <span className="font-mono font-black text-xs sm:text-sm text-coral-reaction tabular-nums">
                    {enemyState.hp} HP
                  </span>
                </div>
              </div>

              {/* Enemy 5 Board Slots */}
              <div className="grid grid-cols-5 gap-1.5 sm:gap-2">
                {enemyState.board.map((unit, idx) => {
                  const targetable = selectedAttackerSlot !== null && unit !== null;
                  return (
                    <button
                      key={`enemy-${idx}`}
                      type="button"
                      disabled={!targetable || busy}
                      onClick={() => handleUnitAttackEnemy(idx)}
                      className={`rounded-xl border p-1.5 sm:p-2 min-h-[84px] text-center flex flex-col items-center justify-center transition-all min-w-0 ${
                        targetable
                          ? 'border-coral-reaction bg-coral-reaction/20 ring-2 ring-coral-reaction animate-pulse cursor-pointer'
                          : unit
                            ? 'border-coral-reaction/50 bg-navy/90'
                            : 'border-dashed border-navy-light/40 bg-obsidian/50'
                      }`}
                    >
                      {unit ? (
                        <>
                          <span className="font-mono font-black text-sm text-coral-reaction">
                            {unit.symbol_or_formula}
                          </span>
                          <span className="text-[10px] font-bold text-ivory truncate w-full">
                            {unit.name_vi}
                          </span>
                          <span className="text-[10px] font-mono text-amber-300 tabular-nums mt-0.5">
                            {unit.atk}/{unit.hp}
                          </span>
                          {unit.stunned_turns > 0 && (
                            <span className="mt-0.5 px-1 rounded bg-sky-400 text-obsidian text-[8px] font-black">
                              CHOÁNG
                            </span>
                          )}
                        </>
                      ) : (
                        <span className="text-[10px] font-mono text-ivory-muted/40">B{idx + 1}</span>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Reaction Banner or Direct Attack Button */}
              <div className="min-h-[40px] flex flex-wrap items-center justify-center gap-2">
                {recentReaction && (
                  <div className="px-3 py-1.5 rounded-xl border border-amber-400/60 bg-amber-400/15 flex flex-wrap items-center gap-2 text-xs">
                    <Flame className="w-3.5 h-3.5 text-amber-300" />
                    <span className="font-mono font-black text-amber-200">
                      {recentReaction.balanced_equation}
                    </span>
                    <span className="font-bold text-ivory">{recentReaction.reaction_name_vi}</span>
                  </div>
                )}

                {selectedAttackerSlot !== null && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleDirectAttackBoss}
                    className="min-h-[38px] px-4 py-1.5 rounded-xl bg-coral-reaction text-obsidian font-black text-xs flex items-center gap-1.5 shadow-md shadow-coral-reaction/30"
                  >
                    <Swords className="w-3.5 h-3.5" />
                    <span>Đánh Thẳng Boss!</span>
                  </button>
                )}
              </div>

              {/* Player 5 Board Slots */}
              <div className="grid grid-cols-5 gap-1.5 sm:gap-2">
                {playerState.board.map((unit, idx) => {
                  const ready = canUnitAttack(unit);
                  const isSelAttacker = selectedAttackerSlot === idx;
                  const canPlaceHere = unit === null && selectedHandCardId !== null;

                  return (
                    <button
                      key={`player-${idx}`}
                      type="button"
                      disabled={busy || (!ready && !canPlaceHere)}
                      onClick={() => {
                        if (canPlaceHere) {
                          handlePlaySelectedCard(idx);
                        } else if (ready) {
                          soundManagerV4.playSfx('ui_click');
                          setSelectedAttackerSlot(isSelAttacker ? null : idx);
                          setSelectedHandIdx(null);
                        }
                      }}
                      className={`rounded-xl border p-1.5 sm:p-2 min-h-[84px] text-center flex flex-col items-center justify-center transition-all min-w-0 ${
                        isSelAttacker
                          ? 'border-amber-300 bg-amber-400/20 ring-2 ring-amber-300 cursor-pointer'
                          : canPlaceHere
                            ? 'border-cyan-ion bg-cyan-ion/15 ring-1 ring-cyan-ion animate-pulse cursor-pointer'
                            : unit
                              ? ready
                                ? 'border-lime-mineral/70 bg-navy hover:border-cyan-ion cursor-pointer'
                                : 'border-navy-light bg-navy/60 opacity-80'
                              : 'border-dashed border-navy-light/50 bg-obsidian/50'
                      }`}
                    >
                      {unit ? (
                        <>
                          <span className="font-mono font-black text-sm text-cyan-ion">
                            {unit.symbol_or_formula}
                          </span>
                          <span className="text-[10px] font-bold text-ivory truncate w-full">
                            {unit.name_vi}
                          </span>
                          <span className="text-[10px] font-mono text-lime-mineral tabular-nums mt-0.5">
                            {unit.atk}/{unit.hp}
                          </span>
                          {ready && (
                            <span className="mt-0.5 px-1 rounded bg-lime-mineral/20 text-lime-mineral text-[8px] font-black">
                              SẴN SÀNG
                            </span>
                          )}
                        </>
                      ) : (
                        <span className="text-[10px] font-mono text-cyan-ion/60">
                          {canPlaceHere ? '+ ĐẶT' : `P${idx + 1}`}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Player Resource Bar & Actions */}
              <div className="rounded-xl border border-navy-light bg-obsidian/90 p-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
                  <span className="inline-flex items-center gap-1 px-2 py-1 rounded bg-lime-mineral/15 text-lime-mineral font-black tabular-nums">
                    <Heart className="w-3.5 h-3.5" />
                    {playerState.hp}/{playerState.max_hp}
                  </span>
                  <span className="inline-flex items-center gap-1 px-2 py-1 rounded bg-cyan-ion/15 text-cyan-ion font-black tabular-nums">
                    <Zap className="w-3.5 h-3.5" />
                    {playerState.electrons}/{playerState.max_electrons} e⁻
                  </span>
                  {playerState.shield > 0 && (
                    <span className="inline-flex items-center gap-1 px-2 py-1 rounded bg-purple-400/15 text-purple-200 font-black tabular-nums">
                      <Shield className="w-3.5 h-3.5" />
                      {playerState.shield}
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {selectedHandCardId && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handlePlaySelectedCard()}
                      className="min-h-[38px] px-3 py-1.5 rounded-lg bg-cyan-ion text-obsidian font-black text-xs"
                    >
                      Ra Thẻ ({selectedHandCard?.symbol_or_formula ?? selectedHandCardId})
                    </button>
                  )}
                  {playerState.overcharge >= 100 && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        soundManagerV4.playSfx('reaction_lightning');
                        void dispatchAction('TriggerOvercharge');
                      }}
                      className="min-h-[38px] px-3 py-1.5 rounded-lg bg-amber-400 text-obsidian font-black text-xs"
                    >
                      Quá Tải 100%
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={busy || matchState.winner !== null}
                    onClick={() => {
                      soundManagerV4.playSfx('ui_click');
                      void dispatchAction('EndTurn');
                    }}
                    className="min-h-[38px] px-4 py-1.5 rounded-lg bg-lime-mineral text-obsidian font-black text-xs disabled:opacity-40"
                  >
                    Kết Lượt
                  </button>
                </div>
              </div>

              {/* Player Hand Cards */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px] font-bold text-ivory-muted">
                  <span>Bài Trên Tay ({playerState.hand.length})</span>
                  <span>Chọn lá bài rồi chạm ô trống hoặc bấm Ra Thẻ</span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-2">
                  {playerState.hand.map((cid, idx) => {
                    const card = cardMap[cid];
                    const cost = card?.electron_cost ?? 1;
                    const affordable = playerState.electrons >= cost;
                    const isSelected = selectedHandIdx === idx;
                    return (
                      <button
                        key={`${cid}-${idx}`}
                        type="button"
                        disabled={!affordable || busy || matchState.winner !== null}
                        onClick={() => {
                          soundManagerV4.playSfx('card_draw');
                          setSelectedHandIdx(isSelected ? null : idx);
                          setSelectedAttackerSlot(null);
                        }}
                        className={`rounded-xl border p-2 text-left transition-all min-w-0 ${
                          isSelected
                            ? 'border-cyan-ion bg-cyan-ion/20 ring-2 ring-cyan-ion'
                            : affordable
                              ? 'border-navy-light bg-navy hover:border-cyan-ion/60 cursor-pointer'
                              : 'border-navy-light/40 bg-obsidian/50 opacity-45'
                        }`}
                      >
                        <div className="flex items-center justify-between text-[10px] font-mono">
                          <span className="font-black text-cyan-ion">{cost} e⁻</span>
                          <span className="text-ivory-muted">
                            {card ? `${card.atk}/${card.hp}` : 'THẺ'}
                          </span>
                        </div>
                        <div className="font-mono font-black text-sm text-ivory truncate mt-0.5">
                          {card?.symbol_or_formula ?? cid}
                        </div>
                        <div className="text-[10px] font-semibold text-ivory-muted truncate">
                          {card?.name_vi ?? cid}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* Tower Completed Celebration */}
          {run.completed && (
            <div className="rounded-xl border border-lime-mineral/50 bg-lime-mineral/10 p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Award className="w-7 h-7 text-lime-mineral shrink-0" />
                <div>
                  <div className="text-sm font-black text-ivory">Chinh Phục Đỉnh Tháp 15/15!</div>
                  <div className="text-xs text-ivory-muted">Nhận trọn thưởng Boss &amp; Danh Hiệu Đỉnh Cao</div>
                </div>
              </div>
              <button
                type="button"
                onClick={handleStartTower}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-lime-mineral text-obsidian font-black text-xs"
              >
                Leo Mùa Mới
              </button>
            </div>
          )}
        </section>
      </div>

      {/* Post-Win 1-of-3 Relic / Card Draft Modal */}
      {run.pendingDraft && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-obsidian/90 p-3"
          role="dialog"
          aria-modal="true"
          aria-label="Chọn 1 Trong 3 Di Vật hoặc Thẻ Bài"
        >
          <div className="w-full max-w-2xl rounded-2xl border border-amber-400/60 bg-navy-dark p-4 sm:p-6 space-y-4 shadow-2xl">
            <div className="text-center space-y-1">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-400/15 border border-amber-400/50 text-amber-300 text-xs font-black">
                <Gift className="w-3.5 h-3.5" />
                <span>CHIẾN THẮNG TẦNG {run.currentFloor}!</span>
              </div>
              <h2 className="text-lg sm:text-xl font-black text-ivory">
                Chọn 1 Trong 3 Di Vật / Thẻ Bài
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {run.pendingDraft.map((opt, idx) => (
                <button
                  key={opt.id}
                  type="button"
                  disabled={busy}
                  onClick={() => handlePickDraft(idx)}
                  className="rounded-xl border border-cyan-ion/40 bg-obsidian/90 hover:border-amber-400 hover:bg-navy p-4 text-left flex flex-col justify-between gap-3 transition-all"
                >
                  <div className="space-y-2">
                    <span
                      className={`inline-block px-2 py-0.5 rounded font-mono text-[10px] font-black ${
                        opt.is_relic
                          ? 'bg-amber-400/20 text-amber-300'
                          : 'bg-cyan-ion/20 text-cyan-ion'
                      }`}
                    >
                      {opt.is_relic ? 'DI VẬT' : 'THẺ BÀI'}
                    </span>
                    <div className="text-sm font-black text-ivory leading-snug">{opt.title_vi}</div>
                  </div>

                  <div className="space-y-1 text-[11px] font-mono text-lime-mineral">
                    {opt.bonus_hp > 0 && <div>+{opt.bonus_hp} HP tối đa</div>}
                    {opt.bonus_starting_electrons > 0 && (
                      <div>+{opt.bonus_starting_electrons} e⁻ khởi đầu</div>
                    )}
                    {opt.bonus_reaction_pct > 0 && (
                      <div>+{opt.bonus_reaction_pct}% sát thương phản ứng</div>
                    )}
                    {opt.card_id && <div className="text-cyan-ion">Thêm vào bộ bài: {opt.card_id}</div>}
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default LabTowerV4Tab;
