// src/components/shop/GachaRevealCard.tsx
// AAA GPU-Accelerated 3D Flip + Interactive Mouse-Tracking Tilt + Rarity Aura & Holographic Foil Shimmer Card
// Supports Arc Burst Entry (Stage 2), 0.2s Pre-Flip Dramatic Charge for Epic/Legendary (Stage 3),
// and Gather-to-Center Collapse (Stage 4 -> Next Pack Loop).

import React, { useRef, useState } from 'react';
import type { PlayableCardDef } from '../../domain/cardGameTypes';
import {
  computeSlotCenterOffsetPercent,
  getGachaPaletteForRarity,
  isHighDramaRarity,
} from '../../domain/gachaChoreography';
import { CardIllustration } from '../../assets/svg/CardIllustrations';
import {
  Atom,
  Droplets,
  Flame,
  Mountain,
  Shield,
  Skull,
  Sparkles,
  Wind,
  Zap,
} from 'lucide-react';

export interface GachaRevealCardProps {
  card: PlayableCardDef;
  slotIndex: number; // 0..4 within current 5-card row
  displayIndex: number; // 1-based card number (#1..#50)
  isBurstEntered: boolean;
  isGathering: boolean;
  isRevealed: boolean;
  isCharging: boolean; // 0.2s pre-flip freeze + shake for Epic/Legendary
  isNew?: boolean;
  duplicateAtmYield?: number;
  onRequestFlip: (centerX: number, centerY: number) => void;
  onInspectRevealed: (card: PlayableCardDef) => void;
}

function getAttributeBadge(attr: PlayableCardDef['attribute']) {
  switch (attr) {
    case 'PYRO':
      return { label: 'HỎA', color: 'from-amber-500 to-red-600', icon: <Flame className="w-3 h-3" /> };
    case 'AQUA':
      return { label: 'THỦY', color: 'from-cyan-400 to-blue-600', icon: <Droplets className="w-3 h-3" /> };
    case 'TERRA':
      return { label: 'ĐỊA', color: 'from-emerald-500 to-amber-700', icon: <Mountain className="w-3 h-3" /> };
    case 'AERO':
      return { label: 'PHONG', color: 'from-teal-400 to-sky-600', icon: <Wind className="w-3 h-3" /> };
    case 'ELECTRO':
      return { label: 'LÔI', color: 'from-yellow-400 to-amber-600', icon: <Zap className="w-3 h-3" /> };
    case 'ACID_DARK':
      return { label: 'ĐỘC', color: 'from-purple-500 to-rose-700', icon: <Skull className="w-3 h-3" /> };
    default:
      return { label: 'TRƠ', color: 'from-sky-400 to-indigo-600', icon: <Shield className="w-3 h-3" /> };
  }
}

function getCardTypeFrame(type: PlayableCardDef['cardType']): string {
  switch (type) {
    case 'ELEMENT_MONSTER':
      return 'from-amber-800/95 via-slate-900 to-slate-950 border-amber-400/80';
    case 'COMPOUND_MONSTER':
      return 'from-purple-800/95 via-fuchsia-950 to-slate-950 border-purple-400/85';
    case 'LINK_MONSTER':
      return 'from-blue-800/95 via-indigo-950 to-slate-950 border-cyan-400/90';
    case 'REACTION_SPELL':
    case 'EQUIP_CATALYST':
    case 'FIELD_ENVIRONMENT':
      return 'from-emerald-800/95 via-teal-950 to-slate-950 border-emerald-400/80';
    case 'TRAP':
      return 'from-pink-800/95 via-rose-950 to-slate-950 border-pink-400/80';
    default:
      return 'from-slate-800 via-slate-900 to-slate-950 border-slate-500/80';
  }
}

export const GachaRevealCard: React.FC<GachaRevealCardProps> = ({
  card,
  slotIndex,
  displayIndex,
  isBurstEntered,
  isGathering,
  isRevealed,
  isCharging,
  isNew = false,
  duplicateAtmYield = 0,
  onRequestFlip,
  onInspectRevealed,
}) => {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const [hoverTilt, setHoverTilt] = useState<{ rx: number; ry: number; px: number; py: number } | null>(null);

  const palette = getGachaPaletteForRarity(card.rarity);
  const highDrama = isHighDramaRarity(card.rarity);
  const attr = getAttributeBadge(card.attribute);
  const frameGrad = getCardTypeFrame(card.cardType);
  const slotOffset = computeSlotCenterOffsetPercent(slotIndex, 5);

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!isBurstEntered || isGathering || isCharging) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const rx = -((y - rect.height / 2) / (rect.height / 2)) * 12;
    const ry = ((x - rect.width / 2) / (rect.width / 2)) * 12;
    const px = Math.round((x / rect.width) * 100);
    const py = Math.round((y / rect.height) * 100);
    setHoverTilt({ rx, ry, px, py });
  };

  const handleMouseLeave = () => {
    setHoverTilt(null);
  };

  const handleClick = () => {
    if (!isBurstEntered || isGathering || isCharging) return;
    if (isRevealed) {
      onInspectRevealed(card);
      return;
    }
    const rect = cardRef.current?.getBoundingClientRect();
    const cx = rect ? rect.left + rect.width / 2 : window.innerWidth / 2;
    const cy = rect ? rect.top + rect.height / 2 : window.innerHeight / 2;
    onRequestFlip(cx, cy);
  };

  // Compute GPU outer flight transform (Center Burst -> Arc Landing -> Hover Lift -> Gather Collapse)
  let outerTransform = 'translate3d(0, 0, 0) scale(1) rotate(0deg)';
  let outerOpacity = 1;
  if (!isBurstEntered) {
    outerTransform = `translate3d(${slotOffset.offsetXPercent}%, ${slotOffset.arcLiftPx}px, 0) scale(0.32) rotate(${slotOffset.fanDeg}deg)`;
    outerOpacity = 0;
  } else if (isGathering) {
    outerTransform = `translate3d(${slotOffset.offsetXPercent}%, 0px, 0) scale(0.18) rotate(${slotOffset.fanDeg * 2}deg)`;
    outerOpacity = 0;
  } else if (hoverTilt && !isCharging) {
    outerTransform = 'translate3d(0, -10px, 0) scale(1.045)';
  }

  // Inner 3D flip + cursor tilt transform
  const flipDeg = isRevealed ? 180 : 0;
  const tiltRx = hoverTilt && !isCharging ? hoverTilt.rx : 0;
  const tiltRy = hoverTilt && !isCharging ? hoverTilt.ry : 0;
  const innerTransform = `rotateY(${flipDeg + tiltRy}deg) rotateX(${tiltRx}deg)`;

  return (
    <div
      ref={cardRef}
      data-testid={`gacha-card-slot-${slotIndex}`}
      onClick={handleClick}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      style={{
        transform: outerTransform,
        opacity: outerOpacity,
        transition: isGathering
          ? 'transform 340ms cubic-bezier(0.55, 0.05, 0.85, 0.25), opacity 300ms ease-in'
          : !isBurstEntered
            ? 'none'
            : 'transform 560ms cubic-bezier(0.22, 1, 0.36, 1), opacity 360ms ease-out',
        transitionDelay: isBurstEntered && !isGathering && !hoverTilt ? `${slotIndex * 48}ms` : '0ms',
      }}
      className={`relative w-full aspect-[5/7] max-h-[54vh] mx-auto gacha-perspective cursor-pointer select-none ${
        isCharging ? 'gacha-preflip-charge z-30' : hoverTilt ? 'z-20' : 'z-10'
      }`}
    >
      {/* Dynamic Outer Rarity Aura Halo (Subtle preview on hover, blazing on charge or reveal) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -inset-1.5 rounded-2xl transition-opacity duration-300"
        style={{
          opacity: isCharging ? 1 : isRevealed ? (highDrama ? 0.88 : 0.45) : hoverTilt ? 0.72 : 0.14,
          background: palette.isPrismatic
            ? 'conic-gradient(from 0deg, #fbbf24, #f472b6, #22d3ee, #a855f7, #fbbf24)'
            : `radial-gradient(circle at center, ${palette.primaryHex}, transparent 74%)`,
          filter: isCharging ? 'blur(14px)' : 'blur(9px)',
        }}
      />

      {/* 3D Flip Container */}
      <div
        style={{
          transform: innerTransform,
          transition: hoverTilt
            ? 'transform 90ms ease-out'
            : 'transform 540ms cubic-bezier(0.22, 1, 0.36, 1)',
        }}
        className="relative h-full w-full gacha-preserve-3d"
      >
        {/* ===================================================================
            BACK FACE (FACE-DOWN QUANTUM CARD WITH SUBTLE RARITY EDGE GLOW)
            =================================================================== */}
        <div
          className="absolute inset-0 gacha-backface-hidden rounded-xl sm:rounded-2xl border-2 bg-gradient-to-br from-[#0c1631] via-[#090d1f] to-[#040712] p-2 sm:p-3 flex flex-col items-center justify-between overflow-hidden shadow-2xl"
          style={{
            borderColor: isCharging || hoverTilt ? palette.primaryHex : 'rgba(56, 189, 248, 0.42)',
            boxShadow:
              isCharging || hoverTilt
                ? `0 0 28px ${palette.glowRgba}, inset 0 0 18px ${palette.glowRgba}`
                : '0 14px 32px rgba(2, 6, 23, 0.75)',
          }}
        >
          {/* Specular mouse glare on back face */}
          {hoverTilt && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0"
              style={{
                background: `radial-gradient(circle at ${hoverTilt.px}% ${hoverTilt.py}%, rgba(255,255,255,0.22), transparent 58%)`,
              }}
            />
          )}

          {/* Top decorative frame */}
          <div className="w-full flex items-center justify-between text-[10px] sm:text-xs font-mono font-bold text-cyan-300/75">
            <span>#{displayIndex}</span>
            <span
              className="w-2 h-2 rounded-full transition-transform duration-200"
              style={{
                backgroundColor: hoverTilt || isCharging ? palette.primaryHex : '#38bdf8',
                boxShadow: `0 0 8px ${palette.primaryHex}`,
              }}
            />
          </div>

          {/* Center Atomic Emblem */}
          <div className="relative flex items-center justify-center my-auto">
            <div
              className="w-14 h-14 sm:w-20 sm:h-20 rounded-full border border-dashed flex items-center justify-center gacha-orbit-slow"
              style={{
                borderColor: hoverTilt || isCharging ? palette.primaryHex : 'rgba(56, 189, 248, 0.45)',
              }}
            />
            <div
              className="absolute w-10 h-10 sm:w-14 sm:h-14 rounded-full border flex items-center justify-center bg-slate-950/85 shadow-inner"
              style={{
                borderColor: hoverTilt || isCharging ? palette.primaryHex : 'rgba(56, 189, 248, 0.6)',
                boxShadow: hoverTilt || isCharging ? `0 0 18px ${palette.glowRgba}` : undefined,
              }}
            >
              <Atom
                className="w-5 h-5 sm:w-7 sm:h-7 transition-colors"
                style={{ color: hoverTilt || isCharging ? palette.primaryHex : '#38bdf8' }}
              />
            </div>
          </div>

          {/* Bottom hint */}
          <div className="text-center space-y-0.5">
            <div className="font-serif text-[10px] sm:text-xs font-black tracking-[0.22em] text-slate-200">
              ELEMENTA
            </div>
            <div
              className="text-[10px] sm:text-xs font-mono font-semibold"
              style={{ color: hoverTilt || isCharging ? palette.primaryHex : '#94a3b8' }}
            >
              {isCharging ? 'ĐANG GIẢI PHÓNG...' : 'Chạm để lật'}
            </div>
          </div>
        </div>

        {/* ===================================================================
            FRONT FACE (REVEALED CARD + CONTINUOUS HOLOGRAPHIC FOIL SHIMMER)
            =================================================================== */}
        <div
          style={{ transform: 'rotateY(180deg)' }}
          className={`absolute inset-0 gacha-backface-hidden rounded-xl sm:rounded-2xl border-2 bg-gradient-to-b ${frameGrad} p-2 sm:p-2.5 flex flex-col justify-between overflow-hidden shadow-2xl ${palette.ringClass}`}
        >
          {/* Continuous Holographic Diagonal Foil Sweep for Epic & Legendary */}
          {isRevealed && highDrama && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-20 overflow-hidden rounded-xl"
            >
              <div
                className="gacha-foil-sweep absolute inset-y-0 w-1/2"
                style={{
                  background: palette.isPrismatic
                    ? 'linear-gradient(105deg, transparent 0%, rgba(251,191,36,0.18) 25%, rgba(244,114,182,0.34) 48%, rgba(255,255,255,0.55) 55%, rgba(34,211,238,0.3) 72%, transparent 100%)'
                    : palette.tier === 'LEGENDARY'
                      ? 'linear-gradient(105deg, transparent 0%, rgba(251,191,36,0.22) 35%, rgba(255,255,255,0.52) 52%, rgba(251,191,36,0.22) 70%, transparent 100%)'
                      : 'linear-gradient(105deg, transparent 0%, rgba(192,132,252,0.22) 35%, rgba(255,255,255,0.42) 52%, rgba(232,121,249,0.22) 70%, transparent 100%)',
                }}
              />
            </div>
          )}

          {/* Cursor specular sheen on revealed card */}
          {isRevealed && hoverTilt && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-20"
              style={{
                background: `radial-gradient(circle at ${hoverTilt.px}% ${hoverTilt.py}%, rgba(255,255,255,0.24), transparent 55%)`,
              }}
            />
          )}

          {/* Top Row: Rarity + Attribute */}
          <div className="relative z-10 flex items-center justify-between gap-1">
            <span
              className={`px-1.5 py-0.5 rounded text-[9px] sm:text-[10px] font-mono uppercase tracking-tight truncate ${palette.badgeClass}`}
            >
              {card.rarity.replace('_', ' ')}
            </span>
            <span
              className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-gradient-to-br ${attr.color} text-white text-[9px] sm:text-[10px] font-mono font-black shrink-0`}
            >
              {attr.icon}
              <span className="hidden sm:inline">{attr.label}</span>
            </span>
          </div>

          {/* Center Artwork Frame */}
          <div className="relative z-10 my-1.5 flex-1 min-h-0 rounded-lg border border-white/15 bg-slate-950/85 overflow-hidden flex flex-col items-center justify-center p-1.5">
            <div className="w-full h-full flex items-center justify-center">
              <CardIllustration
                cardId={card.id}
                chemicalFormula={card.chemicalFormula}
                attribute={card.attribute}
                className="w-full h-full object-contain"
              />
            </div>

            {/* Chemical Formula Overlay Tag */}
            {card.chemicalFormula && (
              <span className="absolute top-1 left-1.5 px-1.5 py-0.5 rounded bg-slate-950/90 border border-cyan-400/40 font-mono text-[10px] sm:text-xs font-black text-cyan-200">
                {card.chemicalFormula}
              </span>
            )}

            {/* First-Time Pull NEW! Badge */}
            {isNew && duplicateAtmYield === 0 && (
              <span className="absolute top-1 right-1 px-1.5 py-0.5 rounded bg-gradient-to-r from-amber-300 to-yellow-400 text-slate-950 font-mono text-[9px] sm:text-[10px] font-black shadow">
                NEW!
              </span>
            )}

            {/* Duplicate ATM Conversion Badge */}
            {duplicateAtmYield > 0 && (
              <span className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded bg-cyan-950/95 border border-cyan-300/70 font-mono text-[9px] sm:text-[10px] font-black text-cyan-200 shadow">
                Trùng +{duplicateAtmYield} ATM
              </span>
            )}
          </div>

          {/* Bottom Name & Stats */}
          <div className="relative z-10 space-y-1">
            <div
              title={card.name}
              className="text-xs sm:text-sm font-extrabold text-white leading-tight truncate"
            >
              {card.name}
            </div>

            <div className="flex items-center justify-between gap-1 pt-1 border-t border-white/10 font-mono text-[10px] sm:text-xs font-bold">
              {card.atk !== undefined || card.def !== undefined ? (
                <>
                  <span className="text-amber-300">ATK {card.atk ?? 0}</span>
                  <span className="text-emerald-300">DEF {card.def ?? 0}</span>
                </>
              ) : (
                <span className="text-cyan-300 truncate inline-flex items-center gap-1">
                  <Sparkles className="w-3 h-3 shrink-0" />
                  {card.cardType.replace('_', ' ')}
                </span>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
