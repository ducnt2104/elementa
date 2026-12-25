// ELEMENTA Object-Pooled Particle & Shader Engine
// Uses THREE.InstancedMesh (WebGL2) with fast Canvas2D fallback when quality === 'low'
// or WebGL2 is unavailable, plus Camera FX controllers (Screen Shake, Hit-Stop,
// Chromatic Aberration, Bloom Flash, and Chemical Equation Flash).

import * as THREE from 'three';
import { getFxById, type FxDefinition, type FxShape } from './fxRegistry';
import { adaptiveAudio, type SfxName } from './soundManagerV4';
import {
  getGraphicsQuality,
  GRAPHICS_QUALITY_PROFILES,
  isWebGL2Supported,
  subscribeGraphicsQuality,
  type GraphicsQuality,
} from './threeCore';

export interface TriggerFxOptions {
  /** Normalized screen/container X coordinate (0..1) or pixel X when `inPixels` is true. */
  x?: number;
  /** Normalized screen/container Y coordinate (0..1) or pixel Y when `inPixels` is true. */
  y?: number;
  /** Interpret x/y as CSS pixels relative to the mounted container. */
  inPixels?: boolean;
  /** Damage or intensity multiplier (e.g. scales screen shake & particle burst). */
  intensity?: number;
  /** Optional override hex color. */
  colorOverride?: string;
  /** Optional chemical equation text flash override. */
  equationOverride?: string;
  /** Optional target element for screen shake (defaults to document.body). */
  shakeTarget?: HTMLElement | null;
  /** Optional Hit-Stop callbacks to pause/resume game loop cleanly. */
  onHitStopStart?: () => void;
  onHitStopEnd?: () => void;
  /** Mute audio binding for silent previews. */
  silent?: boolean;
}

interface PooledParticle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  size: number;
  gravity: number;
  rot: number;
  vRot: number;
  colorHex: string;
  r: number;
  g: number;
  b: number;
  shape: FxShape;
}

interface EquationBanner {
  text: string;
  x: number;
  y: number;
  color: string;
  life: number;
  maxLife: number;
}

const POOL_CAPACITY = 900;
const OVERLAY_CONTAINER_ID = 'elementa-global-fx-overlay';
const CAMERA_FX_STYLE_ID = 'elementa-camera-fx-styles';

function ensureCameraFxStyles(): void {
  if (typeof document === 'undefined') return;
  if (document.getElementById(CAMERA_FX_STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = CAMERA_FX_STYLE_ID;
  style.textContent = `
    .elementa-chromatic-flash {
      filter: drop-shadow(-3px 0 0 rgba(244, 63, 94, 0.72)) drop-shadow(3px 0 0 rgba(34, 211, 238, 0.72)) !important;
      transition: filter 120ms ease-out;
    }
  `;
  (document.head || document.documentElement)?.appendChild(style);
}

function hexToRgb01(hex: string): [number, number, number] {
  const cleaned = hex.replace('#', '').trim();
  const full =
    cleaned.length === 3
      ? cleaned
          .split('')
          .map((c) => c + c)
          .join('')
      : cleaned.padEnd(6, '0').slice(0, 6);
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return [0.22, 0.74, 0.97];
  return [((num >> 16) & 255) / 255, ((num >> 8) & 255) / 255, (num & 255) / 255];
}

// ============================================================================
// STANDALONE CAMERA FX CONTROLLERS (SHAKE, HIT-STOP, CHROMATIC, BLOOM)
// ============================================================================

let activeShakeRaf = 0;

export function triggerScreenShake(
  intensityPx = 8,
  durationMs = 260,
  target?: HTMLElement | null,
): void {
  if (typeof window === 'undefined' || typeof requestAnimationFrame === 'undefined') return;
  const el = target ?? (document.getElementById('root') as HTMLElement | null) ?? document.body;
  if (!el || intensityPx <= 0) return;

  if (activeShakeRaf) cancelAnimationFrame(activeShakeRaf);
  const clamped = Math.min(22, Math.max(1, intensityPx));
  const start = performance.now();

  const step = (now: number) => {
    const elapsed = now - start;
    if (elapsed >= durationMs) {
      el.style.transform = '';
      activeShakeRaf = 0;
      return;
    }
    const decay = 1 - elapsed / durationMs;
    const ox = ((Math.random() * 2 - 1) * clamped * decay).toFixed(1);
    const oy = ((Math.random() * 2 - 1) * clamped * decay).toFixed(1);
    el.style.transform = `translate3d(${ox}px, ${oy}px, 0)`;
    activeShakeRaf = requestAnimationFrame(step);
  };
  activeShakeRaf = requestAnimationFrame(step);
}

export function triggerHitStop(
  durationMs = 45,
  onPause?: () => void,
  onResume?: () => void,
): void {
  if (durationMs <= 0) return;
  const clamped = Math.min(120, Math.max(16, durationMs));
  onPause?.();
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('elementa:hitstop', { detail: { durationMs: clamped } }));
  }
  setTimeout(() => {
    onResume?.();
  }, clamped);
}

let chromaticTimer: ReturnType<typeof setTimeout> | null = null;

export function triggerChromaticAberration(intensity = 5, durationMs = 240): void {
  if (typeof document === 'undefined' || intensity <= 0) return;
  ensureCameraFxStyles();
  const root = document.getElementById('root') ?? document.body;
  if (!root) return;
  root.classList.add('elementa-chromatic-flash');
  if (chromaticTimer) clearTimeout(chromaticTimer);
  chromaticTimer = setTimeout(() => {
    root.classList.remove('elementa-chromatic-flash');
    chromaticTimer = null;
  }, Math.min(480, Math.max(100, durationMs)));
}

export function triggerBloomFlash(color = '#38BDF8', durationMs = 260, opacity = 0.32): void {
  if (typeof document === 'undefined') return;
  const flash = document.createElement('div');
  flash.setAttribute('aria-hidden', 'true');
  flash.style.cssText = `
    position: fixed;
    inset: 0;
    pointer-events: none;
    z-index: 9998;
    background: radial-gradient(circle at 50% 45%, ${color}, transparent 72%);
    opacity: ${Math.min(0.65, Math.max(0.08, opacity))};
    transition: opacity ${durationMs}ms ease-out;
  `;
  document.body.appendChild(flash);
  requestAnimationFrame(() => {
    flash.style.opacity = '0';
  });
  setTimeout(() => {
    flash.remove();
  }, durationMs + 40);
}

// ============================================================================
// OBJECT-POOLED THREE.INSTANCEDMESH + CANVAS2D FALLBACK PARTICLE SHADER ENGINE
// ============================================================================

export class ParticleShaderEngine {
  private container: HTMLElement | null = null;
  private mode: 'webgl' | 'canvas2d' = 'canvas2d';
  private quality: GraphicsQuality = getGraphicsQuality();
  private unsubQuality: (() => void) | null = null;

  // Object Pool (pre-allocated, zero GC churn)
  private readonly pool: PooledParticle[];
  private poolCursor = 0;
  private activeCount = 0;
  private readonly banners: EquationBanner[] = [];

  // WebGL InstancedMesh state
  private renderer: THREE.WebGLRenderer | null = null;
  private scene: THREE.Scene | null = null;
  private camera: THREE.OrthographicCamera | null = null;
  private instancedMesh: THREE.InstancedMesh | null = null;
  private readonly dummy = new THREE.Object3D();
  private readonly tmpColor = new THREE.Color();

  // Canvas2D fallback & equation overlay state
  private canvas2d: HTMLCanvasElement | null = null;
  private ctx2d: CanvasRenderingContext2D | null = null;

  private width = 1280;
  private height = 720;
  private rafId: number | null = null;
  private lastTs = 0;
  private resizeObs: ResizeObserver | null = null;

  constructor() {
    this.pool = Array.from({ length: POOL_CAPACITY }, () => ({
      active: false,
      x: 0,
      y: 0,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      life: 0,
      maxLife: 1,
      size: 6,
      gravity: 0,
      rot: 0,
      vRot: 0,
      colorHex: '#38BDF8',
      r: 0.22,
      g: 0.74,
      b: 0.97,
      shape: 'spark',
    }));
  }

  public attach(container: HTMLElement): void {
    this.detach();
    this.container = container;
    this.quality = getGraphicsQuality();
    this.setupRenderer();

    this.unsubQuality = subscribeGraphicsQuality((nextQ) => {
      if (nextQ !== this.quality) {
        this.quality = nextQ;
        if (this.container) {
          this.teardownSurfaces();
          this.setupRenderer();
        }
      }
    });

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObs = new ResizeObserver(() => this.resize());
      this.resizeObs.observe(container);
    }
    this.startLoop();
  }

  private setupRenderer(): void {
    if (!this.container || typeof document === 'undefined') return;
    const rect = this.container.getBoundingClientRect();
    this.width = Math.max(300, Math.floor(rect.width || window.innerWidth || 1280));
    this.height = Math.max(200, Math.floor(rect.height || window.innerHeight || 720));

    const useWebGL = this.quality !== 'low' && isWebGL2Supported();
    if (useWebGL) {
      try {
        const profile = GRAPHICS_QUALITY_PROFILES[this.quality];
        const renderer = new THREE.WebGLRenderer({
          alpha: true,
          antialias: profile.antialias,
          powerPreference: 'high-performance',
        });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, profile.maxDpr));
        renderer.setSize(this.width, this.height, false);
        renderer.domElement.style.cssText =
          'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;';
        this.container.appendChild(renderer.domElement);

        const scene = new THREE.Scene();
        const camera = new THREE.OrthographicCamera(0, this.width, 0, this.height, -200, 200);
        camera.position.z = 100;

        const geo = new THREE.OctahedronGeometry(1, 0);
        const mat = new THREE.MeshBasicMaterial({
          color: 0xffffff,
          transparent: true,
          opacity: 0.92,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const instanced = new THREE.InstancedMesh(geo, mat, POOL_CAPACITY);
        instanced.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        instanced.count = 0;
        scene.add(instanced);

        this.renderer = renderer;
        this.scene = scene;
        this.camera = camera;
        this.instancedMesh = instanced;
        this.mode = 'webgl';
      } catch {
        this.mode = 'canvas2d';
      }
    } else {
      this.mode = 'canvas2d';
    }

    // Always mount lightweight Canvas2D layer (handles fallback particles + equation flashes)
    const canvas = document.createElement('canvas');
    canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;';
    this.container.appendChild(canvas);
    this.canvas2d = canvas;
    this.ctx2d = canvas.getContext('2d');
    this.resize();
  }

  public resize(): void {
    if (!this.container) return;
    const rect = this.container.getBoundingClientRect();
    this.width = Math.max(300, Math.floor(rect.width || window.innerWidth || 1280));
    this.height = Math.max(200, Math.floor(rect.height || window.innerHeight || 720));

    if (this.renderer && this.camera) {
      this.renderer.setSize(this.width, this.height, false);
      this.camera.right = this.width;
      this.camera.bottom = this.height;
      this.camera.updateProjectionMatrix();
    }

    if (this.canvas2d && this.ctx2d) {
      const dpr = Math.min(window.devicePixelRatio || 1, this.quality === 'low' ? 1 : 1.5);
      this.canvas2d.width = Math.floor(this.width * dpr);
      this.canvas2d.height = Math.floor(this.height * dpr);
      this.ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
  }

  private allocParticle(): PooledParticle {
    for (let i = 0; i < POOL_CAPACITY; i++) {
      const idx = (this.poolCursor + i) % POOL_CAPACITY;
      if (!this.pool[idx].active) {
        this.poolCursor = (idx + 1) % POOL_CAPACITY;
        return this.pool[idx];
      }
    }
    const recycled = this.pool[this.poolCursor];
    this.poolCursor = (this.poolCursor + 1) % POOL_CAPACITY;
    return recycled;
  }

  public triggerFx(fxId: string, options: TriggerFxOptions = {}): boolean {
    const fx = getFxById(fxId);
    if (!fx) return false;
    return this.spawnDefinition(fx, options);
  }

  public spawnDefinition(fx: FxDefinition, options: TriggerFxOptions = {}): boolean {
    const intensity = Math.max(0.25, Math.min(2.5, options.intensity ?? 1));
    const profile = GRAPHICS_QUALITY_PROFILES[this.quality];
    const qualityScale = this.quality === 'low' ? 0.4 : this.quality === 'medium' ? 0.72 : 1;

    const originX = options.inPixels
      ? (options.x ?? this.width * 0.5)
      : (options.x ?? 0.5) * this.width;
    const originY = options.inPixels
      ? (options.y ?? this.height * 0.5)
      : (options.y ?? 0.5) * this.height;

    const primaryHex = options.colorOverride ?? fx.primaryColor;
    const [r1, g1, b1] = hexToRgb01(primaryHex);
    const [r2, g2, b2] = hexToRgb01(fx.secondaryColor);

    const count = Math.min(
      Math.floor(profile.maxParticles * 0.35),
      Math.max(4, Math.round(fx.particleCount * intensity * qualityScale)),
    );

    const durSec = Math.max(0.18, fx.durationMs / 1000);
    for (let i = 0; i < count; i++) {
      const p = this.allocParticle();
      const angle = (Math.random() - 0.5) * fx.spread + (fx.spread >= Math.PI * 2 ? Math.random() * Math.PI * 2 : -Math.PI / 2);
      const speed = fx.speed * (0.35 + Math.random() * 0.85) * intensity;
      const usePrimary = i % 3 !== 0;

      p.active = true;
      p.x = originX + (Math.random() - 0.5) * 14;
      p.y = originY + (Math.random() - 0.5) * 14;
      p.z = (Math.random() - 0.5) * 40;
      p.vx = Math.cos(angle) * speed;
      p.vy = Math.sin(angle) * speed;
      p.vz = (Math.random() - 0.5) * 60;
      p.life = 0;
      p.maxLife = durSec * (0.65 + Math.random() * 0.55);
      p.size = Math.max(2, fx.sizePx * (0.65 + Math.random() * 0.7));
      p.gravity = fx.gravity;
      p.rot = Math.random() * Math.PI * 2;
      p.vRot = (Math.random() - 0.5) * 8;
      p.colorHex = usePrimary ? primaryHex : fx.secondaryColor;
      p.r = usePrimary ? r1 : r2;
      p.g = usePrimary ? g1 : g2;
      p.b = usePrimary ? b1 : b2;
      p.shape = fx.shape;
    }

    // Equation banner flash for summon_chain / reactions
    const eq = options.equationOverride ?? fx.equationText;
    if (eq) {
      this.banners.push({
        text: eq,
        x: originX,
        y: Math.max(64, originY - 46),
        color: primaryHex,
        life: 0,
        maxLife: 1.45,
      });
    }

    // Camera FX triggers
    if (fx.camera) {
      if (fx.camera.shakePx && fx.camera.shakePx > 0) {
        triggerScreenShake(fx.camera.shakePx * intensity, fx.camera.shakeMs ?? 240, options.shakeTarget);
      }
      if (fx.camera.hitStopMs && fx.camera.hitStopMs > 0 && this.quality !== 'low') {
        triggerHitStop(fx.camera.hitStopMs, options.onHitStopStart, options.onHitStopEnd);
      }
      if (fx.camera.chromaticPx && fx.camera.chromaticPx > 0 && this.quality === 'high') {
        triggerChromaticAberration(fx.camera.chromaticPx, 220);
      }
      if (fx.camera.bloomFlash && fx.camera.bloomFlash > 0.3 && this.quality !== 'low') {
        triggerBloomFlash(primaryHex, 240, fx.camera.bloomFlash * 0.42);
      }
    }

    // Frame-synced Audio SFX binding
    if (!options.silent && fx.audio?.sfxKey) {
      const delay = fx.audio.delayMs ?? 0;
      const playIt = () => {
        adaptiveAudio.playSfx(fx.audio!.sfxKey as SfxName, Math.min(1, 0.75 * intensity));
      };
      if (delay > 0) setTimeout(playIt, delay);
      else playIt();
    }

    return true;
  }

  public getActiveParticleCount(): number {
    return this.activeCount;
  }

  private startLoop(): void {
    if (this.rafId !== null || typeof requestAnimationFrame === 'undefined') return;
    this.lastTs = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTs) / 1000));
      this.lastTs = now;
      this.updateAndRender(dt);
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private updateAndRender(dt: number): void {
    let aliveParticles = 0;

    if (this.ctx2d) {
      this.ctx2d.clearRect(0, 0, this.width, this.height);
    }

    const useWebGL = this.mode === 'webgl' && this.instancedMesh && this.renderer && this.scene && this.camera;

    for (let i = 0; i < POOL_CAPACITY; i++) {
      const p = this.pool[i];
      if (!p.active) continue;

      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        continue;
      }

      p.vy += p.gravity * dt;
      p.vx *= 0.985;
      p.vy *= 0.985;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.rot += p.vRot * dt;

      const progress = p.life / p.maxLife;
      const alpha = 1 - progress;
      const scale = p.size * (0.4 + alpha * 0.9);

      if (useWebGL) {
        this.dummy.position.set(p.x, p.y, p.z);
        this.dummy.rotation.set(p.rot, p.rot * 0.8, p.rot * 0.4);
        this.dummy.scale.setScalar(scale * 0.65);
        this.dummy.updateMatrix();
        this.instancedMesh!.setMatrixAt(aliveParticles, this.dummy.matrix);
        this.tmpColor.setRGB(p.r * alpha, p.g * alpha, p.b * alpha);
        this.instancedMesh!.setColorAt(aliveParticles, this.tmpColor);
      } else if (this.ctx2d) {
        const ctx = this.ctx2d;
        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
        ctx.fillStyle = p.colorHex;
        ctx.strokeStyle = p.colorHex;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);

        if (p.shape === 'ring' || p.shape === 'rune') {
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(0, 0, scale * (1 + progress * 2.4), 0, Math.PI * 2);
          ctx.stroke();
        } else if (p.shape === 'beam' || p.shape === 'ribbon') {
          ctx.fillRect(-scale * 1.4, -scale * 0.28, scale * 2.8, scale * 0.56);
        } else if (p.shape === 'hex') {
          ctx.beginPath();
          for (let k = 0; k < 6; k++) {
            const a = (Math.PI / 3) * k;
            const hx = Math.cos(a) * scale;
            const hy = Math.sin(a) * scale;
            if (k === 0) ctx.moveTo(hx, hy);
            else ctx.lineTo(hx, hy);
          }
          ctx.closePath();
          ctx.stroke();
        } else {
          ctx.beginPath();
          ctx.arc(0, 0, scale * 0.6, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      aliveParticles++;
    }

    this.activeCount = aliveParticles;

    if (useWebGL) {
      this.instancedMesh!.count = aliveParticles;
      this.instancedMesh!.instanceMatrix.needsUpdate = true;
      if (this.instancedMesh!.instanceColor) {
        this.instancedMesh!.instanceColor.needsUpdate = true;
      }
      this.renderer!.render(this.scene!, this.camera!);
    }

    // Render chemical equation flashes cleanly on top
    if (this.ctx2d && this.banners.length > 0) {
      const ctx = this.ctx2d;
      for (let i = this.banners.length - 1; i >= 0; i--) {
        const b = this.banners[i];
        b.life += dt;
        if (b.life >= b.maxLife) {
          this.banners.splice(i, 1);
          continue;
        }
        const t = b.life / b.maxLife;
        const alpha = t < 0.2 ? t / 0.2 : 1 - (t - 0.2) / 0.8;
        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
        ctx.font = '800 16px ui-monospace, SFMono-Regular, Menlo, monospace';
        const metrics = ctx.measureText(b.text);
        const padX = 14;
        const w = metrics.width + padX * 2;
        const h = 32;
        const bx = Math.max(12, Math.min(this.width - w - 12, b.x - w / 2));
        const by = b.y - t * 28;

        ctx.fillStyle = 'rgba(11, 15, 25, 0.88)';
        ctx.strokeStyle = b.color;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.roundRect(bx, by, w, h, 10);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#F8FAFC';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(b.text, bx + w / 2, by + h / 2);
        ctx.restore();
      }
    }
  }

  private teardownSurfaces(): void {
    if (this.instancedMesh) {
      this.instancedMesh.geometry.dispose();
      (this.instancedMesh.material as THREE.Material).dispose();
      this.instancedMesh = null;
    }
    if (this.renderer) {
      this.renderer.dispose();
      this.renderer.domElement.remove();
      this.renderer = null;
    }
    if (this.canvas2d) {
      this.canvas2d.remove();
      this.canvas2d = null;
      this.ctx2d = null;
    }
    this.scene = null;
    this.camera = null;
  }

  public detach(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.resizeObs?.disconnect();
    this.resizeObs = null;
    this.unsubQuality?.();
    this.unsubQuality = null;
    this.teardownSurfaces();
    this.container = null;
  }

  public destroy(): void {
    this.detach();
  }
}

// ============================================================================
// GLOBAL SINGLETON CONVENIENCE `triggerFx(fxId, options)`
// ============================================================================

let globalEngine: ParticleShaderEngine | null = null;

function ensureGlobalEngine(): ParticleShaderEngine | null {
  if (typeof document === 'undefined') return null;
  if (globalEngine) return globalEngine;

  let overlay = document.getElementById(OVERLAY_CONTAINER_ID);
  if (!overlay) {
    overlay = document.createElement('div');
    overlay.id = OVERLAY_CONTAINER_ID;
    overlay.setAttribute('aria-hidden', 'true');
    overlay.style.cssText =
      'position:fixed;inset:0;pointer-events:none;z-index:9990;overflow:hidden;';
    document.body.appendChild(overlay);
  }
  globalEngine = new ParticleShaderEngine();
  globalEngine.attach(overlay);
  return globalEngine;
}

/**
 * Trigger any of the >= 3,200 registered FX by ID anywhere in the app (UI, TCG, MOBA, Shop).
 * Auto-mounts a lightweight pooled WebGL2/Canvas2D overlay on first use.
 */
export function triggerFx(fxId: string, options: TriggerFxOptions = {}): boolean {
  const engine = ensureGlobalEngine();
  if (!engine) return false;
  return engine.triggerFx(fxId, options);
}
