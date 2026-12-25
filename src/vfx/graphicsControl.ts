// src/vfx/graphicsControl.ts
// 4-Tier Graphics & VFX Control Center + Adaptive FPS Scaling Watchdog (Phase 2 — Part 4.1)
// Modes: SAVER (30FPS) | BALANCED (60FPS) | HIGH (60FPS+3D+Shaders) | ULTRA (120FPS+500+VFX+Bloom+Audio-Reactive)
// Automatically pauses animations when tab is hidden (`visibilityState === 'hidden'`) and steps down
// particle density if FPS drops below 40 for 3 consecutive seconds.

import { setGraphicsQuality } from './threeCore';

export type Phase2GraphicsPreset = 'SAVER' | 'BALANCED' | 'HIGH' | 'ULTRA';

export interface GraphicsPresetProfile {
  id: Phase2GraphicsPreset;
  labelVi: string;
  shortVi: string;
  descVi: string;
  targetFps: 30 | 60 | 120;
  maxParticles: number;
  particleDensity: number;
  enable3DShowcase: boolean;
  enableWorldShader: boolean;
  enableCursorVfx: boolean;
  enableBloom: boolean;
  enableAudioReactive: boolean;
  maxDpr: number;
  legacyThreeTier: 'low' | 'medium' | 'high';
}

export const PHASE2_GRAPHICS_PROFILES: Record<Phase2GraphicsPreset, GraphicsPresetProfile> = {
  SAVER: {
    id: 'SAVER',
    labelVi: 'Tiết Kiệm (30 FPS)',
    shortVi: 'Tiết Kiệm',
    descVi: '30 FPS, tắt hạt nặng & shader nền — siêu mượt máy yếu & tiết kiệm pin',
    targetFps: 30,
    maxParticles: 60,
    particleDensity: 0.3,
    enable3DShowcase: false,
    enableWorldShader: false,
    enableCursorVfx: false,
    enableBloom: false,
    enableAudioReactive: false,
    maxDpr: 1,
    legacyThreeTier: 'low',
  },
  BALANCED: {
    id: 'BALANCED',
    labelVi: 'Cân Bằng (60 FPS)',
    shortVi: 'Cân Bằng',
    descVi: '60 FPS ổn định, hạt tối ưu Object Pool & đầy đủ hiệu ứng phản ứng',
    targetFps: 60,
    maxParticles: 240,
    particleDensity: 0.68,
    enable3DShowcase: true,
    enableWorldShader: true,
    enableCursorVfx: true,
    enableBloom: false,
    enableAudioReactive: false,
    maxDpr: 1.5,
    legacyThreeTier: 'medium',
  },
  HIGH: {
    id: 'HIGH',
    labelVi: 'Cao Cấp (60 FPS + 3D)',
    shortVi: 'Cao Cấp',
    descVi: '60 FPS + Sảnh 3D + Shader Môi Trường + Con trỏ nguyên tố đầy đủ',
    targetFps: 60,
    maxParticles: 480,
    particleDensity: 1.0,
    enable3DShowcase: true,
    enableWorldShader: true,
    enableCursorVfx: true,
    enableBloom: true,
    enableAudioReactive: true,
    maxDpr: 2,
    legacyThreeTier: 'high',
  },
  ULTRA: {
    id: 'ULTRA',
    labelVi: 'Siêu Cấp ULTRA (120 FPS)',
    shortVi: 'ULTRA',
    descVi: '120 FPS + Toàn bộ 500+ VFX + Bloom + Sóng nhạc Audio-Reactive',
    targetFps: 120,
    maxParticles: 820,
    particleDensity: 1.35,
    enable3DShowcase: true,
    enableWorldShader: true,
    enableCursorVfx: true,
    enableBloom: true,
    enableAudioReactive: true,
    maxDpr: 2,
    legacyThreeTier: 'high',
  },
};

export interface LiveGraphicsTelemetry {
  preset: Phase2GraphicsPreset;
  profile: GraphicsPresetProfile;
  fps: number;
  adaptiveStepDownActive: boolean;
  effectiveParticleScale: number;
  autoScaleEnabled: boolean;
  audioReactiveEnabled: boolean;
}

const STORAGE_KEY = 'elementa_phase2_graphics_preset_v1';

let currentPreset: Phase2GraphicsPreset = loadInitialPreset();
let autoScaleEnabled = true;
let audioReactiveOverride: boolean | null = null;
let liveFps = 60;
let adaptiveStepDownActive = false;
let effectiveParticleScale = PHASE2_GRAPHICS_PROFILES[currentPreset].particleDensity;

type Listener = (telemetry: LiveGraphicsTelemetry) => void;
const listeners = new Set<Listener>();

function loadInitialPreset(): Phase2GraphicsPreset {
  if (typeof window === 'undefined' || typeof window.localStorage === 'undefined') {
    return 'HIGH';
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw === 'SAVER' || raw === 'BALANCED' || raw === 'HIGH' || raw === 'ULTRA') {
      return raw;
    }
    const prefersReduced =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return 'SAVER';
    const cores = navigator.hardwareConcurrency ?? 4;
    if (cores <= 2) return 'SAVER';
    if (cores >= 8) return 'HIGH';
  } catch {
    // ignore
  }
  return 'BALANCED';
}

function buildTelemetry(): LiveGraphicsTelemetry {
  const profile = PHASE2_GRAPHICS_PROFILES[currentPreset];
  return {
    preset: currentPreset,
    profile,
    fps: liveFps,
    adaptiveStepDownActive,
    effectiveParticleScale,
    autoScaleEnabled,
    audioReactiveEnabled:
      audioReactiveOverride !== null ? audioReactiveOverride : profile.enableAudioReactive,
  };
}

function notify(): void {
  const snap = buildTelemetry();
  for (const cb of listeners) {
    try {
      cb(snap);
    } catch {
      // keep other subscribers alive
    }
  }
}

export function getGraphicsTelemetry(): LiveGraphicsTelemetry {
  return buildTelemetry();
}

export function setPhase2GraphicsPreset(preset: Phase2GraphicsPreset): void {
  currentPreset = preset;
  adaptiveStepDownActive = false;
  const profile = PHASE2_GRAPHICS_PROFILES[preset];
  effectiveParticleScale = profile.particleDensity;
  setGraphicsQuality(profile.legacyThreeTier, true);
  if (typeof window !== 'undefined' && typeof window.localStorage !== 'undefined') {
    try {
      window.localStorage.setItem(STORAGE_KEY, preset);
    } catch {
      // ignore
    }
  }
  notify();
}

export function setAdaptiveFpsScalingEnabled(enabled: boolean): void {
  autoScaleEnabled = enabled;
  if (!enabled) {
    adaptiveStepDownActive = false;
    effectiveParticleScale = PHASE2_GRAPHICS_PROFILES[currentPreset].particleDensity;
  }
  notify();
}

export function setAudioReactiveToggle(enabled: boolean): void {
  audioReactiveOverride = enabled;
  notify();
}

export function subscribeGraphicsTelemetry(cb: Listener): () => void {
  listeners.add(cb);
  cb(buildTelemetry());
  return () => listeners.delete(cb);
}

/**
 * Starts a lightweight rAF FPS monitor with 3-second consecutive < 40 FPS adaptive step-down.
 * Automatically pauses when tab is hidden (`document.visibilityState === 'hidden'`).
 * Returns cleanup function.
 */
export function startAdaptiveFpsWatchdog(): () => void {
  if (typeof window === 'undefined' || typeof requestAnimationFrame === 'undefined') {
    return () => {};
  }

  let rafId = 0;
  let frameCount = 0;
  let windowStart = performance.now();
  let consecutiveLowSecs = 0;
  let consecutiveHighSecs = 0;

  const tick = (now: number) => {
    if (document.visibilityState !== 'hidden') {
      frameCount += 1;
      const elapsed = now - windowStart;
      if (elapsed >= 1000) {
        const measured = Math.round((frameCount * 1000) / elapsed);
        liveFps = Math.max(1, Math.min(240, measured));
        frameCount = 0;
        windowStart = now;

        if (autoScaleEnabled && currentPreset !== 'SAVER') {
          if (liveFps < 40) {
            consecutiveLowSecs += 1;
            consecutiveHighSecs = 0;
            if (consecutiveLowSecs >= 3) {
              adaptiveStepDownActive = true;
              effectiveParticleScale = Math.max(0.28, effectiveParticleScale * 0.65);
              consecutiveLowSecs = 0;
            }
          } else if (liveFps >= 55 && adaptiveStepDownActive) {
            consecutiveHighSecs += 1;
            consecutiveLowSecs = 0;
            if (consecutiveHighSecs >= 5) {
              adaptiveStepDownActive = false;
              effectiveParticleScale = PHASE2_GRAPHICS_PROFILES[currentPreset].particleDensity;
              consecutiveHighSecs = 0;
            }
          } else {
            consecutiveLowSecs = 0;
          }
        }
        notify();
      }
    } else {
      frameCount = 0;
      windowStart = now;
    }

    rafId = requestAnimationFrame(tick);
  };

  rafId = requestAnimationFrame(tick);
  return () => cancelAnimationFrame(rafId);
}
