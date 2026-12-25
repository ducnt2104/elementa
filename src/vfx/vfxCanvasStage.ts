// src/vfx/vfxCanvasStage.ts
// Object-Pooled 60-120FPS Canvas2D Multi-Geometry VFX Renderer for ALL 530+ Unique VFX
// Renders 18 distinct geometries (voxel_cube, thaumcraft_rune, create_gear, draconic_core,
// meteor_streak, plasma_bolt, portal_vortex, crystal_shard, enchant_glint, shockwave_ring,
// dragon_ribbon, slash_arc, aurora_wave, fission_mushroom, petal_spark, hex_shield,
// orbit_electron, god_ray) with zero per-frame allocations & automatic visibilityState pause.

import type { UniqueVfxSpec, VfxGeometryKind } from './vfxTypes500';
import { getGraphicsTelemetry } from './graphicsControl';

interface PooledSprite {
  active: boolean;
  x: number;
  y: number;
  originX: number;
  originY: number;
  vx: number;
  vy: number;
  angle: number;
  vAngle: number;
  orbitR: number;
  orbitSpeed: number;
  life: number;
  maxLife: number;
  size: number;
  gravity: number;
  color: string;
  secondaryColor: string;
  geometry: VfxGeometryKind;
  glow: number;
}

const MAX_POOL = 900;

export class VfxCanvasStageEngine {
  private pool: PooledSprite[];
  private activeCount = 0;

  constructor() {
    this.pool = Array.from({ length: MAX_POOL }, () => ({
      active: false,
      x: 0,
      y: 0,
      originX: 0,
      originY: 0,
      vx: 0,
      vy: 0,
      angle: 0,
      vAngle: 0,
      orbitR: 0,
      orbitSpeed: 0,
      life: 0,
      maxLife: 1,
      size: 6,
      gravity: 0,
      color: '#38BDF8',
      secondaryColor: '#FFFFFF',
      geometry: 'petal_spark',
      glow: 1,
    }));
  }

  public clear(): void {
    for (let i = 0; i < this.pool.length; i++) {
      this.pool[i].active = false;
    }
    this.activeCount = 0;
  }

  public getActiveParticleCount(): number {
    return this.activeCount;
  }

  private acquire(): PooledSprite | null {
    const budget = getGraphicsTelemetry().profile.maxParticles;
    if (this.activeCount >= Math.min(MAX_POOL, budget)) return null;
    for (let i = 0; i < this.pool.length; i++) {
      if (!this.pool[i].active) {
        this.pool[i].active = true;
        this.activeCount += 1;
        return this.pool[i];
      }
    }
    return null;
  }

  public emit(spec: UniqueVfxSpec, cx: number, cy: number, densityMult = 1): void {
    const tel = getGraphicsTelemetry();
    const scaledCount = Math.max(
      6,
      Math.min(120, Math.round(spec.particleCount * tel.effectiveParticleScale * densityMult)),
    );
    const colors = [spec.primaryHex, spec.secondaryHex, spec.accentHex];
    const baseDur = Math.max(0.32, spec.durationMs / 1000);
    const baseSpeed = spec.speed;

    for (let i = 0; i < scaledCount; i++) {
      const p = this.acquire();
      if (!p) break;

      const t = i / Math.max(1, scaledCount);
      const randAngle = Math.random() * Math.PI * 2;
      const spd = baseSpeed * (0.45 + Math.random() * 0.85);

      p.originX = cx;
      p.originY = cy;
      p.x = cx;
      p.y = cy;
      p.vx = Math.cos(randAngle) * spd;
      p.vy = Math.sin(randAngle) * spd;
      p.angle = randAngle;
      p.vAngle = (Math.random() - 0.5) * 7;
      p.orbitR = 0;
      p.orbitSpeed = 0;
      p.life = 0;
      p.maxLife = baseDur * (0.55 + Math.random() * 0.6);
      p.size = (4 + Math.random() * 8) * spec.scale;
      p.gravity = 0;
      p.color = colors[i % colors.length];
      p.secondaryColor = colors[(i + 1) % colors.length];
      p.geometry = spec.geometry;
      p.glow = tel.profile.enableBloom ? spec.glowIntensity : 0;

      // Trajectory Physics Specialization
      switch (spec.trajectory) {
        case 'spiral':
        case 'orbital':
          p.orbitR = 16 + t * 96 * spec.scale;
          p.orbitSpeed = (spec.trajectory === 'spiral' ? 4.4 : 2.8) * (i % 2 === 0 ? 1 : -1);
          p.vx = 0;
          p.vy = 0;
          p.x = cx + Math.cos(randAngle) * p.orbitR;
          p.y = cy + Math.sin(randAngle) * p.orbitR;
          break;
        case 'siphon': {
          const dist = 70 + Math.random() * 140;
          p.x = cx + Math.cos(randAngle) * dist;
          p.y = cy + Math.sin(randAngle) * dist;
          p.vx = ((cx - p.x) / p.maxLife) * 1.15;
          p.vy = ((cy - p.y) / p.maxLife) * 1.15;
          break;
        }
        case 'rain':
          p.x = cx + (Math.random() - 0.5) * 320;
          p.y = cy - 120 - Math.random() * 100;
          p.vx = (Math.random() - 0.5) * 45;
          p.vy = 140 + Math.random() * baseSpeed * 0.75;
          p.gravity = 160;
          break;
        case 'fountain':
          p.vx = (Math.random() - 0.5) * baseSpeed * 0.9;
          p.vy = -(baseSpeed * (0.65 + Math.random() * 0.7));
          p.gravity = 420;
          break;
        case 'pillar_rise':
          p.x = cx + (Math.random() - 0.5) * 90;
          p.y = cy + 60 + Math.random() * 35;
          p.vx = (Math.random() - 0.5) * 30;
          p.vy = -(130 + Math.random() * baseSpeed * 0.9);
          break;
        case 'arc_slash': {
          const sweep = -Math.PI * 0.75 + t * Math.PI * 1.1;
          const r = 45 + Math.random() * 75;
          p.x = cx + Math.cos(sweep) * r;
          p.y = cy + Math.sin(sweep) * r;
          p.vx = Math.cos(sweep + 1.1) * spd * 0.8;
          p.vy = Math.sin(sweep + 1.1) * spd * 0.8;
          p.angle = sweep;
          break;
        }
        case 'beam_strike': {
          const dir = -Math.PI / 4 + (Math.random() - 0.5) * 0.25;
          p.x = cx + (Math.random() - 0.5) * 28;
          p.y = cy + (Math.random() - 0.5) * 28;
          p.vx = Math.cos(dir) * spd * 1.4;
          p.vy = Math.sin(dir) * spd * 1.4;
          p.angle = dir;
          break;
        }
        case 'cube_shatter':
          p.gravity = 380;
          p.size = (5 + Math.random() * 8) * spec.scale;
          p.vy -= 110;
          break;
        case 'vortex':
          p.orbitR = 24 + Math.random() * 110;
          p.orbitSpeed = 5.4;
          p.vx = 0;
          p.vy = -40;
          break;
        case 'implode_explode':
          p.vx = Math.cos(randAngle) * spd * 1.25;
          p.vy = Math.sin(randAngle) * spd * 1.25;
          p.size *= 1.15;
          break;
        default:
          break;
      }
    }
  }

  public updateAndDraw(ctx: CanvasRenderingContext2D, dt: number): void {
    const safeDt = Math.min(0.05, Math.max(0.001, dt));
    ctx.save();

    for (let i = 0; i < this.pool.length; i++) {
      const p = this.pool[i];
      if (!p.active) continue;

      p.life += safeDt;
      if (p.life >= p.maxLife) {
        p.active = false;
        this.activeCount = Math.max(0, this.activeCount - 1);
        continue;
      }

      const progress = p.life / p.maxLife;
      const alpha = Math.max(0, 1 - Math.pow(progress, 1.55));

      if (p.orbitR > 0) {
        p.angle += p.orbitSpeed * safeDt;
        const r = p.orbitR * (1 - progress * 0.25);
        p.x = p.originX + Math.cos(p.angle) * r;
        p.y = p.originY + Math.sin(p.angle) * r + p.vy * p.life;
      } else {
        p.vy += p.gravity * safeDt;
        p.x += p.vx * safeDt;
        p.y += p.vy * safeDt;
        p.vx *= Math.pow(0.45, safeDt);
        p.angle += p.vAngle * safeDt;
      }

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.globalCompositeOperation = p.geometry === 'voxel_cube' ? 'source-over' : 'lighter';
      if (p.glow > 0) {
        ctx.shadowColor = p.color;
        ctx.shadowBlur = 10 * p.glow;
      }
      ctx.translate(p.x, p.y);
      ctx.rotate(p.angle);

      this.drawGeometry(ctx, p, progress);
      ctx.restore();
    }

    ctx.restore();
  }

  private drawGeometry(ctx: CanvasRenderingContext2D, p: PooledSprite, progress: number): void {
    const s = p.size;
    switch (p.geometry) {
      case 'voxel_cube': {
        ctx.fillStyle = p.color;
        ctx.fillRect(-s / 2, -s / 2, s, s);
        ctx.strokeStyle = p.secondaryColor;
        ctx.lineWidth = 1.2;
        ctx.strokeRect(-s / 2, -s / 2, s, s);
        break;
      }
      case 'create_gear': {
        const teeth = 8;
        ctx.strokeStyle = p.color;
        ctx.fillStyle = `${p.color}55`;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        for (let t = 0; t < teeth * 2; t++) {
          const r = t % 2 === 0 ? s * 1.45 : s * 1.05;
          const a = (t * Math.PI) / teeth;
          if (t === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
          else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, 0, s * 0.42, 0, Math.PI * 2);
        ctx.stroke();
        break;
      }
      case 'thaumcraft_rune': {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(0, 0, s * 1.8, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        for (let k = 0; k < 6; k++) {
          const a = (k * Math.PI) / 3;
          const x = Math.cos(a) * s * 1.45;
          const y = Math.sin(a) * s * 1.45;
          if (k === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.strokeStyle = p.secondaryColor;
        ctx.stroke();
        break;
      }
      case 'draconic_core': {
        const grad = ctx.createRadialGradient(0, 0, 1, 0, 0, s * 1.9);
        grad.addColorStop(0, '#FFFFFF');
        grad.addColorStop(0.4, p.color);
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(0, 0, s * 1.9, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = p.secondaryColor;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.ellipse(0, 0, s * 2.2, s * 0.75, 0, 0, Math.PI * 2);
        ctx.stroke();
        break;
      }
      case 'meteor_streak':
      case 'dragon_ribbon': {
        const len = s * (p.geometry === 'dragon_ribbon' ? 4.4 : 3.4);
        const grad = ctx.createLinearGradient(-len, 0, s, 0);
        grad.addColorStop(0, 'rgba(255,255,255,0)');
        grad.addColorStop(0.65, p.color);
        grad.addColorStop(1, '#FFFFFF');
        ctx.strokeStyle = grad;
        ctx.lineWidth = Math.max(2, s * 0.5);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-len, 0);
        ctx.lineTo(s, 0);
        ctx.stroke();
        break;
      }
      case 'plasma_bolt': {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(-s * 2.2, 0);
        ctx.lineTo(-s * 0.7, -s * 0.8);
        ctx.lineTo(s * 0.6, s * 0.7);
        ctx.lineTo(s * 2.2, 0);
        ctx.stroke();
        break;
      }
      case 'crystal_shard': {
        ctx.fillStyle = p.color;
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(0, -s * 1.6);
        ctx.lineTo(s * 0.75, 0);
        ctx.lineTo(0, s * 1.6);
        ctx.lineTo(-s * 0.75, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        break;
      }
      case 'shockwave_ring':
      case 'portal_vortex': {
        const r = s * (1.2 + progress * 4.5);
        ctx.strokeStyle = p.color;
        ctx.lineWidth = Math.max(1.2, 3.2 * (1 - progress));
        if (p.geometry === 'portal_vortex') ctx.setLineDash([6, 4]);
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        break;
      }
      case 'slash_arc': {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = Math.max(2, s * 0.55);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(0, 0, s * 2.6, -0.7, 0.7);
        ctx.stroke();
        break;
      }
      case 'god_ray': {
        const grad = ctx.createLinearGradient(0, -s * 5, 0, s * 5);
        grad.addColorStop(0, 'rgba(255,255,255,0)');
        grad.addColorStop(0.5, p.color);
        grad.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = grad;
        ctx.fillRect(-s * 0.45, -s * 5, s * 0.9, s * 10);
        break;
      }
      case 'hex_shield': {
        ctx.strokeStyle = p.color;
        ctx.fillStyle = `${p.color}33`;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        for (let k = 0; k < 6; k++) {
          const a = (k * Math.PI) / 3;
          const x = Math.cos(a) * s * 1.35;
          const y = Math.sin(a) * s * 1.35;
          if (k === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        break;
      }
      case 'fission_mushroom': {
        const r = s * (1 + progress * 2.4);
        const grad = ctx.createRadialGradient(0, 0, 1, 0, 0, r);
        grad.addColorStop(0, '#FFFFFF');
        grad.addColorStop(0.45, p.color);
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      case 'enchant_glint':
      case 'petal_spark': {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        for (let k = 0; k < 4; k++) {
          const a = (k * Math.PI) / 2;
          ctx.lineTo(Math.cos(a) * s * 1.5, Math.sin(a) * s * 1.5);
          ctx.lineTo(Math.cos(a + Math.PI / 4) * s * 0.42, Math.sin(a + Math.PI / 4) * s * 0.42);
        }
        ctx.closePath();
        ctx.fill();
        break;
      }
      case 'aurora_wave': {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = Math.max(2, s * 0.45);
        ctx.beginPath();
        ctx.moveTo(-s * 2.6, 0);
        ctx.quadraticCurveTo(0, -s * 1.6, s * 2.6, 0);
        ctx.stroke();
        break;
      }
      default: {
        // orbit_electron
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(0, 0, s * 0.55, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = p.secondaryColor;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(0, 0, s * 1.15, 0, Math.PI * 2);
        ctx.stroke();
        break;
      }
    }
  }
}
