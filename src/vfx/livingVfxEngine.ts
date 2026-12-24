// Living VFX Engine (Canvas2D Hardware-Accelerated Particle, Shockwave, Arc & Impact Engine)
// Includes: 3 Quality Tiers with live <40 FPS Watchdog auto step-down, 7 Chemistry Reaction VFX presets,
// color-coded Floating Damage Numbers, Screen Shake, and 35ms Hit-Stop helper.

export type VfxQualityTier = 'HIGH' | 'BALANCED' | 'BATTERY_SAVER';

export type ReactionVfxPreset =
  | 'alkali_water'
  | 'combustion'
  | 'acid_base'
  | 'corrosion'
  | 'precipitation'
  | 'electrolysis'
  | 'nuclear'
  | 'catalyst'
  | 'noble_gas';

export type FloatingDamageType = 'PHYSICAL' | 'CHEMICAL' | 'TRUE' | 'CRIT' | 'HEAL' | 'GOLD';

interface QualityBudget {
  particleScale: number;
  maxParticles: number;
  enableGlow: boolean;
  maxDpr: number;
}

const QUALITY_BUDGETS: Record<VfxQualityTier, QualityBudget> = {
  HIGH: { particleScale: 1.0, maxParticles: 340, enableGlow: true, maxDpr: 2 },
  BALANCED: { particleScale: 0.65, maxParticles: 180, enableGlow: true, maxDpr: 1.5 },
  BATTERY_SAVER: { particleScale: 0.35, maxParticles: 80, enableGlow: false, maxDpr: 1 },
};

const VFX_QUALITY_STORAGE_KEY = 'elementa_v4_vfx_quality';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  shape: 'circle' | 'spark' | 'bubble' | 'shard' | 'hex';
  gravity: number;
  drag: number;
  rotation: number;
  vRot: number;
}

interface Shockwave {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  life: number;
  maxLife: number;
  color: string;
  lineWidth: number;
  dashed: boolean;
}

interface LightningArc {
  points: Array<{ x: number; y: number }>;
  life: number;
  maxLife: number;
  color: string;
}

interface FloatingNumber {
  text: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  type: FloatingDamageType;
  scale: number;
}

const DAMAGE_TYPE_STYLE: Record<
  FloatingDamageType,
  { fill: string; stroke: string; fontSize: number; prefix: string; suffix: string }
> = {
  PHYSICAL: { fill: '#F8FAFC', stroke: '#0F172A', fontSize: 18, prefix: '-', suffix: '' },
  CHEMICAL: { fill: '#38BDF8', stroke: '#082F49', fontSize: 20, prefix: '-', suffix: '' },
  TRUE: { fill: '#F472B6', stroke: '#500724', fontSize: 22, prefix: '⚡-', suffix: '' },
  CRIT: { fill: '#FBBF24', stroke: '#7C2D12', fontSize: 25, prefix: '-', suffix: '!' },
  HEAL: { fill: '#34D399', stroke: '#064E3B', fontSize: 19, prefix: '+', suffix: '' },
  GOLD: { fill: '#F59E0B', stroke: '#451A03', fontSize: 18, prefix: '+', suffix: ' ELC' },
};

export function getStoredVfxQuality(): VfxQualityTier {
  if (typeof window === 'undefined' || typeof window.localStorage === 'undefined') {
    return 'HIGH';
  }
  try {
    const raw = window.localStorage.getItem(VFX_QUALITY_STORAGE_KEY);
    if (raw === 'HIGH' || raw === 'BALANCED' || raw === 'BATTERY_SAVER') {
      return raw;
    }
  } catch {
    // ignore
  }
  return 'HIGH';
}

export function setStoredVfxQuality(tier: VfxQualityTier): void {
  if (typeof window === 'undefined' || typeof window.localStorage === 'undefined') return;
  try {
    window.localStorage.setItem(VFX_QUALITY_STORAGE_KEY, tier);
  } catch {
    // ignore
  }
}

/** Map any Rust `elementa-core` `vfx_tag` or reaction category string to a clean preset. */
export function resolveReactionVfxPreset(tagOrCategory?: string | null): ReactionVfxPreset {
  const key = (tagOrCategory ?? '').toLowerCase();
  if (key.includes('alkali') || key.includes('explosion') || key.includes('na_h2o')) {
    return 'alkali_water';
  }
  if (key.includes('combust') || key.includes('thermite') || key.includes('fire') || key.includes('burn')) {
    return 'combustion';
  }
  if (key.includes('acid') || key.includes('neutral')) {
    return 'acid_base';
  }
  if (key.includes('corros') || key.includes('halogen') || key.includes('oxid')) {
    return 'corrosion';
  }
  if (key.includes('precip') || key.includes('crystal') || key.includes('freeze') || key.includes('cryo')) {
    return 'precipitation';
  }
  if (key.includes('electro') || key.includes('light') || key.includes('spark') || key.includes('plasma')) {
    return 'electrolysis';
  }
  if (key.includes('nuclear') || key.includes('radio') || key.includes('fission') || key.includes('true')) {
    return 'nuclear';
  }
  if (key.includes('cataly') || key.includes('gold') || key.includes('resonance')) {
    return 'catalyst';
  }
  if (key.includes('noble') || key.includes('shield') || key.includes('inert')) {
    return 'noble_gas';
  }
  return 'alkali_water';
}

export interface LivingVfxOptions {
  initialQuality?: VfxQualityTier;
  onQualityAutoDowngrade?: (nextTier: VfxQualityTier, measuredFps: number) => void;
}

export class LivingVfxEngine {
  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  private quality: VfxQualityTier;
  private readonly onQualityAutoDowngrade?: (tier: VfxQualityTier, fps: number) => void;

  private particles: Particle[] = [];
  private shockwaves: Shockwave[] = [];
  private arcs: LightningArc[] = [];
  private floatingNumbers: FloatingNumber[] = [];

  private rafId: number | null = null;
  private lastFrameTs = 0;

  // Hit-Stop & Screen Shake state
  private hitStopUntilMs = 0;
  private shakeIntensity = 0;
  private shakeDurationMs = 0;
  private shakeElapsedMs = 0;

  // Live FPS Watchdog state (<40 FPS for >=2s triggers automatic step-down)
  private fpsSamples: number[] = [];
  private lowFpsAccumSec = 0;
  private currentFps = 60;

  constructor(options: LivingVfxOptions = {}) {
    this.quality = options.initialQuality ?? getStoredVfxQuality();
    this.onQualityAutoDowngrade = options.onQualityAutoDowngrade;
  }

  public getQuality(): VfxQualityTier {
    return this.quality;
  }

  public setQuality(tier: VfxQualityTier, persist = true): void {
    this.quality = tier;
    this.lowFpsAccumSec = 0;
    if (persist) setStoredVfxQuality(tier);
  }

  public getMeasuredFps(): number {
    return Math.round(this.currentFps);
  }

  public attachCanvas(canvas: HTMLCanvasElement | null): void {
    this.canvas = canvas;
    this.ctx = canvas ? canvas.getContext('2d') : null;
    if (canvas) {
      this.resize();
    }
  }

  public resize(): void {
    if (!this.canvas || !this.ctx || typeof window === 'undefined') return;
    const rect = this.canvas.getBoundingClientRect();
    const budget = QUALITY_BUDGETS[this.quality];
    const dpr = Math.min(window.devicePixelRatio || 1, budget.maxDpr);
    const w = Math.max(1, Math.round(rect.width * dpr));
    const h = Math.max(1, Math.round(rect.height * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  public start(): void {
    if (this.rafId !== null || typeof requestAnimationFrame === 'undefined') return;
    this.lastFrameTs = performance.now();
    const tick = (now: number) => {
      const dtMs = Math.min(64, Math.max(1, now - this.lastFrameTs));
      this.lastFrameTs = now;
      if (this.ctx && this.canvas) {
        const rect = this.canvas.getBoundingClientRect();
        this.ctx.clearRect(0, 0, rect.width, rect.height);
        this.stepAndRender(this.ctx, dtMs, now);
      }
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  public stop(): void {
    if (this.rafId !== null && typeof cancelAnimationFrame !== 'undefined') {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  public clear(): void {
    this.particles = [];
    this.shockwaves = [];
    this.arcs = [];
    this.floatingNumbers = [];
    this.shakeIntensity = 0;
  }

  public destroy(): void {
    this.stop();
    this.clear();
    this.canvas = null;
    this.ctx = null;
  }

  // ==========================================================================
  // HIT-STOP (35ms IMPACT FREEZE) & SCREEN SHAKE
  // ==========================================================================

  public triggerHitStop(durationMs = 35): void {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    this.hitStopUntilMs = Math.max(this.hitStopUntilMs, now + Math.max(0, durationMs));
  }

  public isHitStopped(nowMs?: number): boolean {
    const now = nowMs ?? (typeof performance !== 'undefined' ? performance.now() : Date.now());
    return now < this.hitStopUntilMs;
  }

  public triggerShake(intensityPx = 8, durationMs = 240): void {
    if (this.quality === 'BATTERY_SAVER') {
      intensityPx *= 0.4;
    }
    this.shakeIntensity = Math.max(this.shakeIntensity, intensityPx);
    this.shakeDurationMs = Math.max(this.shakeDurationMs, durationMs);
    this.shakeElapsedMs = 0;
  }

  public getShakeOffset(): { x: number; y: number } {
    if (this.shakeIntensity <= 0.1 || this.shakeDurationMs <= 0) {
      return { x: 0, y: 0 };
    }
    const progress = Math.min(1, this.shakeElapsedMs / this.shakeDurationMs);
    const amp = this.shakeIntensity * (1 - progress);
    return {
      x: (Math.random() * 2 - 1) * amp,
      y: (Math.random() * 2 - 1) * amp,
    };
  }

  // ==========================================================================
  // REACTION PRESETS & FLOATING DAMAGE NUMBERS
  // ==========================================================================

  public triggerReactionVfx(
    presetInput: ReactionVfxPreset | string,
    x: number,
    y: number,
    intensity = 1,
  ): void {
    const preset =
      presetInput === 'alkali_water' ||
      presetInput === 'combustion' ||
      presetInput === 'acid_base' ||
      presetInput === 'corrosion' ||
      presetInput === 'precipitation' ||
      presetInput === 'electrolysis' ||
      presetInput === 'nuclear' ||
      presetInput === 'catalyst' ||
      presetInput === 'noble_gas'
        ? presetInput
        : resolveReactionVfxPreset(presetInput);

    const budget = QUALITY_BUDGETS[this.quality];
    const scale = budget.particleScale * Math.max(0.4, Math.min(2, intensity));

    switch (preset) {
      case 'alkali_water':
      case 'combustion': {
        this.triggerShake(10 * intensity, 280);
        this.triggerHitStop(35);
        this.shockwaves.push(
          {
            x,
            y,
            radius: 10,
            maxRadius: 120 * intensity,
            life: 0,
            maxLife: 0.48,
            color: preset === 'alkali_water' ? '#FBBF24' : '#F97316',
            lineWidth: 4,
            dashed: false,
          },
          {
            x,
            y,
            radius: 4,
            maxRadius: 85 * intensity,
            life: 0,
            maxLife: 0.34,
            color: '#FFFBEB',
            lineWidth: 2.5,
            dashed: false,
          },
        );
        const count = Math.round(42 * scale);
        const palette =
          preset === 'alkali_water'
            ? ['#FDE047', '#FB923C', '#EF4444', '#38BDF8', '#FFFFFF']
            : ['#F97316', '#EF4444', '#FBBF24', '#FCA5A5'];
        for (let i = 0; i < count; i++) {
          const angle = Math.random() * Math.PI * 2;
          const speed = (75 + Math.random() * 230) * intensity;
          this.pushParticle({
            x,
            y,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            life: 0,
            maxLife: 0.35 + Math.random() * 0.45,
            size: 2.5 + Math.random() * 4.5,
            color: palette[i % palette.length],
            shape: i % 3 === 0 ? 'spark' : 'circle',
            gravity: 140,
            drag: 0.94,
            rotation: angle,
            vRot: (Math.random() - 0.5) * 6,
          });
        }
        break;
      }

      case 'acid_base':
      case 'corrosion': {
        this.shockwaves.push({
          x,
          y,
          radius: 8,
          maxRadius: 88 * intensity,
          life: 0,
          maxLife: 0.55,
          color: preset === 'acid_base' ? '#84CC16' : '#22C55E',
          lineWidth: 3,
          dashed: true,
        });
        const count = Math.round(32 * scale);
        const palette = ['#A3E635', '#4ADE80', '#BEF264', '#10B981'];
        for (let i = 0; i < count; i++) {
          this.pushParticle({
            x: x + (Math.random() - 0.5) * 56 * intensity,
            y: y + (Math.random() - 0.5) * 32 * intensity,
            vx: (Math.random() - 0.5) * 45,
            vy: -(45 + Math.random() * 115) * intensity,
            life: 0,
            maxLife: 0.55 + Math.random() * 0.5,
            size: 3 + Math.random() * 5.5,
            color: palette[i % palette.length],
            shape: 'bubble',
            gravity: -28,
            drag: 0.98,
            rotation: 0,
            vRot: 0,
          });
        }
        break;
      }

      case 'precipitation': {
        this.shockwaves.push({
          x,
          y,
          radius: 12,
          maxRadius: 96 * intensity,
          life: 0,
          maxLife: 0.5,
          color: '#BAE6FD',
          lineWidth: 3,
          dashed: false,
        });
        const count = Math.round(34 * scale);
        const palette = ['#E0F2FE', '#7DD3FC', '#38BDF8', '#FFFFFF'];
        for (let i = 0; i < count; i++) {
          const angle = Math.random() * Math.PI * 2;
          const speed = (40 + Math.random() * 140) * intensity;
          this.pushParticle({
            x,
            y,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed - 20,
            life: 0,
            maxLife: 0.55 + Math.random() * 0.45,
            size: 4 + Math.random() * 5,
            color: palette[i % palette.length],
            shape: i % 2 === 0 ? 'shard' : 'hex',
            gravity: 95,
            drag: 0.95,
            rotation: Math.random() * Math.PI,
            vRot: (Math.random() - 0.5) * 5,
          });
        }
        break;
      }

      case 'electrolysis': {
        this.triggerShake(6 * intensity, 180);
        const arcCount = Math.max(3, Math.round(7 * scale));
        for (let a = 0; a < arcCount; a++) {
          const angle = (Math.PI * 2 * a) / arcCount + (Math.random() - 0.5) * 0.45;
          const dist = (65 + Math.random() * 55) * intensity;
          this.arcs.push(
            this.buildLightningArc(
              x,
              y,
              x + Math.cos(angle) * dist,
              y + Math.sin(angle) * dist,
              a % 2 === 0 ? '#38BDF8' : '#E0F2FE',
            ),
          );
        }
        const count = Math.round(24 * scale);
        for (let i = 0; i < count; i++) {
          const angle = Math.random() * Math.PI * 2;
          const speed = 100 + Math.random() * 190;
          this.pushParticle({
            x,
            y,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            life: 0,
            maxLife: 0.25 + Math.random() * 0.28,
            size: 2 + Math.random() * 3,
            color: i % 2 === 0 ? '#7DD3FC' : '#F0F9FF',
            shape: 'spark',
            gravity: 0,
            drag: 0.9,
            rotation: angle,
            vRot: 0,
          });
        }
        break;
      }

      case 'nuclear': {
        this.triggerShake(11 * intensity, 320);
        this.triggerHitStop(35);
        this.shockwaves.push(
          {
            x,
            y,
            radius: 14,
            maxRadius: 145 * intensity,
            life: 0,
            maxLife: 0.62,
            color: '#A3E635',
            lineWidth: 5,
            dashed: false,
          },
          {
            x,
            y,
            radius: 8,
            maxRadius: 110 * intensity,
            life: 0,
            maxLife: 0.5,
            color: '#E879F9',
            lineWidth: 3,
            dashed: true,
          },
        );
        const count = Math.round(38 * scale);
        const palette = ['#A3E635', '#E879F9', '#22D3EE', '#F0ABFC'];
        for (let i = 0; i < count; i++) {
          const angle = Math.random() * Math.PI * 2;
          const speed = (65 + Math.random() * 195) * intensity;
          this.pushParticle({
            x,
            y,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            life: 0,
            maxLife: 0.45 + Math.random() * 0.45,
            size: 3 + Math.random() * 4.5,
            color: palette[i % palette.length],
            shape: i % 3 === 0 ? 'hex' : 'circle',
            gravity: -12,
            drag: 0.95,
            rotation: angle,
            vRot: (Math.random() - 0.5) * 4,
          });
        }
        break;
      }

      case 'catalyst': {
        this.shockwaves.push({
          x,
          y,
          radius: 95 * intensity,
          maxRadius: 18,
          life: 0,
          maxLife: 0.48,
          color: '#FBBF24',
          lineWidth: 3.5,
          dashed: false,
        });
        const count = Math.round(30 * scale);
        const palette = ['#FDE68A', '#FBBF24', '#F59E0B', '#FFFBEB'];
        for (let i = 0; i < count; i++) {
          const angle = Math.random() * Math.PI * 2;
          const r = 16 + Math.random() * 44;
          this.pushParticle({
            x: x + Math.cos(angle) * r,
            y: y + Math.sin(angle) * r,
            vx: Math.cos(angle) * 28,
            vy: -(55 + Math.random() * 95),
            life: 0,
            maxLife: 0.5 + Math.random() * 0.45,
            size: 3 + Math.random() * 4,
            color: palette[i % palette.length],
            shape: 'hex',
            gravity: -25,
            drag: 0.97,
            rotation: angle,
            vRot: 2.5,
          });
        }
        break;
      }

      case 'noble_gas': {
        this.shockwaves.push(
          {
            x,
            y,
            radius: 16,
            maxRadius: 94 * intensity,
            life: 0,
            maxLife: 0.55,
            color: '#C084FC',
            lineWidth: 3,
            dashed: false,
          },
          {
            x,
            y,
            radius: 24,
            maxRadius: 72 * intensity,
            life: 0,
            maxLife: 0.62,
            color: '#67E8F9',
            lineWidth: 2,
            dashed: true,
          },
        );
        const count = Math.round(26 * scale);
        const palette = ['#67E8F9', '#C084FC', '#F472B6', '#E0F2FE'];
        for (let i = 0; i < count; i++) {
          const angle = (Math.PI * 2 * i) / count;
          this.pushParticle({
            x: x + Math.cos(angle) * 32,
            y: y + Math.sin(angle) * 32,
            vx: Math.cos(angle) * 58,
            vy: Math.sin(angle) * 58,
            life: 0,
            maxLife: 0.55 + Math.random() * 0.35,
            size: 4 + Math.random() * 3.5,
            color: palette[i % palette.length],
            shape: 'hex',
            gravity: 0,
            drag: 0.95,
            rotation: angle,
            vRot: 1.8,
          });
        }
        break;
      }
    }
  }

  /** Celebratory Mythic / Legendary fireworks burst (used in BoosterTearModal & rewards). */
  public triggerMythicFireworks(x: number, y: number, mythic = false): void {
    const budget = QUALITY_BUDGETS[this.quality];
    const count = Math.round((mythic ? 58 : 36) * budget.particleScale);
    const palette = mythic
      ? ['#F43F5E', '#FBBF24', '#38BDF8', '#E879F9', '#FFFFFF']
      : ['#FBBF24', '#FDE047', '#F59E0B', '#FFFBEB'];

    this.shockwaves.push({
      x,
      y,
      radius: 6,
      maxRadius: mythic ? 160 : 115,
      life: 0,
      maxLife: 0.58,
      color: mythic ? '#F43F5E' : '#FBBF24',
      lineWidth: mythic ? 4 : 3,
      dashed: false,
    });

    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.25;
      const speed = 70 + Math.random() * (mythic ? 240 : 175);
      this.pushParticle({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 35,
        life: 0,
        maxLife: 0.65 + Math.random() * 0.55,
        size: 2.5 + Math.random() * 4.5,
        color: palette[i % palette.length],
        shape: i % 2 === 0 ? 'spark' : 'circle',
        gravity: 165,
        drag: 0.96,
        rotation: angle,
        vRot: (Math.random() - 0.5) * 6,
      });
    }
  }

  public spawnFloatingNumber(
    valueOrText: number | string,
    x: number,
    y: number,
    type: FloatingDamageType = 'PHYSICAL',
  ): void {
    const style = DAMAGE_TYPE_STYLE[type];
    const text =
      typeof valueOrText === 'number'
        ? `${style.prefix}${Math.round(Math.abs(valueOrText))}${style.suffix}`
        : valueOrText;

    this.floatingNumbers.push({
      text,
      x: x + (Math.random() - 0.5) * 18,
      y,
      vx: (Math.random() - 0.5) * 28,
      vy: type === 'CRIT' || type === 'TRUE' ? -78 : -56,
      life: 0,
      maxLife: type === 'CRIT' ? 1.05 : 0.85,
      type,
      scale: type === 'CRIT' ? 1.28 : 1.0,
    });
  }

  private pushParticle(p: Particle): void {
    const cap = QUALITY_BUDGETS[this.quality].maxParticles;
    if (this.particles.length >= cap) {
      this.particles.shift();
    }
    this.particles.push(p);
  }

  private buildLightningArc(
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    color: string,
  ): LightningArc {
    const segments = 6;
    const points: Array<{ x: number; y: number }> = [{ x: x0, y: y0 }];
    const dx = x1 - x0;
    const dy = y1 - y0;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;

    for (let i = 1; i < segments; i++) {
      const t = i / segments;
      const jitter = (Math.random() - 0.5) * 22;
      points.push({
        x: x0 + dx * t + nx * jitter,
        y: y0 + dy * t + ny * jitter,
      });
    }
    points.push({ x: x1, y: y1 });

    return { points, life: 0, maxLife: 0.24, color };
  }

  // ==========================================================================
  // STEP & RENDER LOOP (STANDALONE OR EMBEDDED IN EXTERNAL CANVAS)
  // ==========================================================================

  public stepAndRender(
    ctx: CanvasRenderingContext2D,
    dtMs: number,
    nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now(),
  ): void {
    const dt = Math.min(0.05, Math.max(0.001, dtMs / 1000));
    this.updateFpsWatchdog(dt);

    // Update shake timer even during hit-stop
    if (this.shakeIntensity > 0) {
      this.shakeElapsedMs += dtMs;
      if (this.shakeElapsedMs >= this.shakeDurationMs) {
        this.shakeIntensity = 0;
        this.shakeElapsedMs = 0;
      }
    }

    const hitStopped = this.isHitStopped(nowMs);
    const simDt = hitStopped ? dt * 0.08 : dt;
    const budget = QUALITY_BUDGETS[this.quality];

    const shake = this.getShakeOffset();
    ctx.save();
    if (shake.x !== 0 || shake.y !== 0) {
      ctx.translate(shake.x, shake.y);
    }

    // 1. Shockwaves
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.life += simDt;
      if (sw.life >= sw.maxLife) {
        this.shockwaves.splice(i, 1);
        continue;
      }
      const p = sw.life / sw.maxLife;
      const eased = 1 - Math.pow(1 - p, 3);
      const r = Math.max(1, sw.radius + (sw.maxRadius - sw.radius) * eased);

      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - p);
      ctx.strokeStyle = sw.color;
      ctx.lineWidth = Math.max(1, sw.lineWidth * (1 - p * 0.6));
      if (sw.dashed) ctx.setLineDash([8, 6]);
      if (budget.enableGlow) {
        ctx.shadowColor = sw.color;
        ctx.shadowBlur = 14;
      }
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 2. Lightning arcs
    for (let i = this.arcs.length - 1; i >= 0; i--) {
      const arc = this.arcs[i];
      arc.life += simDt;
      if (arc.life >= arc.maxLife) {
        this.arcs.splice(i, 1);
        continue;
      }
      const alpha = 1 - arc.life / arc.maxLife;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = arc.color;
      ctx.lineWidth = 2.4;
      if (budget.enableGlow) {
        ctx.shadowColor = '#38BDF8';
        ctx.shadowBlur = 12;
      }
      ctx.beginPath();
      arc.points.forEach((pt, idx) => {
        if (idx === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      });
      ctx.stroke();
      ctx.restore();
    }

    // 3. Particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += simDt;
      if (p.life >= p.maxLife) {
        this.particles.splice(i, 1);
        continue;
      }
      const dragFactor = Math.pow(p.drag, simDt * 60);
      p.vx *= dragFactor;
      p.vy = p.vy * dragFactor + p.gravity * simDt;
      p.x += p.vx * simDt;
      p.y += p.vy * simDt;
      p.rotation += p.vRot * simDt;

      const alpha = Math.max(0, 1 - p.life / p.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rotation);
      if (budget.enableGlow) {
        ctx.shadowColor = p.color;
        ctx.shadowBlur = 8;
      }

      if (p.shape === 'bubble') {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(0, 0, p.size, 0, Math.PI * 2);
        ctx.stroke();
      } else if (p.shape === 'spark') {
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size * 1.6, -p.size * 0.35, p.size * 3.2, p.size * 0.7);
      } else if (p.shape === 'shard') {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.moveTo(0, -p.size * 1.4);
        ctx.lineTo(p.size * 0.65, 0);
        ctx.lineTo(0, p.size * 1.4);
        ctx.lineTo(-p.size * 0.65, 0);
        ctx.closePath();
        ctx.fill();
      } else if (p.shape === 'hex') {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        for (let s = 0; s < 6; s++) {
          const a = (Math.PI / 3) * s;
          const hx = Math.cos(a) * p.size;
          const hy = Math.sin(a) * p.size;
          if (s === 0) ctx.moveTo(hx, hy);
          else ctx.lineTo(hx, hy);
        }
        ctx.closePath();
        ctx.stroke();
      } else {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(0, 0, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // 4. Floating damage numbers
    for (let i = this.floatingNumbers.length - 1; i >= 0; i--) {
      const fn = this.floatingNumbers[i];
      fn.life += dt;
      if (fn.life >= fn.maxLife) {
        this.floatingNumbers.splice(i, 1);
        continue;
      }
      const p = fn.life / fn.maxLife;
      fn.x += fn.vx * dt;
      fn.y += fn.vy * dt;
      fn.vy *= 0.94;

      const style = DAMAGE_TYPE_STYLE[fn.type];
      const pop = p < 0.14 ? 0.75 + (p / 0.14) * 0.45 : 1.2 - Math.min(0.2, (p - 0.14) * 0.3);
      const alpha = p > 0.7 ? Math.max(0, 1 - (p - 0.7) / 0.3) : 1;

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(fn.x, fn.y);
      ctx.scale(fn.scale * pop, fn.scale * pop);
      ctx.font = `800 ${style.fontSize}px "Be Vietnam Pro", "JetBrains Mono", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 4;
      ctx.strokeStyle = style.stroke;
      ctx.strokeText(fn.text, 0, 0);
      ctx.fillStyle = style.fill;
      ctx.fillText(fn.text, 0, 0);
      ctx.restore();
    }

    ctx.restore();
  }

  private updateFpsWatchdog(dtSec: number): void {
    const instFps = 1 / Math.max(0.004, dtSec);
    this.fpsSamples.push(instFps);
    if (this.fpsSamples.length > 24) {
      this.fpsSamples.shift();
    }
    const avg =
      this.fpsSamples.reduce((sum, v) => sum + v, 0) / Math.max(1, this.fpsSamples.length);
    this.currentFps = avg;

    // Only step down when engine is actively animating effects
    const hasActiveWork =
      this.particles.length > 8 || this.shockwaves.length > 0 || this.arcs.length > 0;
    if (!hasActiveWork) {
      this.lowFpsAccumSec = 0;
      return;
    }

    if (avg < 40) {
      this.lowFpsAccumSec += dtSec;
      if (this.lowFpsAccumSec >= 2.0 && this.quality !== 'BATTERY_SAVER') {
        const next: VfxQualityTier =
          this.quality === 'HIGH' ? 'BALANCED' : 'BATTERY_SAVER';
        this.quality = next;
        this.lowFpsAccumSec = 0;
        this.fpsSamples = [];
        this.resize();
        this.onQualityAutoDowngrade?.(next, Math.round(avg));
      }
    } else {
      this.lowFpsAccumSec = Math.max(0, this.lowFpsAccumSec - dtSec * 0.5);
    }
  }
}

export function createLivingVfxEngine(options?: LivingVfxOptions): LivingVfxEngine {
  return new LivingVfxEngine(options);
}
