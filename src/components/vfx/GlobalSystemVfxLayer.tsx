// src/components/vfx/GlobalSystemVfxLayer.tsx
// System-Wide 60-120FPS Object-Pooled VFX Overlay + Ambient World Shaders + Audio-Reactive Border
// + First-Time Scientific Breakthrough Easter Egg Cut-In (Phase 2 — Parts 2 & 4.2)

import React, { useEffect, useRef, useState } from 'react';
import { Sparkles, FlaskConical, Gift, X } from 'lucide-react';
import { VfxCanvasStageEngine } from '../../vfx/vfxCanvasStage';
import { getUniqueVfxById } from '../../vfx/vfxCatalog500';
import {
  getGraphicsTelemetry,
  startAdaptiveFpsWatchdog,
  subscribeGraphicsTelemetry,
  type LiveGraphicsTelemetry,
} from '../../vfx/graphicsControl';
import {
  getActiveComboLoadout,
  subscribeComboLoadout,
  type ComboLoadout,
} from '../../vfx/loadoutPresets';
import { adaptiveAudio } from '../../vfx/soundManagerV4';

export interface BreakthroughCutInPayload {
  id: string;
  titleVi: string;
  equation: string;
  descVi: string;
  rewardAtm: number;
  vfxId?: string;
}

const DISCOVERED_BREAKTHROUGHS_KEY = 'elementa_discovered_breakthroughs_v2';

export function triggerGlobalSystemVfx(
  vfxId: string,
  x?: number,
  y?: number,
  density = 1,
): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent('elementa:vfx-trigger', {
      detail: { vfxId, x, y, density },
    }),
  );
}

/**
 * Triggers the Scientific Breakthrough 3D Cut-In & Mystery Chest banner the FIRST time
 * a player pulls off an iconic rare reaction (Thermite, Aqua Regia, Nuclear Fusion, etc.).
 */
export function triggerScientificBreakthrough(payload: BreakthroughCutInPayload): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const raw = window.localStorage.getItem(DISCOVERED_BREAKTHROUGHS_KEY);
    const discovered: string[] = raw ? JSON.parse(raw) : [];
    if (discovered.includes(payload.id)) return false;
    discovered.push(payload.id);
    window.localStorage.setItem(DISCOVERED_BREAKTHROUGHS_KEY, JSON.stringify(discovered));
  } catch {
    // proceed even if localStorage is restricted
  }
  window.dispatchEvent(new CustomEvent('elementa:breakthrough-cutin', { detail: payload }));
  return true;
}

export interface GlobalSystemVfxLayerProps {
  disabled?: boolean;
}

export const GlobalSystemVfxLayer: React.FC<GlobalSystemVfxLayerProps> = ({
  disabled = false,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<VfxCanvasStageEngine | null>(null);
  const loadoutRef = useRef<ComboLoadout>(getActiveComboLoadout());
  const telemetryRef = useRef<LiveGraphicsTelemetry>(getGraphicsTelemetry());
  const [audioPulse, setAudioPulse] = useState(0);
  const [breakthrough, setBreakthrough] = useState<BreakthroughCutInPayload | null>(null);

  // Start global adaptive FPS monitor once
  useEffect(() => {
    const stopWatchdog = startAdaptiveFpsWatchdog();
    const unsubTel = subscribeGraphicsTelemetry((t) => {
      telemetryRef.current = t;
    });
    const unsubLoadout = subscribeComboLoadout((l) => {
      loadoutRef.current = l;
    });
    return () => {
      stopWatchdog();
      unsubTel();
      unsubLoadout();
    };
  }, []);

  // Main pooled Canvas2D loop (pauses cleanly when hidden or SAVER)
  useEffect(() => {
    if (disabled || typeof window === 'undefined') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const engine = new VfxCanvasStageEngine();
    engineRef.current = engine;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, telemetryRef.current.profile.maxDpr);
      canvas.width = Math.max(1, Math.floor(window.innerWidth * dpr));
      canvas.height = Math.max(1, Math.floor(window.innerHeight * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    let lastTrailAt = 0;
    const onPointerMove = (e: PointerEvent) => {
      const tel = telemetryRef.current;
      if (!tel.profile.enableCursorVfx || document.visibilityState === 'hidden') return;
      const now = performance.now();
      if (now - lastTrailAt < 65) return;
      lastTrailAt = now;
      const spec = getUniqueVfxById(loadoutRef.current.cursorFxId);
      if (spec) engine.emit(spec, e.clientX, e.clientY, 0.24);
    };

    const onPointerDown = (e: PointerEvent) => {
      const tel = telemetryRef.current;
      if (!tel.profile.enableCursorVfx || document.visibilityState === 'hidden') return;
      const spec = getUniqueVfxById(loadoutRef.current.clickFxId);
      if (spec) engine.emit(spec, e.clientX, e.clientY, 0.55);
    };

    const onCustomTrigger = (ev: Event) => {
      const detail = (ev as CustomEvent<{ vfxId: string; x?: number; y?: number; density?: number }>)
        .detail;
      if (!detail?.vfxId) return;
      const spec = getUniqueVfxById(detail.vfxId);
      if (!spec) return;
      const x = detail.x ?? window.innerWidth * 0.5;
      const y = detail.y ?? window.innerHeight * 0.45;
      engine.emit(spec, x, y, detail.density ?? 1);
    };

    const onBreakthrough = (ev: Event) => {
      const detail = (ev as CustomEvent<BreakthroughCutInPayload>).detail;
      if (!detail) return;
      setBreakthrough(detail);
      const spec = getUniqueVfxById(detail.vfxId ?? 'vfx_rx_supernova_chain_x3');
      if (spec) {
        engine.emit(spec, window.innerWidth * 0.5, window.innerHeight * 0.42, 1.35);
      }
      adaptiveAudio.playRarityFanfare('MythicIsotope');
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerdown', onPointerDown, { passive: true });
    window.addEventListener('elementa:vfx-trigger', onCustomTrigger);
    window.addEventListener('elementa:breakthrough-cutin', onBreakthrough);

    let rafId = 0;
    let lastTime = performance.now();
    let lastAmbientEmit = 0;
    let lastPulseStateAt = 0;

    const frame = (now: number) => {
      rafId = requestAnimationFrame(frame);
      if (document.visibilityState === 'hidden') {
        lastTime = now;
        return;
      }

      const tel = telemetryRef.current;
      const minFrameMs = tel.profile.targetFps === 30 ? 31 : 0;
      const elapsedMs = now - lastTime;
      if (elapsedMs < minFrameMs) return;

      const dt = Math.min(0.05, elapsedMs / 1000);
      lastTime = now;

      // Ambient world shader gentle periodic drift
      if (tel.profile.enableWorldShader && now - lastAmbientEmit > 1650) {
        lastAmbientEmit = now;
        const envSpec = getUniqueVfxById(loadoutRef.current.backdropFxId);
        if (envSpec) {
          const rx = window.innerWidth * (0.12 + Math.random() * 0.76);
          const ry = window.innerHeight * (0.14 + Math.random() * 0.65);
          engine.emit(envSpec, rx, ry, 0.22);
        }
      }

      // Throttled Audio-Reactive border pulse update (~20Hz)
      if (now - lastPulseStateAt > 50) {
        lastPulseStateAt = now;
        const pulse = tel.audioReactiveEnabled ? adaptiveAudio.getAudioReactivePulse() : 0;
        setAudioPulse((prev) => (Math.abs(prev - pulse) > 0.04 ? pulse : prev));
      }

      ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
      if (engine.getActiveParticleCount() > 0) {
        engine.updateAndDraw(ctx, dt);
      }
    };

    rafId = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('elementa:vfx-trigger', onCustomTrigger);
      window.removeEventListener('elementa:breakthrough-cutin', onBreakthrough);
      engine.clear();
      engineRef.current = null;
    };
  }, [disabled]);

  // Auto-dismiss breakthrough banner after 6.5s
  useEffect(() => {
    if (!breakthrough) return;
    const t = window.setTimeout(() => setBreakthrough(null), 6500);
    return () => window.clearTimeout(t);
  }, [breakthrough]);

  return (
    <>
      {!disabled && (
        <canvas
          ref={canvasRef}
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-[55] w-screen h-screen"
        />
      )}

      {/* Subtle Audio-Reactive Viewport Rim Pulse */}
      {!disabled && audioPulse > 0.05 && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-[54] transition-opacity duration-100"
          style={{
            boxShadow: `inset 0 0 ${Math.round(28 + audioPulse * 46)}px ${loadoutRef.current.accentHex}${Math.round(
              audioPulse * 75,
            )
              .toString(16)
              .padStart(2, '0')}`,
          }}
        />
      )}

      {/* First-Time Scientific Breakthrough Easter Egg Cut-In */}
      {breakthrough && (
        <div className="fixed inset-0 z-[85] pointer-events-none flex items-center justify-center p-4">
          <div className="pointer-events-auto max-w-lg w-full rounded-3xl border-2 border-amber-400/70 bg-slate-950/95 backdrop-blur-xl shadow-[0_0_60px_rgba(251,191,36,0.45)] p-6 text-center space-y-4 animate-fadeIn">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/20 border border-amber-400/50 text-amber-300 text-xs font-extrabold uppercase tracking-wider">
                <Sparkles className="w-4 h-4" /> Khám Phá Khoa Học Đột Phá!
              </span>
              <button
                type="button"
                onClick={() => setBreakthrough(null)}
                aria-label="Đóng thông báo đột phá"
                className="w-8 h-8 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="mx-auto w-16 h-16 rounded-2xl bg-gradient-to-br from-amber-400 via-orange-500 to-fuchsia-600 flex items-center justify-center shadow-lg">
              <FlaskConical className="w-8 h-8 text-slate-950" />
            </div>

            <div className="space-y-1.5">
              <h3 className="text-2xl font-black text-white">{breakthrough.titleVi}</h3>
              <div className="inline-block px-3 py-1 rounded-xl bg-slate-900 border border-cyan-500/40 font-mono text-sm font-bold text-cyan-300">
                {breakthrough.equation}
              </div>
              <p className="text-sm text-slate-300 pt-1">{breakthrough.descVi}</p>
            </div>

            <div className="rounded-2xl border border-emerald-400/40 bg-emerald-500/10 px-4 py-3 flex items-center justify-center gap-2 text-emerald-300 font-bold text-base">
              <Gift className="w-5 h-5" />
              <span>Rương Bí Ẩn Lần Đầu: +{breakthrough.rewardAtm} ATM &amp; Huy Hiệu Đột Phá!</span>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
