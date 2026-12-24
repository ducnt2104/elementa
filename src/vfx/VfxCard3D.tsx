// AAA 3D-Tilt Holographic Card Wrapper for ELEMENTA v4.0 / v4.5
// Supports mouse pointer, touch, optional gyro tilt, dynamic specular glare,
// rarity-tiered animated foil/rainbow/fire-lightning borders, and Smart Legal Action Glow.

import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { CardRarity } from '../services/wasmBridge';

export type VfxCardRarity =
  | CardRarity
  | 'common'
  | 'rare'
  | 'epic'
  | 'legendary'
  | 'mythic'
  | 'mythic_isotope';

export type LegalActionGlow = 'none' | 'summon' | 'activate' | 'attack';

export interface VfxCard3DProps {
  rarity?: VfxCardRarity;
  actionGlow?: LegalActionGlow;
  selected?: boolean;
  disabled?: boolean;
  maxTiltDeg?: number;
  enableGyro?: boolean;
  className?: string;
  onClick?: (e: React.MouseEvent<HTMLDivElement>) => void;
  children: React.ReactNode;
}

type NormalizedRarity = 'Common' | 'Rare' | 'Epic' | 'Legendary' | 'MythicIsotope';

const CARD3D_STYLE_ID = 'elementa-v4-vfx-card3d-styles';

function ensureCard3DStyles(): void {
  if (typeof document === 'undefined') return;
  if (document.getElementById(CARD3D_STYLE_ID)) return;

  const style = document.createElement('style');
  style.id = CARD3D_STYLE_ID;
  style.textContent = `
    @keyframes elVfxHoloShift {
      0% { background-position: 0% 50%; }
      50% { background-position: 100% 50%; }
      100% { background-position: 0% 50%; }
    }
    @keyframes elVfxMythicPulse {
      0%, 100% {
        box-shadow: 0 0 14px rgba(244, 63, 94, 0.55), 0 0 28px rgba(251, 191, 36, 0.35), inset 0 0 12px rgba(56, 189, 248, 0.35);
      }
      50% {
        box-shadow: 0 0 24px rgba(251, 191, 36, 0.78), 0 0 42px rgba(244, 63, 94, 0.52), inset 0 0 18px rgba(232, 121, 249, 0.45);
      }
    }
    @keyframes elVfxActionPulse {
      0%, 100% { opacity: 0.72; transform: scale(1); }
      50% { opacity: 1; transform: scale(1.015); }
    }
    .el-vfx-foil-rare {
      background: linear-gradient(125deg, rgba(56,189,248,0) 20%, rgba(125,211,252,0.28) 48%, rgba(56,189,248,0) 76%);
      background-size: 220% 220%;
      animation: elVfxHoloShift 4.8s ease-in-out infinite;
    }
    .el-vfx-foil-epic {
      background: linear-gradient(120deg, rgba(168,85,247,0.1) 15%, rgba(232,121,249,0.34) 45%, rgba(56,189,248,0.28) 65%, rgba(168,85,247,0.1) 88%);
      background-size: 240% 240%;
      animation: elVfxHoloShift 3.6s ease-in-out infinite;
    }
    .el-vfx-foil-legendary {
      background: linear-gradient(125deg, rgba(251,191,36,0.15) 0%, rgba(254,240,138,0.42) 25%, rgba(56,189,248,0.32) 50%, rgba(236,72,153,0.32) 75%, rgba(251,191,36,0.15) 100%);
      background-size: 280% 280%;
      animation: elVfxHoloShift 3s linear infinite;
    }
    .el-vfx-foil-mythic {
      background: linear-gradient(125deg, rgba(244,63,94,0.22) 0%, rgba(251,191,36,0.44) 28%, rgba(56,189,248,0.4) 55%, rgba(217,70,239,0.38) 78%, rgba(244,63,94,0.22) 100%);
      background-size: 300% 300%;
      animation: elVfxHoloShift 2.2s linear infinite;
    }
    .el-vfx-border-mythic {
      animation: elVfxMythicPulse 2.1s ease-in-out infinite;
    }
  `;
  document.head.appendChild(style);
}

function normalizeRarity(rarity?: VfxCardRarity): NormalizedRarity {
  const key = (rarity ?? 'Common').toString().toLowerCase();
  if (key.includes('mythic')) return 'MythicIsotope';
  if (key.includes('legend')) return 'Legendary';
  if (key.includes('epic')) return 'Epic';
  if (key.includes('rare')) return 'Rare';
  return 'Common';
}

const RARITY_FRAME_CLASSES: Record<
  NormalizedRarity,
  { border: string; foilClass: string; badgeBg: string; label: string }
> = {
  Common: {
    border: 'border border-slate-600/70 bg-slate-900/90',
    foilClass: '',
    badgeBg: 'bg-slate-700/90 text-slate-200',
    label: 'C',
  },
  Rare: {
    border: 'border border-sky-400/75 shadow-[0_0_12px_rgba(56,189,248,0.3)] bg-slate-900/92',
    foilClass: 'el-vfx-foil-rare',
    badgeBg: 'bg-sky-500/90 text-slate-950',
    label: 'R',
  },
  Epic: {
    border: 'border-2 border-fuchsia-400/80 shadow-[0_0_16px_rgba(192,132,252,0.42)] bg-slate-900/95',
    foilClass: 'el-vfx-foil-epic',
    badgeBg: 'bg-fuchsia-500 text-white',
    label: 'E',
  },
  Legendary: {
    border: 'border-2 border-amber-400 shadow-[0_0_20px_rgba(251,191,36,0.52)] bg-slate-950/95',
    foilClass: 'el-vfx-foil-legendary',
    badgeBg: 'bg-gradient-to-r from-amber-400 to-yellow-300 text-slate-950',
    label: 'L',
  },
  MythicIsotope: {
    border: 'border-2 border-rose-400 el-vfx-border-mythic bg-slate-950',
    foilClass: 'el-vfx-foil-mythic',
    badgeBg: 'bg-gradient-to-r from-rose-500 via-amber-400 to-cyan-400 text-slate-950',
    label: 'M',
  },
};

const ACTION_GLOW_RING: Record<Exclude<LegalActionGlow, 'none'>, string> = {
  summon:
    'ring-2 ring-sky-400 shadow-[0_0_20px_rgba(56,189,248,0.72),0_0_36px_rgba(14,165,233,0.42)]',
  activate:
    'ring-2 ring-amber-400 shadow-[0_0_20px_rgba(251,191,36,0.75),0_0_36px_rgba(245,158,11,0.45)]',
  attack:
    'ring-2 ring-rose-500 shadow-[0_0_22px_rgba(244,63,94,0.82),0_0_38px_rgba(225,29,72,0.48)]',
};

export const VfxCard3D: React.FC<VfxCard3DProps> = ({
  rarity = 'Common',
  actionGlow = 'none',
  selected = false,
  disabled = false,
  maxTiltDeg = 13,
  enableGyro = false,
  className = '',
  onClick,
  children,
}) => {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const [tilt, setTilt] = useState({ rx: 0, ry: 0, gx: 50, gy: 50, active: false });

  useEffect(() => {
    ensureCard3DStyles();
  }, []);

  useEffect(() => {
    if (!enableGyro || disabled || typeof window === 'undefined') return;
    const onOrient = (e: DeviceOrientationEvent) => {
      const beta = e.beta ?? 0;
      const gamma = e.gamma ?? 0;
      const clampedRx = Math.max(-maxTiltDeg, Math.min(maxTiltDeg, (beta - 35) * 0.28));
      const clampedRy = Math.max(-maxTiltDeg, Math.min(maxTiltDeg, gamma * 0.35));
      setTilt({
        rx: -clampedRx,
        ry: clampedRy,
        gx: 50 + clampedRy * 2.4,
        gy: 50 - clampedRx * 2.4,
        active: true,
      });
    };
    window.addEventListener('deviceorientation', onOrient);
    return () => window.removeEventListener('deviceorientation', onOrient);
  }, [enableGyro, disabled, maxTiltDeg]);

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (disabled || !cardRef.current) return;
      const rect = cardRef.current.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const px = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      const py = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
      const ry = (px - 0.5) * 2 * maxTiltDeg;
      const rx = -(py - 0.5) * 2 * maxTiltDeg;
      setTilt({
        rx,
        ry,
        gx: Math.round(px * 100),
        gy: Math.round(py * 100),
        active: true,
      });
    },
    [disabled, maxTiltDeg],
  );

  const handlePointerLeave = useCallback(() => {
    setTilt({ rx: 0, ry: 0, gx: 50, gy: 50, active: false });
  }, []);

  const normRarity = normalizeRarity(rarity);
  const styleCfg = RARITY_FRAME_CLASSES[normRarity];
  const glowClass = actionGlow !== 'none' ? ACTION_GLOW_RING[actionGlow] : '';

  return (
    <div
      ref={cardRef}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick && !disabled ? 0 : undefined}
      aria-disabled={disabled || undefined}
      onClick={disabled ? undefined : onClick}
      onKeyDown={(e) => {
        if (!disabled && onClick && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          onClick(e as unknown as React.MouseEvent<HTMLDivElement>);
        }
      }}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      onPointerCancel={handlePointerLeave}
      className={[
        'relative rounded-xl overflow-hidden select-none transition-shadow duration-200',
        styleCfg.border,
        glowClass,
        selected ? 'ring-2 ring-cyan-300 scale-[1.02]' : '',
        disabled ? 'opacity-60 cursor-not-allowed' : onClick ? 'cursor-pointer' : '',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      style={{
        transform: `perspective(820px) rotateX(${tilt.rx.toFixed(2)}deg) rotateY(${tilt.ry.toFixed(2)}deg) ${
          tilt.active && !disabled ? 'translateZ(6px)' : 'translateZ(0px)'
        }`,
        transition: tilt.active
          ? 'transform 65ms ease-out'
          : 'transform 280ms cubic-bezier(0.22, 1, 0.36, 1)',
        willChange: 'transform',
      }}
    >
      {/* Card Content */}
      <div className="relative z-10 h-full w-full">{children}</div>

      {/* Animated Rarity Holographic Foil Layer */}
      {styleCfg.foilClass && (
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-0 z-20 mix-blend-screen opacity-55 ${styleCfg.foilClass}`}
        />
      )}

      {/* Dynamic Pointer Specular Glare */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-30 transition-opacity duration-200"
        style={{
          opacity: tilt.active && !disabled ? 0.55 : 0,
          background: `radial-gradient(circle at ${tilt.gx}% ${tilt.gy}%, rgba(255, 255, 255, 0.55) 0%, rgba(255, 255, 255, 0.14) 28%, rgba(255, 255, 255, 0) 68%)`,
        }}
      />

      {/* Smart Legal Action Pulse Edge */}
      {actionGlow !== 'none' && !disabled && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-30 rounded-xl"
          style={{
            animation: 'elVfxActionPulse 1.5s ease-in-out infinite',
            border:
              actionGlow === 'attack'
                ? '2px solid rgba(244, 63, 94, 0.85)'
                : actionGlow === 'activate'
                  ? '2px solid rgba(251, 191, 36, 0.88)'
                  : '2px solid rgba(56, 189, 248, 0.85)',
          }}
        />
      )}
    </div>
  );
};

export default VfxCard3D;
