// Canvas-Rendered 60FPS Living Avatar Frame powered by Rust WASM Kinematics
// Uses `wasmBridge.computeDragonSpine` & `wasmBridge.computeElectronOrbits`
// Supports: `frame_default`, `frame_dragon_spine`, `frame_electron_orbit`, `frame_black_hole`, `frame_fusion_phoenix`

import React, { useEffect, useRef } from 'react';
import wasmBridge, {
  type DragonSpineFrame,
  type ElectronOrbitsFrame,
} from '../services/wasmBridge';

export type LivingFrameId =
  | 'frame_default'
  | 'frame_dragon_spine'
  | 'frame_electron_orbit'
  | 'frame_black_hole'
  | 'frame_fusion_phoenix';

export interface LivingAvatarFrameProps {
  /** Frame cosmetic ID (`frame_default`, `frame_dragon_spine`, `frame_electron_orbit`, `frame_black_hole`, `frame_fusion_phoenix`). */
  frameId?: LivingFrameId | string | null;
  /** Outer diameter in CSS pixels (default 76). */
  size?: number;
  /** Short avatar text or element symbol (e.g. `Na`, `Au`, or user initials). */
  avatarText?: string;
  /** Optional avatar image URL. */
  avatarUrl?: string;
  /** Optional corner level/rank pill (e.g. `Lv.12`). */
  badge?: string | number;
  paused?: boolean;
  className?: string;
  children?: React.ReactNode;
}

export function normalizeLivingFrameId(frameId?: string | null): LivingFrameId {
  const key = (frameId ?? 'frame_default').trim().toLowerCase();
  if (key.includes('dragon')) return 'frame_dragon_spine';
  if (key.includes('electron') || key.includes('orbit')) return 'frame_electron_orbit';
  if (key.includes('black_hole') || key.includes('blackhole') || key.includes('horizon')) {
    return 'frame_black_hole';
  }
  if (key.includes('phoenix') || key.includes('fusion')) return 'frame_fusion_phoenix';
  return 'frame_default';
}

export const LivingAvatarFrame: React.FC<LivingAvatarFrameProps> = ({
  frameId = 'frame_default',
  size = 76,
  avatarText = 'Na',
  avatarUrl,
  badge,
  paused = false,
  className = '',
  children,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const resolvedFrame = normalizeLivingFrameId(frameId);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || typeof window === 'undefined' || typeof requestAnimationFrame === 'undefined') {
      return;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const canvasPx = Math.round(size * 1.48);
    canvas.width = Math.round(canvasPx * dpr);
    canvas.height = Math.round(canvasPx * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const cx = canvasPx / 2;
    const cy = canvasPx / 2;
    const ringRadius = size * 0.53;

    let alive = true;
    let rafId = 0;
    let wasmInFlight = false;
    let dragonFrame: DragonSpineFrame | null = null;
    let electronFrame: ElectronOrbitsFrame | null = null;
    const startMs = performance.now();

    const requestWasmKinematics = (timeSec: number) => {
      if (wasmInFlight) return;
      if (resolvedFrame === 'frame_dragon_spine') {
        wasmInFlight = true;
        void wasmBridge
          .computeDragonSpine(timeSec, cx, cy, ringRadius, 24)
          .then((frame) => {
            if (alive) dragonFrame = frame;
          })
          .catch(() => {})
          .finally(() => {
            wasmInFlight = false;
          });
      } else if (resolvedFrame === 'frame_electron_orbit') {
        wasmInFlight = true;
        void wasmBridge
          .computeElectronOrbits(timeSec, cx, cy, ringRadius * 1.12, 3)
          .then((frame) => {
            if (alive) electronFrame = frame;
          })
          .catch(() => {})
          .finally(() => {
            wasmInFlight = false;
          });
      }
    };

    const drawDefault = (t: number) => {
      const pulse = 0.72 + Math.sin(t * 2.4) * 0.22;
      ctx.save();
      ctx.strokeStyle = `rgba(56, 189, 248, ${pulse})`;
      ctx.lineWidth = Math.max(2, size * 0.036);
      ctx.shadowColor = '#38BDF8';
      ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.arc(cx, cy, ringRadius, 0, Math.PI * 2);
      ctx.stroke();

      // Subtle rotating ion arc
      ctx.strokeStyle = 'rgba(186, 230, 253, 0.85)';
      ctx.lineWidth = Math.max(1.5, size * 0.024);
      ctx.beginPath();
      ctx.arc(cx, cy, ringRadius + 3, t * 1.1, t * 1.1 + Math.PI * 0.65);
      ctx.stroke();
      ctx.restore();
    };

    const drawDragonSpine = (t: number) => {
      // Base molten plasma halo
      ctx.save();
      ctx.strokeStyle = 'rgba(249, 115, 22, 0.35)';
      ctx.lineWidth = Math.max(2, size * 0.035);
      ctx.beginPath();
      ctx.arc(cx, cy, ringRadius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      const frame = dragonFrame;
      if (!frame || frame.segments.length < 2) {
        drawDefault(t);
        return;
      }

      ctx.save();
      const segs = frame.segments;

      // Tapered glowing dragon ribs
      for (let i = segs.length - 1; i >= 0; i--) {
        const s = segs[i];
        const energy = 1 - s.t;
        const hue = 190 - energy * 150; // Cyan tail -> Molten amber/crimson head
        ctx.strokeStyle = `hsla(${hue}, 96%, ${55 + s.glow * 18}%, ${0.28 + energy * 0.68})`;
        ctx.lineWidth = Math.max(1.2, (size / 76) * (1.2 + energy * 1.9));
        ctx.beginPath();
        ctx.moveTo(s.left_x, s.left_y);
        ctx.lineTo(s.right_x, s.right_y);
        ctx.stroke();
      }

      // Continuous glowing articulated spine
      ctx.shadowColor = '#FB923C';
      ctx.shadowBlur = 12;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (let i = 1; i < segs.length; i++) {
        const prev = segs[i - 1];
        const curr = segs[i];
        const energy = 1 - curr.t;
        ctx.strokeStyle =
          energy > 0.65
            ? `rgba(253, 224, 71, ${0.55 + energy * 0.45})`
            : `rgba(56, 189, 248, ${0.3 + energy * 0.6})`;
        ctx.lineWidth = Math.max(1.5, (size / 76) * (1.5 + energy * 3.4));
        ctx.beginPath();
        ctx.moveTo(prev.x, prev.y);
        ctx.lineTo(curr.x, curr.y);
        ctx.stroke();
      }

      // Dragon Head Crown + Glowing Eye
      const head = segs[0];
      ctx.translate(head.x, head.y);
      ctx.rotate(head.angle);
      const hs = Math.max(4.5, size * 0.085);
      ctx.fillStyle = '#FEF08A';
      ctx.shadowColor = '#F97316';
      ctx.shadowBlur = 16;
      ctx.beginPath();
      ctx.moveTo(hs * 1.45, 0);
      ctx.lineTo(-hs * 0.6, -hs * 0.72);
      ctx.lineTo(-hs * 0.25, 0);
      ctx.lineTo(-hs * 0.6, hs * 0.72);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    };

    const drawElectronOrbit = (t: number) => {
      const frame = electronFrame;
      // Core nucleus ring
      ctx.save();
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.65)';
      ctx.lineWidth = Math.max(2, size * 0.032);
      ctx.beginPath();
      ctx.arc(cx, cy, ringRadius * 0.96, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      if (!frame) {
        drawDefault(t);
        return;
      }

      const shellColors = ['#38BDF8', '#A78BFA', '#2DD4BF', '#F472B6'];

      // Draw orbital ellipses
      ctx.save();
      frame.shells.forEach((shell) => {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(shell.rotation);
        ctx.strokeStyle = shellColors[shell.shell_index % shellColors.length];
        ctx.globalAlpha = 0.42;
        ctx.lineWidth = Math.max(1.1, size * 0.018);
        ctx.beginPath();
        ctx.ellipse(0, 0, Math.max(2, shell.rx), Math.max(2, shell.ry), 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      });
      ctx.restore();

      // Depth-sorted quantum electrons
      const sorted = [...frame.electrons].sort((a, b) => a.z - b.z);
      for (const e of sorted) {
        const col = shellColors[e.shell_index % shellColors.length];
        const r = Math.max(2, (size / 76) * 3.4 * e.depth_scale);
        ctx.save();
        ctx.globalAlpha = Math.max(0.25, Math.min(1, e.alpha));
        ctx.shadowColor = col;
        ctx.shadowBlur = 10 * e.depth_scale;
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(e.x, e.y, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = col;
        ctx.lineWidth = 1.4;
        ctx.stroke();
        ctx.restore();
      }
    };

    const drawBlackHole = (t: number) => {
      ctx.save();
      // Outer gravitational lensing glow
      const grad = ctx.createRadialGradient(
        cx,
        cy,
        ringRadius * 0.85,
        cx,
        cy,
        ringRadius * 1.42,
      );
      grad.addColorStop(0, 'rgba(15, 23, 42, 0.95)');
      grad.addColorStop(0.45, 'rgba(139, 92, 246, 0.55)');
      grad.addColorStop(0.72, 'rgba(244, 63, 94, 0.45)');
      grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, cy, ringRadius * 1.42, 0, Math.PI * 2);
      ctx.fill();

      // Swirling relativistic accretion arcs
      for (let i = 0; i < 6; i++) {
        const a0 = t * (1.2 + i * 0.22) + (i * Math.PI) / 3;
        const r = ringRadius * (1.03 + (i % 3) * 0.09);
        ctx.strokeStyle =
          i % 2 === 0 ? 'rgba(251, 146, 60, 0.85)' : 'rgba(192, 132, 252, 0.82)';
        ctx.lineWidth = Math.max(1.6, size * 0.028);
        ctx.shadowColor = i % 2 === 0 ? '#FB923C' : '#C084FC';
        ctx.shadowBlur = 12;
        ctx.beginPath();
        ctx.arc(cx, cy, r, a0, a0 + Math.PI * 0.52);
        ctx.stroke();
      }

      // Razor-sharp photon ring
      ctx.strokeStyle = '#FFF7ED';
      ctx.lineWidth = Math.max(1.6, size * 0.025);
      ctx.shadowColor = '#F43F5E';
      ctx.shadowBlur = 14;
      ctx.beginPath();
      ctx.arc(cx, cy, ringRadius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    };

    const drawFusionPhoenix = (t: number) => {
      ctx.save();
      const flap = Math.sin(t * 4.2) * 0.22;
      // Solar corona core ring
      ctx.strokeStyle = '#FBBF24';
      ctx.lineWidth = Math.max(2.2, size * 0.038);
      ctx.shadowColor = '#F97316';
      ctx.shadowBlur = 14;
      ctx.beginPath();
      ctx.arc(cx, cy, ringRadius, 0, Math.PI * 2);
      ctx.stroke();

      // Twin symmetric plasma phoenix wings (left & right)
      for (const side of [-1, 1]) {
        for (let f = 0; f < 4; f++) {
          const baseAngle = side === 1 ? -0.35 + f * 0.24 : Math.PI + 0.35 - f * 0.24;
          const wingAngle = baseAngle + side * flap * (1 + f * 0.18);
          const len = ringRadius * (0.48 - f * 0.06);
          const x0 = cx + Math.cos(wingAngle) * (ringRadius * 0.95);
          const y0 = cy + Math.sin(wingAngle) * (ringRadius * 0.95);
          const x1 = cx + Math.cos(wingAngle - side * 0.22) * (ringRadius + len);
          const y1 = cy + Math.sin(wingAngle - side * 0.22) * (ringRadius + len);

          const featherGrad = ctx.createLinearGradient(x0, y0, x1, y1);
          featherGrad.addColorStop(0, '#FEF08A');
          featherGrad.addColorStop(0.55, '#F97316');
          featherGrad.addColorStop(1, 'rgba(244, 63, 94, 0.1)');

          ctx.strokeStyle = featherGrad;
          ctx.lineWidth = Math.max(2, (size / 76) * (3.6 - f * 0.55));
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(x0, y0);
          ctx.quadraticCurveTo(
            (x0 + x1) / 2,
            (y0 + y1) / 2 - size * 0.08,
            x1,
            y1,
          );
          ctx.stroke();
        }
      }

      // Rising solar embers
      for (let i = 0; i < 6; i++) {
        const phase = (t * 0.9 + i * 0.17) % 1;
        const ex = cx + Math.cos(i * 1.4 + t * 2) * ringRadius * 0.95;
        const ey = cy + ringRadius * 0.7 - phase * ringRadius * 1.9;
        ctx.fillStyle = `rgba(253, 224, 71, ${1 - phase})`;
        ctx.beginPath();
        ctx.arc(ex, ey, Math.max(1.2, size * 0.022 * (1 - phase)), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    };

    const render = (now: number) => {
      if (!alive) return;
      const timeSec = (now - startMs) / 1000;
      ctx.clearRect(0, 0, canvasPx, canvasPx);

      if (
        resolvedFrame === 'frame_dragon_spine' ||
        resolvedFrame === 'frame_electron_orbit'
      ) {
        requestWasmKinematics(timeSec);
      }

      switch (resolvedFrame) {
        case 'frame_dragon_spine':
          drawDragonSpine(timeSec);
          break;
        case 'frame_electron_orbit':
          drawElectronOrbit(timeSec);
          break;
        case 'frame_black_hole':
          drawBlackHole(timeSec);
          break;
        case 'frame_fusion_phoenix':
          drawFusionPhoenix(timeSec);
          break;
        default:
          drawDefault(timeSec);
          break;
      }

      if (!paused) {
        rafId = requestAnimationFrame(render);
      }
    };

    rafId = requestAnimationFrame(render);

    return () => {
      alive = false;
      cancelAnimationFrame(rafId);
    };
  }, [resolvedFrame, size, paused]);

  const canvasDim = Math.round(size * 1.48);
  const innerSize = Math.round(size * 0.86);

  return (
    <div
      className={`relative inline-flex items-center justify-center shrink-0 select-none ${className}`}
      style={{ width: size, height: size }}
    >
      {/* Inner Circular Avatar Core */}
      <div
        className="relative z-10 rounded-full overflow-hidden flex items-center justify-center bg-gradient-to-br from-slate-800 via-slate-900 to-slate-950 border border-slate-700/80 shadow-inner"
        style={{ width: innerSize, height: innerSize }}
      >
        {children ? (
          children
        ) : avatarUrl ? (
          <img
            src={avatarUrl}
            alt={avatarText}
            className="h-full w-full object-cover"
            loading="lazy"
          />
        ) : (
          <span
            className="font-black tracking-tight text-cyan-200"
            style={{ fontSize: Math.max(12, Math.round(size * 0.3)) }}
          >
            {avatarText.slice(0, 3)}
          </span>
        )}
      </div>

      {/* 60FPS Living Frame Canvas Layer (overlays ring & extends outward cleanly) */}
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="pointer-events-none absolute z-20"
        style={{
          width: canvasDim,
          height: canvasDim,
          left: '50%',
          top: '50%',
          transform: 'translate(-50%, -50%)',
        }}
      />

      {/* Optional Level / Rank Pill */}
      {badge !== undefined && badge !== '' && (
        <span className="absolute -bottom-1 right-0 z-30 rounded-full bg-slate-950/95 border border-cyan-400/70 px-1.5 py-0.5 text-[10px] font-bold leading-none text-cyan-200 shadow">
          {badge}
        </span>
      )}
    </div>
  );
};

export default LivingAvatarFrame;
