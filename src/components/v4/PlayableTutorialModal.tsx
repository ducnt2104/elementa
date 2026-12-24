// src/components/v4/PlayableTutorialModal.tsx
// Interactive Rookie Academy (Học Viện Tân Thủ) for ELEMENTA
// Module 1: Guided Interactive TCG Mini-Duel (Draw -> Normal Summon -> Set Trap -> Reaction -> Direct Attack -> AI Turn -> Winning Counter)
// Module 2: Interactive MOBA Arena Canvas Drill (Move -> Basic Attack -> Skills 1-2-3 -> Dodge Telegraph -> Destroy Turret & Nexus)
// Auto-grants Starter Pack (40-card Balanced Starter Deck + 3 Basic Element Heroes: Na, Fe, H).

import React, { useEffect, useRef, useState } from 'react';
import {
  Award,
  CheckCircle2,
  Flame,
  FlaskConical,
  Gift,
  GraduationCap,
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
  onComplete?: (reward: {
    elc: number;
    packs: number;
    starterDeckGranted?: boolean;
    starterHeroes?: string[];
  }) => void;
  initialMode?: 'TCG' | 'MOBA';
}

const TUTORIAL_CLAIMED_KEY = 'elementa_rookie_academy_claimed_v2';
const TRIGGERED_REACTIONS_KEY = 'elementa_triggered_reactions';

type TcgStep =
  | 'DRAW'
  | 'SUMMON_NA'
  | 'SET_TRAP'
  | 'ACTIVATE_REACTION'
  | 'ATTACK_DIRECT'
  | 'END_TURN'
  | 'AI_PLAYING'
  | 'COUNTER_WIN'
  | 'TCG_DONE';

type MobaGoal = 'MOVE' | 'BASIC_ATTACK' | 'SKILLS' | 'DODGE_TELEGRAPH' | 'DESTROY_NEXUS' | 'MOBA_DONE';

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
    // ignore storage errors
  }
}

function recordTutorialReaction(equation: string, nameVi: string): void {
  try {
    if (typeof window === 'undefined') return;
    const raw = window.localStorage.getItem(TRIGGERED_REACTIONS_KEY);
    const list = raw ? JSON.parse(raw) : [];
    const safeList = Array.isArray(list) ? list : [];
    safeList.unshift({
      id: `tut_${Date.now()}`,
      name_vi: nameVi,
      equation,
      category: 'AlkaliWaterExplosion',
      mode: 'TCG',
      count: 1,
      timestamp: Date.now(),
    });
    window.localStorage.setItem(TRIGGERED_REACTIONS_KEY, JSON.stringify(safeList.slice(0, 60)));
  } catch {
    // ignore
  }
}

export const PlayableTutorialModal: React.FC<PlayableTutorialModalProps> = ({
  isOpen,
  onClose,
  onComplete,
  initialMode = 'TCG',
}) => {
  const [moduleTab, setModuleTab] = useState<'TCG' | 'MOBA'>(initialMode);
  const [tcgCompleted, setTcgCompleted] = useState<boolean>(false);
  const [mobaCompleted, setMobaCompleted] = useState<boolean>(false);
  const [rewardClaimed, setRewardClaimed] = useState<boolean>(() => readClaimedFlag());

  // ---- MODULE 1: GUIDED TCG MINI-DUEL STATE ----
  const [tcgStep, setTcgStep] = useState<TcgStep>('DRAW');
  const [playerLp, setPlayerLp] = useState<number>(8000);
  const [enemyLp, setEnemyLp] = useState<number>(3500);
  const [hasDrawn, setHasDrawn] = useState<boolean>(false);
  const [naSummoned, setNaSummoned] = useState<boolean>(false);
  const [trapSet, setTrapSet] = useState<boolean>(false);
  const [reactionUsed, setReactionUsed] = useState<boolean>(false);
  const [enemyMonster, setEnemyMonster] = useState<{ name: string; atk: number; formula: string } | null>(null);
  const [aiSpotlightText, setAiSpotlightText] = useState<string | null>(null);
  const [equationBanner, setEquationBanner] = useState<string | null>(null);

  // ---- MODULE 2: INTERACTIVE MOBA ARENA CANVAS DRILL STATE ----
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [mobaGoal, setMobaGoal] = useState<MobaGoal>('MOVE');
  const [skillsCastSet, setSkillsCastSet] = useState<{ q: boolean; w: boolean; e: boolean }>({
    q: false,
    w: false,
    e: false,
  });
  const [mobaTip, setMobaTip] = useState<string>(
    'Bước 1/5: Dùng phím W/A/S/D, phím mũi tên hoặc nhấn chuột lên bản đồ để di chuyển Natri (Na) vào vòng tròn xanh!',
  );

  const drillRef = useRef({
    px: 95,
    py: 175,
    tx: 95,
    ty: 175,
    keys: new Set<string>(),
    waypointReached: false,
    minionHp: 120,
    turretHp: 220,
    nexusHp: 260,
    telegraphActive: false,
    telegraphTimer: 0,
    telegraphX: 340,
    telegraphY: 165,
    telegraphDodged: false,
    skillsUsed: { q: false, w: false, e: false },
    fxRings: [] as Array<{ x: number; y: number; r: number; maxR: number; color: string }>,
    goal: 'MOVE' as MobaGoal,
  });

  useEffect(() => {
    if (isOpen) {
      setModuleTab(initialMode);
    }
  }, [isOpen, initialMode]);

  const resetTcgDrill = () => {
    sound.playUiClick();
    setTcgStep('DRAW');
    setPlayerLp(8000);
    setEnemyLp(3500);
    setHasDrawn(false);
    setNaSummoned(false);
    setTrapSet(false);
    setReactionUsed(false);
    setEnemyMonster(null);
    setAiSpotlightText(null);
    setEquationBanner(null);
  };

  const resetMobaDrill = () => {
    sound.playUiClick();
    drillRef.current = {
      px: 95,
      py: 175,
      tx: 95,
      ty: 175,
      keys: new Set<string>(),
      waypointReached: false,
      minionHp: 120,
      turretHp: 220,
      nexusHp: 260,
      telegraphActive: false,
      telegraphTimer: 0,
      telegraphX: 340,
      telegraphY: 165,
      telegraphDodged: false,
      skillsUsed: { q: false, w: false, e: false },
      fxRings: [],
      goal: 'MOVE',
    };
    setSkillsCastSet({ q: false, w: false, e: false });
    setMobaGoal('MOVE');
    setMobaTip('Bước 1/5: Dùng phím W/A/S/D, phím mũi tên hoặc nhấn chuột lên bản đồ để di chuyển Natri (Na) vào vòng tròn xanh!');
  };

  // ---- TCG STEP HANDLERS ----
  const handleTcgDraw = () => {
    if (tcgStep !== 'DRAW') return;
    sound.playCardSelect();
    setHasDrawn(true);
    setTcgStep('SUMMON_NA');
  };

  const handleTcgSummonNa = () => {
    if (tcgStep !== 'SUMMON_NA') return;
    sound.playExplosion();
    setNaSummoned(true);
    setTcgStep('SET_TRAP');
  };

  const handleTcgSetTrap = () => {
    if (tcgStep !== 'SET_TRAP') return;
    sound.playCardSelect();
    setTrapSet(true);
    setTcgStep('ACTIVATE_REACTION');
  };

  const handleTcgReaction = () => {
    if (tcgStep !== 'ACTIVATE_REACTION') return;
    sound.playChemicalDetonation(true);
    setReactionUsed(true);
    setEnemyLp((lp) => Math.max(0, lp - 900));
    setEquationBanner('2Na + 2H₂O → 2NaOH + H₂↑  (-900 LP Sát Thương Tỏa Nhiệt!)');
    recordTutorialReaction('2Na + 2H₂O → 2NaOH + H₂↑', 'Bùng nổ Natri + Nước');
    setTcgStep('ATTACK_DIRECT');
  };

  const handleTcgAttackDirect = () => {
    if (tcgStep !== 'ATTACK_DIRECT') return;
    sound.playExplosion();
    setEnemyLp((lp) => Math.max(0, lp - 1800));
    setTcgStep('END_TURN');
  };

  const handleTcgEndTurn = () => {
    if (tcgStep !== 'END_TURN') return;
    sound.playUiClick();
    setTcgStep('AI_PLAYING');
    setAiSpotlightText('Đối thủ đang suy tính và chọn bài...');

    window.setTimeout(() => {
      sound.playCardSelect();
      setEnemyMonster({ name: 'Clo — Hắc Xà Ăn Mòn', atk: 1750, formula: 'Cl₂' });
      setAiSpotlightText('Đối thủ triệu hồi [Clo — Hắc Xà Ăn Mòn] (ATK 1750) và chuẩn bị tấn công!');
    }, 950);

    window.setTimeout(() => {
      sound.playChemicalDetonation(false);
      setTrapSet(false);
      setEquationBanner('2Na + Cl₂ → 2NaCl (Bẫy Phản Công vô hiệu hóa Clo & khóa đòn đánh!)');
      setAiSpotlightText('Bẫy của bạn tự động kích hoạt! Phản ứng tạo muối NaCl chặn đứng đòn tấn công!');
    }, 2200);

    window.setTimeout(() => {
      setAiSpotlightText(null);
      setEnemyMonster(null);
      setTcgStep('COUNTER_WIN');
    }, 3400);
  };

  const handleTcgCounterFinish = () => {
    if (tcgStep !== 'COUNTER_WIN') return;
    sound.playVictory();
    setEnemyLp(0);
    setTcgStep('TCG_DONE');
    setTcgCompleted(true);
  };

  // ---- MOBA INTERACTIVE CANVAS DRILL LOOP ----
  const castDrillSkill = (slot: 'BASIC' | 'Q' | 'W' | 'E') => {
    const st = drillRef.current;
    sound.playSpellCast();

    const targetX = st.minionHp > 0 ? 310 : st.turretHp > 0 ? 450 : 570;
    const targetY = 175;
    const color = slot === 'BASIC' ? '#facc15' : slot === 'Q' ? '#f97316' : slot === 'W' ? '#22d3ee' : '#a855f7';
    st.fxRings.push({ x: targetX, y: targetY, r: 10, maxR: slot === 'BASIC' ? 42 : 76, color });

    if (slot === 'BASIC' && st.goal === 'BASIC_ATTACK') {
      st.minionHp = Math.max(0, st.minionHp - 65);
      if (st.minionHp <= 0) {
        st.goal = 'SKILLS';
        setMobaGoal('SKILLS');
        setMobaTip('Bước 3/5: Tuyệt vời! Hãy tung lần lượt cả 3 Kỹ năng [Q], [W], [E] (hoặc bấm nút kỹ năng bên dưới)!');
      }
      return;
    }

    if (slot === 'Q' || slot === 'W' || slot === 'E') {
      if (st.goal === 'SKILLS') {
        const key = slot.toLowerCase() as 'q' | 'w' | 'e';
        st.skillsUsed[key] = true;
        setSkillsCastSet({ ...st.skillsUsed });
        if (st.skillsUsed.q && st.skillsUsed.w && st.skillsUsed.e) {
          st.goal = 'DODGE_TELEGRAPH';
          st.telegraphActive = true;
          st.telegraphTimer = 0;
          st.telegraphX = st.px;
          st.telegraphY = st.py;
          setMobaGoal('DODGE_TELEGRAPH');
          setMobaTip('Bước 4/5: CẢNH BÁO! Vòng tròn đỏ Telegraph đang nạp dưới chân bạn — di chuyển ra ngoài ngay để né đòn!');
        }
        return;
      }
    }

    if (st.goal === 'DESTROY_NEXUS') {
      const dmg = slot === 'BASIC' ? 65 : 95;
      if (st.turretHp > 0) {
        st.turretHp = Math.max(0, st.turretHp - dmg);
        if (st.turretHp <= 0) {
          sound.playExplosion();
          setMobaTip('Bước 5/5: Trụ Bảo Vệ đã sập! Dồn đòn đánh & kỹ năng phá hủy Nhà Chính Nexus!');
        }
      } else {
        st.nexusHp = Math.max(0, st.nexusHp - dmg);
        if (st.nexusHp <= 0) {
          sound.playVictory();
          st.goal = 'MOBA_DONE';
          setMobaGoal('MOBA_DONE');
          setMobaCompleted(true);
          setMobaTip('Xuất sắc! Bạn đã hoàn thành Thao Trường MOBA ELEMENTA!');
        }
      }
    }
  };

  useEffect(() => {
    if (!isOpen || moduleTab !== 'MOBA') return;

    const onKeyDown = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      drillRef.current.keys.add(k);
      if (k === 'q') castDrillSkill('Q');
      if (k === 'w') castDrillSkill('W');
      if (k === 'e') castDrillSkill('E');
      if (k === 'a' || k === ' ') castDrillSkill('BASIC');
    };
    const onKeyUp = (e: KeyboardEvent) => {
      drillRef.current.keys.delete(e.key.toLowerCase());
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    let rafId = 0;
    let last = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const st = drillRef.current;

      // Keyboard movement
      let vx = 0;
      let vy = 0;
      if (st.keys.has('arrowup') || st.keys.has('w')) vy -= 1;
      if (st.keys.has('arrowdown') || st.keys.has('s')) vy += 1;
      if (st.keys.has('arrowleft') || st.keys.has('a')) vx -= 1;
      if (st.keys.has('arrowright') || st.keys.has('d')) vx += 1;
      if (vx !== 0 || vy !== 0) {
        const len = Math.hypot(vx, vy) || 1;
        st.px = Math.max(24, Math.min(616, st.px + (vx / len) * 185 * dt));
        st.py = Math.max(24, Math.min(316, st.py + (vy / len) * 185 * dt));
        st.tx = st.px;
        st.ty = st.py;
      } else {
        const dx = st.tx - st.px;
        const dy = st.ty - st.py;
        const dist = Math.hypot(dx, dy);
        if (dist > 3) {
          const step = Math.min(dist, 200 * dt);
          st.px += (dx / dist) * step;
          st.py += (dy / dist) * step;
        }
      }

      // Check Step 1: Move to green waypoint (220, 175)
      if (st.goal === 'MOVE' && Math.hypot(st.px - 220, st.py - 175) < 36) {
        sound.playCardSelect();
        st.waypointReached = true;
        st.goal = 'BASIC_ATTACK';
        setMobaGoal('BASIC_ATTACK');
        setMobaTip('Bước 2/5: Đã tới điểm tập kết! Bấm nút [Đánh Thường] hoặc phím Space để hạ Lính Địch!');
      }

      // Check Step 4: Telegraph Dodge
      if (st.goal === 'DODGE_TELEGRAPH' && st.telegraphActive) {
        st.telegraphTimer += dt;
        const distFromDanger = Math.hypot(st.px - st.telegraphX, st.py - st.telegraphY);
        if (st.telegraphTimer >= 1.75) {
          st.fxRings.push({ x: st.telegraphX, y: st.telegraphY, r: 10, maxR: 85, color: '#ef4444' });
          if (distFromDanger > 76) {
            sound.playVictory();
            st.telegraphActive = false;
            st.telegraphDodged = true;
            st.goal = 'DESTROY_NEXUS';
            setMobaGoal('DESTROY_NEXUS');
            setMobaTip('Bước 5/5: Né chiêu hoàn hảo! Giờ hãy phá Trụ Bảo Vệ và Nhà Chính Nexus phía bên phải!');
          } else {
            sound.playErrorFizzle();
            // Reset telegraph so player tries dodging cleanly
            st.telegraphTimer = 0;
            st.telegraphX = st.px;
            st.telegraphY = st.py;
            setMobaTip('Trúng vùng nổ! Hãy bấm ra xa hoặc giữ phím mũi tên để thoát khỏi vòng đỏ trước khi vòng nạp đầy!');
          }
        }
      }

      // Update FX rings
      st.fxRings = st.fxRings
        .map((r) => ({ ...r, r: r.r + 170 * dt }))
        .filter((r) => r.r < r.maxR);

      // Render Canvas
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (canvas && ctx) {
        ctx.clearRect(0, 0, canvas.width, canvas.height);

        // Background lane
        ctx.fillStyle = '#0b1324';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.fillStyle = 'rgba(30, 41, 59, 0.7)';
        ctx.fillRect(0, 125, canvas.width, 100);
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.25)';
        ctx.setLineDash([10, 8]);
        ctx.beginPath();
        ctx.moveTo(0, 175);
        ctx.lineTo(canvas.width, 175);
        ctx.stroke();
        ctx.setLineDash([]);

        // Step 1 Move Waypoint
        if (st.goal === 'MOVE') {
          ctx.beginPath();
          ctx.arc(220, 175, 34, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(16, 185, 129, 0.2)';
          ctx.fill();
          ctx.strokeStyle = '#34d399';
          ctx.lineWidth = 2.5;
          ctx.stroke();
          ctx.fillStyle = '#6ee7b7';
          ctx.font = 'bold 11px monospace';
          ctx.textAlign = 'center';
          ctx.fillText('ĐIỂM ĐẾN', 220, 134);
        }

        // Minion Target
        if (st.minionHp > 0) {
          ctx.beginPath();
          ctx.arc(310, 175, 16, 0, Math.PI * 2);
          ctx.fillStyle = '#f43f5e';
          ctx.fill();
          ctx.fillStyle = '#fff';
          ctx.font = 'bold 10px monospace';
          ctx.textAlign = 'center';
          ctx.fillText(`Lính ${st.minionHp}`, 310, 152);
        }

        // Turret
        if (st.turretHp > 0) {
          ctx.fillStyle = '#fb7185';
          ctx.fillRect(435, 155, 30, 40);
          ctx.strokeStyle = '#fff';
          ctx.strokeRect(435, 155, 30, 40);
          ctx.fillStyle = '#fecdd3';
          ctx.font = 'bold 10px monospace';
          ctx.textAlign = 'center';
          ctx.fillText(`Trụ ${st.turretHp}`, 450, 146);
        }

        // Enemy Nexus
        if (st.nexusHp > 0) {
          ctx.beginPath();
          ctx.arc(570, 175, 28, 0, Math.PI * 2);
          ctx.fillStyle = st.turretHp > 0 ? 'rgba(244,63,94,0.35)' : '#e11d48';
          ctx.fill();
          ctx.strokeStyle = '#fda4af';
          ctx.lineWidth = 3;
          ctx.stroke();
          ctx.fillStyle = '#fff';
          ctx.font = 'bold 11px monospace';
          ctx.textAlign = 'center';
          ctx.fillText(`NEXUS ${st.nexusHp}`, 570, 138);
        }

        // Telegraph Danger Circle
        if (st.telegraphActive) {
          const pct = Math.min(1, st.telegraphTimer / 1.75);
          ctx.beginPath();
          ctx.arc(st.telegraphX, st.telegraphY, 74, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(239, 68, 68, 0.22)';
          ctx.fill();
          ctx.strokeStyle = '#ef4444';
          ctx.lineWidth = 2.5;
          ctx.setLineDash([6, 4]);
          ctx.stroke();
          ctx.setLineDash([]);

          ctx.beginPath();
          ctx.arc(st.telegraphX, st.telegraphY, Math.max(6, 74 * pct), 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(249, 115, 22, 0.35)';
          ctx.fill();
          ctx.fillStyle = '#fecaca';
          ctx.font = 'bold 11px monospace';
          ctx.textAlign = 'center';
          ctx.fillText('⚠ NÉ NGAY!', st.telegraphX, st.telegraphY - 80);
        }

        // Player Hero (Na)
        ctx.beginPath();
        ctx.arc(st.px, st.py, 20, 0, Math.PI * 2);
        ctx.fillStyle = '#f59e0b';
        ctx.fill();
        ctx.strokeStyle = '#fef3c7';
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.fillStyle = '#0f172a';
        ctx.font = 'bold 13px monospace';
        ctx.textAlign = 'center';
        ctx.fillText('Na', st.px, st.py + 5);

        // FX Rings
        for (const ring of st.fxRings) {
          ctx.beginPath();
          ctx.arc(ring.x, ring.y, ring.r, 0, Math.PI * 2);
          ctx.strokeStyle = ring.color;
          ctx.lineWidth = 3;
          ctx.stroke();
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [isOpen, moduleTab]);

  if (!isOpen) return null;

  const handleClaimStarterPack = () => {
    sound.playVictory();
    markClaimedFlag();
    setRewardClaimed(true);
    onComplete?.({
      elc: 500,
      packs: 1,
      starterDeckGranted: true,
      starterHeroes: ['hero_na_brawler', 'hero_fe_warden', 'hero_h_scout'],
    });
  };

  const tcgPrompt: Record<TcgStep, string> = {
    DRAW: 'Bước 1/7 — Rút Bài: Nhấn vào Bộ Bài [Rút Bài] để bắt đầu lượt của bạn.',
    SUMMON_NA: 'Bước 2/7 — Triệu Hồi Thường: Nhấn lá [Natri — Na (ATK 1800)] trên tay để triệu hồi lên sân.',
    SET_TRAP: 'Bước 3/7 — Úp Bẫy Chiến Thuật: Nhấn lá [Bẫy Muối NaCl] để úp xuống hàng Phép/Bẫy.',
    ACTIVATE_REACTION: 'Bước 4/7 — Phản Ứng Hóa Học: Nhấn nút [Kích Hoạt Phản Ứng H₂O] để tạo vụ nổ 2Na + 2H₂O → 2NaOH + H₂↑!',
    ATTACK_DIRECT: 'Bước 5/7 — Tấn Công Trực Tiếp: Sân địch trống — nhấn [Tấn Công Trực Tiếp] bằng Natri (-1800 LP)!',
    END_TURN: 'Bước 6/7 — Kết Thúc Lượt: Nhấn [Kết Thúc Lượt] để quan sát đối thủ AI hành động theo nhịp dễ đọc.',
    AI_PLAYING: 'Đối thủ đang hành động... Quan sát thẻ Spotlight và Bẫy phản công tự động của bạn!',
    COUNTER_WIN: 'Bước 7/7 — Phản Công Chiến Thắng: Địch đã lộ sơ hở! Nhấn [Đòn Kết Liễu] để hạ 0 LP đối thủ!',
    TCG_DONE: 'Hoàn thành xuất sắc Học Phần TCG! Chuyển sang Thao Trường MOBA hoặc nhận Gói Quà Tân Thủ.',
  };

  return (
    <div className="fixed inset-0 z-[115] bg-slate-950/90 backdrop-blur-md flex items-center justify-center p-2 sm:p-4 animate-fadeIn">
      <div className="w-full max-w-4xl max-h-[92vh] rounded-2xl bg-[#0B0F19] border border-emerald-500/40 shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-800 bg-slate-900/90 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-400 to-teal-600 flex items-center justify-center text-slate-950 shadow-lg">
              <GraduationCap className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-lg font-black text-white">Học Viện Tân Thủ ELEMENTA</h2>
              <p className="text-xs text-slate-400">
                Thực hành trực tiếp TCG &amp; MOBA • Nhận ngay Bộ Bài Tân Thủ 40 lá + 3 Tướng Nguyên Tố (Na, Fe, H)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                sound.playUiClick();
                setModuleTab('TCG');
              }}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all ${
                moduleTab === 'TCG'
                  ? 'bg-amber-500 text-slate-950 shadow'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              <Swords className="w-4 h-4" />
              Thực Hành TCG {tcgCompleted && '✓'}
            </button>
            <button
              type="button"
              onClick={() => {
                sound.playUiClick();
                setModuleTab('MOBA');
              }}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all ${
                moduleTab === 'MOBA'
                  ? 'bg-cyan-500 text-slate-950 shadow'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              <Flame className="w-4 h-4" />
              Thao Trường MOBA {mobaCompleted && '✓'}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl bg-slate-800 hover:bg-rose-500/20 text-slate-300 hover:text-rose-300"
              aria-label="Đóng"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          {moduleTab === 'TCG' ? (
            <div className="space-y-4">
              {/* Guided Spotlight Instruction Bar */}
              <div className="p-3.5 rounded-xl bg-amber-500/15 border border-amber-400/50 text-amber-100 text-xs sm:text-sm font-bold flex items-center justify-between gap-3">
                <span className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-amber-300 shrink-0" />
                  {tcgPrompt[tcgStep]}
                </span>
                <button
                  type="button"
                  onClick={resetTcgDrill}
                  className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-300 text-[11px] font-mono flex items-center gap-1 shrink-0"
                >
                  <RotateCcw className="w-3 h-3" /> Làm lại
                </button>
              </div>

              {/* LP Status Bars */}
              <div className="grid grid-cols-2 gap-3">
                <div className="p-3 rounded-xl bg-cyan-950/40 border border-cyan-500/30">
                  <div className="flex justify-between text-xs font-bold mb-1">
                    <span className="text-cyan-300">Bạn (Tân Thủ)</span>
                    <span className="font-mono text-white">{playerLp} LP</span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-900 overflow-hidden">
                    <div className="h-full bg-cyan-400" style={{ width: `${(playerLp / 8000) * 100}%` }} />
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-rose-950/40 border border-rose-500/30">
                  <div className="flex justify-between text-xs font-bold mb-1">
                    <span className="text-rose-300">AI Huấn Luyện</span>
                    <span className="font-mono text-white">{enemyLp} LP</span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-900 overflow-hidden">
                    <div className="h-full bg-rose-500 transition-all duration-300" style={{ width: `${(enemyLp / 3500) * 100}%` }} />
                  </div>
                </div>
              </div>

              {/* Mini-Duel Board */}
              <div className="relative rounded-2xl bg-slate-950/90 border border-slate-800 p-4 space-y-4">
                {equationBanner && (
                  <div className="px-3 py-2 rounded-xl bg-emerald-950/80 border border-emerald-400/50 font-mono text-xs font-bold text-emerald-300 text-center">
                    ⚗️ {equationBanner}
                  </div>
                )}

                {aiSpotlightText && (
                  <div className="px-4 py-3 rounded-xl bg-amber-950/90 border-2 border-amber-400 text-amber-100 text-xs font-bold text-center animate-pulse">
                    {aiSpotlightText}
                  </div>
                )}

                {/* Opponent Zone */}
                <div className="flex items-center justify-center min-h-[84px] rounded-xl bg-rose-950/15 border border-rose-500/20 p-2">
                  {enemyMonster ? (
                    <div className="px-4 py-2 rounded-xl bg-rose-900/60 border border-rose-400 text-center">
                      <div className="text-xs font-black text-white">{enemyMonster.name}</div>
                      <div className="text-[11px] font-mono text-rose-200">
                        {enemyMonster.formula} • ATK {enemyMonster.atk}
                      </div>
                    </div>
                  ) : (
                    <span className="text-xs font-mono text-slate-500">Sân Quái Thú Đối Thủ (Trống)</span>
                  )}
                </div>

                {/* Player Zones */}
                <div className="grid grid-cols-2 gap-3">
                  <div className="min-h-[90px] rounded-xl bg-cyan-950/20 border border-cyan-500/30 p-3 flex flex-col items-center justify-center">
                    <span className="text-[10px] font-mono text-slate-400 mb-1">Ô QUÁI THÚ NGUYÊN TỐ</span>
                    {naSummoned ? (
                      <div className="px-3 py-2 rounded-xl bg-amber-500/20 border border-amber-400 text-center">
                        <div className="text-xs font-black text-amber-200">Natri — Na</div>
                        <div className="text-[11px] font-mono text-white">ATK 1800 / DEF 900</div>
                      </div>
                    ) : (
                      <span className="text-xs text-slate-500">Chưa triệu hồi</span>
                    )}
                  </div>

                  <div className="min-h-[90px] rounded-xl bg-fuchsia-950/20 border border-fuchsia-500/30 p-3 flex flex-col items-center justify-center">
                    <span className="text-[10px] font-mono text-slate-400 mb-1">Ô PHÉP / BẪY CHIẾN THUẬT</span>
                    {trapSet ? (
                      <div className="px-3 py-2 rounded-xl bg-fuchsia-500/20 border border-fuchsia-400 text-center">
                        <div className="text-xs font-black text-fuchsia-200">Bẫy Úp: Phản Ứng NaCl</div>
                        <div className="text-[10px] font-mono text-fuchsia-300">Sẵn sàng kích hoạt!</div>
                      </div>
                    ) : (
                      <span className="text-xs text-slate-500">Chưa úp bẫy</span>
                    )}
                  </div>
                </div>

                {/* Guided Interactive Action Strip */}
                <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2 border-t border-slate-800">
                  <button
                    type="button"
                    disabled={tcgStep !== 'DRAW'}
                    onClick={handleTcgDraw}
                    className={`px-4 py-2.5 rounded-xl text-xs font-black transition-all ${
                      tcgStep === 'DRAW'
                        ? 'bg-cyan-500 text-slate-950 ring-2 ring-cyan-300 animate-pulse shadow-lg'
                        : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                    }`}
                  >
                    1. Rút Bài
                  </button>

                  <button
                    type="button"
                    disabled={tcgStep !== 'SUMMON_NA'}
                    onClick={handleTcgSummonNa}
                    className={`px-4 py-2.5 rounded-xl text-xs font-black transition-all ${
                      tcgStep === 'SUMMON_NA'
                        ? 'bg-amber-500 text-slate-950 ring-2 ring-amber-300 animate-pulse shadow-lg'
                        : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                    }`}
                  >
                    2. Triệu Hồi Natri (Na)
                  </button>

                  <button
                    type="button"
                    disabled={tcgStep !== 'SET_TRAP'}
                    onClick={handleTcgSetTrap}
                    className={`px-4 py-2.5 rounded-xl text-xs font-black transition-all ${
                      tcgStep === 'SET_TRAP'
                        ? 'bg-fuchsia-500 text-white ring-2 ring-fuchsia-300 animate-pulse shadow-lg'
                        : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                    }`}
                  >
                    3. Úp Bẫy Phản Công
                  </button>

                  <button
                    type="button"
                    disabled={tcgStep !== 'ACTIVATE_REACTION'}
                    onClick={handleTcgReaction}
                    className={`px-4 py-2.5 rounded-xl text-xs font-black flex items-center gap-1 transition-all ${
                      tcgStep === 'ACTIVATE_REACTION'
                        ? 'bg-emerald-500 text-slate-950 ring-2 ring-emerald-300 animate-pulse shadow-lg'
                        : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                    }`}
                  >
                    <FlaskConical className="w-3.5 h-3.5" />
                    4. Phản Ứng 2Na + 2H₂O
                  </button>

                  <button
                    type="button"
                    disabled={tcgStep !== 'ATTACK_DIRECT'}
                    onClick={handleTcgAttackDirect}
                    className={`px-4 py-2.5 rounded-xl text-xs font-black transition-all ${
                      tcgStep === 'ATTACK_DIRECT'
                        ? 'bg-rose-500 text-white ring-2 ring-rose-300 animate-pulse shadow-lg'
                        : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                    }`}
                  >
                    5. Tấn Công Trực Tiếp
                  </button>

                  <button
                    type="button"
                    disabled={tcgStep !== 'END_TURN'}
                    onClick={handleTcgEndTurn}
                    className={`px-4 py-2.5 rounded-xl text-xs font-black transition-all ${
                      tcgStep === 'END_TURN'
                        ? 'bg-sky-500 text-slate-950 ring-2 ring-sky-300 animate-pulse shadow-lg'
                        : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                    }`}
                  >
                    6. Kết Thúc Lượt
                  </button>

                  {tcgStep === 'COUNTER_WIN' && (
                    <button
                      type="button"
                      onClick={handleTcgCounterFinish}
                      className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-rose-500 text-white font-black text-xs ring-2 ring-amber-300 animate-bounce shadow-xl"
                    >
                      7. Phản Công Kết Liễu Chiến Thắng!
                    </button>
                  )}

                  {tcgStep === 'TCG_DONE' && (
                    <button
                      type="button"
                      onClick={() => setModuleTab('MOBA')}
                      className="px-5 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-black text-xs flex items-center gap-1.5"
                    >
                      <Play className="w-4 h-4 fill-current" />
                      Chuyển Sang Thao Trường MOBA →
                    </button>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {/* MOBA Drill Guidance */}
              <div className="p-3.5 rounded-xl bg-cyan-500/15 border border-cyan-400/50 text-cyan-100 text-xs sm:text-sm font-bold flex items-center justify-between gap-3">
                <span className="flex items-center gap-2">
                  <Zap className="w-4 h-4 text-cyan-300 shrink-0" />
                  {mobaTip}
                </span>
                <button
                  type="button"
                  onClick={resetMobaDrill}
                  className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-300 text-[11px] font-mono flex items-center gap-1 shrink-0"
                >
                  <RotateCcw className="w-3 h-3" /> Làm lại
                </button>
              </div>

              {/* Interactive Canvas */}
              <div className="rounded-2xl overflow-hidden border-2 border-cyan-500/40 bg-slate-950 relative">
                <canvas
                  ref={canvasRef}
                  width={640}
                  height={340}
                  onClick={(e) => {
                    const rect = e.currentTarget.getBoundingClientRect();
                    const x = ((e.clientX - rect.left) / rect.width) * 640;
                    const y = ((e.clientY - rect.top) / rect.height) * 340;
                    drillRef.current.tx = x;
                    drillRef.current.ty = y;
                  }}
                  className="w-full h-[260px] sm:h-[320px] block cursor-crosshair touch-none"
                />
              </div>

              {/* Interactive Skill & Attack Pad */}
              <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-slate-900/80 border border-slate-800">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => castDrillSkill('BASIC')}
                    className={`px-3.5 py-2 rounded-xl text-xs font-black border transition-all ${
                      mobaGoal === 'BASIC_ATTACK' || mobaGoal === 'DESTROY_NEXUS'
                        ? 'bg-amber-500 text-slate-950 border-amber-300 shadow'
                        : 'bg-slate-800 text-slate-200 border-slate-700 hover:bg-slate-700'
                    }`}
                  >
                    Đánh Thường [Space]
                  </button>
                  <button
                    type="button"
                    onClick={() => castDrillSkill('Q')}
                    className={`px-3.5 py-2 rounded-xl text-xs font-black border transition-all ${
                      skillsCastSet.q
                        ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400'
                        : 'bg-orange-500/20 text-orange-200 border-orange-400 hover:bg-orange-500/30'
                    }`}
                  >
                    Kỹ Năng 1 [Q] {skillsCastSet.q ? '✓' : ''}
                  </button>
                  <button
                    type="button"
                    onClick={() => castDrillSkill('W')}
                    className={`px-3.5 py-2 rounded-xl text-xs font-black border transition-all ${
                      skillsCastSet.w
                        ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400'
                        : 'bg-cyan-500/20 text-cyan-200 border-cyan-400 hover:bg-cyan-500/30'
                    }`}
                  >
                    Kỹ Năng 2 [W] {skillsCastSet.w ? '✓' : ''}
                  </button>
                  <button
                    type="button"
                    onClick={() => castDrillSkill('E')}
                    className={`px-3.5 py-2 rounded-xl text-xs font-black border transition-all ${
                      skillsCastSet.e
                        ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400'
                        : 'bg-purple-500/20 text-purple-200 border-purple-400 hover:bg-purple-500/30'
                    }`}
                  >
                    Kỹ Năng 3 [E] {skillsCastSet.e ? '✓' : ''}
                  </button>
                </div>

                <div className="text-[11px] font-mono text-slate-400">
                  Mục tiêu: <strong className="text-cyan-300">{mobaGoal}</strong>
                </div>
              </div>
            </div>
          )}

          {/* Starter Pack Reward Bar */}
          <div className="p-4 rounded-2xl bg-gradient-to-r from-emerald-950/60 via-slate-900 to-amber-950/50 border border-emerald-500/40 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-500/20 border border-amber-400/50 flex items-center justify-center text-amber-300">
                <Gift className="w-5 h-5" />
              </div>
              <div>
                <div className="text-xs font-black text-white">
                  Gói Quà Tân Thủ ELEMENTA (Tự Động Cấp)
                </div>
                <p className="text-[11px] text-slate-300">
                  Bộ Bài Tân Thủ Cân Bằng (40 lá) + 3 Tướng Nguyên Tố (Na, Fe, H) + 500 ELC + 1 Gói Bài Khởi Nguyên.
                </p>
              </div>
            </div>

            {rewardClaimed ? (
              <span className="px-4 py-2 rounded-xl bg-emerald-500/20 border border-emerald-400/50 text-emerald-300 text-xs font-black flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4" />
                Đã Nhận Gói Tân Thủ
              </span>
            ) : (
              <button
                type="button"
                onClick={handleClaimStarterPack}
                className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-emerald-500 hover:from-amber-400 hover:to-emerald-400 text-slate-950 font-black text-xs uppercase tracking-wider flex items-center gap-1.5 shadow-lg"
              >
                <Award className="w-4 h-4" />
                Nhận Gói Quà Tân Thủ
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
