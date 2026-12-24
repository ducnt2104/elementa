// Compact 1.5s Non-Blocking Chemical Reaction Cut-In Overlay & Screen-Shake Hook
// Works seamlessly across both TCG / Yu-Gi-Oh! Duel and MOBA 2.5D arenas.

import React, { useEffect, useMemo, useState } from 'react';
import {
  Flame,
  Droplets,
  Snowflake,
  Zap,
  Radiation,
  Sparkles,
  Shield,
} from 'lucide-react';
import { resolveReactionVfxPreset, type ReactionVfxPreset } from './livingVfxEngine';
import { soundManagerV4, type SfxName } from './soundManagerV4';

export interface ReactionCutInData {
  id?: string;
  name_vi: string;
  balanced_equation: string;
  category?: string;
  vfx_tag?: string;
  bonus_damage?: number;
  true_damage?: number;
  heal_and_cleanse?: number;
  shield_granted?: number;
  stun_turns?: number;
  applied_status?: string;
  badge_vi?: string;
}

export interface ReactionCutInOverlayProps {
  reaction: ReactionCutInData | null;
  /** Display duration in milliseconds (default 1500ms). */
  durationMs?: number;
  position?: 'top' | 'center';
  enableSound?: boolean;
  onDone?: () => void;
  className?: string;
}

/**
 * Reusable screen-shake hook for TCG Duel boards and MOBA 2.5D viewports.
 * Returns an inline CSS `transform` style that vibrates sharply for ~260ms when `triggerKey` changes.
 */
export function useReactionScreenShake(
  triggerKey: string | number | null | undefined,
  intensityPx = 7,
): React.CSSProperties {
  const [offset, setOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });

  useEffect(() => {
    if (!triggerKey || typeof requestAnimationFrame === 'undefined') {
      setOffset({ x: 0, y: 0 });
      return;
    }

    let alive = true;
    let rafId = 0;
    const duration = 260;
    const start = performance.now();

    const step = (now: number) => {
      if (!alive) return;
      const elapsed = now - start;
      if (elapsed >= duration) {
        setOffset({ x: 0, y: 0 });
        return;
      }
      const decay = 1 - elapsed / duration;
      setOffset({
        x: Math.round((Math.random() * 2 - 1) * intensityPx * decay * 10) / 10,
        y: Math.round((Math.random() * 2 - 1) * intensityPx * decay * 10) / 10,
      });
      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => {
      alive = false;
      cancelAnimationFrame(rafId);
      setOffset({ x: 0, y: 0 });
    };
  }, [triggerKey, intensityPx]);

  return useMemo<React.CSSProperties>(
    () =>
      offset.x === 0 && offset.y === 0
        ? {}
        : { transform: `translate3d(${offset.x}px, ${offset.y}px, 0)` },
    [offset.x, offset.y],
  );
}

interface PresetVisual {
  accentBorder: string;
  accentBg: string;
  iconColor: string;
  sfx: SfxName;
  Icon: React.ComponentType<{ className?: string }>;
}

const PRESET_VISUALS: Record<ReactionVfxPreset, PresetVisual> = {
  alkali_water: {
    accentBorder: 'border-amber-400/90 shadow-[0_0_28px_rgba(251,191,36,0.5)]',
    accentBg: 'from-amber-500/25 via-orange-600/20 to-slate-950/95',
    iconColor: 'text-amber-300',
    sfx: 'reaction_explosion',
    Icon: Flame,
  },
  combustion: {
    accentBorder: 'border-orange-500/90 shadow-[0_0_28px_rgba(249,115,22,0.52)]',
    accentBg: 'from-orange-500/25 via-rose-600/20 to-slate-950/95',
    iconColor: 'text-orange-300',
    sfx: 'reaction_explosion',
    Icon: Flame,
  },
  acid_base: {
    accentBorder: 'border-lime-400/90 shadow-[0_0_24px_rgba(132,204,22,0.45)]',
    accentBg: 'from-lime-500/25 via-emerald-600/20 to-slate-950/95',
    iconColor: 'text-lime-300',
    sfx: 'reaction_acid',
    Icon: Droplets,
  },
  corrosion: {
    accentBorder: 'border-emerald-400/90 shadow-[0_0_24px_rgba(16,185,129,0.45)]',
    accentBg: 'from-emerald-500/25 via-teal-600/20 to-slate-950/95',
    iconColor: 'text-emerald-300',
    sfx: 'reaction_acid',
    Icon: Droplets,
  },
  precipitation: {
    accentBorder: 'border-sky-300/90 shadow-[0_0_26px_rgba(125,211,252,0.5)]',
    accentBg: 'from-sky-400/25 via-cyan-600/20 to-slate-950/95',
    iconColor: 'text-sky-200',
    sfx: 'reaction_freeze',
    Icon: Snowflake,
  },
  electrolysis: {
    accentBorder: 'border-cyan-400/90 shadow-[0_0_28px_rgba(34,211,238,0.55)]',
    accentBg: 'from-cyan-400/25 via-blue-600/20 to-slate-950/95',
    iconColor: 'text-cyan-300',
    sfx: 'reaction_lightning',
    Icon: Zap,
  },
  nuclear: {
    accentBorder: 'border-fuchsia-400/90 shadow-[0_0_30px_rgba(232,121,249,0.55)]',
    accentBg: 'from-fuchsia-500/25 via-lime-500/20 to-slate-950/95',
    iconColor: 'text-lime-300',
    sfx: 'reaction_explosion',
    Icon: Radiation,
  },
  catalyst: {
    accentBorder: 'border-yellow-300/90 shadow-[0_0_26px_rgba(253,224,71,0.5)]',
    accentBg: 'from-yellow-400/25 via-amber-500/20 to-slate-950/95',
    iconColor: 'text-yellow-300',
    sfx: 'chain_link',
    Icon: Sparkles,
  },
  noble_gas: {
    accentBorder: 'border-violet-400/90 shadow-[0_0_26px_rgba(167,139,250,0.5)]',
    accentBg: 'from-violet-500/25 via-cyan-500/20 to-slate-950/95',
    iconColor: 'text-violet-300',
    sfx: 'chain_link',
    Icon: Shield,
  },
};

function formatEquationPretty(raw: string): string {
  return raw.replace(/->/g, '→').trim();
}

export const ReactionCutInOverlay: React.FC<ReactionCutInOverlayProps> = ({
  reaction,
  durationMs = 1500,
  position = 'top',
  enableSound = true,
  onDone,
  className = '',
}) => {
  const [visible, setVisible] = useState(false);

  const preset = useMemo(
    () => resolveReactionVfxPreset(reaction?.vfx_tag ?? reaction?.category),
    [reaction?.vfx_tag, reaction?.category],
  );

  useEffect(() => {
    if (!reaction) {
      setVisible(false);
      return;
    }
    setVisible(true);
    if (enableSound) {
      soundManagerV4.playSfx(PRESET_VISUALS[preset].sfx);
    }

    const timer = setTimeout(() => {
      setVisible(false);
      onDone?.();
    }, Math.max(400, durationMs));

    return () => clearTimeout(timer);
  }, [reaction, durationMs, enableSound, onDone, preset]);

  if (!reaction || !visible) return null;

  const visual = PRESET_VISUALS[preset];
  const Icon = visual.Icon;

  const effectChips: Array<{ label: string; color: string }> = [];
  if (reaction.badge_vi) {
    effectChips.push({ label: reaction.badge_vi, color: 'bg-cyan-500/25 text-cyan-200 border-cyan-400/50' });
  }
  if ((reaction.bonus_damage ?? 0) > 0) {
    effectChips.push({
      label: `+${reaction.bonus_damage} DMG`,
      color: 'bg-amber-500/25 text-amber-200 border-amber-400/50',
    });
  }
  if ((reaction.true_damage ?? 0) > 0) {
    effectChips.push({
      label: `⚡ ${reaction.true_damage} CHUẨN`,
      color: 'bg-fuchsia-500/25 text-fuchsia-200 border-fuchsia-400/50',
    });
  }
  if ((reaction.stun_turns ?? 0) > 0) {
    effectChips.push({
      label: `CHOÁNG ${reaction.stun_turns}L`,
      color: 'bg-sky-500/25 text-sky-200 border-sky-400/50',
    });
  }
  if ((reaction.shield_granted ?? 0) > 0) {
    effectChips.push({
      label: `+${reaction.shield_granted} KHIÊN`,
      color: 'bg-violet-500/25 text-violet-200 border-violet-400/50',
    });
  }
  if ((reaction.heal_and_cleanse ?? 0) > 0) {
    effectChips.push({
      label: `+${reaction.heal_and_cleanse} HP`,
      color: 'bg-emerald-500/25 text-emerald-200 border-emerald-400/50',
    });
  }

  return (
    <div
      aria-live="polite"
      className={[
        'pointer-events-none fixed inset-x-0 z-50 flex justify-center px-3',
        position === 'center' ? 'top-1/2 -translate-y-1/2' : 'top-16 sm:top-20',
        className,
      ].join(' ')}
    >
      <div
        className={[
          'animate-fadeIn flex max-w-xl w-full sm:w-auto items-center gap-3 rounded-2xl border-2 bg-gradient-to-r px-4 py-2.5 backdrop-blur-md',
          visual.accentBg,
          visual.accentBorder,
        ].join(' ')}
      >
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-950/75 border border-white/15">
          <Icon className={`h-5 w-5 ${visual.iconColor}`} />
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="truncate text-sm font-black uppercase tracking-wide text-white">
              {reaction.name_vi}
            </span>
            {effectChips.slice(0, 3).map((chip) => (
              <span
                key={chip.label}
                className={`rounded-full border px-2 py-0.5 text-[10px] font-extrabold leading-none ${chip.color}`}
              >
                {chip.label}
              </span>
            ))}
          </div>

          <div className="mt-0.5 truncate font-mono text-xs sm:text-sm font-bold text-cyan-100">
            {formatEquationPretty(reaction.balanced_equation)}
          </div>
        </div>
      </div>
    </div>
  );
};

export default ReactionCutInOverlay;
