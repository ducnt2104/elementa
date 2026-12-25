// src/components/tcg/SimplifiedTcgArena.tsx
// Wave 3: 10-Slot True Chemistry Drag-and-Drop TCG Arena (Master Duel 2.5D Aesthetic)
// - 10 Element/Substance Slots per side (2 rows x 5 cols: Hàng Tiền Tuyến + Hàng Hậu Tuyến / Phản Ứng)
// - Live Environment Telemetry (Temperature °C, pH 0–14, Pressure atm, Active Catalysts/Conditions)
// - Free Drag-and-Drop Chemistry (Hand->Slot, Hand->Card, Board->Card on either side) with Smart Reaction Preview
// - True Chemical Product Spawning (`Na+H2O -> NaOH+H2`, `Fe+CuSO4 -> FeSO4+Cu`, `CaCO3+HCl -> CaCl2+H2O+CO2`, `2Al+Fe2O3 -> Al2O3+Fe`)
// - Spontaneous Adjacent Auto-Reaction (0.8s pulsing ring) + Chain Reaction x2/x3/x4 Cut-In
// - Phase Bar, Collapsible Reaction Feed, Chemistry Radar, Reaction Pokédex, & Full Anti-F5 Persistence.

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CONDITION_LABELS_VI,
  activateConditionCard,
  attackWithPlayerCard,
  createInitialTcgMatch,
  endPlayerTurn,
  executePairReaction,
  findAvailableReactions,
  findSpontaneousAdjacentPair,
  getHighlightedReactionCardUids,
  previewPairReaction,
  resolveSpontaneousAdjacentStep,
  runSingleEnemyAiStep,
  SimplifiedTcgMode,
  SimplifiedTcgState,
  summonPlayerCard,
  surrenderTcgMatch,
  TCG_MAX_BOARD_SLOTS,
  TcgCardInstance,
  triggerPlayerReaction,
} from '../../domain/simplifiedTcgEngine';
import {
  clearActiveMatchSnapshot,
  saveActiveMatchSnapshot,
} from '../../domain/matchPersistence';
import { recordDiscoveredReaction } from '../../domain/reactionPokedex';
import { ModalPortal } from '../ui/ModalPortal';
import { CardIllustration } from '../../assets/svg/CardIllustrations';
import { sound } from '../../audio/soundEngine';
import {
  triggerGlobalSystemVfx,
  triggerScientificBreakthrough,
} from '../vfx/GlobalSystemVfxLayer';
import { getActiveComboLoadout } from '../../vfx/loadoutPresets';
import {
  emitUxFeedback,
  isEditableTarget,
  subscribeUxAction,
} from '../../domain/shortcutsManager';
import { normalizeWheelDelta } from '../../hooks/useViewportWheelPanZoom';
import {
  BookOpen,
  Clock,
  Coins,
  FlaskConical,
  Flag,
  Flame,
  Gauge,
  Heart,
  Lock,
  LogOut,
  Radar,
  RotateCcw,
  Shield,
  Skull,
  Sparkles,
  Sword,
  Thermometer,
  Trophy,
  Zap,
} from 'lucide-react';

export interface TcgMatchSummaryPayload {
  mode: SimplifiedTcgMode;
  towerFloor: number;
  won: boolean;
  totalDamageDealt: number;
  reactionsTriggered: number;
  triggeredEquations: string[];
  turns: number;
}

export interface TcgPersistedRewards {
  elc: number;
  atm: number;
  xp: number;
  syncedToServer: boolean;
}

export interface SimplifiedTcgArenaProps {
  mode: SimplifiedTcgMode;
  towerFloor?: number;
  playerName?: string;
  matchId?: string;
  initialMatchState?: SimplifiedTcgState;
  initialTurnSeconds?: number;
  onMatchFinished: (payload: TcgMatchSummaryPayload) => Promise<TcgPersistedRewards>;
  onReturnToLobby: () => void;
}

const TURN_SECONDS_LIMIT = 50;

export const SimplifiedTcgArena: React.FC<SimplifiedTcgArenaProps> = ({
  mode,
  towerFloor = 1,
  playerName = 'Nhà Giả Kim',
  matchId,
  initialMatchState,
  initialTurnSeconds,
  onMatchFinished,
  onReturnToLobby,
}) => {
  const activeMatchIdRef = useRef<string>(matchId || `tcg_${Date.now()}`);
  const [match, setMatch] = useState<SimplifiedTcgState>(() =>
    initialMatchState ?? createInitialTcgMatch(mode, towerFloor, playerName),
  );
  const [selectedAttackerUid, setSelectedAttackerUid] = useState<string | null>(null);
  const [focusedHandIdx, setFocusedHandIdx] = useState<number>(-1);
  const [isAnimating, setIsAnimating] = useState<boolean>(false);
  const [turnSeconds, setTurnSeconds] = useState<number>(
    typeof initialTurnSeconds === 'number' && initialTurnSeconds > 0
      ? initialTurnSeconds
      : TURN_SECONDS_LIMIT,
  );
  const [showExitConfirm, setShowExitConfirm] = useState<boolean>(false);
  const [persistedRewards, setPersistedRewards] = useState<TcgPersistedRewards | null>(null);
  const [savingRewards, setSavingRewards] = useState<boolean>(false);

  // Wave 3: Drag-and-Drop Chemistry + Radar + Feed + Spontaneous Pulse + Pokédex Discovery Toast
  const [draggingCard, setDraggingCard] = useState<{
    uid: string;
    source: 'HAND' | 'BOARD';
    card: TcgCardInstance;
  } | null>(null);
  const [dragHoverUid, setDragHoverUid] = useState<string | null>(null);
  const [dragHoverEmptySlot, setDragHoverEmptySlot] = useState<number | null>(null);
  const [radarActive, setRadarActive] = useState<boolean>(false);
  const [showReactionFeed, setShowReactionFeed] = useState<boolean>(false);
  const [spontaneousAlert, setSpontaneousAlert] = useState<{
    uidA: string;
    uidB: string;
    equation: string;
  } | null>(null);
  const [pokedexToast, setPokedexToast] = useState<string | null>(null);
  const [dragErrorToast, setDragErrorToast] = useState<string | null>(null);

  const rewardSubmittedRef = useRef<boolean>(false);
  const timersRef = useRef<number[]>([]);
  const handStripRef = useRef<HTMLDivElement | null>(null);

  const scheduleSafe = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      timersRef.current = timersRef.current.filter((t) => t !== id);
      fn();
    }, ms);
    timersRef.current.push(id);
    return id;
  }, []);

  const flashDragError = useCallback(
    (msg: string) => {
      setDragErrorToast(msg);
      scheduleSafe(() => setDragErrorToast((cur) => (cur === msg ? null : cur)), 2800);
    },
    [scheduleSafe],
  );

  const notifyReactionDiscovery = useCallback(
    (recipeId: string, equation: string, titleVi: string) => {
      const res = recordDiscoveredReaction({
        reactionId: recipeId,
        equation,
        titleVi,
        sourceMode: 'TCG',
      });
      if (res.isFirstDiscovery) {
        const msg = `📖 Sổ Tay Phản Ứng Mới! ${equation} (+${res.bonusElc} ELC thưởng khám phá)`;
        setPokedexToast(msg);
        scheduleSafe(() => setPokedexToast((cur) => (cur === msg ? null : cur)), 3800);

        const eqLower = `${recipeId} ${equation}`.toLowerCase();
        const isBreakthrough =
          eqLower.includes('thermite') ||
          eqLower.includes('fe2o3') ||
          eqLower.includes('aqua') ||
          eqLower.includes('au') ||
          eqLower.includes('nuclear') ||
          eqLower.includes('h2o') ||
          eqLower.includes('nacl');
        if (isBreakthrough) {
          const vfxId = eqLower.includes('fe2o3') || eqLower.includes('thermite')
            ? 'vfx_rx_thermite_2500_rain'
            : eqLower.includes('au')
              ? 'vfx_rx_aqua_regia_gold_nova'
              : eqLower.includes('nuclear')
                ? 'vfx_rx_nuclear_fission_mushroom'
                : getActiveComboLoadout().explosionFxId;
          triggerScientificBreakthrough({
            id: `breakthrough_${recipeId}`,
            titleVi: `Phát Minh Phản Ứng: ${titleVi}`,
            equation,
            descVi:
              'Bạn lần đầu kích hoạt thành công phản ứng hóa học kinh điển trên chiến trường 10 ô!',
            rewardAtm: 25,
            vfxId,
          });
        }
      } else {
        triggerGlobalSystemVfx(getActiveComboLoadout().explosionFxId, undefined, undefined, 0.85);
      }
    },
    [scheduleSafe],
  );

  // Strict cleanup of all timers on unmount
  useEffect(() => {
    return () => {
      for (const id of timersRef.current) {
        window.clearTimeout(id);
      }
      timersRef.current = [];
    };
  }, []);

  // =========================================================================
  // WAVE 1 (A3): FULL ANTI-F5 SNAPSHOT PERSISTENCE (Transition + 1s Heartbeat)
  // =========================================================================
  useEffect(() => {
    if (match.winner) {
      clearActiveMatchSnapshot('tcg');
      return;
    }
    const persist = () => {
      saveActiveMatchSnapshot({
        version: 2,
        game: 'TCG',
        savedAt: Date.now(),
        payload: {
          matchId: activeMatchIdRef.current,
          mode: match.mode,
          towerFloor: match.towerFloor,
          turnSeconds,
          matchState: match,
        },
      });
    };
    persist();
    const hb = window.setInterval(persist, 1000);
    return () => window.clearInterval(hb);
  }, [match, turnSeconds]);

  // =========================================================================
  // WAVE 3 (C4): SPONTANEOUS ADJACENT AUTO-REACTION (0.8s Pulse + Chain!)
  // =========================================================================
  useEffect(() => {
    if (match.winner || match.phase !== 'PLAYER_TURN') {
      setSpontaneousAlert(null);
      return;
    }
    const pair = findSpontaneousAdjacentPair(match);
    if (!pair) {
      setSpontaneousAlert(null);
      return;
    }

    setSpontaneousAlert({
      uidA: pair.cardA.uid,
      uidB: pair.cardB.uid,
      equation: pair.recipe.equation,
    });
    sound.playPackHeartbeat(0.75);

    const tid = scheduleSafe(() => {
      setSpontaneousAlert(null);
      sound.playChemicalDetonation(true);
      setMatch((curr) => {
        const res = resolveSpontaneousAdjacentStep(curr);
        if (res.triggered && res.recipeId && res.equation && res.titleVi) {
          notifyReactionDiscovery(res.recipeId, res.equation, res.titleVi);
        }
        return res.state;
      });
    }, 800);

    return () => window.clearTimeout(tid);
  }, [match, scheduleSafe, notifyReactionDiscovery]);

  // Reset turn timer on turn/phase change
  useEffect(() => {
    if (match.phase === 'PLAYER_TURN' && !match.winner) {
      setTurnSeconds(TURN_SECONDS_LIMIT);
    }
  }, [match.turn, match.phase, match.winner]);

  // Countdown timer: auto-ends player turn at 0 so turns can NEVER stall
  useEffect(() => {
    if (match.phase !== 'PLAYER_TURN' || match.winner || showExitConfirm) return;
    const intervalId = window.setInterval(() => {
      setTurnSeconds((prev) => {
        if (prev <= 1) {
          setSelectedAttackerUid(null);
          setMatch((curr) => (curr.phase === 'PLAYER_TURN' ? endPlayerTurn(curr) : curr));
          return TURN_SECONDS_LIMIT;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(intervalId);
  }, [match.phase, match.winner, showExitConfirm]);

  // Smooth, non-blocking Enemy AI step loop
  useEffect(() => {
    if (match.phase !== 'ENEMY_TURN' || match.winner) return;
    setIsAnimating(true);
    const id = scheduleSafe(() => {
      setMatch((curr) => {
        if (curr.phase !== 'ENEMY_TURN' || curr.winner) return curr;
        const next = runSingleEnemyAiStep(curr);
        if (next.phase !== 'ENEMY_TURN') {
          setIsAnimating(false);
        }
        return next;
      });
    }, 620);
    return () => window.clearTimeout(id);
  }, [match, scheduleSafe]);

  // Submit match result & persist ELC/ATM rewards exactly once when finished
  useEffect(() => {
    if (!match.winner || rewardSubmittedRef.current) return;
    rewardSubmittedRef.current = true;
    clearActiveMatchSnapshot('tcg');
    setIsAnimating(false);
    setSelectedAttackerUid(null);
    if (match.winner === 'PLAYER') {
      sound.playVictory();
    } else {
      sound.playErrorFizzle();
    }

    setSavingRewards(true);
    void onMatchFinished({
      mode: match.mode,
      towerFloor: match.towerFloor,
      won: match.winner === 'PLAYER',
      totalDamageDealt: match.totalDamageDealt,
      reactionsTriggered: match.reactionsTriggeredCount,
      triggeredEquations: match.triggeredEquations,
      turns: match.turn,
    })
      .then((rewards) => setPersistedRewards(rewards))
      .catch(() => {
        setPersistedRewards({
          elc: match.winner === 'PLAYER' ? 120 : 40,
          atm: match.winner === 'PLAYER' ? 20 : 5,
          xp: match.winner === 'PLAYER' ? 120 : 45,
          syncedToServer: false,
        });
      })
      .finally(() => setSavingRewards(false));
  }, [match, onMatchFinished]);

  const availableReactions = useMemo(
    () =>
      match.phase === 'PLAYER_TURN' && !match.winner
        ? findAvailableReactions(match.player, match.usedReactionIdsThisTurn, match.environment)
        : [],
    [match.phase, match.winner, match.player, match.usedReactionIdsThisTurn, match.environment],
  );

  const highlightedReactionUids = useMemo(
    () => getHighlightedReactionCardUids(availableReactions),
    [availableReactions],
  );

  // Map board arrays into exact 10-slot grids (`0..9`)
  const playerSlots = useMemo(() => {
    const arr: Array<TcgCardInstance | null> = Array(TCG_MAX_BOARD_SLOTS).fill(null);
    match.player.board.forEach((c, idx) => {
      const s = typeof c.slotIndex === 'number' && c.slotIndex >= 0 && c.slotIndex < TCG_MAX_BOARD_SLOTS ? c.slotIndex : idx;
      arr[s] = c;
    });
    return arr;
  }, [match.player.board]);

  const enemySlots = useMemo(() => {
    const arr: Array<TcgCardInstance | null> = Array(TCG_MAX_BOARD_SLOTS).fill(null);
    match.enemy.board.forEach((c, idx) => {
      const s = typeof c.slotIndex === 'number' && c.slotIndex >= 0 && c.slotIndex < TCG_MAX_BOARD_SLOTS ? c.slotIndex : idx;
      arr[s] = c;
    });
    return arr;
  }, [match.enemy.board]);

  const runLockedAction = (action: () => void) => {
    if (isAnimating || match.phase !== 'PLAYER_TURN' || match.winner) return;
    setIsAnimating(true);
    action();
    scheduleSafe(() => setIsAnimating(false), 180);
  };

  const handleSummon = (card: TcgCardInstance, preferredSlot?: number) => {
    if (match.player.energy < card.cost) {
      flashDragError(`Cần ${card.cost} Mol (hiện có ${match.player.energy} Mol).`);
      return;
    }
    if (!card.isConditionCard && match.player.board.length >= TCG_MAX_BOARD_SLOTS) {
      flashDragError('Bàn đấu đã đủ 10/10 ô! Hãy kéo bài phản ứng để giải phóng ô.');
      return;
    }
    sound.playCardSelect();
    runLockedAction(() => {
      setSelectedAttackerUid(null);
      setMatch((curr) =>
        card.isConditionCard
          ? activateConditionCard(curr, card.uid)
          : summonPlayerCard(curr, card.uid, preferredSlot),
      );
    });
  };

  const handleTriggerReaction = (recipeId: string) => {
    const chosen = availableReactions.find((r) => r.recipe.id === recipeId);
    sound.playChemicalDetonation(true);
    runLockedAction(() => {
      setSelectedAttackerUid(null);
      setMatch((curr) => triggerPlayerReaction(curr, recipeId));
      if (chosen) {
        notifyReactionDiscovery(
          chosen.recipe.id,
          chosen.recipe.equation,
          chosen.recipe.titleVi,
        );
      }
    });
  };

  // Free Drag-and-Drop Chemistry Handler
  const handleDropOnCard = (targetCard: TcgCardInstance) => {
    if (!draggingCard) return;
    const src = draggingCard;
    setDraggingCard(null);
    setDragHoverUid(null);
    setDragHoverEmptySlot(null);

    if (src.uid === targetCard.uid) return;
    const res = executePairReaction(match, src.uid, targetCard.uid);
    if (res.triggered) {
      sound.playChemicalDetonation(true);
      runLockedAction(() => {
        setSelectedAttackerUid(null);
        setMatch(res.state);
        if (res.recipeId && res.equation && res.titleVi) {
          notifyReactionDiscovery(res.recipeId, res.equation, res.titleVi);
        }
      });
    } else if (res.error) {
      sound.playErrorFizzle();
      flashDragError(res.error);
    }
  };

  const handleDropOnEmptySlot = (slotIdx: number) => {
    if (!draggingCard) return;
    const src = draggingCard;
    setDraggingCard(null);
    setDragHoverUid(null);
    setDragHoverEmptySlot(null);

    if (src.source === 'HAND') {
      handleSummon(src.card, slotIdx);
    } else if (src.source === 'BOARD') {
      // Allow repositioning a board card to an empty slot (e.g. moving Na next to H2O!)
      sound.playCardSelect();
      setMatch((curr) => ({
        ...curr,
        player: {
          ...curr.player,
          board: curr.player.board.map((c) =>
            c.uid === src.uid ? { ...c, slotIndex: slotIdx } : c,
          ),
        },
      }));
    }
  };

  const handleSelectPlayerBoardCard = (card: TcgCardInstance) => {
    if (match.phase !== 'PLAYER_TURN' || isAnimating || card.hasAttacked) return;
    sound.playUiClick();
    setSelectedAttackerUid((prev) => (prev === card.uid ? null : card.uid));
  };

  const handleAttackEnemyCard = (enemyCard: TcgCardInstance) => {
    if (!selectedAttackerUid || isAnimating || match.phase !== 'PLAYER_TURN') return;
    sound.playExplosion();
    const attackerId = selectedAttackerUid;
    runLockedAction(() => {
      setSelectedAttackerUid(null);
      setMatch((curr) => attackWithPlayerCard(curr, attackerId, enemyCard.uid));
    });
  };

  const handleDirectAttack = () => {
    if (!selectedAttackerUid || match.enemy.board.length > 0 || isAnimating) return;
    sound.playExplosion();
    const attackerId = selectedAttackerUid;
    runLockedAction(() => {
      setSelectedAttackerUid(null);
      setMatch((curr) => attackWithPlayerCard(curr, attackerId, 'DIRECT'));
    });
  };

  const handleEndTurn = () => {
    if (match.phase !== 'PLAYER_TURN' || isAnimating || match.winner) return;
    sound.playUiClick();
    setSelectedAttackerUid(null);
    setFocusedHandIdx(-1);
    setMatch((curr) => endPlayerTurn(curr));
  };

  // Shift + Wheel smooth horizontal scroll for Player Hand
  useEffect(() => {
    const el = handStripRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey) return;
      if (el.scrollWidth <= el.clientWidth + 4) return;
      const delta = normalizeWheelDelta(
        e.shiftKey || Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX,
        e.deltaMode,
      );
      if (Math.abs(delta) > 0 && (e.shiftKey || Math.abs(e.deltaX) < 1)) {
        e.preventDefault();
        el.scrollLeft += delta;
      }
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  // Keyboard Controls
  useEffect(() => {
    const unsubUx = subscribeUxAction((payload) => {
      if (match.winner) return;
      if (payload.action === 'ESCAPE') {
        payload.handled = true;
        if (selectedAttackerUid || focusedHandIdx >= 0) {
          setSelectedAttackerUid(null);
          setFocusedHandIdx(-1);
          emitUxFeedback('Đã bỏ chọn thẻ', 'Esc', 'cyan');
        } else {
          setShowExitConfirm((v) => !v);
        }
      } else if (
        (payload.action === 'ARROW_LEFT' || payload.action === 'ARROW_RIGHT') &&
        match.player.hand.length > 0
      ) {
        payload.handled = true;
        const count = match.player.hand.length;
        const delta = payload.action === 'ARROW_RIGHT' ? 1 : -1;
        setFocusedHandIdx((prev) => {
          const next = prev < 0 ? 0 : (prev + delta + count) % count;
          const card = match.player.hand[next];
          if (card) {
            emitUxFeedback(
              `Chọn bài: ${card.symbol} (${card.nameVi})`,
              payload.action === 'ARROW_RIGHT' ? '→' : '←',
              'cyan',
            );
          }
          return next;
        });
      }
    });

    const onKeyDown = (e: KeyboardEvent) => {
      if (isEditableTarget(e.target) || e.ctrlKey || e.metaKey || e.altKey) return;
      if (match.winner || showExitConfirm) return;
      const key = e.key.toLowerCase();

      if (key === 'enter') {
        if (selectedAttackerUid && match.enemy.board.length === 0) {
          e.preventDefault();
          handleDirectAttack();
        } else if (focusedHandIdx >= 0 && match.player.hand[focusedHandIdx]) {
          e.preventDefault();
          handleSummon(match.player.hand[focusedHandIdx]);
        }
      } else if (key === 'r' && availableReactions.length > 0 && !isAnimating) {
        e.preventDefault();
        handleTriggerReaction(availableReactions[0].recipe.id);
      } else if ((key === 'e' || e.code === 'Space') && match.phase === 'PLAYER_TURN' && !isAnimating) {
        e.preventDefault();
        handleEndTurn();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      unsubUx();
      window.removeEventListener('keydown', onKeyDown);
    };
  });

  const handleRematch = () => {
    sound.playUiClick();
    for (const id of timersRef.current) window.clearTimeout(id);
    timersRef.current = [];
    rewardSubmittedRef.current = false;
    activeMatchIdRef.current = `tcg_${Date.now()}`;
    clearActiveMatchSnapshot('tcg');
    setPersistedRewards(null);
    setSelectedAttackerUid(null);
    setIsAnimating(false);
    setTurnSeconds(TURN_SECONDS_LIMIT);
    const nextFloor =
      mode === 'TOWER' && match.winner === 'PLAYER'
        ? Math.min(15, match.towerFloor + 1)
        : match.towerFloor;
    setMatch(createInitialTcgMatch(mode, nextFloor, playerName));
  };

  const enemyLpPct = Math.max(0, Math.min(100, (match.enemy.lp / match.enemy.maxLp) * 100));
  const playerLpPct = Math.max(0, Math.min(100, (match.player.lp / match.player.maxLp) * 100));
  const modeLabel =
    match.mode === 'TOWER'
      ? `Leo Tháp • Tầng ${match.towerFloor}/15`
      : match.mode === 'RANKED'
        ? 'TCG Xếp Hạng'
        : 'TCG Hóa Học 10 Ô';

  const canDirectAttack =
    Boolean(selectedAttackerUid) &&
    match.enemy.board.length === 0 &&
    match.phase === 'PLAYER_TURN' &&
    !isAnimating;

  const reactionLogs = useMemo(
    () => match.logs.filter((l) => l.actor === 'REACTION' || Boolean(l.equation)),
    [match.logs],
  );

  // Render helper for a 5-slot row (Frontline 0..4 or Backline 5..9)
  const renderBoardRow = (
    side: 'PLAYER' | 'ENEMY',
    slotIndices: number[],
    rowLabel: string,
  ) => {
    const slotsArr = side === 'PLAYER' ? playerSlots : enemySlots;
    return (
      <div className="space-y-1.5">
        <div className="text-[11px] font-mono uppercase tracking-wider text-slate-400 px-1">
          {rowLabel}
        </div>
        <div className="grid grid-cols-5 gap-2 sm:gap-2.5">
          {slotIndices.map((slotIdx) => {
            const card = slotsArr[slotIdx];
            if (!card) {
              const isDropHighlight =
                side === 'PLAYER' && draggingCard !== null && dragHoverEmptySlot === slotIdx;
              return (
                <div
                  key={`${side}-empty-${slotIdx}`}
                  onDragOver={(e) => {
                    if (side !== 'PLAYER' || !draggingCard) return;
                    e.preventDefault();
                    setDragHoverEmptySlot(slotIdx);
                  }}
                  onDragLeave={() => {
                    if (dragHoverEmptySlot === slotIdx) setDragHoverEmptySlot(null);
                  }}
                  onDrop={(e) => {
                    if (side !== 'PLAYER') return;
                    e.preventDefault();
                    handleDropOnEmptySlot(slotIdx);
                  }}
                  className={`min-h-[108px] sm:min-h-[118px] rounded-2xl border-2 border-dashed flex flex-col items-center justify-center text-xs font-mono transition ${
                    isDropHighlight
                      ? 'border-cyan-300 bg-cyan-500/20 text-cyan-100 scale-[1.02] shadow-lg shadow-cyan-500/20'
                      : side === 'PLAYER' && draggingCard
                        ? 'border-cyan-500/50 bg-cyan-950/20 text-cyan-300/80'
                        : 'border-slate-800/90 bg-slate-900/35 text-slate-500'
                  }`}
                >
                  <span>Ô {slotIdx + 1}</span>
                  {isDropHighlight && (
                    <span className="text-[10px] font-bold text-cyan-200 mt-0.5">
                      Thả vào đây
                    </span>
                  )}
                </div>
              );
            }

            const dragPreview =
              draggingCard && draggingCard.uid !== card.uid
                ? previewPairReaction(draggingCard.card, card, match.environment)
                : null;
            const isHoveringTarget = dragHoverUid === card.uid;
            const isSpontaneousPulsing =
              spontaneousAlert &&
              (spontaneousAlert.uidA === card.uid || spontaneousAlert.uidB === card.uid);

            if (side === 'ENEMY') {
              const isTargetable = Boolean(selectedAttackerUid) && match.phase === 'PLAYER_TURN';
              return (
                <button
                  key={card.uid}
                  type="button"
                  onClick={() => handleAttackEnemyCard(card)}
                  disabled={!isTargetable && !dragPreview}
                  onDragOver={(e) => {
                    if (!draggingCard) return;
                    e.preventDefault();
                    setDragHoverUid(card.uid);
                  }}
                  onDragLeave={() => {
                    if (dragHoverUid === card.uid) setDragHoverUid(null);
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    handleDropOnCard(card);
                  }}
                  className={`relative min-h-[108px] sm:min-h-[118px] p-2.5 rounded-2xl border-2 text-left flex flex-col justify-between gap-1.5 transition ${
                    dragPreview?.canTrigger
                      ? 'bg-emerald-950/60 border-emerald-400 ring-2 ring-emerald-400/60 scale-[1.03] shadow-lg'
                      : dragPreview && !dragPreview.canTrigger
                        ? 'bg-amber-950/50 border-amber-400/80'
                        : isTargetable
                          ? 'bg-rose-950/55 border-rose-400 hover:scale-[1.02] ring-2 ring-rose-400/50'
                          : 'bg-slate-900/90 border-slate-700'
                  }`}
                >
                  {dragPreview && (
                    <div
                      className={`absolute -top-3 left-1/2 -translate-x-1/2 z-20 whitespace-nowrap px-2 py-0.5 rounded-full text-[10px] font-mono font-black shadow-lg border ${
                        dragPreview.canTrigger
                          ? 'bg-emerald-400 text-slate-950 border-emerald-200'
                          : 'bg-amber-950 text-amber-200 border-amber-400'
                      }`}
                    >
                      {dragPreview.canTrigger
                        ? `⚡ ${dragPreview.spawnsSymbols.join('+')}`
                        : `🔒 ${dragPreview.lockedReasonVi}`}
                    </div>
                  )}

                  <div className="flex items-center gap-2 min-w-0">
                    <div className="w-9 h-9 rounded-lg bg-slate-950 border border-slate-700 p-0.5 shrink-0 overflow-hidden">
                      <CardIllustration
                        cardId={card.templateId}
                        chemicalFormula={card.symbol}
                        className="w-full h-full"
                      />
                    </div>
                    <div className="min-w-0">
                      <div className="font-mono text-xs font-black text-rose-300 truncate">
                        {card.symbol}
                      </div>
                      <div className="text-xs font-bold text-white truncate">{card.nameVi}</div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-1 border-t border-slate-800 font-mono text-xs font-bold">
                    <span className="text-amber-300">⚔ {card.atk}</span>
                    <span className="text-emerald-300">
                      ♥ {card.hp}
                      {card.shield > 0 ? `+${card.shield}` : ''}
                    </span>
                  </div>
                </button>
              );
            }

            // PLAYER BOARD CARD (Draggable + Drop Target + Spontaneous Pulse + Attack Selector)
            const isSelected = selectedAttackerUid === card.uid;
            const isRadarGlow = radarActive && highlightedReactionUids.has(card.uid);
            const isReacting = highlightedReactionUids.has(card.uid);
            const canAttack = match.phase === 'PLAYER_TURN' && !card.hasAttacked && !isAnimating;

            return (
              <div
                key={card.uid}
                data-testid={`player-board-card-${slotIdx}`}
                draggable={match.phase === 'PLAYER_TURN' && !isAnimating}
                onDragStart={(e) => {
                  e.dataTransfer.setData('text/plain', card.uid);
                  setDraggingCard({ uid: card.uid, source: 'BOARD', card });
                }}
                onDragEnd={() => {
                  setDraggingCard(null);
                  setDragHoverUid(null);
                  setDragHoverEmptySlot(null);
                }}
                onDragOver={(e) => {
                  if (!draggingCard || draggingCard.uid === card.uid) return;
                  e.preventDefault();
                  setDragHoverUid(card.uid);
                }}
                onDragLeave={() => {
                  if (dragHoverUid === card.uid) setDragHoverUid(null);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  handleDropOnCard(card);
                }}
                onClick={() => canAttack && handleSelectPlayerBoardCard(card)}
                className={`relative min-h-[108px] sm:min-h-[118px] p-2.5 rounded-2xl border-2 text-left flex flex-col justify-between gap-1.5 cursor-grab active:cursor-grabbing transition ${
                  isSpontaneousPulsing
                    ? 'bg-rose-950/70 border-amber-300 ring-4 ring-amber-400/70 animate-pulse shadow-2xl shadow-amber-500/40'
                    : dragPreview?.canTrigger
                      ? `bg-emerald-950/65 border-emerald-400 ring-2 ring-emerald-400 shadow-lg ${isHoveringTarget ? 'scale-105' : ''}`
                      : dragPreview && !dragPreview.canTrigger
                        ? 'bg-amber-950/50 border-amber-400/80'
                        : isSelected
                          ? 'bg-cyan-950/75 border-cyan-300 ring-2 ring-cyan-400 scale-[1.03]'
                          : isRadarGlow
                            ? 'bg-amber-950/55 border-amber-300 ring-2 ring-amber-400/70 animate-pulse'
                            : isReacting
                              ? 'bg-slate-900 border-amber-400/70'
                              : canAttack
                                ? 'bg-slate-900 border-emerald-500/60 hover:border-cyan-400'
                                : 'bg-slate-900/65 border-slate-800 opacity-80'
                }`}
              >
                {/* Smart Reaction Preview Badge on Drag */}
                {dragPreview && (
                  <div
                    className={`absolute -top-3.5 left-1/2 -translate-x-1/2 z-30 whitespace-nowrap px-2 py-0.5 rounded-full text-[10px] font-mono font-black shadow-xl border ${
                      dragPreview.canTrigger
                        ? 'bg-emerald-400 text-slate-950 border-emerald-200'
                        : 'bg-amber-950 text-amber-200 border-amber-400'
                    }`}
                  >
                    {dragPreview.canTrigger
                      ? `⚡ ${dragPreview.recipe.equation.slice(0, 22)} → +${dragPreview.spawnsSymbols.join(',')}`
                      : `🔒 ${dragPreview.lockedReasonVi}`}
                  </div>
                )}

                {isSpontaneousPulsing && (
                  <div className="absolute -top-3 left-1/2 -translate-x-1/2 z-30 whitespace-nowrap px-2 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[10px] font-black shadow-lg">
                    ⚡ TỰ PHẢN ỨNG!
                  </div>
                )}

                {card.spawnedByReaction && !dragPreview && !isSpontaneousPulsing && (
                  <span className="absolute top-1 right-1.5 px-1.5 py-0.2 rounded bg-emerald-500/20 border border-emerald-400/50 text-[9px] font-mono font-black text-emerald-200">
                    SẢN PHẨM
                  </span>
                )}

                <div className="flex items-center gap-2 min-w-0">
                  <div className="w-9 h-9 rounded-lg bg-slate-950 border border-slate-700 p-0.5 shrink-0 overflow-hidden">
                    <CardIllustration
                      cardId={card.templateId}
                      chemicalFormula={card.symbol}
                      className="w-full h-full"
                    />
                  </div>
                  <div className="min-w-0">
                    <div className="font-mono text-xs font-black text-cyan-300 truncate">
                      {card.symbol}
                    </div>
                    <div className="text-xs font-bold text-white truncate">{card.nameVi}</div>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-1 border-t border-slate-800 font-mono text-xs font-bold">
                  <span className="text-amber-300">⚔ {card.atk}</span>
                  <span className="text-emerald-300">
                    ♥ {card.hp}
                    {card.shield > 0 && (
                      <span className="text-cyan-300 ml-0.5">+{card.shield}</span>
                    )}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <div
      data-testid="tcg-arena"
      className="min-h-[100dvh] w-full bg-[radial-gradient(ellipse_at_top,#0f172a_0%,#020617_70%)] text-slate-100 flex flex-col justify-between select-none overflow-x-hidden"
    >
      {/* Floating Notifications (Top-Right, Never Overlapped) */}
      {pokedexToast && (
        <div className="fixed top-20 right-4 z-[95] max-w-md rounded-2xl border border-amber-400/70 bg-slate-950/95 px-4 py-3 text-sm font-bold text-amber-200 shadow-2xl backdrop-blur-md">
          {pokedexToast}
        </div>
      )}
      {dragErrorToast && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-[95] rounded-2xl border border-rose-400/70 bg-rose-950/95 px-4 py-2.5 text-sm font-bold text-rose-100 shadow-2xl">
          {dragErrorToast}
        </div>
      )}

      {/* =====================================================================
          1. TOP OPPONENT HUD + PHASE BAR + ENVIRONMENTAL TELEMETRY
          ===================================================================== */}
      <header className="sticky top-0 z-30 bg-slate-950/95 backdrop-blur-md border-b border-slate-800 px-3 sm:px-6 py-2.5 space-y-2">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
          {/* Mode + Turn + Phase Progress */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-3 py-1 rounded-xl bg-amber-500/15 border border-amber-400/40 text-amber-200 text-xs sm:text-sm font-bold">
              {modeLabel}
            </span>
            <span className="px-2.5 py-1 rounded-xl bg-slate-900 border border-slate-700 text-slate-200 text-xs sm:text-sm font-mono font-bold">
              Lượt {match.turn}
            </span>
            {/* Phase Bar */}
            <div className="hidden xl:flex items-center gap-1 rounded-xl border border-slate-800 bg-slate-900/90 px-2 py-1 text-[11px] font-mono">
              {(['DRAW', 'DEPLOY_REACT', 'COMBAT', 'END'] as const).map((p, idx) => {
                const labels = ['1.Rút', '2.Triển Khai & Phản Ứng', '3.Chiến Đấu', '4.Kết Thúc'];
                const active = match.subPhase === p;
                return (
                  <span
                    key={p}
                    className={`px-2 py-0.5 rounded-md font-bold ${
                      active ? 'bg-cyan-400 text-slate-950' : 'text-slate-400'
                    }`}
                  >
                    {labels[idx]}
                  </span>
                );
              })}
            </div>
          </div>

          {/* Opponent LP Bar */}
          <div className="flex-1 min-w-[210px] max-w-md space-y-1">
            <div className="flex items-center justify-between text-xs sm:text-sm font-bold">
              <span className="text-rose-200 truncate">{match.enemy.name}</span>
              <span className="font-mono text-sm text-rose-300">
                {match.enemy.lp.toLocaleString('vi-VN')} / {match.enemy.maxLp.toLocaleString('vi-VN')} LP
              </span>
            </div>
            <div className="h-3.5 w-full rounded-full bg-slate-900 border border-rose-500/40 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-rose-600 to-orange-500 transition-all duration-300"
                style={{ width: `${enemyLpPct}%` }}
              />
            </div>
          </div>

          {/* Tools: Chemistry Radar + Reaction Feed + Exit */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                sound.playUiClick();
                setRadarActive((v) => !v);
              }}
              className={`min-h-[40px] px-3 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 transition ${
                radarActive
                  ? 'bg-amber-400 text-slate-950 border-amber-300 shadow'
                  : 'bg-slate-900 border-slate-700 text-amber-200 hover:border-amber-400'
              }`}
              title="Bật/Tắt Radar gợi ý cặp phản ứng hóa học"
            >
              <Radar className="w-4 h-4" />
              <span className="hidden sm:inline">Radar</span>
            </button>

            <button
              type="button"
              onClick={() => {
                sound.playUiClick();
                setShowReactionFeed((v) => !v);
              }}
              className="min-h-[40px] px-3 rounded-xl border border-slate-700 bg-slate-900 hover:border-cyan-400 text-cyan-200 text-xs font-bold inline-flex items-center gap-1.5 transition"
              title="Lịch sử phương trình hóa học trong trận"
            >
              <BookOpen className="w-4 h-4" />
              <span className="hidden sm:inline">Phương Trình ({reactionLogs.length})</span>
            </button>

            <button
              type="button"
              onClick={() => {
                sound.playUiClick();
                setShowExitConfirm(true);
              }}
              className="min-h-[40px] px-3.5 rounded-xl border border-rose-500/45 bg-rose-500/15 hover:bg-rose-500/25 text-rose-200 text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 transition"
            >
              <LogOut className="w-4 h-4" />
              <span>Thoát</span>
            </button>
          </div>
        </div>

        {/* Real-Time Arena Environmental Telemetry Bar (Temp, pH, Pressure, Active Catalysts) */}
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-800/80 text-xs font-mono">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-slate-900 border border-orange-500/35 text-orange-300 font-bold">
              <Thermometer className="w-3.5 h-3.5" />
              {match.environment.temperatureC}°C
            </span>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-slate-900 border border-emerald-500/35 text-emerald-300 font-bold">
              <FlaskConical className="w-3.5 h-3.5" />
              pH {match.environment.ph.toFixed(1)}
            </span>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-slate-900 border border-sky-500/35 text-sky-300 font-bold">
              <Gauge className="w-3.5 h-3.5" />
              {match.environment.pressureAtm.toFixed(1)} atm
            </span>
            {match.environment.co2FireDampenTurns > 0 && (
              <span className="px-2.5 py-0.5 rounded-lg bg-slate-800 border border-slate-600 text-slate-200 font-bold">
                ☁️ CO₂ Dập Lửa ({match.environment.co2FireDampenTurns} lượt)
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-slate-400">Điều kiện sân:</span>
            {match.environment.activeConditions.length === 0 ? (
              <span className="text-slate-500 italic">Bình thường (Chưa bật Xúc tác / 2500°C)</span>
            ) : (
              match.environment.activeConditions.map((cond) => (
                <span
                  key={cond}
                  className="px-2 py-0.5 rounded-md bg-amber-400/20 border border-amber-400/60 text-amber-200 font-black"
                >
                  {CONDITION_LABELS_VI[cond].badge}
                </span>
              ))
            )}
          </div>
        </div>
      </header>

      {/* Collapsible Reaction Feed Drawer */}
      {showReactionFeed && (
        <div className="max-w-7xl w-full mx-auto px-3 sm:px-6 pt-2">
          <div className="rounded-xl border border-cyan-500/35 bg-slate-900/95 p-3 space-y-1.5 max-h-40 overflow-y-auto">
            <div className="text-xs font-mono font-bold text-cyan-300 uppercase">
              Nhật Ký Phương Trình Hóa Học Trong Trận:
            </div>
            {reactionLogs.length === 0 ? (
              <div className="text-xs text-slate-400 italic">
                Chưa có phản ứng nào. Kéo thả Na lên H₂O hoặc Cl để kích hoạt phản ứng đầu tiên!
              </div>
            ) : (
              reactionLogs.map((log) => (
                <div
                  key={log.id}
                  className="flex flex-wrap items-center justify-between gap-2 text-xs border-b border-slate-800/70 pb-1"
                >
                  <span className="text-slate-200">{log.message}</span>
                  {log.equation && (
                    <span className="font-mono font-black text-amber-300">{log.equation}</span>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* =====================================================================
          2. 2.5D MASTER DUEL 10-SLOT BATTLEFIELD (2x5 ENEMY | BANNER | 2x5 PLAYER)
          ===================================================================== */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-6 py-3 flex flex-col justify-between gap-3">
        {/* ENEMY 10-SLOT BOARD (2x5) */}
        <section
          aria-label="Sân 10 ô đối thủ"
          className="rounded-2xl border border-rose-500/25 bg-slate-950/65 p-3 space-y-2 shadow-inner"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs sm:text-sm font-extrabold uppercase tracking-wide text-rose-300">
              Sân Đối Thủ ({match.enemy.board.length}/{TCG_MAX_BOARD_SLOTS} ô)
            </span>
            {canDirectAttack && (
              <button
                type="button"
                data-testid="tcg-direct-attack-btn"
                onClick={handleDirectAttack}
                className="min-h-[42px] px-4 py-1.5 rounded-xl bg-gradient-to-r from-rose-500 to-amber-500 hover:brightness-110 text-slate-950 text-sm font-black shadow-lg animate-pulse inline-flex items-center gap-2 transition"
              >
                <Sword className="w-4 h-4" />
                <span>Tấn Công Trực Tiếp LP Đối Thủ!</span>
              </button>
            )}
          </div>
          {renderBoardRow('ENEMY', [5, 6, 7, 8, 9], 'Hàng Hậu Tuyến Địch (Ô 6–10)')}
          {renderBoardRow('ENEMY', [0, 1, 2, 3, 4], 'Hàng Tiền Tuyến Địch (Ô 1–5)')}
        </section>

        {/* CENTER STATUS / CHAIN REACTION CUT-IN BANNER */}
        {match.lastBanner && (
          <div
            className={`rounded-2xl border-2 px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 transition-all ${
              (match.lastBanner.chainLevel ?? 0) >= 2
                ? 'bg-gradient-to-r from-rose-950/90 via-amber-950/85 to-fuchsia-950/90 border-amber-300 text-amber-100 shadow-2xl shadow-amber-500/30'
                : match.lastBanner.tone === 'amber'
                  ? 'bg-amber-500/15 border-amber-400/50 text-amber-100'
                  : match.lastBanner.tone === 'emerald'
                    ? 'bg-emerald-500/15 border-emerald-400/50 text-emerald-100'
                    : match.lastBanner.tone === 'rose'
                      ? 'bg-rose-500/15 border-rose-400/50 text-rose-100'
                      : 'bg-cyan-500/15 border-cyan-400/45 text-cyan-100'
            }`}
          >
            <div className="space-y-0.5">
              <div className="text-sm sm:text-base font-black flex items-center gap-2">
                {(match.lastBanner.chainLevel ?? 0) >= 2 && (
                  <Flame className="w-5 h-5 text-amber-300 animate-bounce shrink-0" />
                )}
                <span>{match.lastBanner.title}</span>
              </div>
              <div className="text-xs sm:text-sm opacity-90">{match.lastBanner.detail}</div>
            </div>
            {match.lastBanner.equation && (
              <div className="px-3 py-1 rounded-xl bg-slate-950/90 border border-cyan-400/40 font-mono text-sm font-black text-cyan-300 shrink-0">
                {match.lastBanner.equation}
              </div>
            )}
          </div>
        )}

        {/* PLAYER 10-SLOT BOARD (2x5) */}
        <section
          aria-label="Sân 10 ô của bạn"
          className="rounded-2xl border border-cyan-500/30 bg-slate-950/75 p-3 space-y-2 shadow-[0_0_40px_rgba(6,182,212,0.08)]"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs sm:text-sm font-extrabold uppercase tracking-wide text-cyan-300">
              Sân Của Bạn ({match.player.board.length}/{TCG_MAX_BOARD_SLOTS} ô)
            </span>
            <span className="text-xs text-slate-300">
              {draggingCard
                ? `🎯 Đang kéo ${draggingCard.card.symbol}: Thả lên ô trống để đặt hoặc thả đè lên chất phát sáng để phản ứng!`
                : selectedAttackerUid
                  ? '⚔️ Nhấn vào thẻ địch phía trên (hoặc Tấn Công Trực Tiếp) để ra đòn!'
                  : 'Kéo thả thẻ lên nhau để phản ứng sinh sản phẩm thật, hoặc đặt Na sát H₂O để kích nổ dây chuyền!'}
            </span>
          </div>
          {renderBoardRow('PLAYER', [0, 1, 2, 3, 4], 'Hàng Tiền Tuyến (Ô 1–5)')}
          {renderBoardRow('PLAYER', [5, 6, 7, 8, 9], 'Hàng Hậu Tuyến / Phản Ứng (Ô 6–10)')}
        </section>

        {/* FLOATING 1-CLICK REACTION ACTION BAR */}
        {availableReactions.length > 0 && (
          <section
            aria-label="Phản ứng hóa học sẵn sàng"
            className="rounded-2xl border-2 border-amber-400/70 bg-gradient-to-r from-amber-950/60 via-slate-900 to-cyan-950/60 p-3 space-y-2 shadow-xl"
          >
            <div className="flex items-center gap-2 text-sm font-extrabold text-amber-200">
              <FlaskConical className="w-4 h-4 text-amber-300 shrink-0" />
              <span>Phản Ứng Hóa Học Có Thể Kích Hoạt Ngay (Hoặc Kéo-Thả Trực Tiếp):</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {availableReactions.map((opt) => (
                <button
                  key={opt.recipe.id}
                  type="button"
                  data-testid={`tcg-reaction-${opt.recipe.id}`}
                  disabled={isAnimating}
                  onClick={() => handleTriggerReaction(opt.recipe.id)}
                  className="min-h-[42px] px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-amber-400 to-cyan-400 hover:brightness-110 text-slate-950 text-xs sm:text-sm font-black flex items-center gap-2 shadow transition disabled:opacity-50"
                >
                  <Sparkles className="w-4 h-4 shrink-0" />
                  <span>{opt.recipe.titleVi}</span>
                  <span className="px-1.5 py-0.5 rounded bg-slate-950/20 font-mono text-xs">
                    {opt.recipe.energyCost} Mol
                  </span>
                </button>
              ))}
            </div>
          </section>
        )}
      </main>

      {/* =====================================================================
          3. BOTTOM PLAYER HUD + DRAGGABLE HAND + END TURN
          ===================================================================== */}
      <footer className="bg-slate-900/95 border-t border-slate-800 px-3 sm:px-6 py-3 space-y-3 pb-safe">
        <div className="max-w-7xl mx-auto space-y-3">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            {/* Player LP Bar */}
            <div className="flex-1 max-w-md space-y-1">
              <div className="flex items-center justify-between text-xs sm:text-sm font-bold">
                <span className="text-emerald-200">{match.player.name}</span>
                <span className="font-mono text-sm sm:text-base text-emerald-300">
                  {match.player.lp.toLocaleString('vi-VN')} / {match.player.maxLp.toLocaleString('vi-VN')} LP
                </span>
              </div>
              <div className="h-3.5 w-full rounded-full bg-slate-950 border border-emerald-500/45 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-emerald-500 to-cyan-400 transition-all duration-300"
                  style={{ width: `${playerLpPct}%` }}
                />
              </div>
            </div>

            {/* Mol Energy */}
            <div className="flex items-center gap-2.5 px-3.5 py-2 rounded-xl bg-slate-950 border border-cyan-500/40">
              <Zap className="w-4 h-4 text-cyan-300 shrink-0" />
              <span className="text-sm font-mono font-extrabold text-cyan-200 whitespace-nowrap">
                {match.player.energy} / {match.player.maxEnergy} Mol
              </span>
              <div className="hidden sm:flex items-center gap-1">
                {Array.from({ length: match.player.maxEnergy }).map((_, i) => (
                  <span
                    key={i}
                    className={`w-2.5 h-2.5 rounded-full ${
                      i < match.player.energy ? 'bg-cyan-400' : 'bg-slate-700'
                    }`}
                  />
                ))}
              </div>
            </div>

            {/* Timer + End Turn */}
            <div className="flex items-center gap-2.5">
              <div
                className={`min-h-[44px] px-3 rounded-xl border font-mono text-sm font-extrabold flex items-center gap-1.5 ${
                  turnSeconds <= 10 && match.phase === 'PLAYER_TURN'
                    ? 'bg-rose-500/20 border-rose-400 text-rose-200 animate-pulse'
                    : 'bg-slate-950 border-slate-700 text-slate-200'
                }`}
              >
                <Clock className="w-4 h-4" />
                <span>{match.phase === 'PLAYER_TURN' ? `${turnSeconds}s` : 'Địch...'}</span>
              </div>

              <button
                type="button"
                data-testid="tcg-end-turn-btn"
                disabled={match.phase !== 'PLAYER_TURN' || isAnimating || Boolean(match.winner)}
                onClick={handleEndTurn}
                className="min-h-[46px] px-5 py-2 rounded-xl bg-gradient-to-r from-cyan-400 to-sky-500 hover:brightness-110 disabled:opacity-45 text-slate-950 text-sm sm:text-base font-black shadow-lg transition whitespace-nowrap"
              >
                {match.phase === 'PLAYER_TURN' ? 'Kết Thúc Lượt [E]' : 'Đang Lượt Địch...'}
              </button>
            </div>
          </div>

          {/* Player Draggable Hand Strip */}
          <div ref={handStripRef} className="flex items-stretch gap-2.5 overflow-x-auto pb-1">
            {match.player.hand.map((card, handIdx) => {
              const canPlay =
                match.phase === 'PLAYER_TURN' &&
                !isAnimating &&
                match.player.energy >= card.cost &&
                (card.isConditionCard || match.player.board.length < TCG_MAX_BOARD_SLOTS);
              const isReacting = highlightedReactionUids.has(card.uid);
              const isKeyFocused = focusedHandIdx === handIdx;

              return (
                <button
                  key={card.uid}
                  type="button"
                  data-testid={`hand-card-${card.symbol}`}
                  draggable={canPlay && !card.isConditionCard}
                  onDragStart={(e) => {
                    if (!canPlay || card.isConditionCard) return;
                    e.dataTransfer.setData('text/plain', card.uid);
                    setDraggingCard({ uid: card.uid, source: 'HAND', card });
                  }}
                  onDragEnd={() => {
                    setDraggingCard(null);
                    setDragHoverUid(null);
                    setDragHoverEmptySlot(null);
                  }}
                  disabled={!canPlay}
                  onClick={() => handleSummon(card)}
                  className={`min-w-[162px] max-w-[184px] shrink-0 p-2.5 rounded-2xl border-2 text-left flex flex-col justify-between gap-1.5 transition ${
                    card.isConditionCard
                      ? canPlay
                        ? 'bg-gradient-to-b from-amber-950/70 to-slate-950 border-amber-400 hover:-translate-y-1 shadow-lg shadow-amber-500/20'
                        : 'bg-slate-950/60 border-slate-800 opacity-55'
                      : isKeyFocused
                        ? 'bg-cyan-950/65 border-cyan-300 ring-2 ring-cyan-400 -translate-y-1'
                        : isReacting
                          ? 'bg-amber-950/35 border-amber-400 hover:-translate-y-1'
                          : canPlay
                            ? 'bg-slate-950 border-cyan-500/60 hover:border-cyan-300 hover:-translate-y-1'
                            : 'bg-slate-950/50 border-slate-800 opacity-55'
                  }`}
                >
                  <div className="flex items-start justify-between gap-1.5">
                    <div className="flex items-center gap-2 min-w-0">
                      <div className="w-9 h-9 rounded-lg bg-slate-900 border border-slate-700 p-0.5 shrink-0 overflow-hidden">
                        <CardIllustration
                          cardId={card.templateId}
                          chemicalFormula={card.symbol}
                          className="w-full h-full"
                        />
                      </div>
                      <span className="font-mono text-sm font-black text-white truncate">
                        {card.symbol}
                      </span>
                    </div>
                    <span className="px-2 py-0.5 rounded-lg bg-cyan-500/20 border border-cyan-400/50 font-mono text-xs font-black text-cyan-200 shrink-0">
                      {card.cost}M
                    </span>
                  </div>

                  <div>
                    <div className="text-xs font-extrabold text-white truncate flex items-center gap-1">
                      {card.isConditionCard && <Lock className="w-3 h-3 text-amber-300 shrink-0" />}
                      <span className="truncate">{card.nameVi}</span>
                    </div>
                    <div className="text-[11px] text-slate-300 line-clamp-2 leading-snug mt-0.5">
                      {card.hintVi}
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-1.5 border-t border-slate-800 font-mono text-xs font-bold">
                    {card.isConditionCard ? (
                      <span className="text-amber-300">Thẻ Điều Kiện / Xúc Tác</span>
                    ) : (
                      <>
                        <span className="text-amber-300">⚔ {card.atk}</span>
                        <span className="text-emerald-300">♥ {card.maxHp}</span>
                      </>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </footer>

      {/* EXIT CONFIRMATION MODAL (Only clears Anti-F5 snapshot on explicit confirmed exit!) */}
      <ModalPortal
        isOpen={showExitConfirm && !match.winner}
        onClose={() => setShowExitConfirm(false)}
        ariaLabel="Xác nhận thoát trận đấu bài TCG"
        maxWidthClass="max-w-md"
      >
        <div className="p-6 space-y-5">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-xl bg-rose-500/20 border border-rose-400/45 text-rose-300 flex items-center justify-center shrink-0">
              <Flag className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-xl font-extrabold text-white">Xác Nhận Thoát Trận?</h2>
              <p className="text-sm text-slate-300 mt-0.5">
                Nếu bạn chỉ muốn tải lại trang (F5), trận đấu sẽ tự động khôi phục. Chỉ đầu hàng nếu bạn chắc chắn muốn thoát!
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
            <button
              type="button"
              onClick={() => {
                sound.playUiClick();
                setShowExitConfirm(false);
              }}
              className="min-h-[46px] px-4 rounded-xl border border-slate-700 bg-slate-800 hover:bg-slate-700 text-slate-100 text-base font-bold transition"
            >
              Tiếp Tục Đấu
            </button>
            <button
              type="button"
              onClick={() => {
                sound.playErrorFizzle();
                clearActiveMatchSnapshot('tcg');
                setShowExitConfirm(false);
                setMatch((curr) => surrenderTcgMatch(curr));
              }}
              className="min-h-[46px] px-4 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-base font-extrabold transition"
            >
              Đầu Hàng &amp; Tổng Kết
            </button>
          </div>
        </div>
      </ModalPortal>

      {/* END-OF-MATCH SUMMARY MODAL */}
      <ModalPortal
        isOpen={Boolean(match.winner)}
        ariaLabel="Tổng kết trận đấu bài TCG"
        maxWidthClass="max-w-xl"
        closeOnBackdrop={false}
      >
        <div className="p-6 sm:p-8 space-y-6">
          <div className="flex items-center gap-4 border-b border-slate-800 pb-5">
            <div
              className={`w-16 h-16 rounded-2xl flex items-center justify-center shrink-0 border ${
                match.winner === 'PLAYER'
                  ? 'bg-amber-500/20 border-amber-400 text-amber-300'
                  : 'bg-rose-500/20 border-rose-400 text-rose-300'
              }`}
            >
              {match.winner === 'PLAYER' ? (
                <Trophy className="w-8 h-8" />
              ) : (
                <Skull className="w-8 h-8" />
              )}
            </div>
            <div>
              <span className="text-sm font-mono font-bold uppercase text-cyan-300">
                {modeLabel} • {match.turn} lượt
              </span>
              <h2
                className={`text-3xl font-black mt-0.5 ${
                  match.winner === 'PLAYER' ? 'text-amber-300' : 'text-rose-300'
                }`}
              >
                {match.winner === 'PLAYER' ? 'CHIẾN THẮNG!' : 'THẤT BẠI'}
              </h2>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="p-4 rounded-xl bg-slate-950 border border-slate-800">
              <div className="text-sm text-slate-400">Tổng Sát Thương Gây Ra</div>
              <div className="text-2xl font-mono font-black text-emerald-300 mt-1">
                {match.totalDamageDealt.toLocaleString('vi-VN')}
              </div>
            </div>
            <div className="p-4 rounded-xl bg-slate-950 border border-slate-800">
              <div className="text-sm text-slate-400">Phản Ứng Hóa Học Đã Kích Hoạt</div>
              <div className="text-2xl font-mono font-black text-amber-300 mt-1">
                {match.reactionsTriggeredCount}
              </div>
            </div>
          </div>

          {match.triggeredEquations.length > 0 && (
            <div className="space-y-2">
              <div className="text-sm font-bold text-cyan-300">
                Phương Trình Đã Thực Hiện Trong Trận:
              </div>
              <div className="flex flex-wrap gap-2">
                {match.triggeredEquations.map((eq) => (
                  <span
                    key={eq}
                    className="px-3 py-1.5 rounded-lg bg-slate-950 border border-cyan-500/35 font-mono text-sm font-bold text-cyan-200"
                  >
                    {eq}
                  </span>
                ))}
              </div>
            </div>
          )}

          <div className="p-4 rounded-xl bg-slate-950 border border-amber-400/40 space-y-2">
            <div className="flex items-center justify-between text-sm font-bold">
              <span className="text-amber-200 flex items-center gap-1.5">
                <Coins className="w-4 h-4 text-amber-300" />
                Phần Thưởng Trận Đấu
              </span>
              <span className="text-emerald-300 font-mono">
                {savingRewards
                  ? 'Đang cộng vào tài khoản...'
                  : persistedRewards?.syncedToServer
                    ? '✓ Đã lưu DB'
                    : '✓ Đã cộng ví'}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-4 font-mono text-lg font-extrabold">
              <span className="text-amber-300">
                +{persistedRewards?.elc ?? (match.winner === 'PLAYER' ? 120 : 40)} ELC
              </span>
              <span className="text-cyan-300">
                +{persistedRewards?.atm ?? (match.winner === 'PLAYER' ? 20 : 5)} ATM
              </span>
              <span className="text-emerald-300">
                +{persistedRewards?.xp ?? (match.winner === 'PLAYER' ? 120 : 45)} XP
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
            <button
              type="button"
              onClick={handleRematch}
              className="min-h-[50px] px-5 rounded-xl bg-gradient-to-r from-cyan-400 to-sky-500 hover:brightness-110 text-slate-950 text-base font-extrabold inline-flex items-center justify-center gap-2 transition"
            >
              <RotateCcw className="w-5 h-5" />
              <span>
                {mode === 'TOWER' && match.winner === 'PLAYER' && match.towerFloor < 15
                  ? `Lên Tầng ${match.towerFloor + 1}`
                  : 'Chơi Lại'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => {
                sound.playUiClick();
                clearActiveMatchSnapshot('tcg');
                onReturnToLobby();
              }}
              className="min-h-[50px] px-5 rounded-xl border border-slate-700 bg-slate-800 hover:bg-slate-700 text-white text-base font-bold transition"
            >
              Về Sảnh
            </button>
          </div>
        </div>
      </ModalPortal>
    </div>
  );
};
