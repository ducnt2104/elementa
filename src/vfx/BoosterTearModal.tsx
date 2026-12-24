// Interactive 3D Booster Pack Opening Modal for ELEMENTA
// Features: Floating reflective 3D BoosterPack3D, mouse+touch swipe energy-beam tearing,
// rarity-morphing vertical light pillar, accelerating heartbeat audio, dramatic Fake-out Upgrade
// (purple pillar cracks & explodes into gold/rainbow), individual or Flip-All / Skip reveal,
// transparent Pity Counter, and automatic Duplicate-to-Shard conversion readout.

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  FastForward,
  RotateCw,
  ShieldCheck,
  Sparkles,
  X,
  Zap,
} from 'lucide-react';
import type { CardRarity } from '../services/wasmBridge';
import { VfxCard3D } from './VfxCard3D';
import { LivingVfxEngine } from './livingVfxEngine';
import { adaptiveAudio } from './soundManagerV4';
import { BoosterPack3D, type BoosterElementTheme } from './ThreeSceneViews';
import { triggerBloomFlash, triggerFx } from './particleShaderEngine';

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
  elementTheme?: BoosterElementTheme;
  cards: BoosterRevealCard[];
  /** Current pity count after opening (`0..pityThreshold`). */
  pityCounter: number;
  pityThreshold?: number;
  pityTriggered?: boolean;
  /** Optional server-authoritative Fake-out Upgrade flag (purple -> gold/rainbow shatter). */
  fakeOutUpgrade?: boolean;
  duplicateDustGained?: number;
  onOpenAnother?: () => void;
  canOpenAnother?: boolean;
  isLoading?: boolean;
}

type ModalPhase = 'sealed' | 'buildup' | 'fakeout' | 'burst' | 'reveal';

const RARITY_RANK: Record<CardRarity, number> = {
  Common: 1,
  Rare: 2,
  Epic: 3,
  Legendary: 4,
  MythicIsotope: 5,
};

const RARITY_SEQUENCE: readonly CardRarity[] = [
  'Common',
  'Rare',
  'Epic',
  'Legendary',
  'MythicIsotope',
];

const RARITY_THEME: Record<
  CardRarity,
  {
    label_vi: string;
    pillarBg: string;
    burstBg: string;
    ringColor: string;
    badgeClass: string;
    symbolColor: string;
  }
> = {
  Common: {
    label_vi: 'Thường',
    pillarBg: 'linear-gradient(180deg, rgba(148,163,184,0.12), rgba(226,232,240,0.88), rgba(148,163,184,0.12))',
    burstBg: 'radial-gradient(circle, rgba(148,163,184,0.85) 0%, rgba(15,23,42,0) 70%)',
    ringColor: '#94A3B8',
    badgeClass: 'bg-slate-700 text-slate-100',
    symbolColor: 'text-slate-100',
  },
  Rare: {
    label_vi: 'Hiếm',
    pillarBg: 'linear-gradient(180deg, rgba(56,189,248,0.18), rgba(125,211,252,0.95), rgba(14,165,233,0.18))',
    burstBg: 'radial-gradient(circle, rgba(56,189,248,0.95) 0%, rgba(14,165,233,0.25) 45%, rgba(15,23,42,0) 74%)',
    ringColor: '#38BDF8',
    badgeClass: 'bg-sky-500 text-slate-950',
    symbolColor: 'text-sky-300',
  },
  Epic: {
    label_vi: 'Sử Thi',
    pillarBg: 'linear-gradient(180deg, rgba(168,85,247,0.2), rgba(232,121,249,0.96), rgba(147,51,234,0.2))',
    burstBg: 'radial-gradient(circle, rgba(192,132,252,0.98) 0%, rgba(147,51,234,0.3) 48%, rgba(15,23,42,0) 75%)',
    ringColor: '#C084FC',
    badgeClass: 'bg-fuchsia-500 text-white',
    symbolColor: 'text-fuchsia-300',
  },
  Legendary: {
    label_vi: 'Huyền Thoại',
    pillarBg: 'linear-gradient(180deg, rgba(245,158,11,0.22), rgba(254,240,138,1), rgba(245,158,11,0.25))',
    burstBg: 'radial-gradient(circle, rgba(253,224,71,1) 0%, rgba(245,158,11,0.42) 50%, rgba(15,23,42,0) 76%)',
    ringColor: '#FBBF24',
    badgeClass: 'bg-gradient-to-r from-amber-400 to-yellow-300 text-slate-950',
    symbolColor: 'text-amber-300',
  },
  MythicIsotope: {
    label_vi: 'Thần Thoại',
    pillarBg:
      'linear-gradient(180deg, rgba(244,63,94,0.3), rgba(251,191,36,0.98), rgba(34,211,238,0.95), rgba(168,85,247,0.3))',
    burstBg:
      'radial-gradient(circle, rgba(244,63,94,1) 0%, rgba(251,191,36,0.48) 38%, rgba(34,211,238,0.32) 58%, rgba(15,23,42,0) 78%)',
    ringColor: '#F43F5E',
    badgeClass: 'bg-gradient-to-r from-rose-500 via-amber-400 to-cyan-400 text-slate-950',
    symbolColor: 'text-rose-300',
  },
};

function inferElementTheme(packId?: string, packName?: string): BoosterElementTheme {
  const key = `${packId ?? ''} ${packName ?? ''}`.toLowerCase();
  if (key.includes('alkali') || key.includes('kiềm') || key.includes('metal')) return 'alkali';
  if (key.includes('halogen') || key.includes('phi kim')) return 'halogen';
  if (key.includes('radio') || key.includes('mythic') || key.includes('phóng xạ')) return 'radioactive';
  if (key.includes('acid') || key.includes('axit')) return 'acid';
  if (key.includes('organic') || key.includes('hữu cơ')) return 'organic';
  if (key.includes('noble') || key.includes('khí hiếm')) return 'noble';
  if (key.includes('transition') || key.includes('chuyển tiếp')) return 'transition';
  return 'quantum';
}

export const BoosterTearModal: React.FC<BoosterTearModalProps> = ({
  isOpen,
  onClose,
  packName = 'Gói Nguyên Tố',
  packId,
  elementTheme,
  cards,
  pityCounter,
  pityThreshold = 10,
  pityTriggered = false,
  fakeOutUpgrade,
  duplicateDustGained = 0,
  onOpenAnother,
  canOpenAnother = true,
  isLoading = false,
}) => {
  const [phase, setPhase] = useState<ModalPhase>('sealed');
  const [tearProgress, setTearProgress] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [beamLine, setBeamLine] = useState<{ x1: number; y1: number; x2: number; y2: number } | null>(
    null,
  );
  const [pillarRarity, setPillarRarity] = useState<CardRarity>('Common');
  const [cracking, setCracking] = useState(false);
  const [flippedIndices, setFlippedIndices] = useState<number[]>([]);

  const packStageRef = useRef<HTMLDivElement | null>(null);
  const swipeStartRef = useRef<{ x: number; y: number } | null>(null);
  const fwCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const vfxRef = useRef<LivingVfxEngine | null>(null);
  const timersRef = useRef<Array<ReturnType<typeof setTimeout>>>([]);

  const resolvedTheme = useMemo(
    () => elementTheme ?? inferElementTheme(packId, packName),
    [elementTheme, packId, packName],
  );

  const highestRarity: CardRarity = useMemo(() => {
    let best: CardRarity = 'Common';
    for (const c of cards) {
      if (RARITY_RANK[c.rarity] > RARITY_RANK[best]) {
        best = c.rarity;
      }
    }
    return best;
  }, [cards]);

  const shouldFakeOut = useMemo(() => {
    if (fakeOutUpgrade !== undefined) {
      return fakeOutUpgrade && (highestRarity === 'Legendary' || highestRarity === 'MythicIsotope');
    }
    return highestRarity === 'Legendary' || highestRarity === 'MythicIsotope';
  }, [fakeOutUpgrade, highestRarity]);

  const clearTimers = useCallback(() => {
    for (const t of timersRef.current) clearTimeout(t);
    timersRef.current = [];
  }, []);

  const schedule = useCallback((fn: () => void, ms: number) => {
    const t = setTimeout(fn, ms);
    timersRef.current.push(t);
  }, []);

  // Reset modal whenever opened or new cards arrive
  useEffect(() => {
    if (!isOpen) return;
    clearTimers();
    setPhase('sealed');
    setTearProgress(0);
    setDragging(false);
    setBeamLine(null);
    setPillarRarity('Common');
    setCracking(false);
    setFlippedIndices([]);
    adaptiveAudio.unlock();
    adaptiveAudio.setContext('gacha');
    return () => {
      clearTimers();
    };
  }, [isOpen, cards, clearTimers]);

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
    schedule(() => {
      engine.triggerMythicFireworks(rect.width * 0.25, rect.height * 0.35, isMythic);
      engine.triggerMythicFireworks(rect.width * 0.75, rect.height * 0.35, isMythic);
    }, 240);
  }, [schedule]);

  const skipToRevealAll = useCallback(() => {
    clearTimers();
    setDragging(false);
    setBeamLine(null);
    setCracking(false);
    setPillarRarity(highestRarity);
    setPhase('reveal');
    setFlippedIndices(cards.map((_, idx) => idx));
    adaptiveAudio.playRarityFanfare(highestRarity);
    if (highestRarity === 'Legendary' || highestRarity === 'MythicIsotope') {
      fireCelebration(highestRarity);
    }
  }, [clearTimers, highestRarity, cards, fireCelebration]);

  const completeRip = useCallback(() => {
    if (phase !== 'sealed' || isLoading || cards.length === 0) return;
    clearTimers();
    setDragging(false);
    setBeamLine(null);
    setTearProgress(1);
    setPhase('buildup');
    adaptiveAudio.playSfx('pack_rip');
    triggerFx('fx_ui_click_quantum', { x: 0.5, y: 0.45, intensity: 1.4 });

    // Light Pillar morphing buildup with accelerating heartbeat!
    const targetRank = shouldFakeOut ? RARITY_RANK.Epic : RARITY_RANK[highestRarity];
    let elapsed = 0;
    const stepDelays = [160, 320, 260, 220, 180];

    for (let rank = 1; rank <= targetRank; rank++) {
      const r = RARITY_SEQUENCE[rank - 1];
      const intensity = rank / 5;
      elapsed += stepDelays[rank - 1] ?? 200;
      schedule(() => {
        setPillarRarity(r);
        adaptiveAudio.playPackHeartbeat(intensity);
      }, elapsed);
    }

    if (shouldFakeOut) {
      // Dramatic Fake-out Upgrade: Purple pillar hesitates -> fractures -> SHATTERS into Gold/Rainbow!
      schedule(() => {
        setPhase('fakeout');
        setCracking(true);
        adaptiveAudio.playPackHeartbeat(0.95);
      }, elapsed + 280);

      schedule(() => {
        setCracking(false);
        setPillarRarity(highestRarity);
        setPhase('burst');
        adaptiveAudio.playFakeoutShatter();
        triggerFx('fx_pack_fakeout_upgrade', { x: 0.5, y: 0.46, intensity: 1.5 });
        triggerBloomFlash(RARITY_THEME[highestRarity].ringColor, 380, 0.55);
        fireCelebration(highestRarity);
      }, elapsed + 820);

      schedule(() => {
        setPhase('reveal');
      }, elapsed + 1450);
    } else {
      schedule(() => {
        setPhase('burst');
        adaptiveAudio.playRarityFanfare(highestRarity);
        triggerBloomFlash(RARITY_THEME[highestRarity].ringColor, 300, 0.38);
        if (highestRarity === 'Legendary' || highestRarity === 'MythicIsotope') {
          fireCelebration(highestRarity);
        }
      }, elapsed + 260);

      schedule(() => {
        setPhase('reveal');
      }, elapsed + 820);
    }
  }, [phase, isLoading, cards.length, clearTimers, shouldFakeOut, highestRarity, schedule, fireCelebration]);

  const handleStagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (phase !== 'sealed' || isLoading || cards.length === 0) return;
    const rect = packStageRef.current?.getBoundingClientRect();
    if (!rect) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    swipeStartRef.current = { x, y };
    setDragging(true);
    setBeamLine({ x1: x, y1: y, x2: x, y2: y });
    adaptiveAudio.unlock();
  };

  const handleStagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging || phase !== 'sealed') return;
    const rect = packStageRef.current?.getBoundingClientRect();
    const start = swipeStartRef.current;
    if (!rect || !start) return;
    const x = Math.max(0, Math.min(rect.width, e.clientX - rect.left));
    const y = Math.max(0, Math.min(rect.height, e.clientY - rect.top));
    setBeamLine({ x1: start.x, y1: start.y, x2: x, y2: y });

    const dx = Math.abs(x - start.x);
    const ratio = Math.max(0, Math.min(1, dx / Math.max(120, rect.width * 0.58)));
    setTearProgress(ratio);

    if (ratio >= 0.72) {
      completeRip();
    }
  };

  const handleStagePointerUp = () => {
    if (phase !== 'sealed') return;
    if (tearProgress < 0.72) {
      setDragging(false);
      setTearProgress(0);
      setBeamLine(null);
      swipeStartRef.current = null;
    }
  };

  const flipCard = useCallback(
    (idx: number) => {
      setFlippedIndices((prev) => {
        if (prev.includes(idx)) return prev;
        const card = cards[idx];
        if (card) {
          if (card.rarity === 'Legendary' || card.rarity === 'MythicIsotope') {
            adaptiveAudio.playRarityFanfare(card.rarity);
            fireCelebration(card.rarity);
          } else {
            adaptiveAudio.playSfx('card_draw');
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
      schedule(() => {
        flipCard(idx);
      }, order * 95);
    });
  }, [cards, flippedIndices, flipCard, schedule]);

  if (!isOpen) return null;

  const activePillarTheme = RARITY_THEME[pillarRarity];
  const allFlipped = cards.length > 0 && flippedIndices.length >= cards.length;
  const clampedPity = Math.max(0, Math.min(pityThreshold, pityCounter));
  const totalDupShards =
    duplicateDustGained > 0
      ? duplicateDustGained
      : cards.reduce((acc, c) => acc + (c.isDuplicate ? c.dustYield ?? 15 : 0), 0);
  const duplicateCount = cards.filter((c) => c.isDuplicate).length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/92 backdrop-blur-md p-3 sm:p-6 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label={packName}
    >
      {/* Full-Modal Celebration Fireworks Canvas */}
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
                BẢO HIỂM HUYỀN THOẠI
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            {phase !== 'reveal' && cards.length > 0 && (
              <button
                type="button"
                onClick={skipToRevealAll}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800/90 px-2.5 py-1.5 text-xs font-bold text-slate-200 hover:border-cyan-400 hover:text-white transition"
              >
                <FastForward className="h-3.5 w-3.5" />
                <span>Bỏ qua</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng"
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white transition"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Interactive 3D Stage */}
        <div className="relative min-h-[390px] sm:min-h-[430px] flex flex-col items-center justify-center px-3 py-5 sm:px-6 overflow-hidden">
          {/* PHASE 1: FLOATING 3D BOOSTER PACK + SWIPE ENERGY BEAM TO TEAR */}
          {phase === 'sealed' && (
            <div className="flex flex-col items-center gap-4 w-full max-w-sm">
              <div
                ref={packStageRef}
                onPointerDown={handleStagePointerDown}
                onPointerMove={handleStagePointerMove}
                onPointerUp={handleStagePointerUp}
                onPointerCancel={handleStagePointerUp}
                className="relative h-72 w-72 sm:h-80 sm:w-80 rounded-2xl border border-cyan-500/30 bg-radial from-slate-900 via-slate-950 to-slate-950 overflow-hidden cursor-ew-resize touch-none select-none"
              >
                {/* Live Three.js 3D Reflective Foil Booster Pack */}
                <BoosterPack3D
                  packName={packName}
                  elementTheme={resolvedTheme}
                  rarityGlow={highestRarity === 'Common' ? 'Rare' : highestRarity}
                  tearProgress={tearProgress}
                  isTearing={dragging}
                />

                {/* Swipe Guide Banner */}
                <div className="pointer-events-none absolute top-3 inset-x-3 flex items-center justify-between rounded-full border border-amber-300/50 bg-slate-950/75 px-3 py-1 backdrop-blur-sm">
                  <span className="text-[11px] font-black uppercase tracking-wider text-amber-300">
                    Vuốt Tia Năng Lượng Để Xé →
                  </span>
                  <span className="font-mono text-xs font-extrabold text-cyan-300">
                    {Math.round(tearProgress * 100)}%
                  </span>
                </div>

                {/* Active Energy Beam Laser Slash SVG Overlay */}
                {beamLine && (
                  <svg className="pointer-events-none absolute inset-0 h-full w-full z-20">
                    <defs>
                      <filter id="energyBeamGlow">
                        <feGaussianBlur stdDeviation="4" result="blur" />
                        <feMerge>
                          <feMergeNode in="blur" />
                          <feMergeNode in="SourceGraphic" />
                        </feMerge>
                      </filter>
                    </defs>
                    <line
                      x1={beamLine.x1}
                      y1={beamLine.y1}
                      x2={beamLine.x2}
                      y2={beamLine.y2}
                      stroke="#38BDF8"
                      strokeWidth="10"
                      strokeLinecap="round"
                      opacity="0.55"
                      filter="url(#energyBeamGlow)"
                    />
                    <line
                      x1={beamLine.x1}
                      y1={beamLine.y1}
                      x2={beamLine.x2}
                      y2={beamLine.y2}
                      stroke="#FEF08A"
                      strokeWidth="3.5"
                      strokeLinecap="round"
                    />
                    <circle cx={beamLine.x2} cy={beamLine.y2} r="9" fill="#FFFFFF" filter="url(#energyBeamGlow)" />
                  </svg>
                )}

                {/* Progress Bar at Bottom of 3D Stage */}
                <div className="pointer-events-none absolute bottom-3 inset-x-4 h-1.5 rounded-full bg-slate-800/90 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-cyan-400 via-amber-300 to-rose-400 transition-[width] duration-75"
                    style={{ width: `${Math.round(tearProgress * 100)}%` }}
                  />
                </div>
              </div>

              <button
                type="button"
                disabled={isLoading || cards.length === 0}
                onClick={completeRip}
                className="w-full max-w-xs rounded-xl bg-gradient-to-r from-cyan-500 via-sky-400 to-amber-400 px-5 py-3 text-sm font-black uppercase tracking-wide text-slate-950 shadow-lg hover:brightness-110 active:scale-95 disabled:opacity-50 transition"
              >
                {isLoading ? 'Đang Mở Gói...' : 'Xé Gói Ngay'}
              </button>
            </div>
          )}

          {/* PHASE 2 & 3: LIGHT PILLAR BUILDUP + FAKE-OUT CRACK UPGRADE + BURST */}
          {(phase === 'buildup' || phase === 'fakeout' || phase === 'burst') && (
            <div className="relative flex h-80 w-full flex-col items-center justify-center">
              {/* Vertical Light Pillar Morphing by Rarity */}
              <div
                className={`absolute inset-y-0 w-24 sm:w-32 rounded-full blur-md transition-all duration-300 ${
                  phase === 'burst' ? 'scale-x-[3.4] opacity-95' : 'scale-x-100 opacity-90'
                }`}
                style={{ background: activePillarTheme.pillarBg }}
              />
              <div
                className="absolute h-72 w-72 rounded-full animate-pulse transition-all duration-300"
                style={{ background: activePillarTheme.burstBg }}
              />

              {/* Fake-out Upgrade Jagged Crack Lines! */}
              {cracking && (
                <svg
                  viewBox="0 0 220 260"
                  className="pointer-events-none absolute h-72 w-60 z-20 animate-bounce"
                >
                  <path
                    d="M110 10 L92 68 L130 112 L84 166 L124 210 L106 250"
                    fill="none"
                    stroke="#FEF08A"
                    strokeWidth="5"
                    strokeLinecap="round"
                  />
                  <path
                    d="M130 112 L176 92 M84 166 L40 152 M92 68 L52 44"
                    fill="none"
                    stroke="#F43F5E"
                    strokeWidth="3.5"
                    strokeLinecap="round"
                  />
                </svg>
              )}

              <div
                className="relative z-30 rounded-full border-4 bg-slate-950/85 px-6 py-2.5 text-center shadow-2xl transition-all duration-200"
                style={{
                  borderColor: activePillarTheme.ringColor,
                  boxShadow: `0 0 42px ${activePillarTheme.ringColor}`,
                }}
              >
                <div className="text-[10px] font-bold uppercase tracking-widest text-slate-300">
                  {cracking
                    ? 'ĐỘT PHÁ NÂNG HẠNG!'
                    : phase === 'burst'
                      ? 'PHÁT HIỆN PHỔ NĂNG LƯỢNG'
                      : 'ĐANG GIẢI PHÓNG NGUYÊN TỐ...'}
                </div>
                <div className="mt-0.5 text-lg sm:text-xl font-black uppercase tracking-widest text-white">
                  {activePillarTheme.label_vi}
                </div>
              </div>
            </div>
          )}

          {/* PHASE 4: INTERACTIVE CARD FLIP REVEAL GRID */}
          {phase === 'reveal' && (
            <div className="w-full space-y-4">
              {duplicateCount > 0 && (
                <div className="mx-auto flex max-w-xl items-center justify-center gap-2 rounded-xl border border-amber-400/40 bg-amber-500/10 px-3.5 py-2 text-xs font-bold text-amber-200">
                  <Sparkles className="h-4 w-4 text-amber-300 shrink-0" />
                  <span>
                    Tự động quy đổi {duplicateCount} lá trùng thành{' '}
                    <strong className="text-amber-300">+{totalDupShards} Mảnh Nguyên Tố</strong>!
                  </span>
                </div>
              )}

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
                                Trùng +{card.dustYield ?? 15} Mảnh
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
                <div className="flex justify-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={flipAll}
                    className="inline-flex items-center gap-2 rounded-xl bg-amber-400 px-5 py-2 text-xs sm:text-sm font-black uppercase text-slate-950 shadow hover:bg-amber-300 active:scale-95 transition"
                  >
                    <RotateCw className="h-4 w-4" />
                    Lật Tất Cả
                  </button>
                  <button
                    type="button"
                    onClick={skipToRevealAll}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-4 py-2 text-xs font-bold text-slate-200 hover:bg-slate-700 transition"
                  >
                    <FastForward className="h-3.5 w-3.5" />
                    Mở Nhanh
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Bottom Transparent Pity Counter & Action Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 bg-slate-950/80 px-4 py-3">
          <div className="flex items-center gap-2.5 min-w-[210px] flex-1">
            <ShieldCheck className="h-4 w-4 text-amber-400 shrink-0" />
            <div className="flex-1 max-w-xs">
              <div className="flex items-center justify-between text-[11px] font-bold text-slate-300 mb-1">
                <span>
                  Bảo hiểm Huyền Thoại: {clampedPity}/{pityThreshold}
                </span>
                {totalDupShards > 0 && (
                  <span className="text-amber-300">+{totalDupShards} Mảnh</span>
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
