import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Award,
  CheckCircle2,
  Flame,
  FlaskConical,
  Gift,
  GripHorizontal,
  Layers,
  Package,
  Play,
  RotateCcw,
  Shield,
  Sparkles,
  Swords,
  X,
  Zap,
} from 'lucide-react';
import { sound } from '../../audio/soundEngine';

export interface PlayableTutorialModalProps {
  isOpen: boolean;
  onClose: () => void;
  onComplete?: (reward: { elc: number; packs: number }) => void;
}

const TUTORIAL_CLAIMED_KEY = 'elementa_tutorial_v4_claimed';
const TRIGGERED_REACTIONS_KEY = 'elementa_triggered_reactions';

type TutorialStage =
  | 'STEP1_PICK_NA'
  | 'STEP1_PLACE_M1'
  | 'STEP2_PICK_TRAP'
  | 'STEP2_SET_S1'
  | 'STEP3_FLIP_TRAP'
  | 'STEP3_FUSION_H2O'
  | 'STEP3_CLASH_FINISH'
  | 'STEP4_FORGE_SKILL'
  | 'STEP4_CAST_SANDBOX'
  | 'COMPLETED';

interface StoredReactionRecord {
  id: string;
  name_vi: string;
  equation: string;
  category: string;
  mode: string;
  count: number;
  timestamp: number;
}

function readClaimedFlag(): boolean {
  try {
    return typeof window !== 'undefined' && window.localStorage.getItem(TUTORIAL_CLAIMED_KEY) === '1';
  } catch {
    return false;
  }
}

function markClaimedFlag(): void {
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(TUTORIAL_CLAIMED_KEY, '1');
    }
  } catch {
    // Ignore storage quota/privacy mode errors
  }
}

function recordTriggeredReaction(entry: {
  id: string;
  name_vi: string;
  equation: string;
  category: string;
  mode: string;
}): void {
  try {
    if (typeof window === 'undefined') return;
    const raw = window.localStorage.getItem(TRIGGERED_REACTIONS_KEY);
    let parsed: unknown = [];
    if (raw) {
      try {
        parsed = JSON.parse(raw);
      } catch {
        parsed = [];
      }
    }

    const list: StoredReactionRecord[] = [];
    if (Array.isArray(parsed)) {
      for (const item of parsed) {
        if (typeof item === 'string') {
          list.push({
            id: item,
            name_vi: item,
            equation: item,
            category: 'Khác',
            mode: 'TCG',
            count: 1,
            timestamp: Date.now(),
          });
        } else if (item && typeof item === 'object') {
          const obj = item as Record<string, unknown>;
          const id = String(obj.id ?? obj.reaction_id ?? obj.equation ?? '');
          if (id) {
            list.push({
              id,
              name_vi: String(obj.name_vi ?? obj.name ?? id),
              equation: String(obj.equation ?? obj.balanced_equation ?? ''),
              category: String(obj.category ?? 'Phản ứng'),
              mode: String(obj.mode ?? 'TCG'),
              count: Number(obj.count) || 1,
              timestamp: Number(obj.timestamp) || Date.now(),
            });
          }
        }
      }
    }

    const existing = list.find((r) => r.id === entry.id);
    if (existing) {
      existing.count += 1;
      existing.timestamp = Date.now();
      existing.name_vi = entry.name_vi;
      existing.equation = entry.equation;
      existing.category = entry.category;
    } else {
      list.unshift({
        id: entry.id,
        name_vi: entry.name_vi,
        equation: entry.equation,
        category: entry.category,
        mode: entry.mode,
        count: 1,
        timestamp: Date.now(),
      });
    }

    window.localStorage.setItem(TRIGGERED_REACTIONS_KEY, JSON.stringify(list.slice(0, 60)));
    window.dispatchEvent(new CustomEvent('elementa:reaction-triggered', { detail: entry }));
  } catch {
    // Graceful no-op in restricted storage environments
  }
}

interface SandboxParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  kind: 'spark' | 'bubble' | 'ring';
}

interface SandboxProjectile {
  x: number;
  y: number;
  targetX: number;
  targetY: number;
  speed: number;
  active: boolean;
}

const STEP_META = [
  { num: 1, label: 'Triệu Hồi' },
  { num: 2, label: 'Úp Bẫy' },
  { num: 3, label: 'Dung Hợp & Kết Liễu' },
  { num: 4, label: 'Kỹ Năng MOBA' },
];

function getStepIndex(stage: TutorialStage): number {
  switch (stage) {
    case 'STEP1_PICK_NA':
    case 'STEP1_PLACE_M1':
      return 1;
    case 'STEP2_PICK_TRAP':
    case 'STEP2_SET_S1':
      return 2;
    case 'STEP3_FLIP_TRAP':
    case 'STEP3_FUSION_H2O':
    case 'STEP3_CLASH_FINISH':
      return 3;
    case 'STEP4_FORGE_SKILL':
    case 'STEP4_CAST_SANDBOX':
      return 4;
    case 'COMPLETED':
      return 5;
  }
}

export const PlayableTutorialModal: React.FC<PlayableTutorialModalProps> = ({
  isOpen,
  onClose,
  onComplete,
}) => {
  const [stage, setStage] = useState<TutorialStage>('STEP1_PICK_NA');
  const [enemyLp, setEnemyLp] = useState<number>(2500);
  const [playerLp, setPlayerLp] = useState<number>(4000);
  const [summonFlash, setSummonFlash] = useState<boolean>(false);
  const [trapChainBanner, setTrapChainBanner] = useState<boolean>(false);
  const [fusionFlash, setFusionFlash] = useState<boolean>(false);
  const [clashBanner, setClashBanner] = useState<boolean>(false);
  const [boardShake, setBoardShake] = useState<boolean>(false);
  const [isDraggingCard, setIsDraggingCard] = useState<boolean>(false);
  const [isDropHover, setIsDropHover] = useState<boolean>(false);

  // Step 4 Canvas2D sandbox state
  const [dummyHp, setDummyHp] = useState<number>(1000);
  const [castCount, setCastCount] = useState<number>(0);
  const [sandboxEquationFlash, setSandboxEquationFlash] = useState<boolean>(false);
  const [wasAlreadyClaimed, setWasAlreadyClaimed] = useState<boolean>(() => readClaimedFlag());
  const [justGrantedReward, setJustGrantedReward] = useState<boolean>(false);

  const rewardFiredRef = useRef<boolean>(false);
  const timersRef = useRef<number[]>([]);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const sandboxStateRef = useRef<{
    particles: SandboxParticle[];
    projectile: SandboxProjectile | null;
    shake: number;
    dummyHitFlash: number;
    dummyHpRatio: number;
    floatingText: { text: string; y: number; alpha: number } | null;
  }>({
    particles: [],
    projectile: null,
    shake: 0,
    dummyHitFlash: 0,
    dummyHpRatio: 1,
    floatingText: null,
  });

  const clearTimers = useCallback(() => {
    for (const id of timersRef.current) {
      window.clearTimeout(id);
    }
    timersRef.current = [];
  }, []);

  const schedule = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(fn, ms);
    timersRef.current.push(id);
  }, []);

  const resetTutorial = useCallback(() => {
    clearTimers();
    setStage('STEP1_PICK_NA');
    setEnemyLp(2500);
    setPlayerLp(4000);
    setSummonFlash(false);
    setTrapChainBanner(false);
    setFusionFlash(false);
    setClashBanner(false);
    setBoardShake(false);
    setIsDraggingCard(false);
    setIsDropHover(false);
    setDummyHp(1000);
    setCastCount(0);
    setSandboxEquationFlash(false);
    setJustGrantedReward(false);
    setWasAlreadyClaimed(readClaimedFlag());
    rewardFiredRef.current = false;
    sandboxStateRef.current = {
      particles: [],
      projectile: null,
      shake: 0,
      dummyHitFlash: 0,
      dummyHpRatio: 1,
      floatingText: null,
    };
  }, [clearTimers]);

  useEffect(() => {
    if (isOpen) {
      resetTutorial();
    } else {
      clearTimers();
    }
    return () => clearTimers();
  }, [isOpen, resetTutorial, clearTimers]);

  // Escape to close
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        sound.playUiClick();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const finishTutorial = useCallback(() => {
    sound.playVictory();
    const alreadyClaimed = readClaimedFlag();
    setWasAlreadyClaimed(alreadyClaimed);
    if (!alreadyClaimed && !rewardFiredRef.current) {
      rewardFiredRef.current = true;
      markClaimedFlag();
      setJustGrantedReward(true);
      onComplete?.({ elc: 500, packs: 1 });
    } else {
      setJustGrantedReward(false);
    }
    setStage('COMPLETED');
  }, [onComplete]);

  // Trigger MOBA Q skill inside Canvas2D sandbox
  const triggerSandboxCastQ = useCallback(() => {
    if (stage !== 'STEP4_CAST_SANDBOX') return;
    const canvas = canvasRef.current;
    const width = canvas ? canvas.clientWidth || 560 : 560;
    const height = canvas ? canvas.clientHeight || 220 : 220;
    const heroX = width * 0.2;
    const heroY = height * 0.54;
    const dummyX = width * 0.78;
    const dummyY = height * 0.54;

    sound.playSpellCast();
    sandboxStateRef.current.dummyHpRatio = 1;
    setDummyHp(1000);
    sandboxStateRef.current.projectile = {
      x: heroX + 26,
      y: heroY,
      targetX: dummyX - 18,
      targetY: dummyY,
      speed: Math.max(520, width * 1.4),
      active: true,
    };

    // Launch sparks at cast point
    for (let i = 0; i < 14; i++) {
      const ang = (Math.random() - 0.5) * 1.4;
      const spd = 80 + Math.random() * 140;
      sandboxStateRef.current.particles.push({
        x: heroX + 24,
        y: heroY,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        life: 0,
        maxLife: 0.35 + Math.random() * 0.25,
        size: 2.5 + Math.random() * 3,
        color: i % 2 === 0 ? '#57C8C8' : '#FCD34D',
        kind: 'spark',
      });
    }
  }, [stage]);

  // Keyboard Q trigger in Step 4 Sandbox
  useEffect(() => {
    if (!isOpen || stage !== 'STEP4_CAST_SANDBOX') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'q' || e.key === 'Q') {
        e.preventDefault();
        triggerSandboxCastQ();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, stage, triggerSandboxCastQ]);

  // Live Canvas2D 60FPS loop for Step 4 Sandbox
  useEffect(() => {
    if (!isOpen || stage !== 'STEP4_CAST_SANDBOX') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId = 0;
    let lastTs = performance.now();

    const syncSize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      const w = Math.max(280, Math.round(rect.width));
      const h = Math.max(180, Math.round(rect.height));
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      return { w, h };
    };

    const spawnImpactBurst = (x: number, y: number) => {
      sound.playChemicalDetonation(true);
      const st = sandboxStateRef.current;
      st.shake = 12;
      st.dummyHitFlash = 1;
      st.dummyHpRatio = 0;
      st.floatingText = { text: '-1000 THỦY PHÂN!', y: y - 34, alpha: 1 };

      // Expanding shockwave rings
      st.particles.push(
        { x, y, vx: 0, vy: 0, life: 0, maxLife: 0.55, size: 12, color: '#57C8C8', kind: 'ring' },
        { x, y, vx: 0, vy: 0, life: 0, maxLife: 0.42, size: 8, color: '#F06A55', kind: 'ring' },
      );

      // 64 high-energy sparks & H2 bubbles
      for (let i = 0; i < 48; i++) {
        const ang = (Math.PI * 2 * i) / 48 + (Math.random() - 0.5) * 0.2;
        const spd = 90 + Math.random() * 240;
        const palette = ['#57C8C8', '#F06A55', '#FCD34D', '#FDFBF7'];
        st.particles.push({
          x,
          y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          life: 0,
          maxLife: 0.45 + Math.random() * 0.45,
          size: 2 + Math.random() * 4.5,
          color: palette[i % palette.length],
          kind: 'spark',
        });
      }
      for (let i = 0; i < 18; i++) {
        st.particles.push({
          x: x + (Math.random() - 0.5) * 56,
          y: y + (Math.random() - 0.5) * 24,
          vx: (Math.random() - 0.5) * 35,
          vy: -45 - Math.random() * 75,
          life: 0,
          maxLife: 0.8 + Math.random() * 0.5,
          size: 3 + Math.random() * 5,
          color: '#7DD3FC',
          kind: 'bubble',
        });
      }

      setDummyHp(0);
      setCastCount((c) => c + 1);
      setSandboxEquationFlash(true);
      recordTriggeredReaction({
        id: 'rx_na_h2o',
        name_vi: 'Bùng nổ Natri + Nước',
        equation: '2Na + 2H₂O → 2NaOH + H₂↑',
        category: 'Kiềm + Nước',
        mode: 'MOBA',
      });
    };

    const renderFrame = (ts: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
      lastTs = ts;
      const { w, h } = syncSize();
      const st = sandboxStateRef.current;

      ctx.save();
      if (st.shake > 0.2) {
        const ox = (Math.random() - 0.5) * st.shake;
        const oy = (Math.random() - 0.5) * st.shake;
        ctx.translate(ox, oy);
        st.shake *= Math.pow(0.04, dt);
      } else {
        st.shake = 0;
      }

      // Arena floor
      const bgGrad = ctx.createLinearGradient(0, 0, w, h);
      bgGrad.addColorStop(0, '#0D141E');
      bgGrad.addColorStop(0.5, '#132032');
      bgGrad.addColorStop(1, '#0F1726');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, w, h);

      // Subtle tactical grid
      ctx.strokeStyle = 'rgba(87, 200, 200, 0.08)';
      ctx.lineWidth = 1;
      const step = 32;
      for (let gx = 0; gx < w; gx += step) {
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, h);
        ctx.stroke();
      }
      for (let gy = 0; gy < h; gy += step) {
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(w, gy);
        ctx.stroke();
      }

      const heroX = w * 0.2;
      const heroY = h * 0.54;
      const dummyX = w * 0.78;
      const dummyY = h * 0.54;
      const pulse = 0.5 + 0.5 * Math.sin(ts * 0.006);

      // Skill aim indicator line
      ctx.save();
      ctx.setLineDash([6, 6]);
      ctx.strokeStyle = `rgba(87, 200, 200, ${0.22 + pulse * 0.18})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(heroX + 26, heroY);
      ctx.lineTo(dummyX - 28, dummyY);
      ctx.stroke();
      ctx.restore();

      // Hero Na
      ctx.save();
      ctx.beginPath();
      ctx.arc(heroX, heroY, 27 + pulse * 3, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(252, 211, 77, 0.45)';
      ctx.lineWidth = 2;
      ctx.stroke();

      const heroGrad = ctx.createRadialGradient(heroX - 6, heroY - 6, 4, heroX, heroY, 24);
      heroGrad.addColorStop(0, '#FEF08A');
      heroGrad.addColorStop(0.6, '#C67A45');
      heroGrad.addColorStop(1, '#78350F');
      ctx.fillStyle = heroGrad;
      ctx.beginPath();
      ctx.arc(heroX, heroY, 23, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#10131B';
      ctx.font = '700 15px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('Na', heroX, heroY);

      ctx.fillStyle = '#E8E0D1';
      ctx.font = '600 11px "Be Vietnam Pro", sans-serif';
      ctx.fillText('Tướng Na', heroX, heroY + 36);
      ctx.restore();

      // Target Dummy H2O
      ctx.save();
      // Wet aura under dummy
      ctx.beginPath();
      ctx.ellipse(dummyX, dummyY + 20, 32, 10, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(56, 189, 248, 0.22)';
      ctx.fill();

      const dummyGrad = ctx.createRadialGradient(dummyX - 5, dummyY - 5, 4, dummyX, dummyY, 24);
      if (st.dummyHitFlash > 0.1) {
        dummyGrad.addColorStop(0, '#FFFFFF');
        dummyGrad.addColorStop(0.5, '#F06A55');
        dummyGrad.addColorStop(1, '#991B1B');
        st.dummyHitFlash = Math.max(0, st.dummyHitFlash - dt * 3.5);
      } else {
        dummyGrad.addColorStop(0, '#BAE6FD');
        dummyGrad.addColorStop(0.65, '#0284C7');
        dummyGrad.addColorStop(1, '#0C4A6E');
      }
      ctx.fillStyle = dummyGrad;
      ctx.beginPath();
      ctx.arc(dummyX, dummyY, 24, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = st.dummyHpRatio > 0 ? '#38BDF8' : '#F06A55';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = '#0B1120';
      ctx.font = '700 13px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('H₂O', dummyX, dummyY);

      // Dummy HP Bar
      const barW = 68;
      const barH = 7;
      const barX = dummyX - barW / 2;
      const barY = dummyY - 38;
      ctx.fillStyle = '#0D141E';
      ctx.fillRect(barX - 1, barY - 1, barW + 2, barH + 2);
      ctx.fillStyle = st.dummyHpRatio > 0 ? '#57C8C8' : '#F06A55';
      ctx.fillRect(barX, barY, barW * st.dummyHpRatio, barH);

      ctx.fillStyle = '#94A3B8';
      ctx.font = '600 11px "Be Vietnam Pro", sans-serif';
      ctx.fillText(st.dummyHpRatio > 0 ? 'Mục tiêu Ẩm Ướt' : 'Hạ gục! (Bấm Q thử lại)', dummyX, dummyY + 38);
      ctx.restore();

      // Update & draw projectile
      if (st.projectile && st.projectile.active) {
        const proj = st.projectile;
        const dx = proj.targetX - proj.x;
        const dy = proj.targetY - proj.y;
        const dist = Math.hypot(dx, dy);
        const move = proj.speed * dt;
        if (dist <= move + 10) {
          proj.active = false;
          spawnImpactBurst(dummyX, dummyY);
        } else {
          proj.x += (dx / dist) * move;
          proj.y += (dy / dist) * move;

          // Trail particles
          st.particles.push({
            x: proj.x,
            y: proj.y + (Math.random() - 0.5) * 8,
            vx: -40 - Math.random() * 40,
            vy: (Math.random() - 0.5) * 30,
            life: 0,
            maxLife: 0.22,
            size: 3 + Math.random() * 3,
            color: '#FCD34D',
            kind: 'spark',
          });

          // Glowing sodium orb
          const pGrad = ctx.createRadialGradient(proj.x, proj.y, 2, proj.x, proj.y, 16);
          pGrad.addColorStop(0, '#FFFFFF');
          pGrad.addColorStop(0.45, '#FCD34D');
          pGrad.addColorStop(1, 'rgba(240, 106, 85, 0)');
          ctx.fillStyle = pGrad;
          ctx.beginPath();
          ctx.arc(proj.x, proj.y, 16, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Update & draw particles
      const alive: SandboxParticle[] = [];
      for (const p of st.particles) {
        p.life += dt;
        if (p.life >= p.maxLife) continue;
        const ratio = p.life / p.maxLife;
        const alpha = 1 - ratio;

        if (p.kind === 'ring') {
          const radius = p.size + ratio * 115;
          ctx.save();
          ctx.globalAlpha = alpha * 0.85;
          ctx.strokeStyle = p.color;
          ctx.lineWidth = Math.max(1.5, 5 * alpha);
          ctx.beginPath();
          ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        } else if (p.kind === 'bubble') {
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          ctx.save();
          ctx.globalAlpha = alpha * 0.8;
          ctx.strokeStyle = p.color;
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        } else {
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.vx *= Math.pow(0.18, dt);
          p.vy *= Math.pow(0.18, dt);
          ctx.save();
          ctx.globalAlpha = alpha;
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * (1 - ratio * 0.5), 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
        alive.push(p);
      }
      st.particles = alive;

      // Floating damage text
      if (st.floatingText) {
        st.floatingText.y -= 34 * dt;
        st.floatingText.alpha -= 0.72 * dt;
        if (st.floatingText.alpha <= 0) {
          st.floatingText = null;
        } else {
          ctx.save();
          ctx.globalAlpha = st.floatingText.alpha;
          ctx.fillStyle = '#FCD34D';
          ctx.font = '800 16px "JetBrains Mono", monospace';
          ctx.textAlign = 'center';
          ctx.fillText(st.floatingText.text, dummyX, st.floatingText.y);
          ctx.restore();
        }
      }

      ctx.restore();
      animId = window.requestAnimationFrame(renderFrame);
    };

    animId = window.requestAnimationFrame(renderFrame);
    return () => window.cancelAnimationFrame(animId);
  }, [isOpen, stage]);

  if (!isOpen) return null;

  const currentStepNum = getStepIndex(stage);

  // Derived TCG Board state for Steps 1–3
  const naOnBoard = stage !== 'STEP1_PICK_NA' && stage !== 'STEP1_PLACE_M1';
  const trapSetFaceDown = stage === 'STEP3_FLIP_TRAP';
  const trapFlippedFaceUp = stage === 'STEP3_FUSION_H2O' || stage === 'STEP3_CLASH_FINISH';
  const h2oOnBoard = stage === 'STEP3_CLASH_FINISH';
  const enemyAttacking = stage === 'STEP3_FLIP_TRAP';
  const enemyPetrified = stage === 'STEP3_FUSION_H2O' || stage === 'STEP3_CLASH_FINISH';

  // Step action handlers
  const handlePickNa = () => {
    if (stage !== 'STEP1_PICK_NA') return;
    sound.playCardSelect();
    setStage('STEP1_PLACE_M1');
  };

  const handlePlaceNa = () => {
    if (stage !== 'STEP1_PLACE_M1') return;
    sound.playSpellCast();
    setSummonFlash(true);
    schedule(() => setSummonFlash(false), 650);
    setStage('STEP2_PICK_TRAP');
  };

  const handlePickTrap = () => {
    if (stage !== 'STEP2_PICK_TRAP') return;
    sound.playCardSelect();
    setStage('STEP2_SET_S1');
  };

  const handleSetTrap = () => {
    if (stage !== 'STEP2_SET_S1') return;
    sound.playCardSelect();
    setStage('STEP3_FLIP_TRAP');
  };

  const handleFlipTrap = () => {
    if (stage !== 'STEP3_FLIP_TRAP') return;
    sound.playPrecipitationClouding();
    setTrapChainBanner(true);
    recordTriggeredReaction({
      id: 'rx_ag_cl_precip',
      name_vi: 'Kết tủa Trắng AgCl↓',
      equation: 'Ag⁺ + Cl⁻ → AgCl↓',
      category: 'Kết Tủa',
      mode: 'TCG',
    });
    schedule(() => {
      setTrapChainBanner(false);
      setStage('STEP3_FUSION_H2O');
    }, 1150);
  };

  const handleSummonFusion = () => {
    if (stage !== 'STEP3_FUSION_H2O') return;
    sound.playSynchroSummonFanfare();
    setFusionFlash(true);
    schedule(() => setFusionFlash(false), 750);
    setStage('STEP3_CLASH_FINISH');
  };

  const handleTriggerClash = () => {
    if (stage !== 'STEP3_CLASH_FINISH' || enemyLp === 0) return;
    sound.playChemicalDetonation(true);
    setBoardShake(true);
    setClashBanner(true);
    recordTriggeredReaction({
      id: 'rx_na_h2o',
      name_vi: 'Bùng nổ Natri + Nước',
      equation: '2Na + 2H₂O → 2NaOH + H₂↑',
      category: 'Kiềm + Nước',
      mode: 'TCG',
    });

    // Smooth LP drain 2500 -> 0
    const start = performance.now();
    const duration = 680;
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / duration);
      setEnemyLp(Math.round(2500 * (1 - p)));
      if (p < 1) {
        window.requestAnimationFrame(tick);
      } else {
        sound.playReactionSuccess();
      }
    };
    window.requestAnimationFrame(tick);

    schedule(() => setBoardShake(false), 520);
  };

  const handleEquipSkillQ = () => {
    if (stage !== 'STEP4_FORGE_SKILL') return;
    sound.playLevelUp();
    setIsDraggingCard(false);
    setIsDropHover(false);
    setStage('STEP4_CAST_SANDBOX');
  };

  const objectiveCue = (() => {
    switch (stage) {
      case 'STEP1_PICK_NA':
        return 'Bước 1/4: Chạm thẻ Na (Natri) trên tay để chuẩn bị Triệu Hồi.';
      case 'STEP1_PLACE_M1':
        return 'Bước 1/4: Chạm Ô Quái 1 đang phát sáng để đặt Na ở Thế Công.';
      case 'STEP2_PICK_TRAP':
        return 'Bước 2/4: Chạm Bẫy Kết Tủa AgCl để phòng thủ lượt địch.';
      case 'STEP2_SET_S1':
        return 'Bước 2/4: Chạm Ô Phép/Bẫy 1 để Úp Mặt (Set) ẩn danh tính.';
      case 'STEP3_FLIP_TRAP':
        return 'Bước 3/4: Địch tấn công! Chạm Lật Bẫy (CL2) để hóa đá Cl₂!';
      case 'STEP3_FUSION_H2O':
        return 'Bước 3/4: Chạm Extra Deck để Dung Hợp 2H + O → H₂O Tinh Linh!';
      case 'STEP3_CLASH_FINISH':
        return enemyLp > 0
          ? 'Bước 3/4: Kích hoạt Va Chạm Hóa Học 2Na + 2H₂O kết liễu LP địch!'
          : 'Tuyệt vời! Chuyển sang Bước 4: Xưởng Kỹ Năng MOBA.';
      case 'STEP4_FORGE_SKILL':
        return 'Bước 4/4: Kéo hoặc chạm thẻ Na + H₂O lắp vào Ô Chiêu Q của Tướng Na.';
      case 'STEP4_CAST_SANDBOX':
        return castCount === 0
          ? 'Bước 4/4: Nhấn phím Q (hoặc chạm nút Q) tung Thủy Phân Bùng Nổ!'
          : 'Hoàn hảo! Thử tung Q thêm hoặc bấm Hoàn Thành để nhận thưởng.';
      case 'COMPLETED':
        return 'Hoàn thành Thực Chiến Tân Thủ 3 Phút!';
    }
  })();

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-obsidian/90 p-2 sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Màn Thực Chiến Tân Thủ 3 Phút"
    >
      <div className="relative w-full max-w-4xl rounded-2xl border border-cyan-ion/40 bg-navy-dark shadow-2xl overflow-hidden my-auto">
        {/* Top Header + Progress Stepper */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 sm:px-5 py-3 bg-navy border-b border-navy-light/80">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-cyan-ion/15 border border-cyan-ion/40 flex items-center justify-center shrink-0">
              <FlaskConical className="w-4 h-4 text-cyan-ion" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold text-ivory leading-snug truncate">
                Thực Chiến Tân Thủ 3 Phút
              </h2>
              <div className="flex items-center gap-2 text-[11px] text-ivory-muted">
                <span className="font-mono text-lime-mineral font-semibold">+500 ELC</span>
                <span>•</span>
                <span className="font-mono text-copper-light font-semibold">1 Gói Thẻ Cơ Bản</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                sound.playUiClick();
                resetTutorial();
              }}
              className="min-h-[36px] px-2.5 rounded-lg border border-navy-light bg-navy-dark/80 hover:border-cyan-ion/50 text-ivory-muted hover:text-ivory text-xs font-semibold flex items-center gap-1 transition-colors"
              title="Chơi lại từ đầu"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Làm lại</span>
            </button>
            <button
              type="button"
              onClick={() => {
                sound.playUiClick();
                onClose();
              }}
              aria-label="Đóng màn thực chiến"
              className="w-9 h-9 rounded-lg border border-navy-light bg-navy-dark/80 hover:border-coral-reaction/60 text-ivory-muted hover:text-coral-reaction flex items-center justify-center transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* 4-Step Progress Bar */}
        <div className="grid grid-cols-4 gap-1 sm:gap-2 px-3 sm:px-5 py-2.5 bg-obsidian/70 border-b border-navy-light/60">
          {STEP_META.map((step) => {
            const done = currentStepNum > step.num;
            const active = currentStepNum === step.num;
            return (
              <div
                key={step.num}
                className={`flex items-center gap-1.5 px-2 py-1.5 rounded-lg border text-[11px] sm:text-xs font-semibold transition-colors min-w-0 ${
                  done
                    ? 'bg-lime-mineral/15 border-lime-mineral/50 text-lime-mineral'
                    : active
                      ? 'bg-cyan-ion/15 border-cyan-ion text-cyan-ion'
                      : 'bg-navy/50 border-navy-light/50 text-ivory-muted'
                }`}
              >
                <span
                  className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-mono font-bold shrink-0 ${
                    done
                      ? 'bg-lime-mineral text-obsidian'
                      : active
                        ? 'bg-cyan-ion text-obsidian'
                        : 'bg-navy-light text-ivory-muted'
                  }`}
                >
                  {done ? '✓' : step.num}
                </span>
                <span className="truncate">{step.label}</span>
              </div>
            );
          })}
        </div>

        {/* Live Single-Line Objective Banner */}
        <div className="px-3 sm:px-5 py-2.5 bg-cyan-ion/10 border-b border-cyan-ion/30 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Sparkles className="w-4 h-4 text-cyan-ion shrink-0 animate-pulse" />
            <p className="text-xs sm:text-sm font-semibold text-ivory leading-snug">{objectiveCue}</p>
          </div>
          {stage === 'STEP3_CLASH_FINISH' && enemyLp === 0 && (
            <button
              type="button"
              onClick={() => {
                sound.playUiClick();
                setClashBanner(false);
                setStage('STEP4_FORGE_SKILL');
              }}
              className="shrink-0 min-h-[36px] px-3 py-1.5 rounded-lg bg-cyan-ion text-obsidian font-bold text-xs flex items-center gap-1 hover:bg-cyan-ion/90"
            >
              <span>Bước 4: MOBA</span>
              <Play className="w-3.5 h-3.5 fill-current" />
            </button>
          )}
        </div>

        {/* Interactive Stage Body */}
        <div className="p-3 sm:p-5 space-y-4 max-h-[72vh] overflow-y-auto">
          {/* ==================== STEPS 1–3: PLAYABLE TCG MINI-DUEL ==================== */}
          {currentStepNum <= 3 && (
            <div
              className={`relative rounded-xl border border-navy-light bg-obsidian/90 p-3 sm:p-4 space-y-3 transition-transform duration-150 ${
                boardShake ? 'translate-x-1 -translate-y-0.5' : ''
              }`}
            >
              {/* Opponent Bar */}
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-navy-light/50">
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded bg-coral-reaction/20 border border-coral-reaction/50 text-coral-reaction text-[11px] font-bold">
                    ĐỐI THỦ AI
                  </span>
                  <span className="text-xs text-ivory-muted hidden sm:inline">Đấu Trường Tốc Độ</span>
                </div>
                <div className="flex items-center gap-2">
                  <div className="w-24 sm:w-36 h-2.5 rounded-full bg-navy border border-navy-light overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-coral-reaction to-amber-400 transition-all duration-200"
                      style={{ width: `${(enemyLp / 2500) * 100}%` }}
                    />
                  </div>
                  <span className="font-mono font-bold text-xs sm:text-sm tabular-nums text-coral-reaction min-w-[74px] text-right">
                    {enemyLp} LP
                  </span>
                </div>
              </div>

              {/* Opponent Monster Row */}
              <div className="grid grid-cols-5 gap-1.5 sm:gap-2">
                <div
                  className={`relative rounded-lg border p-1.5 sm:p-2 text-center transition-all ${
                    enemyLp === 0
                      ? 'border-coral-reaction/30 bg-coral-reaction/5 opacity-40'
                      : enemyPetrified
                        ? 'border-sky-400 bg-sky-500/15'
                        : enemyAttacking
                          ? 'border-coral-reaction bg-coral-reaction/20 ring-2 ring-coral-reaction/60'
                          : 'border-coral-reaction/50 bg-navy/90'
                  }`}
                >
                  <div className="flex items-center justify-between text-[9px] font-mono">
                    <span className="text-coral-reaction font-bold">Cl₂</span>
                    <span className="text-amber-300">★4</span>
                  </div>
                  <div className="my-1 font-mono font-black text-base sm:text-lg text-ivory">Cl₂</div>
                  <div className="text-[10px] font-semibold text-ivory truncate">Clo Sát Thủ</div>
                  <div className="mt-1 text-[10px] font-mono font-bold text-coral-reaction tabular-nums">
                    ATK 1800
                  </div>
                  {enemyAttacking && (
                    <span className="mt-1 inline-block px-1.5 py-0.5 rounded bg-coral-reaction text-obsidian text-[9px] font-extrabold animate-pulse">
                      CL1 • TẤN CÔNG!
                    </span>
                  )}
                  {enemyPetrified && enemyLp > 0 && (
                    <span className="mt-1 inline-block px-1.5 py-0.5 rounded bg-sky-400 text-obsidian text-[9px] font-extrabold">
                      AgCl↓ HÓA ĐÁ
                    </span>
                  )}
                </div>
                {[2, 3, 4, 5].map((z) => (
                  <div
                    key={z}
                    className="rounded-lg border border-dashed border-navy-light/40 bg-navy-dark/40 min-h-[82px] flex items-center justify-center text-[10px] text-ivory-muted/40 font-mono"
                  >
                    M{z}
                  </div>
                ))}
              </div>

              {/* Center Clash / Chain Link Banner */}
              <div className="min-h-[44px] flex items-center justify-center">
                {trapChainBanner ? (
                  <div className="w-full rounded-lg border border-sky-400 bg-sky-500/20 px-3 py-2 flex flex-wrap items-center justify-center gap-2 animate-fadeIn">
                    <span className="px-2 py-0.5 rounded bg-sky-400 text-obsidian font-mono font-black text-xs">
                      CHAIN LINK 2 → 1
                    </span>
                    <span className="font-mono font-bold text-xs sm:text-sm text-ivory">
                      Ag⁺ + Cl⁻ → AgCl↓
                    </span>
                    <span className="text-xs font-semibold text-sky-300">Hóa đá đòn công Cl₂!</span>
                  </div>
                ) : clashBanner ? (
                  <div className="w-full rounded-lg border border-amber-400 bg-gradient-to-r from-coral-reaction/25 via-amber-500/20 to-cyan-ion/25 px-3 py-2 flex flex-wrap items-center justify-center gap-2 animate-fadeIn">
                    <Flame className="w-4 h-4 text-amber-300" />
                    <span className="font-mono font-black text-xs sm:text-sm text-amber-200">
                      2Na + 2H₂O → 2NaOH + H₂↑
                    </span>
                    <span className="px-2 py-0.5 rounded bg-coral-reaction text-obsidian font-mono font-black text-xs">
                      -2500 LP • KO!
                    </span>
                  </div>
                ) : stage === 'STEP3_CLASH_FINISH' && enemyLp > 0 ? (
                  <button
                    type="button"
                    onClick={handleTriggerClash}
                    className="min-h-[44px] px-4 py-2 rounded-xl bg-gradient-to-r from-coral-reaction to-amber-500 text-obsidian font-extrabold text-xs sm:text-sm shadow-lg shadow-coral-reaction/30 ring-2 ring-amber-300 animate-pulse flex items-center gap-2"
                  >
                    <Flame className="w-4 h-4" />
                    <span>Kích Hoạt Va Chạm: 2Na + 2H₂O → 2NaOH + H₂↑</span>
                  </button>
                ) : (
                  <div className="flex items-center gap-2 text-[11px] font-mono text-ivory-muted">
                    <Swords className="w-3.5 h-3.5 text-cyan-ion" />
                    <span>Sân Đấu 5+5+1 • Pha Chính & Chiến Đấu</span>
                  </div>
                )}
              </div>

              {/* Player Main Monster Zones (M1–M5) */}
              <div className="grid grid-cols-5 gap-1.5 sm:gap-2">
                {/* Zone M1 */}
                <button
                  type="button"
                  onClick={handlePlaceNa}
                  disabled={stage !== 'STEP1_PLACE_M1'}
                  className={`relative rounded-lg border p-1.5 sm:p-2 min-h-[92px] text-center transition-all ${
                    stage === 'STEP1_PLACE_M1'
                      ? 'border-cyan-ion bg-cyan-ion/20 ring-2 ring-cyan-ion animate-pulse cursor-pointer'
                      : naOnBoard
                        ? `border-amber-400/80 bg-gradient-to-b from-amber-500/20 to-navy ${summonFlash ? 'ring-4 ring-cyan-ion' : ''}`
                        : 'border-dashed border-navy-light/60 bg-navy/40'
                  }`}
                >
                  {naOnBoard ? (
                    <>
                      <div className="flex items-center justify-between text-[9px] font-mono">
                        <span className="text-amber-300 font-bold">Z=11</span>
                        <span className="text-amber-300">★4</span>
                      </div>
                      <div className="my-1 font-mono font-black text-base sm:text-lg text-amber-200">Na</div>
                      <div className="text-[10px] font-semibold text-ivory truncate">Natri (Thế Công)</div>
                      <div className="mt-1 text-[10px] font-mono font-bold text-lime-mineral tabular-nums">
                        ATK 1600
                      </div>
                    </>
                  ) : (
                    <div className="flex flex-col items-center justify-center h-full gap-1">
                      <span className="text-[10px] font-mono font-bold text-cyan-ion">
                        {stage === 'STEP1_PLACE_M1' ? 'ĐẶT Na' : 'Ô M1'}
                      </span>
                      {stage === 'STEP1_PLACE_M1' && (
                        <span className="text-[9px] text-ivory bg-cyan-ion/20 px-1.5 py-0.5 rounded">
                          Thế Công ↑
                        </span>
                      )}
                    </div>
                  )}
                </button>

                {/* Zone M2 (H2O Fusion Boss slot) */}
                <div
                  className={`relative rounded-lg border p-1.5 sm:p-2 min-h-[92px] text-center transition-all ${
                    h2oOnBoard
                      ? `border-purple-400 bg-gradient-to-b from-purple-500/25 to-navy ${fusionFlash ? 'ring-4 ring-purple-400' : ''}`
                      : 'border-dashed border-navy-light/50 bg-navy/40 flex items-center justify-center'
                  }`}
                >
                  {h2oOnBoard ? (
                    <>
                      <div className="flex items-center justify-between text-[9px] font-mono">
                        <span className="text-purple-300 font-bold">FUSION</span>
                        <span className="text-amber-300">★6</span>
                      </div>
                      <div className="my-1 font-mono font-black text-base sm:text-lg text-sky-300">H₂O</div>
                      <div className="text-[10px] font-semibold text-ivory truncate">H₂O Tinh Linh</div>
                      <div className="mt-1 text-[10px] font-mono font-bold text-cyan-ion tabular-nums">
                        ATK 2200
                      </div>
                    </>
                  ) : (
                    <span className="text-[10px] font-mono text-ivory-muted/40">M2</span>
                  )}
                </div>

                {[3, 4, 5].map((z) => (
                  <div
                    key={z}
                    className="rounded-lg border border-dashed border-navy-light/40 bg-navy-dark/40 min-h-[92px] flex items-center justify-center text-[10px] text-ivory-muted/40 font-mono"
                  >
                    M{z}
                  </div>
                ))}
              </div>

              {/* Player Spell/Trap Zones (S1–S5) + Extra Deck */}
              <div className="grid grid-cols-6 gap-1 sm:gap-2">
                {/* Extra Deck Fusion Trigger */}
                <button
                  type="button"
                  onClick={handleSummonFusion}
                  disabled={stage !== 'STEP3_FUSION_H2O'}
                  className={`rounded-lg border p-1 sm:p-1.5 min-h-[72px] flex flex-col items-center justify-center text-center transition-all min-w-0 ${
                    stage === 'STEP3_FUSION_H2O'
                      ? 'border-purple-400 bg-purple-500/25 ring-2 ring-purple-400 animate-pulse cursor-pointer'
                      : 'border-purple-500/40 bg-purple-950/30 opacity-75'
                  }`}
                >
                  <Layers className="w-4 h-4 text-purple-300 mb-0.5 shrink-0" />
                  <span className="text-[8px] sm:text-[10px] font-bold text-purple-200 leading-tight">
                    {stage === 'STEP3_FUSION_H2O' ? 'Dung Hợp H₂O!' : 'Extra'}
                  </span>
                  <span className="text-[8px] font-mono text-purple-300/80">2H + O</span>
                </button>

                {/* S1 Trap Zone */}
                <button
                  type="button"
                  onClick={stage === 'STEP2_SET_S1' ? handleSetTrap : handleFlipTrap}
                  disabled={stage !== 'STEP2_SET_S1' && stage !== 'STEP3_FLIP_TRAP'}
                  className={`rounded-lg border p-1 sm:p-1.5 min-h-[72px] flex flex-col items-center justify-center text-center transition-all min-w-0 ${
                    stage === 'STEP2_SET_S1'
                      ? 'border-fuchsia-400 bg-fuchsia-500/20 ring-2 ring-fuchsia-400 animate-pulse cursor-pointer'
                      : stage === 'STEP3_FLIP_TRAP'
                        ? 'border-amber-400 bg-fuchsia-950/60 ring-2 ring-amber-400 animate-pulse cursor-pointer'
                        : trapFlippedFaceUp
                          ? 'border-sky-400 bg-sky-500/15'
                          : 'border-dashed border-navy-light/50 bg-navy/40'
                  }`}
                >
                  {trapSetFaceDown ? (
                    <>
                      <Shield className="w-4 h-4 text-amber-300 mb-0.5" />
                      <span className="text-[9px] sm:text-[10px] font-extrabold text-amber-200 leading-tight">
                        Lật Bẫy CL2!
                      </span>
                      <span className="text-[8px] font-mono text-fuchsia-300">ĐANG ÚP</span>
                    </>
                  ) : trapFlippedFaceUp ? (
                    <>
                      <span className="text-[10px] font-mono font-black text-sky-300">AgCl↓</span>
                      <span className="text-[9px] text-ivory leading-tight">Đã kích hoạt</span>
                    </>
                  ) : (
                    <span className="text-[9px] sm:text-[10px] font-mono font-bold text-fuchsia-300">
                      {stage === 'STEP2_SET_S1' ? 'ÚP BẪY S1' : 'S1'}
                    </span>
                  )}
                </button>

                {[2, 3, 4, 5].map((z) => (
                  <div
                    key={z}
                    className="rounded-lg border border-dashed border-navy-light/40 bg-navy-dark/40 min-h-[72px] flex items-center justify-center text-[10px] text-ivory-muted/40 font-mono"
                  >
                    S{z}
                  </div>
                ))}
              </div>

              {/* Player LP + Hand */}
              <div className="pt-2 border-t border-navy-light/50 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-cyan-ion">BÀI TRÊN TAY CỦA BẠN</span>
                  <span className="font-mono font-bold text-lime-mineral tabular-nums">
                    BẠN: {playerLp} LP
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {/* Hand Card 1: Na */}
                  <button
                    type="button"
                    onClick={handlePickNa}
                    disabled={stage !== 'STEP1_PICK_NA'}
                    className={`rounded-xl border p-2.5 text-left transition-all flex items-center justify-between gap-2 ${
                      stage === 'STEP1_PICK_NA'
                        ? 'border-cyan-ion bg-cyan-ion/15 ring-2 ring-cyan-ion animate-pulse cursor-pointer'
                        : stage === 'STEP1_PLACE_M1'
                          ? 'border-amber-400 bg-amber-500/20'
                          : 'border-navy-light/40 bg-navy/30 opacity-40'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono font-black text-amber-300">Na</span>
                        <span className="text-xs font-bold text-ivory truncate">Natri (Kim Loại Kiềm)</span>
                      </div>
                      <div className="text-[11px] font-mono text-ivory-muted">★4 • ATK 1600 • Miễn Hiến Tế</div>
                    </div>
                    {stage === 'STEP1_PICK_NA' && (
                      <span className="px-2 py-0.5 rounded bg-cyan-ion text-obsidian text-[10px] font-extrabold shrink-0">
                        Chọn
                      </span>
                    )}
                  </button>

                  {/* Hand Card 2: AgCl Trap */}
                  <button
                    type="button"
                    onClick={handlePickTrap}
                    disabled={stage !== 'STEP2_PICK_TRAP'}
                    className={`rounded-xl border p-2.5 text-left transition-all flex items-center justify-between gap-2 ${
                      stage === 'STEP2_PICK_TRAP'
                        ? 'border-fuchsia-400 bg-fuchsia-500/15 ring-2 ring-fuchsia-400 animate-pulse cursor-pointer'
                        : stage === 'STEP2_SET_S1'
                          ? 'border-fuchsia-400 bg-fuchsia-500/25'
                          : naOnBoard && !trapSetFaceDown && !trapFlippedFaceUp
                            ? 'border-navy-light bg-navy/60'
                            : 'border-navy-light/40 bg-navy/30 opacity-40'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono font-black text-fuchsia-300">BẪY</span>
                        <span className="text-xs font-bold text-ivory truncate">Bẫy Kết Tủa AgCl</span>
                      </div>
                      <div className="text-[11px] font-mono text-ivory-muted">SS2 • Khóa đòn công Cl⁻</div>
                    </div>
                    {stage === 'STEP2_PICK_TRAP' && (
                      <span className="px-2 py-0.5 rounded bg-fuchsia-400 text-obsidian text-[10px] font-extrabold shrink-0">
                        Chọn
                      </span>
                    )}
                  </button>

                  {/* Hand Card 3: Fusion Spell */}
                  <button
                    type="button"
                    onClick={handleSummonFusion}
                    disabled={stage !== 'STEP3_FUSION_H2O'}
                    className={`rounded-xl border p-2.5 text-left transition-all flex items-center justify-between gap-2 ${
                      stage === 'STEP3_FUSION_H2O'
                        ? 'border-purple-400 bg-purple-500/20 ring-2 ring-purple-400 animate-pulse cursor-pointer'
                        : h2oOnBoard
                          ? 'border-navy-light/40 bg-navy/30 opacity-40'
                          : 'border-navy-light bg-navy/60'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono font-black text-purple-300">PHÉP</span>
                        <span className="text-xs font-bold text-ivory truncate">Phản Ứng Nhiệt Hợp</span>
                      </div>
                      <div className="text-[11px] font-mono text-ivory-muted">Dung Hợp 2H + O → H₂O</div>
                    </div>
                    {stage === 'STEP3_FUSION_H2O' && (
                      <span className="px-2 py-0.5 rounded bg-purple-400 text-obsidian text-[10px] font-extrabold shrink-0">
                        Kích hoạt
                      </span>
                    )}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* ==================== STEP 4A: SKILL FORGE PANEL ==================== */}
          {stage === 'STEP4_FORGE_SKILL' && (
            <div className="rounded-xl border border-cyan-ion/40 bg-obsidian/90 p-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-amber-400 to-copper-dark flex items-center justify-center font-mono font-black text-obsidian text-lg">
                    Na
                  </div>
                  <div>
                    <div className="text-sm font-bold text-ivory">Tướng Na — Chiến Binh Kiềm</div>
                    <div className="text-xs text-ivory-muted">
                      Xưởng Kỹ Năng: Lắp thẻ phản ứng thành chiêu MOBA
                    </div>
                  </div>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-cyan-ion/15 border border-cyan-ion/40 text-cyan-ion text-xs font-bold">
                  Liên Thông TCG → MOBA
                </span>
              </div>

              {/* 4 MOBA Skill Slots */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {/* Slot Q Drop Target */}
                <button
                  type="button"
                  onClick={handleEquipSkillQ}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDropHover(true);
                  }}
                  onDragLeave={() => setIsDropHover(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    handleEquipSkillQ();
                  }}
                  className={`rounded-xl border-2 border-dashed p-3 text-center transition-all min-h-[104px] flex flex-col items-center justify-center gap-1.5 cursor-pointer ${
                    isDropHover || isDraggingCard
                      ? 'border-amber-300 bg-amber-400/20 scale-[1.02]'
                      : 'border-cyan-ion bg-cyan-ion/15 ring-2 ring-cyan-ion/50 animate-pulse'
                  }`}
                >
                  <span className="w-7 h-7 rounded-lg bg-cyan-ion text-obsidian font-mono font-black text-sm flex items-center justify-center">
                    Q
                  </span>
                  <span className="text-xs font-bold text-ivory">Thả / Chạm Lắp Vào Ô Q</span>
                  <span className="text-[10px] text-cyan-ion font-mono">Đang trống</span>
                </button>

                {[
                  { key: 'W', name: 'Lướt Kiềm', tag: 'Cơ động' },
                  { key: 'E', name: 'Giáp Ion Na⁺', tag: 'Khiên' },
                  { key: 'R', name: 'Đại Nổ Nhóm IA', tag: 'Chiêu cuối' },
                ].map((slot) => (
                  <div
                    key={slot.key}
                    className="rounded-xl border border-navy-light bg-navy/60 p-3 flex flex-col items-center justify-center gap-1 min-h-[104px] opacity-75"
                  >
                    <span className="w-7 h-7 rounded-lg bg-navy-light text-ivory font-mono font-bold text-sm flex items-center justify-center">
                      {slot.key}
                    </span>
                    <span className="text-xs font-semibold text-ivory text-center">{slot.name}</span>
                    <span className="text-[10px] text-ivory-muted">{slot.tag}</span>
                  </div>
                ))}
              </div>

              {/* Draggable & Clickable Combo Card */}
              <div className="pt-2 border-t border-navy-light/60 flex flex-col sm:flex-row items-center justify-between gap-3">
                <div
                  draggable
                  onDragStart={() => {
                    sound.playCardSelect();
                    setIsDraggingCard(true);
                  }}
                  onDragEnd={() => setIsDraggingCard(false)}
                  onClick={handleEquipSkillQ}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      handleEquipSkillQ();
                    }
                  }}
                  className="w-full sm:w-auto flex-1 rounded-xl border-2 border-amber-400/80 bg-gradient-to-r from-amber-500/20 via-navy to-cyan-ion/20 p-3 flex items-center justify-between gap-3 cursor-grab active:cursor-grabbing hover:border-cyan-ion transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <GripHorizontal className="w-4 h-4 text-amber-300 shrink-0" />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="px-1.5 py-0.5 rounded bg-amber-400 text-obsidian font-mono font-black text-[10px]">
                          Na + H₂O
                        </span>
                        <span className="text-sm font-bold text-ivory">Thủy Phân Bùng Nổ</span>
                      </div>
                      <div className="text-xs font-mono text-cyan-ion mt-0.5">
                        2Na + 2H₂O → 2NaOH + H₂↑ • Nổ lan + Đẩy lùi
                      </div>
                    </div>
                  </div>
                  <span className="shrink-0 px-3 py-1.5 rounded-lg bg-cyan-ion text-obsidian font-extrabold text-xs">
                    Lắp Chiêu Q
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* ==================== STEP 4B: LIVE CANVAS2D MOBA SANDBOX ==================== */}
          {stage === 'STEP4_CAST_SANDBOX' && (
            <div className="rounded-xl border border-cyan-ion/40 bg-obsidian/95 p-3 sm:p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded bg-lime-mineral/20 border border-lime-mineral/50 text-lime-mineral text-[11px] font-bold">
                    SÂN TẬP MOBA 2.5D
                  </span>
                  <span className="text-xs text-ivory font-semibold">
                    Ô Q: Thủy Phân Bùng Nổ
                  </span>
                </div>
                <span className="font-mono text-xs text-ivory-muted tabular-nums">
                  HP Bù Nhìn: <strong className={dummyHp > 0 ? 'text-cyan-ion' : 'text-coral-reaction'}>{dummyHp}/1000</strong>
                </span>
              </div>

              {/* Live 60FPS Canvas */}
              <div className="relative rounded-xl border border-navy-light overflow-hidden bg-navy-dark">
                <canvas
                  ref={canvasRef}
                  className="block w-full h-[210px] sm:h-[240px]"
                  aria-label="Sân tập kỹ năng MOBA Thủy Phân Bùng Nổ"
                />
                {sandboxEquationFlash && (
                  <div className="absolute top-2.5 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full bg-obsidian/90 border border-amber-400/70 font-mono font-bold text-[11px] sm:text-xs text-amber-200 whitespace-nowrap shadow-lg">
                    2Na + 2H₂O → 2NaOH + H₂↑
                  </div>
                )}
              </div>

              {/* Skill Bar & Finish Controls */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <button
                  type="button"
                  onClick={triggerSandboxCastQ}
                  className={`min-h-[48px] px-5 py-2.5 rounded-xl font-extrabold text-sm flex items-center gap-2.5 transition-all ${
                    castCount === 0
                      ? 'bg-gradient-to-r from-cyan-ion to-amber-300 text-obsidian ring-2 ring-cyan-ion animate-pulse shadow-lg shadow-cyan-ion/30'
                      : 'bg-navy border border-cyan-ion/60 text-cyan-ion hover:bg-cyan-ion/15'
                  }`}
                >
                  <span className="w-7 h-7 rounded-lg bg-obsidian text-cyan-ion font-mono font-black text-sm flex items-center justify-center">
                    Q
                  </span>
                  <span>Tung Thủy Phân Bùng Nổ</span>
                  <Zap className="w-4 h-4" />
                </button>

                {castCount > 0 && (
                  <button
                    type="button"
                    onClick={finishTutorial}
                    className="min-h-[48px] px-5 py-2.5 rounded-xl bg-gradient-to-r from-lime-mineral to-cyan-ion text-obsidian font-black text-sm flex items-center gap-2 shadow-lg shadow-lime-mineral/25 hover:brightness-110"
                  >
                    <Gift className="w-4 h-4" />
                    <span>
                      {wasAlreadyClaimed ? 'Hoàn Thành Luyện Tập' : 'Nhận +500 ELC & 1 Gói Thẻ!'}
                    </span>
                  </button>
                )}
              </div>
            </div>
          )}

          {/* ==================== COMPLETED SCREEN ==================== */}
          {stage === 'COMPLETED' && (
            <div className="rounded-xl border border-lime-mineral/50 bg-gradient-to-b from-navy to-obsidian p-5 sm:p-7 text-center space-y-5">
              <div className="w-16 h-16 mx-auto rounded-2xl bg-lime-mineral/15 border border-lime-mineral/60 flex items-center justify-center">
                <Award className="w-9 h-9 text-lime-mineral" />
              </div>

              <div className="space-y-1.5">
                <h3 className="text-xl sm:text-2xl font-black text-ivory">
                  Sẵn Sàng Chiến Đấu!
                </h3>
                <p className="text-xs sm:text-sm text-ivory-muted max-w-md mx-auto leading-relaxed">
                  Bạn đã nắm trọn Triệu Hồi, Úp Bẫy CL2, Dung Hợp Extra Deck, Va Chạm Hóa Học và Ghép Chiêu MOBA.
                </p>
              </div>

              {/* Reward Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-md mx-auto">
                <div className="rounded-xl border border-lime-mineral/40 bg-lime-mineral/10 p-3 flex items-center gap-3 text-left">
                  <div className="w-10 h-10 rounded-lg bg-lime-mineral/20 flex items-center justify-center shrink-0">
                    <Sparkles className="w-5 h-5 text-lime-mineral" />
                  </div>
                  <div>
                    <div className="font-mono font-black text-base text-lime-mineral">+500 ELC</div>
                    <div className="text-[11px] text-ivory-muted">Electron Coin Tân Thủ</div>
                  </div>
                </div>
                <div className="rounded-xl border border-copper-light/40 bg-copper/10 p-3 flex items-center gap-3 text-left">
                  <div className="w-10 h-10 rounded-lg bg-copper/20 flex items-center justify-center shrink-0">
                    <Package className="w-5 h-5 text-copper-light" />
                  </div>
                  <div>
                    <div className="font-mono font-black text-base text-copper-light">1 Gói Thẻ</div>
                    <div className="text-[11px] text-ivory-muted">Gói Thẻ Nguyên Tố Cơ Bản</div>
                  </div>
                </div>
              </div>

              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-xs font-semibold bg-navy border-navy-light text-ivory">
                <CheckCircle2 className="w-3.5 h-3.5 text-lime-mineral" />
                <span>
                  {justGrantedReward
                    ? 'Quà đã cộng vào tài khoản!'
                    : 'Đã nhận thưởng lần đầu • Có thể chơi lại không giới hạn'}
                </span>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    sound.playUiClick();
                    resetTutorial();
                  }}
                  className="min-h-[44px] px-4 py-2 rounded-xl border border-navy-light bg-navy hover:border-cyan-ion/60 text-ivory font-bold text-sm flex items-center gap-2"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Chơi Lại</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    sound.playUiClick();
                    onClose();
                  }}
                  className="min-h-[44px] px-6 py-2 rounded-xl bg-cyan-ion text-obsidian font-black text-sm hover:bg-cyan-ion/90"
                >
                  Đóng & Vào Game
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default PlayableTutorialModal;
