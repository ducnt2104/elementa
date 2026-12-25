// src/components/moba/MobaArenaTab.tsx
// Streamlined, 60FPS Fixed-Delta-Time MOBA Arena (P4)
// Clean HUD: Top Bar (Score + 03:00 Countdown / Clock + Big HP Bar + Exit Confirm)
// Bottom Bar: 3 Core Skills (Q/W/E) + Basic Attack (Space) + Special Reaction (R) + Mobile Joystick.

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { MobaEngine } from '../../game/engine/mobaEngine';
import { MobaRenderer } from '../../game/rendering/mobaRenderer';
import { MobaMatchDebrief } from '../../game/types';
import { BotDifficulty } from '../../game/ai/mobaBotAi';
import { UserSettings } from '../../storage/localStore';
import { computeJoystickInput } from '../../game/controls/virtualJoystick';
import { ModalPortal } from '../ui/ModalPortal';
import { sound } from '../../audio/soundEngine';
import {
  Flame,
  Flag,
  Heart,
  LogOut,
  Pause,
  Play,
  Shield,
  Sparkles,
  Sword,
  Zap,
} from 'lucide-react';

export type MobaArenaSubMode = 'QUICK_3MIN' | 'TACTICAL';

export interface MobaArenaTabProps {
  onMatchFinished: (debrief: MobaMatchDebrief) => void;
  onExitToLobby?: () => void;
  settings?: UserSettings;
  mobaSubMode?: MobaArenaSubMode;
  initialHeroId?: string;
  initialDifficulty?: BotDifficulty;
  onMatchStateChange?: (active: boolean) => void;
  isActiveView?: boolean;
}

const FIXED_DT = 1 / 60;
const QUICK_MATCH_DURATION_SECS = 180; // 03:00 countdown

function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const m = Math.floor(safe / 60)
    .toString()
    .padStart(2, '0');
  const s = (safe % 60).toString().padStart(2, '0');
  return `${m}:${s}`;
}

export const MobaArenaTab: React.FC<MobaArenaTabProps> = ({
  onMatchFinished,
  onExitToLobby,
  settings,
  mobaSubMode = 'QUICK_3MIN',
  initialHeroId = 'hero_na_brawler',
  initialDifficulty = 'STANDARD',
  onMatchStateChange,
  isActiveView = true,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const minimapCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<MobaEngine | null>(null);
  const rendererRef = useRef<MobaRenderer | null>(null);
  const rafIdRef = useRef<number | null>(null);
  const reactionTimerRef = useRef<number | null>(null);
  const heldKeysRef = useRef<Set<string>>(new Set());
  const finishedRef = useRef<boolean>(false);
  const lastReactionTsRef = useRef<number>(-1);

  const joystickBaseRef = useRef<HTMLDivElement | null>(null);
  const joystickTouchIdRef = useRef<number | null>(null);
  const [joystickOffset, setJoystickOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [joystickActive, setJoystickActive] = useState<boolean>(false);

  const [isPaused, setIsPaused] = useState<boolean>(false);
  const [showExitConfirm, setShowExitConfirm] = useState<boolean>(false);
  const [reactionBanner, setReactionBanner] = useState<{
    name: string;
    equation: string;
  } | null>(null);

  const isQuickMode = mobaSubMode === 'QUICK_3MIN';
  const engineMode = isQuickMode ? 'SOLO_AI_3V3' : 'SOLO_AI_5V5';

  const [hud, setHud] = useState({
    clockText: isQuickMode ? '03:00' : '00:00',
    blueKills: 0,
    redKills: 0,
    heroName: 'Natri',
    heroSymbol: 'Na',
    hp: 850,
    maxHp: 850,
    mana: 320,
    maxMana: 320,
    level: 1,
    reactionsCount: 0,
    isDead: false,
    respawnTimer: 0,
    skills: {
      q: { cd: 0, maxCd: 7, name: 'Kỹ Năng 1' },
      w: { cd: 0, maxCd: 10, name: 'Kỹ Năng 2' },
      e: { cd: 0, maxCd: 11, name: 'Kỹ Năng 3' },
      r: { cd: 0, maxCd: 65, name: 'Phản Ứng Đặc Biệt' },
    },
  });

  // Notify parent that match is active (hides global Navbars)
  useEffect(() => {
    onMatchStateChange?.(true);
    return () => {
      onMatchStateChange?.(false);
    };
  }, [onMatchStateChange]);

  // Initialize Engine & Renderer cleanly
  useEffect(() => {
    finishedRef.current = false;
    lastReactionTsRef.current = -1;
    const engine = new MobaEngine(initialHeroId, engineMode, initialDifficulty);
    engineRef.current = engine;

    if (canvasRef.current && minimapCanvasRef.current) {
      const renderer = new MobaRenderer(canvasRef.current, minimapCanvasRef.current);
      renderer.setQuality(
        settings?.graphicsQuality || 'BALANCED',
        settings?.reducedMotion || false,
      );
      renderer.resize();
      rendererRef.current = renderer;
    }

    const onResize = () => rendererRef.current?.resize();
    window.addEventListener('resize', onResize);

    return () => {
      window.removeEventListener('resize', onResize);
      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
      if (reactionTimerRef.current !== null) {
        window.clearTimeout(reactionTimerRef.current);
        reactionTimerRef.current = null;
      }
      engineRef.current = null;
      rendererRef.current = null;
    };
  }, [initialHeroId, engineMode, initialDifficulty, settings?.graphicsQuality, settings?.reducedMotion]);

  // Helper: Find target world point for instant responsive skill cast
  const resolveSkillTargetWorld = useCallback((): { x: number; y: number } => {
    const engine = engineRef.current;
    const renderer = rendererRef.current;
    if (!engine || !engine.playerHero) return { x: 1200, y: 1200 };
    const pHero = engine.playerHero;

    // Prefer nearest enemy hero/minion within 700px so mobile taps & keyboard casts always hit intuitively
    let nearestPos: { x: number; y: number } | null = null;
    let bestDist = 720;
    for (const h of engine.heroes) {
      if (h.team !== pHero.team && !h.isDead) {
        const d = Math.hypot(h.pos.x - pHero.pos.x, h.pos.y - pHero.pos.y);
        if (d < bestDist) {
          bestDist = d;
          nearestPos = { ...h.pos };
        }
      }
    }
    if (nearestPos) return nearestPos;

    for (const m of engine.minions) {
      if (m.team !== pHero.team && m.hp > 0) {
        const d = Math.hypot(m.pos.x - pHero.pos.x, m.pos.y - pHero.pos.y);
        if (d < bestDist) {
          bestDist = d;
          nearestPos = { ...m.pos };
        }
      }
    }
    if (nearestPos) return nearestPos;

    if (renderer?.mouseWorldPos) {
      return { ...renderer.mouseWorldPos };
    }
    return { x: pHero.pos.x + 240, y: pHero.pos.y - 240 };
  }, []);

  const handleCastSkill = useCallback(
    (slot: 'Q' | 'W' | 'E' | 'R') => {
      const engine = engineRef.current;
      if (!engine || !engine.playerHero || engine.playerHero.isDead || isPaused) return;
      const target = resolveSkillTargetWorld();
      engine.castSkill(engine.playerHero, slot, target);
    },
    [isPaused, resolveSkillTargetWorld],
  );

  const handleBasicAttack = useCallback(() => {
    const engine = engineRef.current;
    const renderer = rendererRef.current;
    if (!engine || !engine.playerHero || engine.playerHero.isDead || isPaused) return;
    const hit = engine.triggerPlayerAttackNearest();
    if (hit && engine.playerHero.targetEntityId && renderer) {
      const target = engine.findEntityById(engine.playerHero.targetEntityId);
      if (target) {
        renderer.triggerMovePing(target.pos.x, target.pos.y, 'ATTACK');
      }
    } else if (engine.playerHero) {
      // Auto-advance slightly toward nearest enemy lane target for effortless feel
      const target = resolveSkillTargetWorld();
      engine.playerHero.targetMovePos = target;
    }
    sound.playUiClick();
  }, [isPaused, resolveSkillTargetWorld]);

  // Finish helper (for victory, defeat, 03:00 timer end, or confirmed exit)
  const finalizeMatch = useCallback(
    (forcedOutcome?: 'VICTORY' | 'DEFEAT') => {
      const engine = engineRef.current;
      if (!engine || finishedRef.current) return;
      finishedRef.current = true;
      if (forcedOutcome) {
        engine.status = forcedOutcome;
      } else if (engine.status === 'IN_PROGRESS') {
        const blueKills = engine.heroes
          .filter((h) => h.team === 'BLUE')
          .reduce((a, h) => a + h.kda.kills, 0);
        const redKills = engine.heroes
          .filter((h) => h.team === 'RED')
          .reduce((a, h) => a + h.kda.kills, 0);
        const blueDmg = engine.playerHero?.kda.damageDealt ?? 0;
        engine.status =
          blueKills > redKills || (blueKills === redKills && blueDmg >= 0 && engine.cores.RED.hp <= engine.cores.BLUE.hp)
            ? 'VICTORY'
            : 'DEFEAT';
      }
      onMatchStateChange?.(false);
      onMatchFinished(engine.generateMatchDebrief());
    },
    [onMatchFinished, onMatchStateChange],
  );

  // 60FPS Fixed Delta-Time rAF Loop (decoupled from React renders)
  useEffect(() => {
    if (!isActiveView) return;
    let lastTimestamp = performance.now();
    let accumulator = 0;
    let lastHudSync = 0;

    const frame = (now: number) => {
      const frameDelta = Math.min(0.05, Math.max(0, (now - lastTimestamp) / 1000));
      lastTimestamp = now;

      const engine = engineRef.current;
      const renderer = rendererRef.current;

      if (engine && renderer && !isPaused && !showExitConfirm && !finishedRef.current) {
        // Keyboard directional movement (WASD / Arrows)
        if (engine.playerHero && !engine.playerHero.isDead && heldKeysRef.current.size > 0) {
          let vx = 0;
          let vy = 0;
          if (heldKeysRef.current.has('UP')) vy -= 1;
          if (heldKeysRef.current.has('DOWN')) vy += 1;
          if (heldKeysRef.current.has('LEFT')) vx -= 1;
          if (heldKeysRef.current.has('RIGHT')) vx += 1;
          if (vx !== 0 || vy !== 0) {
            const len = Math.hypot(vx, vy) || 1;
            engine.playerHero.targetMovePos = {
              x: Math.max(40, Math.min(2360, engine.playerHero.pos.x + (vx / len) * 150)),
              y: Math.max(40, Math.min(2360, engine.playerHero.pos.y + (vy / len) * 150)),
            };
            engine.playerHero.targetEntityId = null;
          }
        }

        // Fixed timestep physics & AI updates (capped at 3 steps/frame to avoid spiral of death)
        accumulator += frameDelta;
        let subSteps = 0;
        while (accumulator >= FIXED_DT && subSteps < 3) {
          engine.update(FIXED_DT);
          accumulator -= FIXED_DT;
          subSteps += 1;
        }

        renderer.render(engine, frameDelta);

        // Quick 3-minute countdown end check
        if (isQuickMode && engine.matchTimeSeconds >= QUICK_MATCH_DURATION_SECS) {
          finalizeMatch();
          return;
        }

        // Natural Nexus victory/defeat check
        if (engine.status === 'VICTORY' || engine.status === 'DEFEAT') {
          finalizeMatch();
          return;
        }

        // Reaction popup banner
        if (
          engine.latestReactionAlert &&
          engine.latestReactionAlert.timestamp !== lastReactionTsRef.current
        ) {
          lastReactionTsRef.current = engine.latestReactionAlert.timestamp;
          setReactionBanner({
            name: engine.latestReactionAlert.rule.name_vi,
            equation: engine.latestReactionAlert.equation,
          });
          if (reactionTimerRef.current !== null) {
            window.clearTimeout(reactionTimerRef.current);
          }
          reactionTimerRef.current = window.setTimeout(() => {
            setReactionBanner(null);
          }, 3500);
        }

        // Throttled 10Hz HUD state sync (never blocks 60FPS render loop)
        if (now - lastHudSync >= 100) {
          lastHudSync = now;
          const p = engine.playerHero;
          if (p) {
            const blueKills = engine.heroes
              .filter((h) => h.team === 'BLUE')
              .reduce((a, h) => a + h.kda.kills, 0);
            const redKills = engine.heroes
              .filter((h) => h.team === 'RED')
              .reduce((a, h) => a + h.kda.kills, 0);
            const clockVal = isQuickMode
              ? Math.max(0, QUICK_MATCH_DURATION_SECS - engine.matchTimeSeconds)
              : engine.matchTimeSeconds;

            setHud({
              clockText: formatClock(clockVal),
              blueKills,
              redKills,
              heroName: p.definition.name_vi.split('—')[0].trim(),
              heroSymbol: p.definition.symbol,
              hp: Math.max(0, Math.round(p.hp)),
              maxHp: Math.max(1, Math.round(p.maxHp)),
              mana: Math.max(0, Math.round(p.mana)),
              maxMana: Math.max(1, Math.round(p.maxMana)),
              level: p.level,
              reactionsCount: engine.reactionsTriggered.length,
              isDead: p.isDead,
              respawnTimer: Math.ceil(p.respawnTimer),
              skills: {
                q: {
                  cd: Math.ceil(p.skills.q.currentCooldown),
                  maxCd: p.skills.q.cooldownSeconds,
                  name: p.skills.q.name_vi,
                },
                w: {
                  cd: Math.ceil(p.skills.w.currentCooldown),
                  maxCd: p.skills.w.cooldownSeconds,
                  name: p.skills.w.name_vi,
                },
                e: {
                  cd: Math.ceil(p.skills.e.currentCooldown),
                  maxCd: p.skills.e.cooldownSeconds,
                  name: p.skills.e.name_vi,
                },
                r: {
                  cd: Math.ceil(p.skills.r.currentCooldown),
                  maxCd: p.skills.r.cooldownSeconds,
                  name: p.skills.r.name_vi,
                },
              },
            });
          }
        }
      }

      rafIdRef.current = requestAnimationFrame(frame);
    };

    rafIdRef.current = requestAnimationFrame(frame);
    return () => {
      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
    };
  }, [isActiveView, isPaused, showExitConfirm, isQuickMode, finalizeMatch]);

  // Clean Keyboard Bindings: Q, W, E, R, Space + Arrows / WASD + Escape
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const key = e.key.toLowerCase();

      if (key === 'escape') {
        e.preventDefault();
        setShowExitConfirm((v) => !v);
        return;
      }
      if (key === 'arrowup') {
        e.preventDefault();
        heldKeysRef.current.add('UP');
        return;
      }
      if (key === 'arrowdown') {
        e.preventDefault();
        heldKeysRef.current.add('DOWN');
        return;
      }
      if (key === 'arrowleft') {
        e.preventDefault();
        heldKeysRef.current.add('LEFT');
        return;
      }
      if (key === 'arrowright') {
        e.preventDefault();
        heldKeysRef.current.add('RIGHT');
        return;
      }

      if (key === 'q') {
        e.preventDefault();
        handleCastSkill('Q');
      } else if (key === 'w') {
        e.preventDefault();
        handleCastSkill('W');
      } else if (key === 'e') {
        e.preventDefault();
        handleCastSkill('E');
      } else if (key === 'r') {
        e.preventDefault();
        handleCastSkill('R');
      } else if (e.code === 'Space' || key === ' ') {
        e.preventDefault();
        handleBasicAttack();
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      if (key === 'arrowup') heldKeysRef.current.delete('UP');
      if (key === 'arrowdown') heldKeysRef.current.delete('DOWN');
      if (key === 'arrowleft') heldKeysRef.current.delete('LEFT');
      if (key === 'arrowright') heldKeysRef.current.delete('RIGHT');
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      heldKeysRef.current.clear();
    };
  }, [handleCastSkill, handleBasicAttack]);

  // Canvas Click / Move / Attack
  const handleCanvasPointer = (clientX: number, clientY: number) => {
    const engine = engineRef.current;
    const renderer = rendererRef.current;
    const canvas = canvasRef.current;
    if (!engine || !renderer || !canvas || !engine.playerHero || engine.playerHero.isDead) return;

    const rect = canvas.getBoundingClientRect();
    const world = renderer.screenToWorld(clientX - rect.left, clientY - rect.top);
    renderer.mouseWorldPos = world;

    const pHero = engine.playerHero;
    const enemyTarget =
      engine.heroes.find(
        (h) => h.team !== pHero.team && !h.isDead && Math.hypot(h.pos.x - world.x, h.pos.y - world.y) < 55,
      ) ||
      engine.minions.find(
        (m) => m.team !== pHero.team && Math.hypot(m.pos.x - world.x, m.pos.y - world.y) < 35,
      ) ||
      engine.turrets.find(
        (t) => t.team !== pHero.team && !t.destroyed && Math.hypot(t.pos.x - world.x, t.pos.y - world.y) < 60,
      );

    if (enemyTarget) {
      pHero.targetEntityId = enemyTarget.id;
      pHero.targetMovePos = null;
      renderer.triggerMovePing(enemyTarget.pos.x, enemyTarget.pos.y, 'ATTACK');
    } else {
      pHero.targetMovePos = { ...world };
      pHero.targetEntityId = null;
      renderer.triggerMovePing(world.x, world.y, 'MOVE');
    }
  };

  // Virtual Joystick (Mobile / Touch)
  const updateJoystick = (clientX: number, clientY: number) => {
    if (!joystickBaseRef.current) return;
    const rect = joystickBaseRef.current.getBoundingClientRect();
    const joy = computeJoystickInput(
      clientX,
      clientY,
      rect.left + rect.width / 2,
      rect.top + rect.height / 2,
      10,
      50,
    );
    if (joy.isActive) {
      setJoystickOffset({ x: joy.x * 36, y: joy.y * 36 });
      const engine = engineRef.current;
      if (engine?.playerHero && !engine.playerHero.isDead) {
        engine.playerHero.targetMovePos = {
          x: Math.max(40, Math.min(2360, engine.playerHero.pos.x + joy.x * 190)),
          y: Math.max(40, Math.min(2360, engine.playerHero.pos.y + joy.y * 190)),
        };
        engine.playerHero.targetEntityId = null;
      }
    } else {
      setJoystickOffset({ x: 0, y: 0 });
    }
  };

  const hpPct = Math.max(0, Math.min(100, (hud.hp / hud.maxHp) * 100));

  return (
    <div
      data-testid="moba-arena"
      className="relative w-full h-[100dvh] bg-slate-950 text-slate-100 overflow-hidden select-none flex flex-col"
    >
      {/* =====================================================================
          1. CLEAN TOP GAME HUD (Score | 03:00 Timer | Large Hero HP | Pause/Exit)
          ===================================================================== */}
      <header className="absolute top-0 inset-x-0 z-30 bg-slate-950/90 backdrop-blur-md border-b border-slate-800 px-3 sm:px-5 py-2.5">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
          {/* Left: Hero Badge + Exit */}
          <div className="flex items-center gap-2.5">
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-700">
              <span className="w-8 h-8 rounded-lg bg-cyan-400 text-slate-950 font-mono font-black text-base flex items-center justify-center">
                {hud.heroSymbol}
              </span>
              <span className="hidden sm:inline text-base font-bold text-white">
                {hud.heroName} · Lv.{hud.level}
              </span>
            </div>

            <button
              type="button"
              onClick={() => {
                sound.playUiClick();
                setIsPaused((v) => !v);
              }}
              aria-label={isPaused ? 'Tiếp tục' : 'Tạm dừng'}
              className="min-h-[44px] min-w-[44px] px-3 rounded-xl border border-slate-700 bg-slate-900 hover:bg-slate-800 text-slate-100 flex items-center justify-center transition"
            >
              {isPaused ? <Play className="w-5 h-5 text-emerald-400" /> : <Pause className="w-5 h-5" />}
            </button>

            <button
              type="button"
              onClick={() => {
                sound.playUiClick();
                setShowExitConfirm(true);
              }}
              className="min-h-[44px] px-3.5 rounded-xl border border-rose-500/45 bg-rose-500/15 hover:bg-rose-500/25 text-rose-200 text-sm font-bold inline-flex items-center gap-1.5 transition"
            >
              <LogOut className="w-4 h-4" />
              <span className="hidden sm:inline">Thoát</span>
            </button>
          </div>

          {/* Center: Score + Match Clock (03:00 countdown in Quick Mode) */}
          <div className="flex items-center gap-4 px-5 py-2 rounded-xl bg-slate-900 border border-slate-700 shadow-lg">
            <span className="font-mono text-xl font-black text-cyan-300">{hud.blueKills}</span>
            <div className="text-center">
              <div className="font-mono text-xl font-black text-white leading-none">
                {hud.clockText}
              </div>
              <div className="text-[13px] font-semibold text-slate-400 leading-tight mt-0.5">
                {isQuickMode ? 'Thực Chiến 3p' : 'Chiến Thuật 5v5'}
              </div>
            </div>
            <span className="font-mono text-xl font-black text-rose-400">{hud.redKills}</span>
          </div>

          {/* Right: Big Hero HP Bar + Reactions Count */}
          <div className="flex items-center gap-3 min-w-[180px] sm:min-w-[260px]">
            <div className="flex-1 space-y-1">
              <div className="flex items-center justify-between text-sm font-mono font-bold">
                <span className="text-emerald-300 inline-flex items-center gap-1">
                  <Heart className="w-4 h-4" />
                  HP
                </span>
                <span className="text-white">
                  {hud.hp} / {hud.maxHp}
                </span>
              </div>
              <div className="h-3.5 w-full rounded-full bg-slate-900 border border-emerald-500/40 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-emerald-500 to-teal-400 transition-all duration-100"
                  style={{ width: `${hpPct}%` }}
                />
              </div>
            </div>

            <div className="hidden md:flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500/15 border border-amber-400/40 text-amber-200 font-mono text-sm font-bold shrink-0">
              <Sparkles className="w-4 h-4 text-amber-300" />
              <span>{hud.reactionsCount}</span>
            </div>
          </div>
        </div>
      </header>

      {/* REACTION NOTIFICATION TOAST */}
      {reactionBanner && (
        <div className="absolute top-20 left-1/2 -translate-x-1/2 z-40 px-5 py-3 rounded-2xl bg-slate-900/95 border-2 border-amber-400 shadow-2xl flex items-center gap-3 animate-slideDown">
          <Sparkles className="w-6 h-6 text-amber-300 shrink-0" />
          <div>
            <div className="text-base font-extrabold text-amber-200">{reactionBanner.name}</div>
            <div className="font-mono text-sm font-bold text-cyan-300">{reactionBanner.equation}</div>
          </div>
        </div>
      )}

      {/* =====================================================================
          2. 60FPS BATTLEFIELD CANVAS
          ===================================================================== */}
      <canvas
        ref={canvasRef}
        onMouseMove={(e) => {
          const renderer = rendererRef.current;
          if (!renderer) return;
          const rect = e.currentTarget.getBoundingClientRect();
          renderer.mouseWorldPos = renderer.screenToWorld(e.clientX - rect.left, e.clientY - rect.top);
        }}
        onMouseDown={(e) => {
          e.preventDefault();
          handleCanvasPointer(e.clientX, e.clientY);
        }}
        onTouchStart={(e) => {
          if (e.touches.length === 1) {
            handleCanvasPointer(e.touches[0].clientX, e.touches[0].clientY);
          }
        }}
        onContextMenu={(e) => e.preventDefault()}
        className="w-full h-full block cursor-crosshair touch-none"
      />

      {/* Hidden/Compact Minimap Canvas (bottom-right desktop only) */}
      <div className="hidden lg:block absolute bottom-4 right-4 z-30 rounded-2xl overflow-hidden border-2 border-slate-700 bg-slate-950 shadow-2xl">
        <canvas ref={minimapCanvasRef} className="w-36 h-36 block" />
      </div>
      {/* Offscreen minimap ref fallback on mobile so MobaRenderer always receives a canvas */}
      <canvas ref={minimapCanvasRef} className="lg:hidden hidden" width={144} height={144} />

      {/* VIRTUAL JOYSTICK (Bottom-Left Touch/Mobile) */}
      <div
        ref={joystickBaseRef}
        onTouchStart={(e) => {
          e.stopPropagation();
          if (e.touches.length === 0) return;
          joystickTouchIdRef.current = e.touches[0].identifier;
          setJoystickActive(true);
          updateJoystick(e.touches[0].clientX, e.touches[0].clientY);
        }}
        onTouchMove={(e) => {
          e.stopPropagation();
          if (!joystickActive) return;
          const t =
            Array.from(e.touches).find((x) => x.identifier === joystickTouchIdRef.current) ||
            e.touches[0];
          if (t) updateJoystick(t.clientX, t.clientY);
        }}
        onTouchEnd={(e) => {
          e.stopPropagation();
          setJoystickActive(false);
          joystickTouchIdRef.current = null;
          setJoystickOffset({ x: 0, y: 0 });
          if (engineRef.current?.playerHero) engineRef.current.playerHero.targetMovePos = null;
        }}
        className="lg:hidden absolute bottom-24 left-4 z-30 w-28 h-28 rounded-full border-2 border-cyan-400/50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center touch-none"
      >
        <div
          className="w-12 h-12 rounded-full bg-cyan-400/90 border-2 border-white shadow-lg pointer-events-none"
          style={{ transform: `translate(${joystickOffset.x}px, ${joystickOffset.y}px)` }}
        />
      </div>

      {/* =====================================================================
          3. CLEAN BOTTOM ACTION BAR (3 Skills Q/W/E + Basic Attack Space + Special Reaction R)
          ===================================================================== */}
      <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-30 w-[calc(100%-1.5rem)] max-w-2xl pb-safe">
        <div className="bg-slate-950/92 backdrop-blur-md border border-slate-700 rounded-2xl p-2.5 sm:p-3 shadow-2xl grid grid-cols-5 gap-2 sm:gap-3">
          {/* 3 Core Skills: Q, W, E */}
          {(
            [
              { key: 'q' as const, label: 'Q', icon: <Flame className="w-5 h-5" /> },
              { key: 'w' as const, label: 'W', icon: <Shield className="w-5 h-5" /> },
              { key: 'e' as const, label: 'E', icon: <Zap className="w-5 h-5" /> },
            ] as const
          ).map((slot) => {
            const sk = hud.skills[slot.key];
            const cooling = sk.cd > 0;
            return (
              <button
                key={slot.key}
                type="button"
                data-testid={`moba-skill-${slot.key}`}
                disabled={cooling || hud.isDead}
                onClick={() => handleCastSkill(slot.label as 'Q' | 'W' | 'E')}
                className={`relative min-h-[64px] px-2 py-2 rounded-xl border-2 flex flex-col items-center justify-center gap-1 transition ${
                  cooling
                    ? 'bg-slate-900 border-slate-800 text-slate-400 opacity-75'
                    : 'bg-slate-900 hover:bg-slate-800 border-cyan-400/60 text-cyan-200 shadow-md'
                }`}
              >
                <div className="flex items-center gap-1 font-mono text-sm font-black text-cyan-300">
                  {slot.icon}
                  <span>[{slot.label}]</span>
                </div>
                <span className="text-[13px] font-bold text-slate-100 truncate max-w-full">
                  {sk.name.split(' ').slice(0, 2).join(' ')}
                </span>
                {cooling && (
                  <div className="absolute inset-0 rounded-xl bg-slate-950/85 flex items-center justify-center font-mono text-lg font-black text-amber-300">
                    {sk.cd}s
                  </div>
                )}
              </button>
            );
          })}

          {/* 1 Basic Attack: Space */}
          <button
            type="button"
            data-testid="moba-attack-btn"
            disabled={hud.isDead}
            onClick={handleBasicAttack}
            className="min-h-[64px] px-2 py-2 rounded-xl border-2 border-amber-400 bg-gradient-to-br from-amber-500 to-orange-600 hover:brightness-110 text-slate-950 flex flex-col items-center justify-center gap-1 shadow-lg transition disabled:opacity-50"
          >
            <div className="flex items-center gap-1 font-mono text-sm font-black">
              <Sword className="w-5 h-5" />
              <span>[Space]</span>
            </div>
            <span className="text-[13px] font-extrabold leading-none">Đánh Thường</span>
          </button>

          {/* 1 Special Chemical Reaction: R */}
          <button
            type="button"
            data-testid="moba-skill-r"
            disabled={hud.skills.r.cd > 0 || hud.isDead}
            onClick={() => handleCastSkill('R')}
            className={`relative min-h-[64px] px-2 py-2 rounded-xl border-2 flex flex-col items-center justify-center gap-1 transition ${
              hud.skills.r.cd > 0
                ? 'bg-slate-900 border-slate-800 text-slate-400 opacity-75'
                : 'bg-gradient-to-br from-violet-600 to-cyan-500 hover:brightness-110 border-cyan-300 text-white shadow-lg shadow-cyan-500/25'
            }`}
          >
            <div className="flex items-center gap-1 font-mono text-sm font-black">
              <Sparkles className="w-5 h-5" />
              <span>[R]</span>
            </div>
            <span className="text-[13px] font-extrabold leading-none truncate max-w-full">
              Phản Ứng
            </span>
            {hud.skills.r.cd > 0 && (
              <div className="absolute inset-0 rounded-xl bg-slate-950/85 flex items-center justify-center font-mono text-lg font-black text-amber-300">
                {hud.skills.r.cd}s
              </div>
            )}
          </button>
        </div>
      </div>

      {/* RESPAWN OVERLAY */}
      {hud.isDead && (
        <div className="absolute inset-0 z-40 bg-black/75 backdrop-blur-sm flex flex-col items-center justify-center gap-3 p-4 text-center">
          <h2 className="text-3xl font-black text-rose-400">ĐANG HỒI SINH...</h2>
          <p className="text-base text-slate-200">Tái tạo nguyên tố trong căn cứ</p>
          <div className="w-20 h-20 rounded-full border-4 border-rose-400 flex items-center justify-center font-mono text-3xl font-black text-white">
            {hud.respawnTimer}s
          </div>
        </div>
      )}

      {/* EXIT / PAUSE CONFIRMATION MODAL (Portal) */}
      <ModalPortal
        isOpen={showExitConfirm}
        onClose={() => setShowExitConfirm(false)}
        ariaLabel="Xác nhận thoát trận MOBA"
        maxWidthClass="max-w-md"
      >
        <div className="p-6 space-y-5">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-xl bg-rose-500/20 border border-rose-400/45 text-rose-300 flex items-center justify-center shrink-0">
              <Flag className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-xl font-extrabold text-white">Thoát Đấu Trường MOBA?</h2>
              <p className="text-sm text-slate-300 mt-0.5">
                Bạn có thể tổng kết trận ngay để nhận phần thưởng tham chiến hoặc quay lại chiến đấu.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
            <button
              type="button"
              onClick={() => {
                sound.playUiClick();
                setShowExitConfirm(false);
              }}
              className="min-h-[46px] px-4 rounded-xl border border-slate-700 bg-slate-800 hover:bg-slate-700 text-white text-base font-bold transition"
            >
              Tiếp Tục Chiến Đấu
            </button>
            <button
              type="button"
              data-testid="moba-confirm-finish-btn"
              onClick={() => {
                sound.playUiClick();
                setShowExitConfirm(false);
                finalizeMatch();
              }}
              className="min-h-[46px] px-4 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-base font-extrabold transition"
            >
              Kết Thúc &amp; Tổng Kết
            </button>
          </div>

          {onExitToLobby && (
            <button
              type="button"
              onClick={() => {
                sound.playUiClick();
                setShowExitConfirm(false);
                onMatchStateChange?.(false);
                onExitToLobby();
              }}
              className="w-full min-h-[44px] px-4 rounded-xl border border-slate-700 bg-slate-950 hover:bg-slate-800 text-slate-300 text-sm font-semibold transition"
            >
              Rời Trận Về Sảnh Ngay
            </button>
          )}
        </div>
      </ModalPortal>
    </div>
  );
};
