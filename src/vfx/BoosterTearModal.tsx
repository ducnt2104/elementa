// Interactive Drag-to-Tear / Click-to-Rip Booster Pack Gacha Modal for ELEMENTA v4.0 / v4.5
// Features: tension shake, rarity light burst (Blue/Purple/Gold/Nebula Red),
// sequential VfxCard3D flip, Mythic fireworks Canvas2D, and Pity x/10 Legendary tracker.

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Sparkles, X, Zap, ShieldCheck, Layers, RotateCw } from 'lucide-react';
import type { CardRarity } from '../services/wasmBridge';
import { VfxCard3D } from './VfxCard3D';
import { LivingVfxEngine } from './livingVfxEngine';
import { soundManagerV4 } from './soundManagerV4';

export interface BoosterRevealCard {
  id: string;
  name_vi: string;
  symbol_or_formula: string;
  rarity: CardRarity;
  atk?: number;
  hp?: number;
  electron_cost?: number;
  kind?: string;
  isDuplicate?: boolean;
  dustYield?: number;
}

export interface BoosterTearModalProps {
  isOpen: boolean;
  onClose: () => void;
  packName?: string;
  packId?: string;
  cards: BoosterRevealCard[];
  /** Current pity count after opening (`0..10`). */
  pityCounter: number;
  pityThreshold?: number;
  pityTriggered?: boolean;
  duplicateDustGained?: number;
  onOpenAnother?: () => void;
  canOpenAnother?: boolean;
  isLoading?: boolean;
}

type ModalPhase = 'sealed' | 'burst' | 'reveal';

const RARITY_RANK: Record<CardRarity, number> = {
  Common: 1,
  Rare: 2,
  Epic: 3,
  Legendary: 4,
  MythicIsotope: 5,
};

const RARITY_THEME: Record<
  CardRarity,
  {
    label_vi: string;
    burstBg: string;
    ringColor: string;
    badgeClass: string;
    symbolColor: string;
  }
> = {
  Common: {
    label_vi: 'Thường',
    burstBg: 'radial-gradient(circle, rgba(148,163,184,0.85) 0%, rgba(15,23,42,0) 70%)',
    ringColor: '#94A3B8',
    badgeClass: 'bg-slate-700 text-slate-100',
    symbolColor: 'text-slate-100',
  },
  Rare: {
    label_vi: 'Hiếm',
    burstBg: 'radial-gradient(circle, rgba(56,189,248,0.95) 0%, rgba(14,165,233,0.25) 45%, rgba(15,23,42,0) 74%)',
    ringColor: '#38BDF8',
    badgeClass: 'bg-sky-500 text-slate-950',
    symbolColor: 'text-sky-300',
  },
  Epic: {
    label_vi: 'Sử Thi',
    burstBg: 'radial-gradient(circle, rgba(192,132,252,0.98) 0%, rgba(147,51,234,0.3) 48%, rgba(15,23,42,0) 75%)',
    ringColor: '#C084FC',
    badgeClass: 'bg-fuchsia-500 text-white',
    symbolColor: 'text-fuchsia-300',
  },
  Legendary: {
    label_vi: 'Huyền Thoại',
    burstBg: 'radial-gradient(circle, rgba(253,224,71,1) 0%, rgba(245,158,11,0.4) 50%, rgba(15,23,42,0) 76%)',
    ringColor: '#FBBF24',
    badgeClass: 'bg-gradient-to-r from-amber-400 to-yellow-300 text-slate-950',
    symbolColor: 'text-amber-300',
  },
  MythicIsotope: {
    label_vi: 'Thần Thoại',
    burstBg: 'radial-gradient(circle, rgba(244,63,94,1) 0%, rgba(251,191,36,0.48) 38%, rgba(139,92,246,0.25) 58%, rgba(15,23,42,0) 78%)',
    ringColor: '#F43F5E',
    badgeClass: 'bg-gradient-to-r from-rose-500 via-amber-400 to-cyan-400 text-slate-950',
    symbolColor: 'text-rose-300',
  },
};

export const BoosterTearModal: React.FC<BoosterTearModalProps> = ({
  isOpen,
  onClose,
  packName = 'Gói Nguyên Tố',
  cards,
  pityCounter,
  pityThreshold = 10,
  pityTriggered = false,
  duplicateDustGained = 0,
  onOpenAnother,
  canOpenAnother = true,
  isLoading = false,
}) => {
  const [phase, setPhase] = useState<ModalPhase>('sealed');
  const [tearProgress, setTearProgress] = useState(0); // 0..1
  const [dragging, setDragging] = useState(false);
  const [flippedIndices, setFlippedIndices] = useState<number[]>([]);

  const tearTrackRef = useRef<HTMLDivElement | null>(null);
  const fwCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const vfxRef = useRef<LivingVfxEngine | null>(null);
  const burstTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const highestRarity: CardRarity = useMemo(() => {
    let best: CardRarity = 'Rare';
    for (const c of cards) {
      if (RARITY_RANK[c.rarity] > RARITY_RANK[best]) {
        best = c.rarity;
      }
    }
    return best;
  }, [cards]);

  // Reset modal phase whenever a new pack opens
  useEffect(() => {
    if (!isOpen) return;
    setPhase('sealed');
    setTearProgress(0);
    setDragging(false);
    setFlippedIndices([]);
    return () => {
      if (burstTimerRef.current) clearTimeout(burstTimerRef.current);
    };
  }, [isOpen, cards]);

  // Attach fireworks canvas VFX engine while modal is open
  useEffect(() => {
    if (!isOpen) return;
    const engine = new LivingVfxEngine();
    vfxRef.current = engine;
    if (fwCanvasRef.current) {
      engine.attachCanvas(fwCanvasRef.current);
      engine.start();
    }
    const onResize = () => engine.resize();
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      engine.destroy();
      vfxRef.current = null;
    };
  }, [isOpen]);

  const fireCelebration = useCallback((rarity: CardRarity) => {
    const engine = vfxRef.current;
    const canvas = fwCanvasRef.current;
    if (!engine || !canvas) return;
    const rect = canvas.getBoundingClientRect();
    const isMythic = rarity === 'MythicIsotope';
    const isLeg = rarity === 'Legendary' || isMythic;
    if (!isLeg) return;

    engine.triggerMythicFireworks(rect.width * 0.5, rect.height * 0.42, isMythic);
    setTimeout(() => {
      engine.triggerMythicFireworks(rect.width * 0.28, rect.height * 0.35, isMythic);
      engine.triggerMythicFireworks(rect.width * 0.72, rect.height * 0.35, isMythic);
    }, 240);
  }, []);

  const completeRip = useCallback(() => {
    if (phase !== 'sealed' || isLoading || cards.length === 0) return;
    setDragging(false);
    setTearProgress(1);
    setPhase('burst');
    soundManagerV4.playSfx('pack_rip');

    if (highestRarity === 'Legendary' || highestRarity === 'MythicIsotope') {
      setTimeout(() => {
        soundManagerV4.playSfx('pack_reveal_legendary');
        fireCelebration(highestRarity);
      }, 180);
    }

    if (burstTimerRef.current) clearTimeout(burstTimerRef.current);
    burstTimerRef.current = setTimeout(() => {
      setPhase('reveal');
    }, 520);
  }, [phase, isLoading, cards.length, highestRarity, fireCelebration]);

  const updateDragFromClientX = useCallback(
    (clientX: number) => {
      const track = tearTrackRef.current;
      if (!track) return;
      const rect = track.getBoundingClientRect();
      if (rect.width <= 0) return;
      const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
      setTearProgress(ratio);
      if (ratio >= 0.72) {
        completeRip();
      }
    },
    [completeRip],
  );

  const flipCard = useCallback(
    (idx: number) => {
      setFlippedIndices((prev) => {
        if (prev.includes(idx)) return prev;
        const card = cards[idx];
        if (card) {
          if (card.rarity === 'Legendary' || card.rarity === 'MythicIsotope') {
            soundManagerV4.playSfx('pack_reveal_legendary');
            fireCelebration(card.rarity);
          } else {
            soundManagerV4.playSfx('card_draw');
          }
        }
        return [...prev, idx];
      });
    },
    [cards, fireCelebration],
  );

  const flipAll = useCallback(() => {
    const unflipped = cards.map((_, i) => i).filter((i) => !flippedIndices.includes(i));
    unflipped.forEach((idx, order) => {
      setTimeout(() => {
        flipCard(idx);
      }, order * 110);
    });
  }, [cards, flippedIndices, flipCard]);

  if (!isOpen) return null;

  const rarityTheme = RARITY_THEME[highestRarity];
  const allFlipped = cards.length > 0 && flippedIndices.length >= cards.length;
  const clampedPity = Math.max(0, Math.min(pityThreshold, pityCounter));
  const shakePx = dragging ? tearProgress * 5 : 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/90 backdrop-blur-md p-3 sm:p-6 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label={packName}
    >
      {/* Full-Modal Mythic Fireworks Canvas */}
      <canvas
        ref={fwCanvasRef}
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 h-full w-full z-10"
      />

      {/* Modal Frame */}
      <div className="relative z-20 w-full max-w-4xl rounded-2xl border border-slate-700/80 bg-slate-900/95 shadow-2xl overflow-hidden">
        {/* Top Compact Header */}
        <div className="flex items-center justify-between gap-2 border-b border-slate-800 px-4 py-3">
          <div className="flex items-center gap-2 min-w-0">
            <Sparkles className="h-5 w-5 text-amber-400 shrink-0" />
            <h2 className="truncate text-base sm:text-lg font-extrabold text-white">
              {packName}
            </h2>
            {pityTriggered && (
              <span className="rounded-full bg-amber-400/20 border border-amber-400/60 px-2 py-0.5 text-[11px] font-bold text-amber-300 shrink-0">
                BẢO HIỂM LEGENDARY
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white transition"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Interactive Stage */}
        <div className="relative min-h-[360px] sm:min-h-[400px] flex flex-col items-center justify-center px-3 py-5 sm:px-6">
          {/* PHASE 1: SEALED BOOSTER PACK (DRAG-TO-TEAR OR CLICK-TO-RIP) */}
          {phase === 'sealed' && (
            <div className="flex flex-col items-center gap-5 w-full max-w-xs">
              <div
                className="relative w-52 sm:w-60 aspect-[3/4] rounded-2xl border-2 border-cyan-400/70 bg-gradient-to-b from-slate-800 via-indigo-950 to-slate-950 shadow-[0_0_40px_rgba(56,189,248,0.35)] overflow-hidden select-none"
                style={{
                  transform: dragging
                    ? `translate(${((Math.sin(tearProgress * 45) * shakePx)).toFixed(1)}px, ${(
                        Math.cos(tearProgress * 38) * shakePx
                      ).toFixed(1)}px) scale(${1 + tearProgress * 0.04})`
                    : undefined,
                  transition: dragging ? 'none' : 'transform 200ms ease',
                }}
              >
                {/* Interactive Tear Strip */}
                <div
                  ref={tearTrackRef}
                  onPointerDown={(e) => {
                    e.currentTarget.setPointerCapture(e.pointerId);
                    setDragging(true);
                    updateDragFromClientX(e.clientX);
                  }}
                  onPointerMove={(e) => {
                    if (!dragging) return;
                    updateDragFromClientX(e.clientX);
                  }}
                  onPointerUp={() => {
                    if (tearProgress < 0.72) {
                      setDragging(false);
                      setTearProgress(0);
                    }
                  }}
                  onPointerCancel={() => {
                    setDragging(false);
                    setTearProgress(0);
                  }}
                  className="relative z-20 h-12 w-full border-b-2 border-dashed border-amber-300/80 bg-gradient-to-r from-cyan-500/25 via-amber-400/25 to-fuchsia-500/25 flex items-center justify-between px-3 cursor-ew-resize touch-none"
                >
                  <div
                    className="absolute inset-y-0 left-0 bg-amber-400/45 transition-[width] duration-75"
                    style={{ width: `${Math.round(tearProgress * 100)}%` }}
                  />
                  <span className="relative z-10 text-[11px] font-black uppercase tracking-wider text-amber-200">
                    Kéo Xé →
                  </span>
                  <span className="relative z-10 font-mono text-xs font-bold text-white">
                    {Math.round(tearProgress * 100)}%
                  </span>
                </div>

                {/* Foil Pack Artwork */}
                <div className="flex flex-col items-center justify-center h-[calc(100%-3rem)] p-4 text-center">
                  <div className="h-20 w-20 rounded-full border-2 border-cyan-300/60 bg-cyan-500/15 flex items-center justify-center shadow-[0_0_24px_rgba(56,189,248,0.45)] mb-3">
                    <Layers className="h-10 w-10 text-cyan-300" />
                  </div>
                  <div className="text-lg font-black tracking-wide text-white uppercase">
                    ELEMENTA
                  </div>
                  <div className="mt-1 rounded-full bg-slate-900/90 border border-slate-700 px-2.5 py-0.5 text-xs font-bold text-cyan-300">
                    {cards.length || 5} Lá Bài
                  </div>
                </div>
              </div>

              <button
                type="button"
                disabled={isLoading || cards.length === 0}
                onClick={completeRip}
                className="w-full rounded-xl bg-gradient-to-r from-cyan-500 via-sky-400 to-amber-400 px-5 py-3 text-sm font-black uppercase tracking-wide text-slate-950 shadow-lg hover:brightness-110 active:scale-95 disabled:opacity-50 transition"
              >
                {isLoading ? 'Đang Mở Gói...' : 'Xé Gói Ngay'}
              </button>
            </div>
          )}

          {/* PHASE 2: RARITY LIGHT BURST */}
          {phase === 'burst' && (
            <div className="relative flex h-72 w-full items-center justify-center">
              <div
                className="h-72 w-72 rounded-full animate-ping"
                style={{ background: rarityTheme.burstBg }}
              />
              <div
                className="absolute rounded-full border-4 px-5 py-2 text-base font-black uppercase tracking-widest text-white shadow-2xl"
                style={{
                  borderColor: rarityTheme.ringColor,
                  boxShadow: `0 0 36px ${rarityTheme.ringColor}`,
                }}
              >
                {rarityTheme.label_vi}
              </div>
            </div>
          )}

          {/* PHASE 3: SEQUENTIAL CARD FLIP GRID WITH VfxCard3D */}
          {phase === 'reveal' && (
            <div className="w-full">
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2.5 sm:gap-3">
                {cards.map((card, idx) => {
                  const flipped = flippedIndices.includes(idx);
                  const rTheme = RARITY_THEME[card.rarity];

                  return (
                    <div key={`${card.id}-${idx}`} className="w-full">
                      {!flipped ? (
                        <button
                          type="button"
                          onClick={() => flipCard(idx)}
                          className="group relative flex aspect-[2/3] w-full flex-col items-center justify-center rounded-xl border-2 bg-gradient-to-br from-slate-800 via-slate-900 to-slate-950 p-3 text-center transition hover:scale-[1.03] active:scale-95"
                          style={{
                            borderColor: rTheme.ringColor,
                            boxShadow: `0 0 18px ${rTheme.ringColor}55`,
                          }}
                        >
                          <Sparkles
                            className="h-8 w-8 mb-2 transition-transform group-hover:rotate-12"
                            style={{ color: rTheme.ringColor }}
                          />
                          <span className="text-xs font-black uppercase tracking-wide text-white">
                            Chạm Lật
                          </span>
                          <span
                            className={`mt-2 rounded-full px-2 py-0.5 text-[10px] font-extrabold ${rTheme.badgeClass}`}
                          >
                            {rTheme.label_vi}
                          </span>
                        </button>
                      ) : (
                        <VfxCard3D
                          rarity={card.rarity}
                          className="aspect-[2/3] w-full animate-fadeIn"
                        >
                          <div className="flex h-full flex-col justify-between p-2.5">
                            <div className="flex items-center justify-between gap-1">
                              <span
                                className={`rounded px-1.5 py-0.5 text-[10px] font-extrabold ${rTheme.badgeClass}`}
                              >
                                {rTheme.label_vi}
                              </span>
                              {card.electron_cost !== undefined && (
                                <span className="inline-flex items-center gap-0.5 rounded bg-cyan-500/20 px-1.5 py-0.5 font-mono text-[11px] font-bold text-cyan-300">
                                  <Zap className="h-3 w-3" />
                                  {card.electron_cost}
                                </span>
                              )}
                            </div>

                            <div className="my-auto text-center">
                              <div
                                className={`font-mono text-2xl sm:text-3xl font-black tracking-tight ${rTheme.symbolColor}`}
                              >
                                {card.symbol_or_formula}
                              </div>
                              <div className="mt-1 line-clamp-2 text-xs font-bold text-white leading-tight">
                                {card.name_vi}
                              </div>
                            </div>

                            <div className="flex items-center justify-between gap-1 border-t border-slate-800 pt-1.5 text-[11px] font-mono font-bold">
                              {card.atk !== undefined || card.hp !== undefined ? (
                                <>
                                  <span className="text-rose-400">ATK {card.atk ?? 0}</span>
                                  <span className="text-emerald-400">HP {card.hp ?? 0}</span>
                                </>
                              ) : (
                                <span className="text-slate-400 truncate">
                                  {card.kind ?? 'Hóa Học'}
                                </span>
                              )}
                            </div>

                            {card.isDuplicate && (
                              <div className="mt-1 rounded bg-amber-500/20 px-1.5 py-0.5 text-center text-[10px] font-bold text-amber-300">
                                Trùng +{card.dustYield ?? 15} Bụi
                              </div>
                            )}
                          </div>
                        </VfxCard3D>
                      )}
                    </div>
                  );
                })}
              </div>

              {!allFlipped && (
                <div className="mt-4 flex justify-center">
                  <button
                    type="button"
                    onClick={flipAll}
                    className="inline-flex items-center gap-2 rounded-xl bg-amber-400 px-5 py-2 text-xs sm:text-sm font-black uppercase text-slate-950 shadow hover:bg-amber-300 active:scale-95 transition"
                  >
                    <RotateCw className="h-4 w-4" />
                    Lật Tất Cả
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Bottom Pity & Action Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 bg-slate-950/75 px-4 py-3">
          {/* Pity Counter Bar */}
          <div className="flex items-center gap-2.5 min-w-[200px] flex-1">
            <ShieldCheck className="h-4 w-4 text-amber-400 shrink-0" />
            <div className="flex-1 max-w-xs">
              <div className="flex items-center justify-between text-[11px] font-bold text-slate-300 mb-1">
                <span>
                  {clampedPity}/{pityThreshold} Bảo hiểm Legendary
                </span>
                {duplicateDustGained > 0 && (
                  <span className="text-amber-300">+{duplicateDustGained} Bụi</span>
                )}
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-cyan-400 via-amber-400 to-rose-400 transition-all duration-300"
                  style={{ width: `${Math.round((clampedPity / pityThreshold) * 100)}%` }}
                />
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {phase === 'reveal' && onOpenAnother && (
              <button
                type="button"
                disabled={!canOpenAnother || isLoading}
                onClick={onOpenAnother}
                className="rounded-xl bg-cyan-500 px-4 py-2 text-xs sm:text-sm font-black text-slate-950 hover:bg-cyan-400 disabled:opacity-50 transition"
              >
                Mở Tiếp
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-700 bg-slate-800 px-4 py-2 text-xs sm:text-sm font-bold text-slate-200 hover:bg-slate-700 transition"
            >
              Đóng
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default BoosterTearModal;
