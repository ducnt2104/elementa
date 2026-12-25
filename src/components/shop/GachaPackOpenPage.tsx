// src/components/shop/GachaPackOpenPage.tsx
// AAA Full-Screen Dedicated Pack Opening Route (/rewards/open)
// Zero-scroll `h-[100dvh] w-screen overflow-hidden` cinematic stage inspired by Genshin Impact & Hearthstone:
// - Stage 1 (Anticipation ~1.25s): Center Atomic Core + stacked cards shaking & pulsing with 4-corner energy siphon tinted by highest rarity
// - Stage 2 (Big Bang ~0.62s): Flash + camera shake + shockwave + 160+ sparks + 5 cards arcing into balanced 1-row grid
// - Stage 3 (Reveal): 3D hover tilt + rarity edge glow + 180deg rotateY flip + 0.2s dramatic pause/lightning pillar for Epic/Legendary + Domino "Mở Tất Cả"
// - Stage 4 (Post-Reveal): Smooth slide-up CTA bar with "Mở Tiếp (150 ELC)" seamless gather-and-replay loop & "Hoàn Tất & Thu Thập"

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  GACHA_TIMINGS,
  GachaPackOpenSession,
  GachaStage,
  RARITY_RANK,
  getGachaPaletteForRarity,
  getHighestRarityInPack,
  getVisibleBatchIndices,
  isHighDramaRarity,
} from '../../domain/gachaChoreography';
import { UNIFIED_ECONOMY_PRICES } from '../../domain/currencySystem';
import type { PlayableCardDef } from '../../domain/cardGameTypes';
import { GachaCanvasVfx, GachaCanvasVfxHandle } from './GachaCanvasVfx';
import { GachaRevealCard } from './GachaRevealCard';
import { CardIllustration } from '../../assets/svg/CardIllustrations';
import { CardDetailModal } from '../cards/CardDetailModal';
import { sound } from '../../audio/soundEngine';
import {
  AlertTriangle,
  Atom,
  CheckCircle2,
  Coins,
  FastForward,
  LayoutGrid,
  Layers,
  Lock,
  RotateCw,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';

// Procedural Web Audio API Synthesizer for AAA Gacha SFX (zero external mp3 dependency)
function createGachaSynth() {
  let ctx: AudioContext | null = null;
  let muted = false;

  const ensureCtx = (): AudioContext | null => {
    if (muted || typeof window === 'undefined') return null;
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    if (!ctx) ctx = new Ctor();
    if (ctx.state === 'suspended') void ctx.resume().catch(() => {});
    return ctx;
  };

  return {
    setMuted(m: boolean) {
      muted = m;
    },
    playCapacitorRise() {
      const c = ensureCtx();
      if (!c) return;
      const now = c.currentTime;
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(140, now);
      osc.frequency.exponentialRampToValueAtTime(760, now + 1.15);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.08, now + 0.9);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 1.2);
      osc.connect(gain).connect(c.destination);
      osc.start(now);
      osc.stop(now + 1.22);
    },
    playBigBangBoom() {
      const c = ensureCtx();
      if (!c) return;
      const now = c.currentTime;
      const sub = c.createOscillator();
      const g = c.createGain();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(135, now);
      sub.frequency.exponentialRampToValueAtTime(34, now + 0.55);
      g.gain.setValueAtTime(0.28, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.6);
      sub.connect(g).connect(c.destination);
      sub.start(now);
      sub.stop(now + 0.62);
    },
    playFlipChime(highDrama: boolean) {
      const c = ensureCtx();
      if (!c) return;
      const now = c.currentTime;
      const freqs = highDrama ? [523.25, 659.25, 783.99, 1046.5, 1318.5] : [587.33, 880];
      freqs.forEach((f, idx) => {
        const osc = c.createOscillator();
        const g = c.createGain();
        osc.type = highDrama ? 'triangle' : 'sine';
        const t = now + idx * 0.045;
        osc.frequency.setValueAtTime(f, t);
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(highDrama ? 0.11 : 0.06, t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.001, t + (highDrama ? 0.65 : 0.24));
        osc.connect(g).connect(c.destination);
        osc.start(t);
        osc.stop(t + (highDrama ? 0.7 : 0.26));
      });
    },
    dispose() {
      if (ctx) {
        void ctx.close().catch(() => {});
        ctx = null;
      }
    },
  };
}

export interface GachaPackOpenPageProps {
  session: GachaPackOpenSession;
  elcBalance: number;
  atmBalance: number;
  onOpenNextPack: (
    session: GachaPackOpenSession,
  ) => { ok: true; nextSession: GachaPackOpenSession } | { ok: false; error: string };
  onCompleteAndReturn: () => void;
}

export const GachaPackOpenPage: React.FC<GachaPackOpenPageProps> = ({
  session,
  elcBalance,
  atmBalance,
  onOpenNextPack,
  onCompleteAndReturn,
}) => {
  const vfxRef = useRef<GachaCanvasVfxHandle | null>(null);
  const timersRef = useRef<number[]>([]);
  const synthRef = useRef<ReturnType<typeof createGachaSynth> | null>(null);

  const [stage, setStage] = useState<GachaStage>('ANTICIPATION');
  const [burstEntered, setBurstEntered] = useState<boolean>(false);
  const [showFlash, setShowFlash] = useState<boolean>(false);
  const [cameraShake, setCameraShake] = useState<boolean>(false);
  const [revealedSet, setRevealedSet] = useState<Set<number>>(() => new Set());
  const [chargingSet, setChargingSet] = useState<Set<number>>(() => new Set());
  const [fakeoutStage, setFakeoutStage] = useState<{
    cardIdx: number;
    tier: 'BLUE_CRACK' | 'VIOLET_SURGE' | 'GOLD_SHATTER';
    finalLabel: string;
  } | null>(null);
  const [batchIndex, setBatchIndex] = useState<number>(0);
  const [showFullSummary, setShowFullSummary] = useState<boolean>(false);
  const [sfxMuted, setSfxMuted] = useState<boolean>(false);
  const [inspectCard, setInspectCard] = useState<PlayableCardDef | null>(null);
  const [errorNotice, setErrorNotice] = useState<string | null>(null);

  useEffect(() => {
    const synth = createGachaSynth();
    synthRef.current = synth;
    return () => {
      synth.dispose();
      synthRef.current = null;
    };
  }, []);

  useEffect(() => {
    synthRef.current?.setMuted(sfxMuted);
  }, [sfxMuted]);

  const clearAllTimers = useCallback(() => {
    for (const id of timersRef.current) {
      window.clearTimeout(id);
    }
    timersRef.current = [];
  }, []);

  const schedule = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      timersRef.current = timersRef.current.filter((t) => t !== id);
      fn();
    }, ms);
    timersRef.current.push(id);
    return id;
  }, []);

  // Highest rarity determines anticipation aura & Big Bang flash palette
  const highestRarity = useMemo(() => getHighestRarityInPack(session.cards), [session.cards]);
  const packPalette = useMemo(() => getGachaPaletteForRarity(highestRarity), [highestRarity]);

  const totalBatches = Math.max(1, Math.ceil(session.cards.length / 5));
  const visibleIndices = useMemo(
    () => getVisibleBatchIndices(session.cards.length, batchIndex, 5),
    [session.cards.length, batchIndex],
  );

  const revealedCount = revealedSet.size;
  const totalCards = session.cards.length;
  const isMultiPackPull = totalCards > 5;
  const allCurrentBatchRevealed =
    visibleIndices.length > 0 && visibleIndices.every((idx) => revealedSet.has(idx));
  const allPackCardsRevealed = totalCards > 0 && revealedCount >= totalCards;

  const newCardIndexSet = useMemo(
    () => new Set<number>(session.newCardIndices ?? []),
    [session.newCardIndices],
  );

  // Sorted full summary items (Mythic -> Ultra -> SR -> Rare -> Common) for mandatory 50-card overview
  const sortedSummaryEntries = useMemo(() => {
    return session.cards
      .map((card, idx) => ({
        card,
        idx,
        isNew: newCardIndexSet.has(idx),
        dupAtm: session.duplicateAtmByIndex[idx] || 0,
      }))
      .sort((a, b) => {
        const rankDiff = (RARITY_RANK[b.card.rarity] ?? 1) - (RARITY_RANK[a.card.rarity] ?? 1);
        if (rankDiff !== 0) return rankDiff;
        if (a.isNew !== b.isNew) return a.isNew ? -1 : 1;
        return a.idx - b.idx;
      });
  }, [session.cards, session.duplicateAtmByIndex, newCardIndexSet]);

  // Automatically open full 50-card summary once all 50/50 cards are revealed
  useEffect(() => {
    if (isMultiPackPull && allPackCardsRevealed && stage === 'REVEAL') {
      setShowFullSummary(true);
    }
  }, [isMultiPackPull, allPackCardsRevealed, stage]);

  const nextPullCostElc =
    session.pullCount === 10
      ? UNIFIED_ECONOMY_PRICES.BOOSTER_PACK_10X_ELC
      : UNIFIED_ECONOMY_PRICES.BOOSTER_PACK_1X_ELC;

  // Trigger Stage 2 (Big Bang) -> Stage 3 (Reveal)
  const triggerBigBangPhase = useCallback(() => {
    setStage('BIG_BANG');
    setShowFlash(true);
    setCameraShake(true);
    sound.playExplosion();
    synthRef.current?.playBigBangBoom();
    vfxRef.current?.triggerBigBang(packPalette);

    // Let cards fly outward from center on the very next frame
    requestAnimationFrame(() => {
      setBurstEntered(true);
    });

    schedule(() => {
      setShowFlash(false);
      setCameraShake(false);
      setStage('REVEAL');
    }, GACHA_TIMINGS.BIG_BANG_MS);
  }, [packPalette, schedule]);

  // Run Stage 1 Anticipation whenever a new session starts (initial mount OR "Mở Tiếp")
  useEffect(() => {
    clearAllTimers();
    setStage('ANTICIPATION');
    setBurstEntered(false);
    setShowFlash(false);
    setCameraShake(false);
    setRevealedSet(new Set());
    setChargingSet(new Set());
    setFakeoutStage(null);
    setBatchIndex(0);
    setShowFullSummary(false);
    setInspectCard(null);
    setErrorNotice(null);

    // Escalating Anticipation Heartbeats + Procedural Web Audio Capacitor Rise
    synthRef.current?.playCapacitorRise();
    sound.playPackHeartbeat(0.35);
    schedule(() => sound.playPackHeartbeat(0.65), 420);
    schedule(() => sound.playPackHeartbeat(0.95), 860);

    // Automatic Big Bang detonation at ~1.25s
    schedule(() => {
      triggerBigBangPhase();
    }, GACHA_TIMINGS.ANTICIPATION_MS);

    return () => {
      clearAllTimers();
    };
  }, [session.sessionId, clearAllTimers, schedule, triggerBigBangPhase]);

  // Flip a single card with Epic/Legendary 0.2s dramatic pause + Genshin vertical light beam
  const flipCardAtIndex = useCallback(
    (cardIdx: number, screenX?: number, screenY?: number) => {
      if (stage !== 'REVEAL') return;
      const card = session.cards[cardIdx];
      if (!card) return;
      if (revealedSet.has(cardIdx) || chargingSet.has(cardIdx)) return;

      const fxX = screenX ?? window.innerWidth * ((0.16 + (cardIdx % 5) * 0.17));
      const fxY = screenY ?? window.innerHeight * 0.48;

      if (isHighDramaRarity(card.rarity)) {
        // 3-Stage Surprise Fake-Out Upgrade (Blue Crystal Cracks -> Violet Surge -> Golden Lightning Shatter!)
        setChargingSet((prev) => {
          const next = new Set(prev);
          next.add(cardIdx);
          return next;
        });

        const isUltraOrMythic = card.rarity === 'ULTRA_RARE' || card.rarity === 'SECRET_RARE';
        const finalLabel = card.rarity === 'SECRET_RARE' ? 'THẦN THOẠI (MYTHIC)!' : 'HUYỀN THOẠI (ULTRA)!';

        if (isUltraOrMythic) {
          // Stage 1: Blue crystal starts cracking
          setFakeoutStage({ cardIdx, tier: 'BLUE_CRACK', finalLabel });
          sound.playPackHeartbeat(0.75);
          vfxRef.current?.triggerCardRevealBurst(fxX, fxY, 'RARE');

          // Stage 2: Cracks explode into Violet Epic surge
          schedule(() => {
            setFakeoutStage({ cardIdx, tier: 'VIOLET_SURGE', finalLabel });
            sound.playFakeoutShatter();
            vfxRef.current?.triggerCardRevealBurst(fxX, fxY, 'SUPER_RARE');
          }, 260);

          // Stage 3: Golden Lightning strikes & shatters into Legendary/Mythic!
          schedule(() => {
            setFakeoutStage({ cardIdx, tier: 'GOLD_SHATTER', finalLabel });
            setCameraShake(true);
            sound.playExplosion();
            vfxRef.current?.triggerCardRevealBurst(fxX, fxY, card.rarity);
          }, 540);

          schedule(() => {
            setCameraShake(false);
            setFakeoutStage(null);
            setChargingSet((prev) => {
              const next = new Set(prev);
              next.delete(cardIdx);
              return next;
            });
            setRevealedSet((prev) => {
              const next = new Set(prev);
              next.add(cardIdx);
              return next;
            });
            sound.playVictory();
            synthRef.current?.playFlipChime(true);
          }, 860);
        } else {
          sound.playFakeoutShatter();
          vfxRef.current?.triggerCardRevealBurst(fxX, fxY, card.rarity);
          schedule(() => {
            setChargingSet((prev) => {
              const next = new Set(prev);
              next.delete(cardIdx);
              return next;
            });
            setRevealedSet((prev) => {
              const next = new Set(prev);
              next.add(cardIdx);
              return next;
            });
            sound.playVictory();
            synthRef.current?.playFlipChime(true);
          }, GACHA_TIMINGS.DRAMATIC_PREFLIP_MS);
        }
      } else {
        sound.playCardSelect();
        synthRef.current?.playFlipChime(false);
        vfxRef.current?.triggerCardRevealBurst(fxX, fxY, card.rarity);
        setRevealedSet((prev) => {
          const next = new Set(prev);
          next.add(cardIdx);
          return next;
        });
      }
    },
    [stage, session.cards, revealedSet, chargingSet, schedule],
  );

  // Domino "Mở Tất Cả" cascade (stagger 120ms per card on current row, plus reveal any hidden 10x batches)
  const handleRevealAllDomino = useCallback(() => {
    if (stage !== 'REVEAL') return;
    const unflippedVisible = visibleIndices.filter(
      (idx) => !revealedSet.has(idx) && !chargingSet.has(idx),
    );

    if (unflippedVisible.length === 0) {
      // If 10x pull still has unrevealed cards on other pages, reveal all silently & celebrate
      if (revealedSet.size < session.cards.length) {
        sound.playVictory();
        setRevealedSet(new Set(session.cards.map((_, i) => i)));
      }
      return;
    }

    unflippedVisible.forEach((cardIdx, order) => {
      schedule(() => {
        const slotEl = document.querySelector<HTMLElement>(
          `[data-testid="gacha-card-slot-${cardIdx % 5}"]`,
        );
        const rect = slotEl?.getBoundingClientRect();
        const cx = rect ? rect.left + rect.width / 2 : window.innerWidth * (0.16 + (cardIdx % 5) * 0.17);
        const cy = rect ? rect.top + rect.height / 2 : window.innerHeight * 0.48;
        const card = session.cards[cardIdx];
        if (!card) return;

        if (isHighDramaRarity(card.rarity)) {
          sound.playFakeoutShatter();
        } else {
          sound.playCardSelect();
        }
        vfxRef.current?.triggerCardRevealBurst(cx, cy, card.rarity);
        setRevealedSet((prev) => {
          const next = new Set(prev);
          next.add(cardIdx);
          return next;
        });
      }, order * GACHA_TIMINGS.DOMINO_STAGGER_MS);
    });

    // If this is a 10-pack pull, also mark remaining pages revealed right after the domino row finishes
    if (session.cards.length > 5) {
      schedule(() => {
        setRevealedSet(new Set(session.cards.map((_, i) => i)));
      }, unflippedVisible.length * GACHA_TIMINGS.DOMINO_STAGGER_MS + 180);
    }
  }, [stage, visibleIndices, revealedSet, chargingSet, session.cards, schedule]);

  // Skip Anticipation / Big Bang directly to Reveal Stage (or domino reveal if already in Reveal)
  const handleSkip = useCallback(() => {
    sound.playUiClick();
    if (stage === 'ANTICIPATION' || stage === 'BIG_BANG') {
      clearAllTimers();
      setShowFlash(false);
      setCameraShake(false);
      setBurstEntered(true);
      setStage('REVEAL');
      vfxRef.current?.triggerBigBang(packPalette);
    } else if (stage === 'REVEAL' && !allPackCardsRevealed) {
      handleRevealAllDomino();
    }
  }, [stage, clearAllTimers, packPalette, allPackCardsRevealed, handleRevealAllDomino]);

  // Stage 4 -> Gather 5 cards back to center -> Seamlessly start Stage 1 for next pack!
  // LOCKED until ALL cards in the pull (e.g. 50/50) have been revealed!
  const handleOpenNextLoop = useCallback(() => {
    if (stage !== 'REVEAL') return;
    if (!allPackCardsRevealed) {
      sound.playErrorFizzle();
      setErrorNotice(`Hãy mở và xem hết ${totalCards} lá trước khi mở tiếp!`);
      schedule(() => setErrorNotice(null), 3000);
      return;
    }
    if (elcBalance < nextPullCostElc) {
      sound.playErrorFizzle();
      setErrorNotice(
        `Không đủ ELC! Cần ${nextPullCostElc.toLocaleString('vi-VN')} ELC (Hiện có: ${elcBalance.toLocaleString('vi-VN')} ELC).`,
      );
      schedule(() => setErrorNotice(null), 3500);
      return;
    }

    sound.playCardSelect();
    clearAllTimers();
    setStage('GATHERING');
    vfxRef.current?.triggerGatherSwirl(packPalette);

    schedule(() => {
      const result = onOpenNextPack(session);
      if (!result.ok) {
        sound.playErrorFizzle();
        setStage('REVEAL');
        setErrorNotice(result.error);
        schedule(() => setErrorNotice(null), 3500);
      }
      // If ok, parent updates `session` with new `sessionId`, triggering Stage 1 cleanly!
    }, GACHA_TIMINGS.GATHER_MS);
  }, [
    stage,
    allPackCardsRevealed,
    totalCards,
    elcBalance,
    nextPullCostElc,
    clearAllTimers,
    packPalette,
    schedule,
    onOpenNextPack,
    session,
  ]);

  // Keyboard Ergonomics: Space (Skip / Mở Tất Cả), Escape (Close detail or Return)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (inspectCard) {
          setInspectCard(null);
        } else {
          onCompleteAndReturn();
        }
      } else if (e.code === 'Space') {
        e.preventDefault();
        if (stage === 'ANTICIPATION' || stage === 'BIG_BANG') {
          handleSkip();
        } else if (stage === 'REVEAL' && !allCurrentBatchRevealed) {
          handleRevealAllDomino();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [inspectCard, stage, allCurrentBatchRevealed, handleSkip, handleRevealAllDomino, onCompleteAndReturn]);

  // Lock body scroll strictly while on /rewards/open
  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, []);

  const showPostRevealActions =
    stage === 'REVEAL' && (allCurrentBatchRevealed || allPackCardsRevealed);

  return (
    <div
      data-testid="gacha-pack-open-page"
      className={`fixed inset-0 h-[100dvh] w-screen overflow-hidden flex flex-col items-center justify-between bg-[#020617] text-slate-100 select-none z-[60] ${
        cameraShake ? 'gacha-camera-shake' : ''
      }`}
    >
      {/* 1. 60FPS HTML5 Canvas Quantum Backdrop & Particle Engine */}
      <GachaCanvasVfx ref={vfxRef} stage={stage} palette={packPalette} />

      {/* 2. Big Bang Screen Flash Overlay */}
      {showFlash && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-40 gacha-flash-burst"
          style={{ background: packPalette.flashBg }}
        />
      )}

      {/* 2B. 3-Stage Surprise Fake-Out Upgrade Banner (Blue Crack -> Violet Surge -> Gold Lightning!) */}
      {fakeoutStage && (
        <div
          aria-live="polite"
          className="pointer-events-none fixed inset-0 z-40 flex items-center justify-center p-4"
        >
          <div
            className={`px-6 py-4 rounded-3xl border-2 backdrop-blur-xl text-center shadow-2xl transition-all duration-150 ${
              fakeoutStage.tier === 'BLUE_CRACK'
                ? 'bg-sky-950/90 border-sky-400 text-sky-200 scale-95'
                : fakeoutStage.tier === 'VIOLET_SURGE'
                  ? 'bg-fuchsia-950/95 border-fuchsia-400 text-fuchsia-100 scale-105 shadow-[0_0_45px_rgba(217,70,239,0.65)]'
                  : 'bg-amber-950/95 border-amber-300 text-amber-100 scale-110 shadow-[0_0_70px_rgba(251,191,36,0.85)]'
            }`}
          >
            <div className="text-xs font-mono font-black uppercase tracking-[0.25em]">
              {fakeoutStage.tier === 'BLUE_CRACK'
                ? 'VỎ TINH THỂ ĐANG NỨT VỠ...'
                : fakeoutStage.tier === 'VIOLET_SURGE'
                  ? '⚡ BÙNG NĂNG LƯỢNG SỬ THI!'
                  : '⚡⚡ ĐỘT PHÁ NÂNG HẠNG THÀNH CÔNG! ⚡⚡'}
            </div>
            <div className="text-xl sm:text-2xl font-black text-white mt-1">
              {fakeoutStage.tier === 'BLUE_CRACK'
                ? 'Phát hiện dao động bất thường!'
                : fakeoutStage.tier === 'VIOLET_SURGE'
                  ? 'Sét Hoàng Kim Đang Giáng Xuống!'
                  : fakeoutStage.finalLabel}
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          TOP HEADER BAR (Pack Info | Live ELC/ATM Wallet | Skip / Close)
          ===================================================================== */}
      <header className="relative z-30 w-full max-w-6xl px-4 sm:px-6 pt-3 sm:pt-5 flex items-center justify-between gap-3 shrink-0">
        {/* Left: Pack Title & Rarity Tier Pill */}
        <div className="min-w-0 flex items-center gap-2.5 sm:gap-3">
          <div className="hidden sm:flex w-10 h-10 rounded-xl bg-slate-900/90 border border-slate-700 items-center justify-center shrink-0 shadow-lg">
            <Sparkles className="w-5 h-5" style={{ color: packPalette.primaryHex }} />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2 py-0.5 rounded-md bg-fuchsia-500/20 border border-fuchsia-400/50 text-fuchsia-200 font-mono text-xs font-extrabold whitespace-nowrap">
                {session.pullCount === 1 ? '1 GÓI • 5 LÁ' : `10 GÓI • ${totalCards} LÁ`}
              </span>
              {stage !== 'ANTICIPATION' && (
                <span
                  className={`hidden md:inline-block px-2 py-0.5 rounded-md font-mono text-xs whitespace-nowrap ${packPalette.badgeClass}`}
                >
                  Đỉnh Gói: {packPalette.labelVi}
                </span>
              )}
            </div>
            <h1 className="font-serif font-black text-base sm:text-xl text-white truncate mt-0.5">
              {session.packName}
            </h1>
          </div>
        </div>

        {/* Right: Live Unified ELC / ATM Wallet + Skip / Exit */}
        <div className="flex items-center gap-2 shrink-0">
          <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-950/85 border border-slate-700/80 backdrop-blur-md font-mono text-xs sm:text-sm font-bold tabular-nums">
            <span className="inline-flex items-center gap-1 text-amber-300">
              <Coins className="w-4 h-4 text-amber-400" />
              {Math.max(0, Math.floor(elcBalance)).toLocaleString('vi-VN')} ELC
            </span>
            <span className="w-px h-4 bg-slate-700" aria-hidden="true" />
            <span className="inline-flex items-center gap-1 text-cyan-300">
              <Atom className="w-4 h-4 text-cyan-400" />
              {Math.max(0, Math.floor(atmBalance)).toLocaleString('vi-VN')} ATM
            </span>
          </div>

          <button
            type="button"
            onClick={() => setSfxMuted((m) => !m)}
            aria-label={sfxMuted ? 'Bật âm thanh mở rương' : 'Tắt âm thanh mở rương'}
            title={sfxMuted ? 'Bật âm thanh' : 'Tắt âm thanh'}
            className="min-w-[42px] min-h-[42px] rounded-xl border border-slate-700 bg-slate-900/90 hover:bg-slate-800 text-slate-200 flex items-center justify-center transition"
          >
            {sfxMuted ? <VolumeX className="w-4 h-4 text-rose-300" /> : <Volume2 className="w-4 h-4 text-cyan-300" />}
          </button>

          {stage === 'ANTICIPATION' || stage === 'BIG_BANG' ? (
            <button
              type="button"
              data-testid="gacha-skip-btn"
              onClick={handleSkip}
              className="min-h-[42px] px-3.5 rounded-xl border border-slate-600/80 bg-slate-900/85 hover:bg-slate-800 hover:border-cyan-400 text-slate-100 text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 backdrop-blur-md transition"
            >
              <FastForward className="w-4 h-4 text-cyan-300" />
              <span>Bỏ qua</span>
            </button>
          ) : (
            <div className="flex items-center gap-2">
              {isMultiPackPull && allPackCardsRevealed && (
                <button
                  type="button"
                  data-testid="gacha-toggle-summary-btn"
                  onClick={() => {
                    sound.playUiClick();
                    setShowFullSummary((v) => !v);
                  }}
                  className="min-h-[42px] px-3.5 rounded-xl border border-cyan-400/50 bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-200 text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 transition"
                >
                  <LayoutGrid className="w-4 h-4" />
                  <span>{showFullSummary ? 'Xem Từng Gói (5)' : `Tổng Kết ${totalCards} Lá`}</span>
                </button>
              )}

              {!allPackCardsRevealed && (
                <button
                  type="button"
                  data-testid="gacha-reveal-all-btn"
                  onClick={handleRevealAllDomino}
                  className="min-h-[42px] px-3.5 sm:px-4 rounded-xl bg-gradient-to-r from-amber-400 to-orange-400 hover:brightness-110 text-slate-950 text-xs sm:text-sm font-black inline-flex items-center gap-1.5 shadow-lg shadow-amber-500/25 transition"
                >
                  <RotateCw className="w-4 h-4" />
                  <span>Mở Tất Cả ({totalCards})</span>
                </button>
              )}

              <button
                type="button"
                onClick={onCompleteAndReturn}
                aria-label="Đóng và quay về Cửa Hàng"
                title="Quay lại /rewards (Esc)"
                className="min-w-[42px] min-h-[42px] rounded-xl border border-slate-700 bg-slate-900/90 hover:bg-slate-800 text-slate-200 flex items-center justify-center transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          )}
        </div>
      </header>

      {/* Error Toast (e.g. Insufficient ELC on "Mở Tiếp") */}
      {errorNotice && (
        <div
          role="alert"
          className="fixed top-20 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-xl bg-rose-950/95 border border-rose-400/70 text-rose-100 text-sm font-bold flex items-center gap-2 shadow-2xl animate-slideDown"
        >
          <AlertTriangle className="w-4 h-4 text-rose-300 shrink-0" />
          <span>{errorNotice}</span>
        </div>
      )}

      {/* =====================================================================
          CENTER CINEMATIC STAGE (Stage 1 Atomic Core OR Stage 2-4 5-Card Row)
          ===================================================================== */}
      <main className="relative z-20 flex-1 w-full flex flex-col items-center justify-center px-3 sm:px-6 min-h-0">
        {stage === 'ANTICIPATION' ? (
          /* STAGE 1: TỤ NĂNG LƯỢNG & RUNG LẮC LÕI NGUYÊN TỬ */
          <div
            data-testid="gacha-stage-anticipation"
            onClick={handleSkip}
            className="relative flex flex-col items-center justify-center gap-6 cursor-pointer"
          >
            <div className="relative w-52 h-52 sm:w-64 sm:h-64 flex items-center justify-center gacha-core-shake">
              {/* Outer Pulsing Energy Halo */}
              <div
                className="absolute inset-0 rounded-full blur-3xl opacity-80"
                style={{
                  background: packPalette.isPrismatic
                    ? 'conic-gradient(from 0deg, #fbbf24, #f472b6, #22d3ee, #a855f7, #fbbf24)'
                    : `radial-gradient(circle, ${packPalette.primaryHex}, transparent 70%)`,
                }}
              />

              {/* Rotating Quantum Orbital Rings */}
              <div
                className="absolute inset-2 rounded-full border-2 border-dashed gacha-orbit-slow"
                style={{ borderColor: packPalette.primaryHex }}
              />
              <div
                className="absolute inset-7 rounded-full border-2 gacha-orbit-reverse"
                style={{ borderColor: packPalette.secondaryHex }}
              />

              {/* Stacked 5 Face-Down Card Silhouettes Behind Core */}
              {[-2, -1, 0, 1, 2].map((idx) => (
                <div
                  key={idx}
                  aria-hidden="true"
                  style={{
                    transform: `rotate(${idx * 7}deg) translateY(${Math.abs(idx) * 2}px)`,
                    borderColor: packPalette.primaryHex,
                  }}
                  className="absolute w-24 sm:w-28 aspect-[5/7] rounded-xl border bg-slate-950/90 shadow-xl"
                />
              ))}

              {/* Central Quantum Atomic Core */}
              <div
                className="relative z-10 w-24 h-24 sm:w-28 sm:h-28 rounded-full border-2 bg-slate-950/90 flex items-center justify-center shadow-2xl"
                style={{
                  borderColor: '#ffffff',
                  boxShadow: `0 0 42px ${packPalette.primaryHex}, inset 0 0 24px ${packPalette.primaryHex}`,
                }}
              >
                <Atom
                  className="w-12 h-12 sm:w-14 sm:h-14 animate-spin"
                  style={{
                    color: packPalette.primaryHex,
                    animationDuration: '1.6s',
                  }}
                />
              </div>
            </div>

            <div className="text-center space-y-1">
              <div
                className="font-mono text-sm sm:text-base font-black uppercase tracking-[0.22em] animate-pulse"
                style={{ color: packPalette.primaryHex }}
              >
                ĐANG TỤ NĂNG LƯỢNG LƯỢNG TỬ...
              </div>
              <p className="text-xs sm:text-sm text-slate-400">
                Nhấn bất kỳ đâu hoặc bấm Space để bỏ qua
              </p>
            </div>
          </div>
        ) : showFullSummary && isMultiPackPull && allPackCardsRevealed ? (
          /* MANDATORY FULL 50-CARD SUMMARY GRID (Sorted Mythic -> Ultra -> SR -> Rare -> Common) */
          <div
            data-testid="gacha-full-summary-grid"
            className="w-full max-w-6xl h-full max-h-[68vh] rounded-2xl border border-cyan-500/35 bg-slate-950/90 backdrop-blur-md p-3 sm:p-4 flex flex-col gap-3 shadow-2xl overflow-hidden"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2 shrink-0">
              <div className="flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-amber-300" />
                <h2 className="text-sm sm:text-base font-black text-white">
                  Tổng Kết Đầy Đủ {totalCards} Lá Bài (Xếp theo Độ Hiếm)
                </h2>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
                <span className="px-2.5 py-1 rounded-lg bg-amber-500/15 border border-amber-400/40 text-amber-200 font-bold">
                  Mới: {newCardIndexSet.size} lá
                </span>
                {session.totalAtmGained > 0 && (
                  <span className="px-2.5 py-1 rounded-lg bg-cyan-500/15 border border-cyan-400/40 text-cyan-200 font-bold">
                    Trùng quy đổi: +{session.totalAtmGained.toLocaleString('vi-VN')} ATM
                  </span>
                )}
              </div>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto pr-1 grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-10 gap-2">
              {sortedSummaryEntries.map(({ card, idx, isNew, dupAtm }) => {
                const pal = getGachaPaletteForRarity(card.rarity);
                return (
                  <button
                    key={`sum-${session.sessionId}-${idx}`}
                    type="button"
                    onClick={() => {
                      sound.playCardSelect();
                      setInspectCard(card);
                    }}
                    className={`group relative rounded-xl border p-1.5 bg-slate-900/90 hover:bg-slate-800/95 hover:-translate-y-0.5 transition text-left flex flex-col justify-between gap-1 ${pal.ringClass}`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[9px] font-mono font-black uppercase truncate text-slate-200">
                        {card.rarity === 'SECRET_RARE'
                          ? 'MYTHIC'
                          : card.rarity === 'ULTRA_RARE'
                            ? 'ULTRA'
                            : card.rarity === 'SUPER_RARE'
                              ? 'SR'
                              : card.rarity}
                      </span>
                      {isNew && dupAtm === 0 ? (
                        <span className="px-1 rounded bg-amber-300 text-slate-950 font-mono text-[8px] font-black">
                          NEW
                        </span>
                      ) : dupAtm > 0 ? (
                        <span className="px-1 rounded bg-cyan-950 text-cyan-200 font-mono text-[8px] font-bold">
                          +{dupAtm}
                        </span>
                      ) : null}
                    </div>
                    <div className="w-full aspect-square rounded-lg bg-slate-950/90 border border-white/10 p-1 flex items-center justify-center overflow-hidden">
                      <CardIllustration
                        cardId={card.id}
                        chemicalFormula={card.chemicalFormula}
                        attribute={card.attribute}
                        className="w-full h-full object-contain"
                      />
                    </div>
                    <div className="space-y-0.5">
                      <div className="font-mono text-[10px] font-black text-cyan-300 truncate">
                        {card.chemicalFormula || card.id}
                      </div>
                      <div className="text-[10px] font-bold text-white truncate" title={card.name}>
                        {card.name}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          /* STAGE 2, 3, 4: BALANCED 5-IN-1-ROW RESPONSIVE STAGE */
          <div className="w-full max-w-6xl mx-auto flex flex-col items-center justify-center gap-3 sm:gap-4 min-h-0">
            {/* 10x Multi-Pack Batch Switcher (Zero Scrollbars for 50 Cards!) */}
            {totalBatches > 1 && (
              <div className="flex flex-wrap items-center justify-center gap-1.5 px-2">
                <span className="text-xs font-mono font-bold text-slate-400 mr-1 inline-flex items-center gap-1">
                  <Layers className="w-3.5 h-3.5 text-cyan-300" />
                  Gói:
                </span>
                {Array.from({ length: totalBatches }).map((_, bIdx) => {
                  const batchSlice = getVisibleBatchIndices(session.cards.length, bIdx, 5);
                  const batchDone = batchSlice.every((i) => revealedSet.has(i));
                  const hasRareHit = batchSlice.some((i) =>
                    isHighDramaRarity(session.cards[i].rarity),
                  );
                  return (
                    <button
                      key={bIdx}
                      type="button"
                      onClick={() => {
                        sound.playUiClick();
                        setBatchIndex(bIdx);
                      }}
                      className={`min-w-[34px] h-8 px-2 rounded-lg font-mono text-xs font-extrabold border transition ${
                        batchIndex === bIdx
                          ? 'bg-cyan-400 text-slate-950 border-cyan-300 shadow'
                          : batchDone
                            ? 'bg-emerald-950/60 text-emerald-300 border-emerald-500/40 hover:border-emerald-400'
                            : hasRareHit
                              ? 'bg-amber-950/50 text-amber-200 border-amber-400/50 hover:border-amber-300'
                              : 'bg-slate-900/80 text-slate-300 border-slate-700 hover:border-slate-500'
                      }`}
                    >
                      {bIdx + 1}
                    </button>
                  );
                })}
              </div>
            )}

            {/* 5 Cards Horizontal Grid (Guaranteed 1 Row on Laptop 1366x768 & 1920x1080) */}
            <div
              data-testid="gacha-cards-row"
              className="w-full grid grid-cols-5 gap-2 sm:gap-4 lg:gap-5 items-center"
            >
              {visibleIndices.map((cardIdx, slotIdx) => {
                const card = session.cards[cardIdx];
                return (
                  <GachaRevealCard
                    key={`${session.sessionId}-${cardIdx}`}
                    card={card}
                    slotIndex={slotIdx}
                    displayIndex={cardIdx + 1}
                    isBurstEntered={burstEntered}
                    isGathering={stage === 'GATHERING'}
                    isRevealed={revealedSet.has(cardIdx)}
                    isCharging={chargingSet.has(cardIdx)}
                    isNew={newCardIndexSet.has(cardIdx)}
                    duplicateAtmYield={session.duplicateAtmByIndex[cardIdx] || 0}
                    onRequestFlip={(cx, cy) => flipCardAtIndex(cardIdx, cx, cy)}
                    onInspectRevealed={(c) => {
                      sound.playCardSelect();
                      setInspectCard(c);
                    }}
                  />
                );
              })}
            </div>
          </div>
        )}
      </main>

      {/* =====================================================================
          BOTTOM STATUS BAR & STAGE 4 POST-REVEAL ACTION BAR
          ===================================================================== */}
      <footer className="relative z-30 w-full max-w-6xl px-4 sm:px-6 pb-4 sm:pb-6 pt-2 flex flex-col items-center gap-3 shrink-0 pb-safe">
        {/* Progress & Duplicate ATM Compensation Readout */}
        <div className="flex flex-wrap items-center justify-center gap-3 text-xs sm:text-sm font-mono">
          <div
            data-testid="gacha-progress-text"
            className="px-3.5 py-1.5 rounded-full bg-slate-900/90 border border-slate-700/80 text-slate-200 font-bold backdrop-blur-md"
          >
            Đã lật:{' '}
            <span className="text-cyan-300">
              {revealedCount} / {totalCards}
            </span>{' '}
            lá bài
          </div>

          {session.totalAtmGained > 0 && revealedCount > 0 && (
            <div className="px-3.5 py-1.5 rounded-full bg-cyan-950/85 border border-cyan-400/50 text-cyan-200 font-bold inline-flex items-center gap-1.5">
              <Atom className="w-4 h-4 text-cyan-300" />
              <span>Quy đổi trùng: +{session.totalAtmGained.toLocaleString('vi-VN')} ATM</span>
            </div>
          )}

          {stage === 'REVEAL' && !showPostRevealActions && (
            <span className="hidden sm:inline text-slate-400">
              Chạm từng lá để lật 3D hoặc bấm <strong className="text-amber-300">Mở Tất Cả</strong> (Space)
            </span>
          )}
        </div>

        {/* STAGE 4: SMOOTH SLIDE-UP ACTION BAR (Mở Tiếp + Hoàn Tất & Thu Thập) */}
        <div
          data-testid="gacha-post-reveal-bar"
          style={{
            transform: showPostRevealActions ? 'translate3d(0, 0, 0)' : 'translate3d(0, 22px, 0)',
            opacity: showPostRevealActions ? 1 : 0,
            pointerEvents: showPostRevealActions ? 'auto' : 'none',
            transition: 'transform 340ms cubic-bezier(0.22, 1, 0.36, 1), opacity 280ms ease-out',
          }}
          className="flex flex-wrap items-center justify-center gap-3 sm:gap-4"
        >
          {/* 1. Primary Glowing Border-Beam Button: Mở Tiếp — STRICTLY LOCKED until all cards (e.g. 50/50) are revealed! */}
          <div
            title={
              allPackCardsRevealed
                ? `Mở thêm gói mới (${nextPullCostElc.toLocaleString('vi-VN')} ELC)`
                : `Hãy xem hết ${totalCards} lá trước khi mở tiếp`
            }
            className={`p-[2px] rounded-2xl ${
              allPackCardsRevealed
                ? 'bg-gradient-to-r from-fuchsia-500 via-amber-400 to-cyan-400 gacha-border-beam shadow-xl shadow-fuchsia-500/25'
                : 'bg-slate-700/70'
            }`}
          >
            <button
              type="button"
              data-testid="gacha-open-next-btn"
              disabled={!allPackCardsRevealed}
              onClick={handleOpenNextLoop}
              className={`min-h-[48px] px-6 sm:px-7 py-2.5 rounded-[14px] text-sm sm:text-base font-black inline-flex items-center gap-2 transition ${
                allPackCardsRevealed
                  ? 'bg-gradient-to-r from-fuchsia-700 via-purple-700 to-amber-600 hover:brightness-110 text-white cursor-pointer'
                  : 'bg-slate-900 text-slate-400 cursor-not-allowed'
              }`}
            >
              {allPackCardsRevealed ? (
                <Sparkles className="w-5 h-5 text-amber-200 shrink-0" />
              ) : (
                <Lock className="w-4 h-4 text-slate-400 shrink-0" />
              )}
              <span>
                {allPackCardsRevealed
                  ? `Mở Tiếp (${nextPullCostElc.toLocaleString('vi-VN')} ELC)`
                  : `Mở Tiếp (Cần mở đủ ${revealedCount}/${totalCards} lá)`}
              </span>
            </button>
          </div>

          {/* 2. Secondary Clean Button: Hoàn Tất & Thu Thập */}
          <button
            type="button"
            data-testid="gacha-finish-btn"
            onClick={() => {
              sound.playVictory();
              onCompleteAndReturn();
            }}
            className="min-h-[50px] px-6 py-2.5 rounded-2xl border border-cyan-400/50 bg-slate-900/90 hover:bg-slate-800 hover:border-cyan-300 text-cyan-200 text-sm sm:text-base font-extrabold inline-flex items-center gap-2 backdrop-blur-md transition"
          >
            <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
            <span>Hoàn Tất &amp; Thu Thập</span>
          </button>
        </div>
      </footer>

      {/* Card Detail Inspection Overlay (Click any revealed card) */}
      {inspectCard && (
        <CardDetailModal
          isOpen={true}
          card={inspectCard}
          onClose={() => setInspectCard(null)}
        />
      )}
    </div>
  );
};
