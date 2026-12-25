// src/components/shop/GachaCanvasVfx.tsx
// 60FPS HTML5 Canvas Quantum Particle, 4-Corner Energy Siphon, Shockwave & Genshin-Style Lightning Engine
// Strictly cleans up requestAnimationFrame & resize listeners on unmount or replay.

import React, { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import type { GachaRarityPalette, GachaStage } from '../../domain/gachaChoreography';
import type { CardRarity } from '../../domain/cardGameTypes';
import { getGachaPaletteForRarity } from '../../domain/gachaChoreography';

export interface GachaCanvasVfxHandle {
  triggerBigBang: (palette: GachaRarityPalette) => void;
  triggerCardRevealBurst: (screenX: number, screenY: number, rarity: CardRarity) => void;
  triggerGatherSwirl: (palette: GachaRarityPalette) => void;
}

interface AmbientMote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  phase: number;
  hue: string;
}

interface SiphonParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
}

interface BurstSpark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  isStar: boolean;
  rotation: number;
  vRot: number;
}

interface ShockwaveRing {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  life: number;
  maxLife: number;
  color: string;
  lineWidth: number;
}

interface LightningBeam {
  x: number;
  y: number;
  life: number;
  maxLife: number;
  color: string;
  secondaryColor: string;
  segments: Array<{ x: number; y: number }>;
  isLegendary: boolean;
}

export interface GachaCanvasVfxProps {
  stage: GachaStage;
  palette: GachaRarityPalette;
}

const PRISMATIC_COLORS = ['#fbbf24', '#f472b6', '#22d3ee', '#a78bfa', '#ffffff', '#fb923c'];

export const GachaCanvasVfx = forwardRef<GachaCanvasVfxHandle, GachaCanvasVfxProps>(
  ({ stage, palette }, ref) => {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const stageRef = useRef<GachaStage>(stage);
    const paletteRef = useRef<GachaRarityPalette>(palette);

    const motesRef = useRef<AmbientMote[]>([]);
    const siphonsRef = useRef<SiphonParticle[]>([]);
    const sparksRef = useRef<BurstSpark[]>([]);
    const ringsRef = useRef<ShockwaveRing[]>([]);
    const beamsRef = useRef<LightningBeam[]>([]);
    const sizeRef = useRef<{ w: number; h: number }>({ w: 1280, h: 720 });

    stageRef.current = stage;
    paletteRef.current = palette;

    useImperativeHandle(
      ref,
      () => ({
        triggerBigBang(burstPalette) {
          const { w, h } = sizeRef.current;
          const cx = w / 2;
          const cy = h / 2;
          const maxR = Math.hypot(w, h) * 0.62;

          // Multi-layered shockwave rings
          ringsRef.current.push(
            {
              x: cx,
              y: cy,
              radius: 28,
              maxRadius: maxR,
              life: 0,
              maxLife: 0.68,
              color: burstPalette.primaryHex,
              lineWidth: 10,
            },
            {
              x: cx,
              y: cy,
              radius: 10,
              maxRadius: maxR * 0.85,
              life: 0,
              maxLife: 0.52,
              color: '#ffffff',
              lineWidth: 5,
            },
            {
              x: cx,
              y: cy,
              radius: 40,
              maxRadius: maxR * 1.1,
              life: 0,
              maxLife: 0.85,
              color: burstPalette.secondaryHex,
              lineWidth: 3,
            },
          );

          // 165 radial energy sparks & star confetti
          const sparkCount = burstPalette.tier === 'LEGENDARY' ? 180 : burstPalette.tier === 'EPIC' ? 145 : 110;
          const colors = burstPalette.isPrismatic
            ? PRISMATIC_COLORS
            : [burstPalette.primaryHex, burstPalette.secondaryHex, burstPalette.accentHex, '#ffffff'];

          for (let i = 0; i < sparkCount; i++) {
            const angle = Math.random() * Math.PI * 2;
            const speed = 180 + Math.random() * 880;
            sparksRef.current.push({
              x: cx + (Math.random() - 0.5) * 24,
              y: cy + (Math.random() - 0.5) * 24,
              vx: Math.cos(angle) * speed,
              vy: Math.sin(angle) * speed - 60,
              life: 0,
              maxLife: 0.55 + Math.random() * 0.75,
              size: 2.5 + Math.random() * 5.5,
              color: colors[i % colors.length],
              isStar: i % 3 === 0,
              rotation: Math.random() * Math.PI,
              vRot: (Math.random() - 0.5) * 10,
            });
          }
        },

        triggerCardRevealBurst(screenX, screenY, rarity) {
          const p = getGachaPaletteForRarity(rarity);
          const { h } = sizeRef.current;
          const isEpicOrLeg = p.tier !== 'STANDARD';

          // Expanding halo ring at card center
          ringsRef.current.push({
            x: screenX,
            y: screenY,
            radius: 18,
            maxRadius: isEpicOrLeg ? 260 : 140,
            life: 0,
            maxLife: isEpicOrLeg ? 0.56 : 0.4,
            color: p.primaryHex,
            lineWidth: isEpicOrLeg ? 6 : 3,
          });

          // Genshin-style vertical light pillar + jagged lightning bolt for Epic & Legendary
          if (isEpicOrLeg) {
            const segments: Array<{ x: number; y: number }> = [];
            const steps = 12;
            for (let i = 0; i <= steps; i++) {
              const t = i / steps;
              const jitter = i === 0 || i === steps ? 0 : (Math.random() - 0.5) * 44;
              segments.push({
                x: screenX + jitter,
                y: t * h,
              });
            }
            beamsRef.current.push({
              x: screenX,
              y: screenY,
              life: 0,
              maxLife: p.tier === 'LEGENDARY' ? 0.72 : 0.54,
              color: p.primaryHex,
              secondaryColor: p.secondaryHex,
              segments,
              isLegendary: p.tier === 'LEGENDARY',
            });
          }

          // Local burst sparks
          const count = p.tier === 'LEGENDARY' ? 64 : p.tier === 'EPIC' ? 42 : 22;
          const colors = p.isPrismatic
            ? PRISMATIC_COLORS
            : [p.primaryHex, p.secondaryHex, '#ffffff'];
          for (let i = 0; i < count; i++) {
            const angle = Math.random() * Math.PI * 2;
            const speed = (isEpicOrLeg ? 120 : 75) + Math.random() * (isEpicOrLeg ? 420 : 210);
            sparksRef.current.push({
              x: screenX,
              y: screenY,
              vx: Math.cos(angle) * speed,
              vy: Math.sin(angle) * speed - 40,
              life: 0,
              maxLife: 0.42 + Math.random() * 0.55,
              size: 2 + Math.random() * (isEpicOrLeg ? 4.8 : 3),
              color: colors[i % colors.length],
              isStar: isEpicOrLeg && i % 2 === 0,
              rotation: Math.random() * Math.PI,
              vRot: (Math.random() - 0.5) * 9,
            });
          }
        },

        triggerGatherSwirl(gatherPalette) {
          const { w, h } = sizeRef.current;
          const cx = w / 2;
          const cy = h / 2;
          for (let i = 0; i < 42; i++) {
            const angle = (i / 42) * Math.PI * 2;
            const dist = Math.min(w, h) * (0.28 + Math.random() * 0.2);
            const sx = cx + Math.cos(angle) * dist;
            const sy = cy + Math.sin(angle) * dist;
            siphonsRef.current.push({
              x: sx,
              y: sy,
              vx: (cx - sx) * 2.8,
              vy: (cy - sy) * 2.8,
              life: 0,
              maxLife: 0.36,
              size: 2.5 + Math.random() * 2.5,
              color: i % 2 === 0 ? gatherPalette.primaryHex : '#ffffff',
            });
          }
        },
      }),
      [],
    );

    useEffect(() => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      let rafId = 0;
      let lastTime = performance.now();
      let orbitAngle = 0;
      let siphonSpawnAcc = 0;
      let meteorProgress = 0;
      let prevStage: GachaStage = stageRef.current;

      const initMotes = (w: number, h: number) => {
        const list: AmbientMote[] = [];
        const total = w < 640 ? 48 : 84;
        for (let i = 0; i < total; i++) {
          list.push({
            x: Math.random() * w,
            y: Math.random() * h,
            vx: (Math.random() - 0.5) * 22,
            vy: -8 - Math.random() * 20,
            size: 1.1 + Math.random() * 2.4,
            alpha: 0.25 + Math.random() * 0.55,
            phase: Math.random() * Math.PI * 2,
            hue: i % 3 === 0 ? '#38bdf8' : i % 3 === 1 ? '#c084fc' : '#fbbf24',
          });
        }
        motesRef.current = list;
      };

      const resize = () => {
        const w = window.innerWidth;
        const h = window.innerHeight;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        sizeRef.current = { w, h };
        canvas.width = Math.floor(w * dpr);
        canvas.height = Math.floor(h * dpr);
        canvas.style.width = `${w}px`;
        canvas.style.height = `${h}px`;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        if (motesRef.current.length === 0) {
          initMotes(w, h);
        }
      };

      resize();
      window.addEventListener('resize', resize);

      const drawStar = (
        c: CanvasRenderingContext2D,
        x: number,
        y: number,
        r: number,
        rot: number,
      ) => {
        c.save();
        c.translate(x, y);
        c.rotate(rot);
        c.beginPath();
        for (let i = 0; i < 4; i++) {
          const a = (i * Math.PI) / 2;
          c.lineTo(Math.cos(a) * r * 1.9, Math.sin(a) * r * 1.9);
          c.lineTo(Math.cos(a + Math.PI / 4) * r * 0.55, Math.sin(a + Math.PI / 4) * r * 0.55);
        }
        c.closePath();
        c.fill();
        c.restore();
      };

      const frame = (now: number) => {
        const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
        lastTime = now;

        const { w, h } = sizeRef.current;
        const cx = w / 2;
        const cy = h / 2;
        const curStage = stageRef.current;
        const pal = paletteRef.current;

        ctx.clearRect(0, 0, w, h);

        // 1. Deep-Space Quantum Nebula Glow
        const nebulaR = Math.min(w, h) * (curStage === 'ANTICIPATION' ? 0.56 : 0.46);
        const nebGrad = ctx.createRadialGradient(cx, cy, 12, cx, cy, nebulaR);
        nebGrad.addColorStop(
          0,
          curStage === 'ANTICIPATION' ? pal.glowRgba : 'rgba(30, 58, 138, 0.24)',
        );
        nebGrad.addColorStop(0.5, 'rgba(15, 23, 42, 0.14)');
        nebGrad.addColorStop(1, 'rgba(2, 6, 23, 0)');
        ctx.fillStyle = nebGrad;
        ctx.fillRect(0, 0, w, h);

        // 2. Slow Rotating Atomic Orbital Rings in Deep Background
        orbitAngle += dt * (curStage === 'ANTICIPATION' ? 1.45 : 0.24);
        const baseOrbitR = Math.min(w, h) * 0.34;
        ctx.save();
        ctx.translate(cx, cy);
        for (let ring = 0; ring < 3; ring++) {
          ctx.save();
          ctx.rotate(orbitAngle * (ring % 2 === 0 ? 1 : -0.75) + (ring * Math.PI) / 3);
          ctx.scale(1, 0.42 + ring * 0.08);
          ctx.beginPath();
          ctx.arc(0, 0, baseOrbitR * (0.78 + ring * 0.16), 0, Math.PI * 2);
          ctx.strokeStyle =
            ring === 0 ? `${pal.primaryHex}38` : ring === 1 ? `${pal.secondaryHex}28` : '#38bdf822';
          ctx.lineWidth = curStage === 'ANTICIPATION' ? 1.8 : 1.1;
          ctx.stroke();

          // Orbiting electron dot
          const eAngle = orbitAngle * (2.2 + ring * 0.7);
          const er = baseOrbitR * (0.78 + ring * 0.16);
          ctx.beginPath();
          ctx.arc(Math.cos(eAngle) * er, Math.sin(eAngle) * er, 3.2, 0, Math.PI * 2);
          ctx.fillStyle = ring === 0 ? pal.primaryHex : '#e0f2fe';
          ctx.fill();
          ctx.restore();
        }
        ctx.restore();

        // 3. Ambient Drifting Quantum Motes
        for (const m of motesRef.current) {
          m.x += m.vx * dt;
          m.y += m.vy * dt;
          m.phase += dt * 2.1;
          if (m.y < -10) {
            m.y = h + 10;
            m.x = Math.random() * w;
          }
          if (m.x < -10) m.x = w + 10;
          if (m.x > w + 10) m.x = -10;

          const twinkle = m.alpha * (0.55 + 0.45 * Math.sin(m.phase));
          ctx.globalAlpha = twinkle;
          ctx.fillStyle = curStage === 'ANTICIPATION' ? pal.primaryHex : m.hue;
          ctx.beginPath();
          ctx.arc(m.x, m.y, m.size, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;

        // 4. Stage 1 Genshin-Style Shooting Meteor Sky-Streak & Four-Corner Energy Siphon
        if (curStage === 'ANTICIPATION') {
          if (prevStage !== 'ANTICIPATION') {
            meteorProgress = 0;
          }
          meteorProgress = Math.min(1, meteorProgress + dt / 1.15);

          // Diagonal meteor arc from top-left sky down to central atomic core
          const startX = w * 0.08;
          const startY = h * 0.06;
          const ctrlX = w * 0.54;
          const ctrlY = h * 0.14;
          const t = meteorProgress;
          const invT = 1 - t;
          const mx = invT * invT * startX + 2 * invT * t * ctrlX + t * t * cx;
          const my = invT * invT * startY + 2 * invT * t * ctrlY + t * t * cy;

          const tailT = Math.max(0, t - 0.24);
          const invTail = 1 - tailT;
          const tx = invTail * invTail * startX + 2 * invTail * tailT * ctrlX + tailT * tailT * cx;
          const ty = invTail * invTail * startY + 2 * invTail * tailT * ctrlY + tailT * tailT * cy;

          // Color shift along meteor trajectory (Blue -> Purple -> Gold/Rainbow for higher tiers)
          const meteorColor =
            t < 0.35
              ? '#38bdf8'
              : t < 0.65
                ? pal.tier === 'STANDARD'
                  ? '#38bdf8'
                  : '#c084fc'
                : pal.primaryHex;

          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          const grad = ctx.createLinearGradient(tx, ty, mx, my);
          grad.addColorStop(0, 'rgba(56, 189, 248, 0)');
          grad.addColorStop(0.55, `${meteorColor}aa`);
          grad.addColorStop(1, '#ffffff');
          ctx.strokeStyle = grad;
          ctx.lineWidth = 5 + t * 8;
          ctx.lineCap = 'round';
          ctx.shadowColor = meteorColor;
          ctx.shadowBlur = 24;
          ctx.beginPath();
          ctx.moveTo(tx, ty);
          ctx.lineTo(mx, my);
          ctx.stroke();

          // Brilliant meteor star head
          ctx.fillStyle = '#ffffff';
          drawStar(ctx, mx, my, 8 + t * 9, orbitAngle * 2.5);
          ctx.restore();

          // Trail stardust sparks off the meteor
          if (Math.random() < 0.85) {
            sparksRef.current.push({
              x: mx + (Math.random() - 0.5) * 14,
              y: my + (Math.random() - 0.5) * 14,
              vx: (Math.random() - 0.5) * 70,
              vy: (Math.random() - 0.5) * 70,
              life: 0,
              maxLife: 0.38 + Math.random() * 0.28,
              size: 2 + Math.random() * 3,
              color: meteorColor,
              isStar: Math.random() < 0.5,
              rotation: Math.random() * Math.PI,
              vRot: (Math.random() - 0.5) * 6,
            });
          }

          siphonSpawnAcc += dt * 95;
          const corners = [
            { x: 0, y: 0 },
            { x: w, y: 0 },
            { x: 0, y: h },
            { x: w, y: h },
          ];
          while (siphonSpawnAcc >= 1) {
            siphonSpawnAcc -= 1;
            const corner = corners[Math.floor(Math.random() * corners.length)];
            const jitterX = (Math.random() - 0.5) * (w * 0.24);
            const jitterY = (Math.random() - 0.5) * (h * 0.24);
            const sx = corner.x + jitterX;
            const sy = corner.y + jitterY;
            const dx = cx - sx;
            const dy = cy - sy;
            const dur = 0.35 + Math.random() * 0.28;
            siphonsRef.current.push({
              x: sx,
              y: sy,
              vx: dx / dur,
              vy: dy / dur,
              life: 0,
              maxLife: dur,
              size: 2.2 + Math.random() * 3.2,
              color: Math.random() < 0.3 ? '#ffffff' : pal.primaryHex,
            });
          }
        }
        prevStage = curStage;

        // Render & Update Siphon Beams
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (let i = siphonsRef.current.length - 1; i >= 0; i--) {
          const sp = siphonsRef.current[i];
          const prevX = sp.x;
          const prevY = sp.y;
          sp.life += dt;
          sp.x += sp.vx * dt;
          sp.y += sp.vy * dt;
          if (sp.life >= sp.maxLife) {
            siphonsRef.current.splice(i, 1);
            continue;
          }
          const t = sp.life / sp.maxLife;
          ctx.globalAlpha = Math.sin(t * Math.PI);
          ctx.strokeStyle = sp.color;
          ctx.lineWidth = sp.size;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(prevX, prevY);
          ctx.lineTo(sp.x, sp.y);
          ctx.stroke();
        }

        // 5. Shockwave Rings
        for (let i = ringsRef.current.length - 1; i >= 0; i--) {
          const r = ringsRef.current[i];
          r.life += dt;
          if (r.life >= r.maxLife) {
            ringsRef.current.splice(i, 1);
            continue;
          }
          const p = r.life / r.maxLife;
          const eased = 1 - Math.pow(1 - p, 3);
          const curR = r.radius + (r.maxRadius - r.radius) * eased;
          ctx.globalAlpha = (1 - p) * 0.9;
          ctx.strokeStyle = r.color;
          ctx.lineWidth = Math.max(1, r.lineWidth * (1 - p * 0.7));
          ctx.beginPath();
          ctx.arc(r.x, r.y, curR, 0, Math.PI * 2);
          ctx.stroke();
        }

        // 6. Genshin-Style Vertical Light Pillar & Lightning Bolts
        for (let i = beamsRef.current.length - 1; i >= 0; i--) {
          const b = beamsRef.current[i];
          b.life += dt;
          if (b.life >= b.maxLife) {
            beamsRef.current.splice(i, 1);
            continue;
          }
          const fade = 1 - b.life / b.maxLife;
          const beamWidth = (b.isLegendary ? 92 : 60) * fade;
          const beamGrad = ctx.createLinearGradient(b.x - beamWidth, 0, b.x + beamWidth, 0);
          beamGrad.addColorStop(0, 'rgba(255,255,255,0)');
          beamGrad.addColorStop(0.35, `${b.color}66`);
          beamGrad.addColorStop(0.5, `rgba(255,255,255,${0.95 * fade})`);
          beamGrad.addColorStop(0.65, `${b.secondaryColor}66`);
          beamGrad.addColorStop(1, 'rgba(255,255,255,0)');
          ctx.globalAlpha = fade;
          ctx.fillStyle = beamGrad;
          ctx.fillRect(b.x - beamWidth, 0, beamWidth * 2, h);

          // Jagged lightning arc along pillar
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = b.isLegendary ? 3 : 2;
          ctx.shadowColor = b.color;
          ctx.shadowBlur = 16;
          ctx.beginPath();
          b.segments.forEach((pt, idx) => {
            if (idx === 0) ctx.moveTo(pt.x, pt.y);
            else ctx.lineTo(pt.x, pt.y);
          });
          ctx.stroke();
          ctx.shadowBlur = 0;
        }

        // 7. Radial Explosion Sparks & Star Confetti
        for (let i = sparksRef.current.length - 1; i >= 0; i--) {
          const k = sparksRef.current[i];
          k.life += dt;
          if (k.life >= k.maxLife) {
            sparksRef.current.splice(i, 1);
            continue;
          }
          k.vx *= Math.pow(0.24, dt);
          k.vy = k.vy * Math.pow(0.28, dt) + 210 * dt;
          k.x += k.vx * dt;
          k.y += k.vy * dt;
          k.rotation += k.vRot * dt;

          const alpha = 1 - Math.pow(k.life / k.maxLife, 1.8);
          ctx.globalAlpha = Math.max(0, alpha);
          ctx.fillStyle = k.color;
          if (k.isStar) {
            drawStar(ctx, k.x, k.y, k.size, k.rotation);
          } else {
            ctx.beginPath();
            ctx.arc(k.x, k.y, k.size, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        ctx.restore();
        ctx.globalAlpha = 1;

        rafId = requestAnimationFrame(frame);
      };

      rafId = requestAnimationFrame(frame);

      return () => {
        cancelAnimationFrame(rafId);
        window.removeEventListener('resize', resize);
        siphonsRef.current = [];
        sparksRef.current = [];
        ringsRef.current = [];
        beamsRef.current = [];
      };
    }, []);

    return (
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 h-full w-full z-0"
      />
    );
  },
);

GachaCanvasVfx.displayName = 'GachaCanvasVfx';
