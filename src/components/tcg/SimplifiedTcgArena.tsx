// src/components/tcg/SimplifiedTcgArena.tsx
// Streamlined, Intuitive, High-Contrast TCG Arena (P4)
// Built on pure FSM (`simplifiedTcgEngine.ts`):
// - 4000 LP big readable bars + auto-refilling Mol Energy (+1/turn, max 10)
// - 5 Element Slots with big legible stats (Symbol, Name, ATK, HP, Cost)
// - Auto-glowing Chemical Reactions + 1-click "Kích Hoạt Phản Ứng" floating action button
// - Action lock (`isAnimating`), Turn countdown timer with auto-end-turn, Exit confirm Portal modal
// - Post-match summary saving real ELC/ATM rewards to DB.

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  attackWithPlayerCard,
  createInitialTcgMatch,
  endPlayerTurn,
  findAvailableReactions,
  getHighlightedReactionCardUids,
  runSingleEnemyAiStep,
  SimplifiedTcgMode,
  SimplifiedTcgState,
  summonPlayerCard,
  surrenderTcgMatch,
  TCG_MAX_BOARD_SLOTS,
  TcgCardInstance,
  triggerPlayerReaction,
} from '../../domain/simplifiedTcgEngine';
import { ModalPortal } from '../ui/ModalPortal';
import { sound } from '../../audio/soundEngine';
import {
  emitUxFeedback,
  isEditableTarget,
  subscribeUxAction,
} from '../../domain/shortcutsManager';
import { normalizeWheelDelta } from '../../hooks/useViewportWheelPanZoom';
import {
  Clock,
  Coins,
  FlaskConical,
  Flag,
  Heart,
  LogOut,
  RotateCcw,
  Shield,
  Skull,
  Sparkles,
  Sword,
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
  onMatchFinished: (payload: TcgMatchSummaryPayload) => Promise<TcgPersistedRewards>;
  onReturnToLobby: () => void;
}

const TURN_SECONDS_LIMIT = 45;

export const SimplifiedTcgArena: React.FC<SimplifiedTcgArenaProps> = ({
  mode,
  towerFloor = 1,
  playerName = 'Nhà Giả Kim',
  onMatchFinished,
  onReturnToLobby,
}) => {
  const [match, setMatch] = useState<SimplifiedTcgState>(() =>
    createInitialTcgMatch(mode, towerFloor, playerName),
  );
  const [selectedAttackerUid, setSelectedAttackerUid] = useState<string | null>(null);
  const [focusedHandIdx, setFocusedHandIdx] = useState<number>(-1);
  const [isAnimating, setIsAnimating] = useState<boolean>(false);
  const [turnSeconds, setTurnSeconds] = useState<number>(TURN_SECONDS_LIMIT);
  const [showExitConfirm, setShowExitConfirm] = useState<boolean>(false);
  const [persistedRewards, setPersistedRewards] = useState<TcgPersistedRewards | null>(null);
  const [savingRewards, setSavingRewards] = useState<boolean>(false);

  const rewardSubmittedRef = useRef<boolean>(false);
  const timersRef = useRef<number[]>([]);
  const handStripRef = useRef<HTMLDivElement | null>(null);

  const scheduleSafe = (fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      timersRef.current = timersRef.current.filter((t) => t !== id);
      fn();
    }, ms);
    timersRef.current.push(id);
    return id;
  };

  // Strict cleanup of all timers on unmount
  useEffect(() => {
    return () => {
      for (const id of timersRef.current) {
        window.clearTimeout(id);
      }
      timersRef.current = [];
    };
  }, []);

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
    }, 650);
    return () => window.clearTimeout(id);
  }, [match]);

  // Submit match result & persist ELC/ATM rewards exactly once when finished
  useEffect(() => {
    if (!match.winner || rewardSubmittedRef.current) return;
    rewardSubmittedRef.current = true;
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
        ? findAvailableReactions(match.player, match.usedReactionIdsThisTurn)
        : [],
    [match.phase, match.winner, match.player, match.usedReactionIdsThisTurn],
  );

  const highlightedReactionUids = useMemo(
    () => getHighlightedReactionCardUids(availableReactions),
    [availableReactions],
  );

  const runLockedAction = (action: () => void) => {
    if (isAnimating || match.phase !== 'PLAYER_TURN' || match.winner) return;
    setIsAnimating(true);
    action();
    scheduleSafe(() => setIsAnimating(false), 180);
  };

  const handleSummon = (card: TcgCardInstance) => {
    if (match.player.energy < card.cost || match.player.board.length >= TCG_MAX_BOARD_SLOTS) return;
    sound.playCardSelect();
    runLockedAction(() => {
      setSelectedAttackerUid(null);
      setMatch((curr) => summonPlayerCard(curr, card.uid));
    });
  };

  const handleTriggerReaction = (recipeId: string) => {
    sound.playChemicalDetonation(true);
    runLockedAction(() => {
      setSelectedAttackerUid(null);
      setMatch((curr) => triggerPlayerReaction(curr, recipeId));
    });
  };

  const handleSelectPlayerBoardCard = (card: TcgCardInstance) => {
    if (match.phase !== 'PLAYER_TURN' || isAnimating || card.hasAttacked) return;
    sound.playUiClick();
    // If enemy has no defenders, clicking a ready card can immediately toggle selection & prompt direct strike
    if (selectedAttackerUid === card.uid) {
      setSelectedAttackerUid(null);
    } else {
      setSelectedAttackerUid(card.uid);
    }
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

  // Shift + Wheel (or plain wheel over hand strip) smooth horizontal scroll for Player Hand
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

  // TCG Keyboard Controls: ArrowLeft/Right (hand selection), Enter (summon/strike), R (trigger reaction), E/Space (end turn), Escape (deselect/exit)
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
              `Chọn bài trên tay: ${card.symbol} (${card.nameVi})`,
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
          emitUxFeedback('Tấn công trực tiếp LP đối thủ!', 'Enter', 'amber');
        } else if (focusedHandIdx >= 0 && match.player.hand[focusedHandIdx]) {
          e.preventDefault();
          const card = match.player.hand[focusedHandIdx];
          if (match.player.energy >= card.cost && match.player.board.length < TCG_MAX_BOARD_SLOTS) {
            handleSummon(card);
            emitUxFeedback(`Triệu hồi ${card.symbol} (${card.nameVi})`, 'Enter', 'emerald');
          } else {
            emitUxFeedback(`Cần ${card.cost} Mol hoặc trống ô sân`, 'Enter', 'rose');
          }
        }
      } else if (key === 'r' && availableReactions.length > 0 && !isAnimating) {
        e.preventDefault();
        const first = availableReactions[0];
        handleTriggerReaction(first.recipe.id);
        emitUxFeedback(`Kích hoạt phản ứng: ${first.recipe.titleVi}`, 'R', 'amber');
      } else if ((key === 'e' || e.code === 'Space') && match.phase === 'PLAYER_TURN' && !isAnimating) {
        e.preventDefault();
        handleEndTurn();
        emitUxFeedback('Đã kết thúc lượt', e.code === 'Space' ? 'Space' : 'E', 'cyan');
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
        : 'TCG Đấu Thường';

  const canDirectAttack =
    Boolean(selectedAttackerUid) &&
    match.enemy.board.length === 0 &&
    match.phase === 'PLAYER_TURN' &&
    !isAnimating;

  return (
    <div
      data-testid="tcg-arena"
      className="min-h-[100dvh] w-full bg-slate-950 text-slate-100 flex flex-col justify-between select-none overflow-x-hidden"
    >
      {/* =====================================================================
          1. TOP OPPONENT BAR + EXIT CONFIRM TRIGGER
          ===================================================================== */}
      <header className="sticky top-0 z-30 bg-slate-950/95 backdrop-blur-md border-b border-slate-800 px-3 sm:px-6 py-3">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
          {/* Mode + Turn Indicator */}
          <div className="flex items-center gap-2.5">
            <span className="px-3 py-1.5 rounded-xl bg-amber-500/15 border border-amber-400/40 text-amber-200 text-sm font-bold">
              {modeLabel}
            </span>
            <span className="px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-700 text-slate-200 text-sm font-mono font-bold">
              Lượt {match.turn}
            </span>
          </div>

          {/* Opponent LP Bar (Big & Clear) */}
          <div className="flex-1 min-w-[240px] max-w-md space-y-1">
            <div className="flex items-center justify-between text-sm font-bold">
              <span className="text-rose-200 truncate">{match.enemy.name}</span>
              <span className="font-mono text-base text-rose-300">
                {match.enemy.lp.toLocaleString('vi-VN')} / {match.enemy.maxLp.toLocaleString('vi-VN')} LP
              </span>
            </div>
            <div className="h-4 w-full rounded-full bg-slate-900 border border-rose-500/40 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-rose-600 to-orange-500 transition-all duration-300"
                style={{ width: `${enemyLpPct}%` }}
              />
            </div>
          </div>

          {/* Opponent Energy + Exit Match Button */}
          <div className="flex items-center gap-2.5">
            <span className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-700 text-sm font-mono font-bold text-slate-300">
              <Zap className="w-4 h-4 text-rose-400" />
              {match.enemy.energy}/{match.enemy.maxEnergy} Mol
            </span>

            <button
              type="button"
              onClick={() => {
                sound.playUiClick();
                setShowExitConfirm(true);
              }}
              data-ux-tip="Thoát trận (Esc)"
              data-ux-tip-pos="bottom"
              title="Thoát trận đấu (Esc)"
              className="min-h-[44px] px-4 rounded-xl border border-rose-500/45 bg-rose-500/15 hover:bg-rose-500/25 text-rose-200 text-sm font-bold inline-flex items-center gap-2 transition"
            >
              <LogOut className="w-4 h-4" />
              <span>Thoát Trận</span>
            </button>
          </div>
        </div>
      </header>

      {/* =====================================================================
          2. CENTER BATTLEFIELD (5 ENEMY SLOTS | REACTION BANNER | 5 PLAYER SLOTS)
          ===================================================================== */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-6 py-4 flex flex-col justify-between gap-4">
        {/* ENEMY 5-SLOT BOARD */}
        <section aria-label="Sân nguyên tố đối thủ" className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-sm font-bold uppercase tracking-wide text-rose-300">
              Đội Hình Đối Thủ ({match.enemy.board.length}/{TCG_MAX_BOARD_SLOTS})
            </span>
            {canDirectAttack && (
              <button
                type="button"
                data-testid="tcg-direct-attack-btn"
                onClick={handleDirectAttack}
                className="min-h-[44px] px-5 py-2 rounded-xl bg-gradient-to-r from-rose-500 to-amber-500 hover:brightness-110 text-slate-950 text-base font-black shadow-lg shadow-rose-500/30 animate-pulse inline-flex items-center gap-2 transition"
              >
                <Sword className="w-5 h-5" />
                <span>Tấn Công Trực Tiếp LP Đối Thủ!</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            {Array.from({ length: TCG_MAX_BOARD_SLOTS }).map((_, slotIdx) => {
              const card = match.enemy.board[slotIdx];
              if (!card) {
                return (
                  <div
                    key={`e-empty-${slotIdx}`}
                    className="min-h-[138px] rounded-2xl border-2 border-dashed border-slate-800 bg-slate-900/30 flex items-center justify-center text-sm text-slate-500 font-medium"
                  >
                    Ô Trống
                  </div>
                );
              }

              const isTargetable = Boolean(selectedAttackerUid) && match.phase === 'PLAYER_TURN';
              return (
                <button
                  key={card.uid}
                  type="button"
                  onClick={() => handleAttackEnemyCard(card)}
                  disabled={!isTargetable}
                  className={`min-h-[138px] p-3.5 rounded-2xl border-2 text-left flex flex-col justify-between gap-2 transition ${
                    isTargetable
                      ? 'bg-rose-950/50 border-rose-400 hover:scale-[1.02] shadow-lg shadow-rose-500/25 ring-2 ring-rose-400/50'
                      : 'bg-slate-900 border-slate-700'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="w-11 h-11 rounded-xl flex items-center justify-center font-mono font-black text-xl text-slate-950 shrink-0"
                        style={{ backgroundColor: card.accentHex }}
                      >
                        {card.symbol}
                      </span>
                      <div className="min-w-0">
                        <div className="text-base font-extrabold text-white truncate">
                          {card.nameVi}
                        </div>
                        <div className="text-sm font-mono text-rose-300">
                          {isTargetable ? 'Nhấn để đánh!' : 'Địch'}
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-800 font-mono text-sm font-bold">
                    <span className="inline-flex items-center gap-1 text-amber-300">
                      <Sword className="w-4 h-4" />
                      {card.atk}
                    </span>
                    <span className="inline-flex items-center gap-1 text-emerald-300">
                      <Heart className="w-4 h-4" />
                      {card.hp}
                      {card.shield > 0 && (
                        <span className="text-cyan-300 ml-1">(+{card.shield})</span>
                      )}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* CENTER STATUS / REACTION BANNER */}
        {match.lastBanner && (
          <div
            className={`rounded-2xl border px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
              match.lastBanner.tone === 'amber'
                ? 'bg-amber-500/15 border-amber-400/50 text-amber-100'
                : match.lastBanner.tone === 'emerald'
                  ? 'bg-emerald-500/15 border-emerald-400/50 text-emerald-100'
                  : match.lastBanner.tone === 'rose'
                    ? 'bg-rose-500/15 border-rose-400/50 text-rose-100'
                    : 'bg-cyan-500/15 border-cyan-400/45 text-cyan-100'
            }`}
          >
            <div className="space-y-0.5">
              <div className="text-base font-extrabold">{match.lastBanner.title}</div>
              <div className="text-sm opacity-90">{match.lastBanner.detail}</div>
            </div>
            {match.lastBanner.equation && (
              <div className="px-3.5 py-1.5 rounded-xl bg-slate-950/90 border border-slate-700 font-mono text-base font-bold text-cyan-300 shrink-0">
                {match.lastBanner.equation}
              </div>
            )}
          </div>
        )}

        {/* PLAYER 5-SLOT BOARD */}
        <section aria-label="Sân nguyên tố của bạn" className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm font-bold uppercase tracking-wide text-cyan-300">
              Đội Hình Của Bạn ({match.player.board.length}/{TCG_MAX_BOARD_SLOTS})
            </span>
            <span className="text-sm text-slate-300">
              {selectedAttackerUid
                ? match.enemy.board.length > 0
                  ? '👉 Nhấn vào 1 thẻ địch phía trên để tấn công!'
                  : '👉 Nhấn nút "Tấn Công Trực Tiếp LP Đối Thủ" phía trên!'
                : 'Nhấn thẻ trên sân (chưa đánh) để tấn công, hoặc triệu hồi thẻ từ tay.'}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            {Array.from({ length: TCG_MAX_BOARD_SLOTS }).map((_, slotIdx) => {
              const card = match.player.board[slotIdx];
              if (!card) {
                return (
                  <div
                    key={`p-empty-${slotIdx}`}
                    className="min-h-[144px] rounded-2xl border-2 border-dashed border-slate-800 bg-slate-900/30 flex items-center justify-center text-sm text-slate-500 font-medium"
                  >
                    Ô Nguyên Tố {slotIdx + 1}
                  </div>
                );
              }

              const isSelected = selectedAttackerUid === card.uid;
              const isReacting = highlightedReactionUids.has(card.uid);
              const canAttack = match.phase === 'PLAYER_TURN' && !card.hasAttacked && !isAnimating;

              return (
                <button
                  key={card.uid}
                  type="button"
                  data-testid={`player-board-card-${slotIdx}`}
                  onClick={() => handleSelectPlayerBoardCard(card)}
                  disabled={!canAttack}
                  className={`min-h-[144px] p-3.5 rounded-2xl border-2 text-left flex flex-col justify-between gap-2 transition ${
                    isSelected
                      ? 'bg-cyan-950/70 border-cyan-300 ring-2 ring-cyan-400 shadow-lg shadow-cyan-500/30 scale-[1.02]'
                      : isReacting
                        ? 'bg-amber-950/35 border-amber-400 shadow-lg shadow-amber-500/20 animate-pulse'
                        : canAttack
                          ? 'bg-slate-900 border-emerald-500/60 hover:border-cyan-400'
                          : 'bg-slate-900/60 border-slate-800 opacity-75'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="w-11 h-11 rounded-xl flex items-center justify-center font-mono font-black text-xl text-slate-950 shrink-0"
                        style={{ backgroundColor: card.accentHex }}
                      >
                        {card.symbol}
                      </span>
                      <div className="min-w-0">
                        <div className="text-base font-extrabold text-white truncate">
                          {card.nameVi}
                        </div>
                        <div className="text-sm font-semibold">
                          {isSelected ? (
                            <span className="text-cyan-300">Đang chọn đánh</span>
                          ) : card.hasAttacked ? (
                            <span className="text-slate-400">Đã hành động</span>
                          ) : (
                            <span className="text-emerald-300">Sẵn sàng đánh</span>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-800 font-mono text-sm font-bold">
                    <span className="inline-flex items-center gap-1 text-amber-300">
                      <Sword className="w-4 h-4" />
                      {card.atk}
                    </span>
                    <span className="inline-flex items-center gap-1 text-emerald-300">
                      <Heart className="w-4 h-4" />
                      {card.hp}
                      {card.shield > 0 && (
                        <span className="inline-flex items-center gap-0.5 text-cyan-300 ml-1">
                          <Shield className="w-3.5 h-3.5" />+{card.shield}
                        </span>
                      )}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* FLOATING AUTO-DETECTED CHEMICAL REACTION ACTION BAR */}
        {availableReactions.length > 0 && (
          <section
            aria-label="Phản ứng hóa học sẵn sàng kích hoạt"
            className="rounded-2xl border-2 border-amber-400/70 bg-gradient-to-r from-amber-950/60 via-slate-900 to-cyan-950/60 p-4 space-y-3 shadow-xl shadow-amber-500/15"
          >
            <div className="flex items-center gap-2 text-base font-extrabold text-amber-200">
              <FlaskConical className="w-5 h-5 text-amber-300 shrink-0" />
              <span>Phản Ứng Hóa Học Sẵn Sàng! Nhấn để kích hoạt ngay:</span>
            </div>
            <div className="flex flex-wrap gap-2.5">
              {availableReactions.map((opt) => (
                <button
                  key={opt.recipe.id}
                  type="button"
                  data-testid={`tcg-reaction-${opt.recipe.id}`}
                  disabled={isAnimating}
                  onClick={() => handleTriggerReaction(opt.recipe.id)}
                  className="min-h-[48px] px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-cyan-400 hover:brightness-110 text-slate-950 text-base font-extrabold flex items-center gap-2.5 shadow-lg transition disabled:opacity-50"
                >
                  <Sparkles className="w-5 h-5 shrink-0" />
                  <span>
                    Kích Hoạt: {opt.recipe.titleVi} ({opt.recipe.shortEffectVi})
                  </span>
                  <span className="px-2 py-0.5 rounded-lg bg-slate-950/20 font-mono text-sm font-black">
                    {opt.recipe.energyCost} Mol
                  </span>
                </button>
              ))}
            </div>
          </section>
        )}
      </main>

      {/* =====================================================================
          3. BOTTOM PLAYER HUD + HAND + BIG END TURN BUTTON & TIMER
          ===================================================================== */}
      <footer className="bg-slate-900/95 border-t border-slate-800 px-3 sm:px-6 py-4 space-y-4 pb-safe">
        <div className="max-w-7xl mx-auto space-y-4">
          {/* Player LP + Energy Mol + Countdown Timer + End Turn */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            {/* Player LP Bar */}
            <div className="flex-1 max-w-md space-y-1">
              <div className="flex items-center justify-between text-sm font-bold">
                <span className="text-emerald-200">{match.player.name}</span>
                <span className="font-mono text-base text-emerald-300">
                  {match.player.lp.toLocaleString('vi-VN')} / {match.player.maxLp.toLocaleString('vi-VN')} LP
                </span>
              </div>
              <div className="h-4 w-full rounded-full bg-slate-950 border border-emerald-500/45 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-emerald-500 to-cyan-400 transition-all duration-300"
                  style={{ width: `${playerLpPct}%` }}
                />
              </div>
            </div>

            {/* Mol Chemical Energy Bar */}
            <div className="flex items-center gap-3 px-4 py-2.5 rounded-xl bg-slate-950 border border-cyan-500/40">
              <Zap className="w-5 h-5 text-cyan-300 shrink-0" />
              <span className="text-base font-mono font-extrabold text-cyan-200 whitespace-nowrap">
                Năng Lượng: {match.player.energy} / {match.player.maxEnergy} Mol
              </span>
              <div className="hidden sm:flex items-center gap-1">
                {Array.from({ length: match.player.maxEnergy }).map((_, i) => (
                  <span
                    key={i}
                    className={`w-3 h-3 rounded-full ${
                      i < match.player.energy ? 'bg-cyan-400 shadow-sm shadow-cyan-400' : 'bg-slate-700'
                    }`}
                  />
                ))}
              </div>
            </div>

            {/* Turn Countdown Timer + Big End Turn Button */}
            <div className="flex items-center gap-3">
              <div
                className={`min-h-[48px] px-3.5 rounded-xl border font-mono text-base font-extrabold flex items-center gap-2 ${
                  turnSeconds <= 10 && match.phase === 'PLAYER_TURN'
                    ? 'bg-rose-500/20 border-rose-400 text-rose-200 animate-pulse'
                    : 'bg-slate-950 border-slate-700 text-slate-200'
                }`}
              >
                <Clock className="w-5 h-5" />
                <span>{match.phase === 'PLAYER_TURN' ? `${turnSeconds}s` : 'Địch...'}</span>
              </div>

              <button
                type="button"
                data-testid="tcg-end-turn-btn"
                disabled={match.phase !== 'PLAYER_TURN' || isAnimating || Boolean(match.winner)}
                onClick={handleEndTurn}
                data-ux-tip="Kết thúc lượt (E hoặc Space)"
                title="Kết thúc lượt hiện tại (Phím tắt: E hoặc Space)"
                className="min-h-[52px] px-6 py-2.5 rounded-xl bg-gradient-to-r from-cyan-400 to-sky-500 hover:brightness-110 disabled:opacity-45 text-slate-950 text-base font-black shadow-lg shadow-cyan-500/25 transition whitespace-nowrap"
              >
                {match.phase === 'PLAYER_TURN' ? 'Kết Thúc Lượt [E]' : 'Đang Lượt Địch...'}
              </button>
            </div>
          </div>

          {/* Player Hand Cards */}
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm font-semibold text-slate-300">
              <span>Bài Trên Tay ({match.player.hand.length}) — Nhấn vào thẻ đủ Mol để triệu hồi ngay:</span>
              <span className="text-xs font-mono text-cyan-300/90">
                ← → Chọn thẻ • Enter Triệu hồi • R Phản ứng • E/Space Qua lượt • Shift+Lăn cuộn ngang
              </span>
            </div>
            <div ref={handStripRef} className="flex items-stretch gap-3 overflow-x-auto pb-1">
              {match.player.hand.map((card, handIdx) => {
                const canSummon =
                  match.phase === 'PLAYER_TURN' &&
                  !isAnimating &&
                  match.player.energy >= card.cost &&
                  match.player.board.length < TCG_MAX_BOARD_SLOTS;
                const isReacting = highlightedReactionUids.has(card.uid);
                const isKeyFocused = focusedHandIdx === handIdx;

                return (
                  <button
                    key={card.uid}
                    type="button"
                    data-testid={`hand-card-${card.symbol}`}
                    disabled={!canSummon}
                    onClick={() => handleSummon(card)}
                    className={`min-w-[168px] max-w-[190px] shrink-0 p-3.5 rounded-2xl border-2 text-left flex flex-col justify-between gap-2 transition ${
                      isKeyFocused
                        ? 'bg-cyan-950/60 border-cyan-300 ring-2 ring-cyan-400 -translate-y-1 shadow-lg shadow-cyan-500/30'
                        : isReacting
                          ? 'bg-amber-950/35 border-amber-400 hover:-translate-y-1 shadow-lg shadow-amber-500/20'
                          : canSummon
                            ? 'bg-slate-950 border-cyan-500/60 hover:border-cyan-300 hover:-translate-y-1 shadow-md'
                            : 'bg-slate-950/50 border-slate-800 opacity-55'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span
                        className="w-11 h-11 rounded-xl flex items-center justify-center font-mono font-black text-xl text-slate-950 shrink-0"
                        style={{ backgroundColor: card.accentHex }}
                      >
                        {card.symbol}
                      </span>
                      <span className="px-2.5 py-1 rounded-lg bg-cyan-500/20 border border-cyan-400/50 font-mono text-sm font-black text-cyan-200">
                        {card.cost} Mol
                      </span>
                    </div>

                    <div>
                      <div className="text-base font-extrabold text-white truncate">
                        {card.nameVi}
                      </div>
                      <div className="text-sm text-slate-300 line-clamp-2 leading-snug mt-0.5">
                        {card.hintVi}
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-slate-800 font-mono text-sm font-bold">
                      <span className="text-amber-300">ATK {card.atk}</span>
                      <span className="text-emerald-300">HP {card.maxHp}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </footer>

      {/* =====================================================================
          EXIT MATCH CONFIRMATION MODAL (Portal + High Contrast)
          ===================================================================== */}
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
                Thoát sớm sẽ kết thúc trận đấu hiện tại và không nhận thưởng thắng.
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

      {/* =====================================================================
          END-OF-MATCH SUMMARY MODAL (Portal + DB Reward Persistence)
          ===================================================================== */}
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

          {/* Match Stats */}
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

          {/* Real Persisted Rewards */}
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

          {/* 2 Clear Action Buttons */}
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
