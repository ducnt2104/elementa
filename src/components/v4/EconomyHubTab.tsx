import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Atom,
  Award,
  BookOpen,
  Calendar,
  CheckCheck,
  CheckCircle2,
  Clock,
  Coins,
  Crown,
  Dices,
  Flame,
  Gift,
  Layers,
  Play,
  RefreshCw,
  RotateCcw,
  ScrollText,
  Sparkles,
  Swords,
  Ticket,
  Timer,
  Trophy,
  Zap,
} from 'lucide-react';
import {
  RustApiError,
  rustApiClient,
  type FlashLabAnswerInput,
  type FlashLabClientQuestion,
  type FlashLabGradedItem,
  type LeaderboardEntry,
  type PublicUser,
  type QuestMilestoneView,
  type QuestProgress,
} from '../../services/rustApiClient';
import wasmBridge, {
  type CoreElement,
  type CoreFlashLabQuestion,
  type ElementFamily,
} from '../../services/wasmBridge';
import { soundManagerV4 } from '../../vfx/soundManagerV4';

export interface EconomyHubTabProps {
  user?: PublicUser | null;
  onUserChange?: (user: PublicUser) => void;
  onNavigate?: (tab: string) => void;
  onOpenShop?: () => void;
  onRequireAuth?: () => void;
}

type HubSection = 'checkin' | 'quests' | 'flashlab' | 'spin' | 'dex' | 'rank';

interface HubToast {
  id: number;
  kind: 'success' | 'error' | 'info';
  text: string;
}

interface CheckinDayDef {
  day: number;
  elc: number;
  dust: number;
  atm: number;
  pack?: string;
}

const CHECKIN_7_DAYS: CheckinDayDef[] = [
  { day: 1, elc: 100, dust: 20, atm: 0 },
  { day: 2, elc: 120, dust: 30, atm: 0 },
  { day: 3, elc: 150, dust: 40, atm: 20, pack: 'Gói Chuẩn' },
  { day: 4, elc: 180, dust: 50, atm: 0 },
  { day: 5, elc: 220, dust: 75, atm: 30 },
  { day: 6, elc: 260, dust: 100, atm: 40, pack: 'Gói Kiềm' },
  { day: 7, elc: 400, dust: 200, atm: 100, pack: 'Gói Huyền Thoại' },
];

const CHECKIN_30_DAYS: CheckinDayDef[] = Array.from({ length: 30 }, (_, idx) => {
  const day = idx + 1;
  const pack =
    day === 30
      ? 'Gói Thần Thoại'
      : day === 7 || day === 14 || day === 21
        ? 'Gói Kiềm'
        : day % 5 === 0
          ? 'Gói Chuẩn'
          : undefined;
  return {
    day,
    elc: 80 + day * 15,
    dust: 15 + day * 5,
    atm: day % 5 === 0 ? day * 4 : 0,
    pack,
  };
});

interface SpinWheelSlice {
  id: string;
  shortLabel: string;
  label_vi: string;
  color: string;
  elc: number;
  atm: number;
  dust: number;
  pack?: string;
}

const SPIN_SLICES: SpinWheelSlice[] = [
  { id: 'spin_atoms_80', shortLabel: '80 ELC', label_vi: '80 ELC', color: '#0ea5e9', elc: 80, atm: 0, dust: 0 },
  { id: 'spin_atoms_150', shortLabel: '150 ELC', label_vi: '150 ELC', color: '#0284c7', elc: 150, atm: 0, dust: 0 },
  { id: 'spin_dust_60', shortLabel: '60 Bụi', label_vi: '60 Bụi', color: '#7c3aed', elc: 0, atm: 0, dust: 60 },
  { id: 'spin_dust_150', shortLabel: '150 Bụi', label_vi: '150 Bụi', color: '#6d28d9', elc: 0, atm: 0, dust: 150 },
  { id: 'spin_pack_std', shortLabel: 'Gói Chuẩn', label_vi: '1 Gói Nguyên Tố', color: '#0d9488', elc: 0, atm: 0, dust: 0, pack: 'pack_periodic_standard' },
  { id: 'spin_crystals_40', shortLabel: '40 ATM', label_vi: '40 ATM', color: '#0891b2', elc: 0, atm: 40, dust: 0 },
  { id: 'spin_pack_quantum', shortLabel: 'Gói VIP', label_vi: '1 Gói Lượng Tử', color: '#c026d3', elc: 0, atm: 0, dust: 0, pack: 'pack_quantum_premium' },
  { id: 'spin_jackpot', shortLabel: 'JACKPOT', label_vi: '500 ELC + 120 ATM', color: '#f59e0b', elc: 500, atm: 120, dust: 100, pack: 'pack_quantum_premium' },
];

interface DexFamilyMeta {
  family: ElementFamily;
  name_vi: string;
  shortTag: string;
  accent: string;
  rewardElc: number;
  rewardAtm: number;
  rewardDust: number;
  title_vi: string;
  fallbackTotal: number;
}

const DEX_FAMILIES: DexFamilyMeta[] = [
  { family: 'AlkaliMetal', name_vi: 'Kim Loại Kiềm', shortTag: 'Nhóm IA', accent: 'from-rose-500/20 to-orange-500/15 border-rose-400/35', rewardElc: 500, rewardAtm: 50, rewardDust: 200, title_vi: 'Bậc Thầy Kim Loại Kiềm', fallbackTotal: 6 },
  { family: 'AlkalineEarth', name_vi: 'Kiềm Thổ', shortTag: 'Nhóm IIA', accent: 'from-amber-500/20 to-yellow-500/15 border-amber-400/35', rewardElc: 500, rewardAtm: 50, rewardDust: 200, title_vi: 'Kiến Trúc Sư Kiềm Thổ', fallbackTotal: 6 },
  { family: 'TransitionMetal', name_vi: 'Kim Loại Chuyển Tiếp', shortTag: 'Khối d', accent: 'from-sky-500/20 to-blue-500/15 border-sky-400/35', rewardElc: 1500, rewardAtm: 50, rewardDust: 600, title_vi: 'Thống Soái Chuyển Tiếp', fallbackTotal: 38 },
  { family: 'PostTransition', name_vi: 'Sau Chuyển Tiếp', shortTag: 'Lưỡng Tính', accent: 'from-teal-500/20 to-emerald-500/15 border-teal-400/35', rewardElc: 600, rewardAtm: 50, rewardDust: 250, title_vi: 'Học Giả Lưỡng Tính', fallbackTotal: 11 },
  { family: 'Metalloid', name_vi: 'Á Kim', shortTag: 'Bán Dẫn', accent: 'from-lime-500/20 to-emerald-500/15 border-lime-400/35', rewardElc: 500, rewardAtm: 50, rewardDust: 200, title_vi: 'Kỹ Sư Bán Dẫn', fallbackTotal: 7 },
  { family: 'Nonmetal', name_vi: 'Phi Kim', shortTag: 'Sự Sống', accent: 'from-emerald-500/20 to-cyan-500/15 border-emerald-400/35', rewardElc: 600, rewardAtm: 50, rewardDust: 250, title_vi: 'Nhà Giả Kim Sự Sống', fallbackTotal: 7 },
  { family: 'Halogen', name_vi: 'Halogen', shortTag: 'Nhóm VIIA', accent: 'from-violet-500/20 to-fuchsia-500/15 border-violet-400/35', rewardElc: 550, rewardAtm: 50, rewardDust: 250, title_vi: 'Chúa Tể Halogen', fallbackTotal: 6 },
  { family: 'NobleGas', name_vi: 'Khí Hiếm', shortTag: 'Nhóm VIIIA', accent: 'from-cyan-500/20 to-indigo-500/15 border-cyan-400/35', rewardElc: 600, rewardAtm: 50, rewardDust: 300, title_vi: 'Hộ Vệ Khí Hiếm', fallbackTotal: 7 },
  { family: 'Lanthanide', name_vi: 'Họ Lantan', shortTag: 'Đất Hiếm', accent: 'from-indigo-500/20 to-purple-500/15 border-indigo-400/35', rewardElc: 1000, rewardAtm: 50, rewardDust: 450, title_vi: 'Chủ Nhân Đất Hiếm', fallbackTotal: 15 },
  { family: 'Actinide', name_vi: 'Họ Actini', shortTag: 'Phóng Xạ', accent: 'from-fuchsia-500/20 to-rose-500/15 border-fuchsia-400/40', rewardElc: 1200, rewardAtm: 50, rewardDust: 600, title_vi: 'Viện Sĩ Hạt Nhân', fallbackTotal: 15 },
];

interface RankLadderTier {
  id: string;
  name_vi: string;
  minElo: number;
  elc: number;
  atm: number;
  color: string;
}

const RANK_LADDER: RankLadderTier[] = [
  { id: 'Bronze', name_vi: 'Đồng (Cu-29)', minElo: 0, elc: 200, atm: 0, color: 'from-orange-800/40 to-amber-900/30 border-orange-500/35 text-orange-300' },
  { id: 'Silver', name_vi: 'Bạc (Ag-47)', minElo: 1100, elc: 400, atm: 50, color: 'from-slate-600/35 to-slate-800/30 border-slate-400/40 text-slate-200' },
  { id: 'Gold', name_vi: 'Vàng (Au-79)', minElo: 1300, elc: 700, atm: 120, color: 'from-amber-500/25 to-yellow-600/20 border-amber-400/45 text-amber-300' },
  { id: 'Platinum', name_vi: 'Bạch Kim (Pt-78)', minElo: 1500, elc: 1100, atm: 220, color: 'from-cyan-500/25 to-teal-600/20 border-cyan-400/45 text-cyan-200' },
  { id: 'Diamond', name_vi: 'Kim Cương (C-sp3)', minElo: 1750, elc: 1600, atm: 360, color: 'from-sky-500/25 to-indigo-600/25 border-sky-400/50 text-sky-200' },
  { id: 'MasterAlchemist', name_vi: 'Cao Thủ Giả Kim', minElo: 2000, elc: 2200, atm: 550, color: 'from-violet-500/25 to-fuchsia-600/20 border-violet-400/50 text-violet-200' },
  { id: 'GrandmasterChemist', name_vi: 'Đại Kiện Tướng Hóa Học', minElo: 2300, elc: 3000, atm: 800, color: 'from-rose-500/25 to-orange-500/20 border-rose-400/50 text-rose-200' },
  { id: 'LegendaryIsotope', name_vi: 'Đồng Vị Huyền Thoại', minElo: 2600, elc: 4500, atm: 1200, color: 'from-amber-400/30 via-rose-500/25 to-cyan-400/25 border-amber-300/60 text-amber-200' },
];

const FALLBACK_QUIZZES: CoreFlashLabQuestion[] = [
  { id: 'q01', prompt_vi: 'Cân bằng: __Na + __H2O → __NaOH + __H2', choices: ['2, 2, 2, 1', '1, 2, 1, 1', '2, 1, 2, 1', '1, 1, 1, 1'], correct_index: 0, explanation_vi: '2Na + 2H2O → 2NaOH + H2↑', difficulty: 1 },
  { id: 'q02', prompt_vi: 'Sản phẩm của HCl + NaOH là?', choices: ['NaCl + H2O', 'NaCl + H2', 'NaO + H2Cl', 'NaH + ClO'], correct_index: 0, explanation_vi: 'Trung hòa acid-base tạo muối + nước.', difficulty: 1 },
  { id: 'q03', prompt_vi: 'Kết tủa trắng từ AgNO3 + NaCl là?', choices: ['AgCl', 'NaNO3', 'Ag2O', 'Cl2'], correct_index: 0, explanation_vi: 'Ag⁺ + Cl⁻ → AgCl↓ trắng.', difficulty: 1 },
  { id: 'q04', prompt_vi: 'Cân bằng Nhiệt Nhôm: __Al + __Fe2O3 → __Al2O3 + __Fe', choices: ['2, 1, 1, 2', '1, 1, 1, 2', '4, 2, 2, 3', '2, 2, 1, 4'], correct_index: 0, explanation_vi: '2Al + Fe2O3 → Al2O3 + 2Fe (2500°C).', difficulty: 1 },
  { id: 'q05', prompt_vi: 'Nguyên tố có độ âm điện lớn nhất?', choices: ['Flo (F)', 'Oxi (O)', 'Clo (Cl)', 'Xesi (Cs)'], correct_index: 0, explanation_vi: 'Flo (Z=9) đạt Pauling 3.98.', difficulty: 1 },
  { id: 'q06', prompt_vi: 'Cân bằng Haber-Bosch: __N2 + __H2 → __NH3', choices: ['1, 3, 2', '1, 2, 2', '2, 3, 2', '1, 3, 1'], correct_index: 0, explanation_vi: 'N2 + 3H2 → 2NH3.', difficulty: 1 },
  { id: 'q07', prompt_vi: 'Kim loại duy nhất ở thể lỏng nhiệt độ phòng?', choices: ['Thủy ngân (Hg)', 'Gali (Ga)', 'Brom (Br)', 'Natri (Na)'], correct_index: 0, explanation_vi: 'Hg nóng chảy ở -38.83°C.', difficulty: 1 },
  { id: 'q08', prompt_vi: 'Acid nào ăn mòn được thủy tinh SiO2?', choices: ['HF', 'HCl', 'HBr', 'HI'], correct_index: 0, explanation_vi: '4HF + SiO2 → SiF4↑ + 2H2O.', difficulty: 2 },
];

const FALLBACK_QUESTS: QuestProgress[] = [
  { quest_id: 'daily_reactions_5', cadence: 'Daily', title_vi: 'Kích hoạt 5 phản ứng hóa học', metric_key: 'reactions_triggered', progress: 0, target: 5, reward_elc: 120, reward_dust: 30, reward_xp: 150, claimed: false },
  { quest_id: 'daily_tcg_win_2', cadence: 'Daily', title_vi: 'Thắng 2 trận Đấu Bài TCG', metric_key: 'tcg_wins', progress: 0, target: 2, reward_elc: 150, reward_dust: 40, reward_xp: 200, claimed: false },
  { quest_id: 'daily_flash_lab_1', cadence: 'Daily', title_vi: 'Flash Lab 30s đạt ≥ 5 câu đúng', metric_key: 'flash_lab_clears', progress: 0, target: 1, reward_elc: 100, reward_dust: 25, reward_xp: 120, claimed: false },
  { quest_id: 'daily_moba_1', cadence: 'Daily', title_vi: 'Hoàn thành 1 trận MOBA 2.5D', metric_key: 'moba_matches', progress: 0, target: 1, reward_elc: 150, reward_dust: 35, reward_xp: 180, claimed: false },
  { quest_id: 'weekly_fusion_5', cadence: 'Weekly', title_vi: 'Tổng hợp 5 Boss Fusion', metric_key: 'fusions_synthesized', progress: 0, target: 5, reward_elc: 450, reward_dust: 150, reward_xp: 600, claimed: false },
  { quest_id: 'weekly_tower_5', cadence: 'Weekly', title_vi: 'Vượt 5 tầng Tháp Lab', metric_key: 'tower_floors', progress: 0, target: 5, reward_elc: 500, reward_dust: 180, reward_xp: 700, claimed: false },
];

const FALLBACK_MILESTONES: QuestMilestoneView[] = [
  { threshold: 25, eligible: false, claimed: false, rewards: { elc: 100, atm: 0, atom_dust: 25 } },
  { threshold: 50, eligible: false, claimed: false, rewards: { elc: 200, atm: 15, atom_dust: 50 } },
  { threshold: 75, eligible: false, claimed: false, rewards: { elc: 350, atm: 30, atom_dust: 100 } },
  { threshold: 100, eligible: false, claimed: false, rewards: { elc: 600, atm: 75, atom_dust: 200 } },
];

function fmtNum(n: number): string {
  return new Intl.NumberFormat('vi-VN').format(n);
}

function getTodayUtcDateStr(): string {
  return new Date().toISOString().slice(0, 10);
}

/** Compute live countdown string `HH:MM:SS` to next `00:00 GMT+7`. */
function computeGmt7MidnightCountdown(): string {
  const nowUtcMs = Date.now();
  const offsetMs = 7 * 60 * 60 * 1000;
  const gmt7Ms = nowUtcMs + offsetMs;
  const msInDay = 24 * 60 * 60 * 1000;
  const remainingMs = msInDay - (gmt7Ms % msInDay);
  const totalSecs = Math.max(0, Math.floor(remainingMs / 1000));
  const h = String(Math.floor(totalSecs / 3600)).padStart(2, '0');
  const m = String(Math.floor((totalSecs % 3600) / 60)).padStart(2, '0');
  const s = String(totalSecs % 60).padStart(2, '0');
  return `${h}:${m}:${s}`;
}

export const EconomyHubTab: React.FC<EconomyHubTabProps> = ({
  user: controlledUser,
  onUserChange,
  onNavigate,
  onOpenShop,
  onRequireAuth,
}) => {
  const [user, setUser] = useState<PublicUser | null>(
    controlledUser ?? rustApiClient.getCachedUser(),
  );
  const [section, setSection] = useState<HubSection>('checkin');
  const [toast, setToast] = useState<HubToast | null>(null);

  // Check-in state
  const [checkinView, setCheckinView] = useState<'7d' | '30d'>('7d');
  const [checkingIn, setCheckingIn] = useState(false);

  // Quests state
  const [countdownGmt7, setCountdownGmt7] = useState(computeGmt7MidnightCountdown);
  const [quests, setQuests] = useState<QuestProgress[]>(FALLBACK_QUESTS);
  const [milestones, setMilestones] = useState<QuestMilestoneView[]>(FALLBACK_MILESTONES);
  const [completionPct, setCompletionPct] = useState(0);
  const [loadingQuests, setLoadingQuests] = useState(false);
  const [claimingQuestKey, setClaimingQuestKey] = useState<string | null>(null);

  // Flash Lab 30s Mini-Game state
  const [flashPhase, setFlashPhase] = useState<'idle' | 'playing' | 'submitting' | 'result'>('idle');
  const [flashSessionId, setFlashSessionId] = useState<string | null>(null);
  const [flashOfflineMode, setFlashOfflineMode] = useState(false);
  const [flashQuestions, setFlashQuestions] = useState<
    Array<FlashLabClientQuestion & { correct_index?: number; explanation_vi?: string }>
  >([]);
  const [flashIndex, setFlashIndex] = useState(0);
  const [flashAnswers, setFlashAnswers] = useState<FlashLabAnswerInput[]>([]);
  const [flashTimeLeft, setFlashTimeLeft] = useState(30);
  const [flashResult, setFlashResult] = useState<{
    correct: number;
    total: number;
    elc: number;
    dust: number;
    xp: number;
    graded: FlashLabGradedItem[];
    offline: boolean;
  } | null>(null);
  const flashSubmittedRef = useRef(false);

  // Daily Lucky Spin state
  const [wheelAngle, setWheelAngle] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const [spinPrize, setSpinPrize] = useState<{
    label: string;
    elc: number;
    atm: number;
    dust: number;
    cards: number;
  } | null>(null);

  // Periodic Dex state
  const [allElements, setAllElements] = useState<CoreElement[]>([]);
  const [claimingDex, setClaimingDex] = useState<ElementFamily | null>(null);

  // Rank & Leaderboard state
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [loadingLb, setLoadingLb] = useState(false);

  const pushToast = useCallback((kind: HubToast['kind'], text: string) => {
    const id = Date.now();
    setToast({ id, kind, text });
    setTimeout(() => {
      setToast((curr) => (curr?.id === id ? null : curr));
    }, 3600);
  }, []);

  useEffect(() => {
    if (controlledUser !== undefined) setUser(controlledUser);
  }, [controlledUser]);

  useEffect(() => {
    return rustApiClient.subscribeUser((u) => setUser(u));
  }, []);

  // GMT+7 Reset Countdown Clock
  useEffect(() => {
    const id = setInterval(() => {
      setCountdownGmt7(computeGmt7MidnightCountdown());
    }, 1000);
    return () => clearInterval(id);
  }, []);

  // Load 118 elements for Periodic Dex progress
  useEffect(() => {
    void rustApiClient
      .getElements()
      .then((res) => setAllElements(res.elements))
      .catch(() => {});
  }, []);

  const loadQuests = useCallback(async () => {
    if (!rustApiClient.getToken()) return;
    setLoadingQuests(true);
    try {
      const res = await rustApiClient.getQuests();
      setQuests(res.quests);
      setMilestones(res.milestones);
      setCompletionPct(res.completion_pct);
    } catch {
      // Keep fallback/current quests
    } finally {
      setLoadingQuests(false);
    }
  }, []);

  const loadLeaderboard = useCallback(async () => {
    setLoadingLb(true);
    try {
      const res = await rustApiClient.getLeaderboard(1, 10);
      setLeaderboard(res.entries);
    } catch {
      setLeaderboard([]);
    } finally {
      setLoadingLb(false);
    }
  }, []);

  useEffect(() => {
    if (section === 'quests') void loadQuests();
    if (section === 'rank') void loadLeaderboard();
  }, [section, loadQuests, loadLeaderboard]);

  // =========================================================================
  // 1. CHECK-IN HANDLER
  // =========================================================================
  const todayStr = getTodayUtcDateStr();
  const checkedInToday = user?.last_checkin_date === todayStr;
  const streak = user?.checkin_streak ?? 0;

  const handleCheckin = async () => {
    if (!rustApiClient.getToken()) {
      pushToast('info', 'Đăng nhập để điểm danh và nhận thưởng.');
      onRequireAuth?.();
      return;
    }
    setCheckingIn(true);
    soundManagerV4.playSfx('ui_click');
    try {
      const res = await rustApiClient.checkin();
      setUser(res.user);
      onUserChange?.(res.user);
      soundManagerV4.playSfx(
        res.rewards.bonus_cards.length > 0 ? 'pack_reveal_legendary' : 'coin_drop',
      );
      pushToast(
        'success',
        `Ngày ${res.streak}: +${fmtNum(res.rewards.elc)} ELC${
          res.rewards.atm > 0 ? ` +${res.rewards.atm} ATM` : ''
        }${res.rewards.bonus_cards.length > 0 ? ` +${res.rewards.bonus_cards.length} Thẻ` : ''}`,
      );
    } catch (err) {
      pushToast(
        'error',
        err instanceof RustApiError ? err.message : 'Điểm danh thất bại.',
      );
    } finally {
      setCheckingIn(false);
    }
  };

  // =========================================================================
  // 2. QUESTS & MILESTONE CHESTS HANDLERS
  // =========================================================================
  const claimableQuestsCount = useMemo(() => {
    const qReady = quests.filter((q) => !q.claimed && q.progress >= q.target).length;
    const mReady = milestones.filter((m) => m.eligible && !m.claimed).length;
    return qReady + mReady;
  }, [quests, milestones]);

  const handleClaimQuest = async (target: { quest_id?: string; milestone?: number }) => {
    if (!rustApiClient.getToken()) {
      onRequireAuth?.();
      return;
    }
    const key = target.quest_id ?? `ms_${target.milestone}`;
    setClaimingQuestKey(key);
    soundManagerV4.playSfx('ui_click');
    try {
      const res = await rustApiClient.claimQuest(target);
      setUser(res.user);
      onUserChange?.(res.user);
      soundManagerV4.playSfx('coin_drop');
      pushToast(
        'success',
        `Đã nhận +${fmtNum(res.rewards.elc)} ELC${
          res.rewards.atm ? ` +${res.rewards.atm} ATM` : ''
        } +${res.rewards.atom_dust} Bụi`,
      );
      void loadQuests();
    } catch (err) {
      pushToast(
        'error',
        err instanceof RustApiError ? err.message : 'Không thể nhận thưởng.',
      );
    } finally {
      setClaimingQuestKey(null);
    }
  };

  const handleClaimAllQuests = async () => {
    if (!rustApiClient.getToken()) {
      onRequireAuth?.();
      return;
    }
    setClaimingQuestKey('all');
    soundManagerV4.playSfx('ui_click');
    try {
      const res = await rustApiClient.claimAllQuests();
      setUser(res.user);
      onUserChange?.(res.user);
      soundManagerV4.playSfx('pack_reveal_legendary');
      pushToast(
        'success',
        `Nhận tất cả: +${fmtNum(res.rewards.elc)} ELC +${res.rewards.atm} ATM +${res.rewards.atom_dust} Bụi`,
      );
      void loadQuests();
    } catch (err) {
      pushToast(
        'error',
        err instanceof RustApiError ? err.message : 'Chưa có nhiệm vụ hoàn thành.',
      );
    } finally {
      setClaimingQuestKey(null);
    }
  };

  // =========================================================================
  // 3. FLASH LAB 30-SECOND MINI-GAME
  // =========================================================================
  const finishFlashLab = useCallback(
    async (answers: FlashLabAnswerInput[]) => {
      if (flashSubmittedRef.current) return;
      flashSubmittedRef.current = true;
      setFlashPhase('submitting');

      if (!flashOfflineMode && flashSessionId) {
        try {
          const res = await rustApiClient.submitFlashLab(flashSessionId, answers);
          setUser(res.user);
          onUserChange?.(res.user);
          setFlashResult({
            correct: res.correct_count,
            total: res.total_questions,
            elc: res.rewards.elc,
            dust: res.rewards.atom_dust,
            xp: res.rewards.xp,
            graded: res.graded,
            offline: false,
          });
          setFlashPhase('result');
          soundManagerV4.playSfx(res.correct_count >= 5 ? 'rank_up' : 'coin_drop');
          return;
        } catch (err) {
          pushToast(
            'info',
            err instanceof RustApiError ? err.message : 'Chuyển sang chấm điểm cục bộ.',
          );
        }
      }

      // Verified local/offline grading fallback
      let correct = 0;
      const graded: FlashLabGradedItem[] = answers.map((ans) => {
        const q = flashQuestions.find((item) => item.id === ans.question_id);
        const correctIdx = q?.correct_index ?? 0;
        const ok = ans.choice_index === correctIdx;
        if (ok) correct += 1;
        return {
          question_id: ans.question_id,
          correct: ok,
          correct_index: correctIdx,
          explanation_vi: q?.explanation_vi ?? '',
        };
      });

      setFlashResult({
        correct,
        total: flashQuestions.length,
        elc: correct * 25,
        dust: correct * 5,
        xp: correct * 20,
        graded,
        offline: true,
      });
      setFlashPhase('result');
      soundManagerV4.playSfx(correct >= 5 ? 'rank_up' : 'coin_drop');
    },
    [flashOfflineMode, flashSessionId, flashQuestions, onUserChange, pushToast],
  );

  // 30s live countdown timer
  useEffect(() => {
    if (flashPhase !== 'playing') return;
    if (flashTimeLeft <= 0) {
      void finishFlashLab(flashAnswers);
      return;
    }
    const timer = setTimeout(() => {
      setFlashTimeLeft((t) => Math.max(0, t - 1));
    }, 1000);
    return () => clearTimeout(timer);
  }, [flashPhase, flashTimeLeft, flashAnswers, finishFlashLab]);

  const startFlashLab = async () => {
    flashSubmittedRef.current = false;
    setFlashAnswers([]);
    setFlashIndex(0);
    setFlashResult(null);
    setFlashTimeLeft(30);
    soundManagerV4.playSfx('ui_click');

    if (rustApiClient.getToken()) {
      try {
        const res = await rustApiClient.startFlashLab();
        setFlashSessionId(res.session_id);
        setFlashOfflineMode(false);
        setFlashQuestions(res.questions);
        setFlashTimeLeft(res.duration_secs || 30);
        setFlashPhase('playing');
        return;
      } catch {
        // Graceful fallback to WASM/local bank
      }
    }

    // Offline / Guest WASM Quiz Bank
    try {
      const catalog = await wasmBridge.getCoreCatalog();
      const pool =
        catalog.flashLabQuizzes.length >= 8
          ? [...catalog.flashLabQuizzes]
          : [...FALLBACK_QUIZZES];
      for (let i = pool.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [pool[i], pool[j]] = [pool[j], pool[i]];
      }
      setFlashSessionId(null);
      setFlashOfflineMode(true);
      setFlashQuestions(pool.slice(0, 8));
      setFlashPhase('playing');
    } catch {
      setFlashSessionId(null);
      setFlashOfflineMode(true);
      setFlashQuestions(FALLBACK_QUIZZES);
      setFlashPhase('playing');
    }
  };

  const handleSelectFlashAnswer = (choiceIdx: number) => {
    if (flashPhase !== 'playing') return;
    const q = flashQuestions[flashIndex];
    if (!q) return;
    soundManagerV4.playSfx('card_place');

    const nextAnswers: FlashLabAnswerInput[] = [
      ...flashAnswers,
      { question_id: q.id, choice_index: choiceIdx },
    ];
    setFlashAnswers(nextAnswers);

    if (flashIndex + 1 >= flashQuestions.length) {
      void finishFlashLab(nextAnswers);
    } else {
      setFlashIndex((i) => i + 1);
    }
  };

  // =========================================================================
  // 4. DAILY LUCKY SPIN
  // =========================================================================
  const spunToday = user?.last_spin_date === todayStr;

  const handleDailySpin = async () => {
    if (spinning) return;
    if (!rustApiClient.getToken()) {
      pushToast('info', 'Đăng nhập để quay Vòng Quay Nguyên Tố miễn phí.');
      onRequireAuth?.();
      return;
    }

    setSpinning(true);
    setSpinPrize(null);
    soundManagerV4.playSfx('chain_link');

    try {
      const res = await rustApiClient.dailySpin();
      const sliceIdx = Math.max(
        0,
        SPIN_SLICES.findIndex((s) => s.id === res.slice.id),
      );
      const sliceArc = 360 / SPIN_SLICES.length;
      const targetCenterDeg = sliceIdx * sliceArc + sliceArc / 2;
      // Rotate so targetCenterDeg aligns with pointer at 0deg (top)
      const desiredMod = (360 - targetCenterDeg) % 360;
      const currentMod = ((wheelAngle % 360) + 360) % 360;
      const delta = (desiredMod - currentMod + 360) % 360;
      const nextAngle = wheelAngle + 5 * 360 + delta;
      setWheelAngle(nextAngle);

      setTimeout(() => {
        setSpinning(false);
        setUser(res.user);
        onUserChange?.(res.user);
        setSpinPrize({
          label: res.slice.label_vi,
          elc: res.rewards.elc,
          atm: res.rewards.atm,
          dust: res.rewards.atom_dust,
          cards: res.rewards.bonus_cards.length,
        });
        soundManagerV4.playSfx(
          res.slice.id === 'spin_jackpot' || res.rewards.bonus_cards.length > 0
            ? 'pack_reveal_legendary'
            : 'coin_drop',
        );
      }, 3600);
    } catch (err) {
      setSpinning(false);
      pushToast(
        'error',
        err instanceof RustApiError ? err.message : 'Hôm nay bạn đã quay rồi.',
      );
    }
  };

  // =========================================================================
  // 5. PERIODIC DEX FAMILY MILESTONES
  // =========================================================================
  const dexProgressRows = useMemo(() => {
    const unlockedSet = new Set(user?.unlocked_elements ?? []);
    const claimedSet = new Set(user?.claimed_dex_groups ?? []);

    return DEX_FAMILIES.map((meta) => {
      const elems = allElements.filter((e) => e.family === meta.family);
      const total = elems.length > 0 ? elems.length : meta.fallbackTotal;
      const unlocked =
        elems.length > 0
          ? elems.filter((e) => unlockedSet.has(e.atomic_number)).length
          : 0;
      const claimed = claimedSet.has(meta.family);
      const eligible = total > 0 && unlocked >= total && !claimed;
      return { ...meta, total, unlocked, claimed, eligible };
    });
  }, [allElements, user]);

  const handleClaimDex = async (family: ElementFamily) => {
    if (!rustApiClient.getToken()) {
      onRequireAuth?.();
      return;
    }
    setClaimingDex(family);
    soundManagerV4.playSfx('ui_click');
    try {
      const res = await rustApiClient.claimDexGroup(family);
      setUser(res.user);
      onUserChange?.(res.user);
      soundManagerV4.playSfx('pack_reveal_legendary');
      pushToast(
        'success',
        `Mở khóa "${res.unlocked_title_vi}" (+${fmtNum(res.rewards.elc)} ELC +${res.rewards.atm} ATM)`,
      );
    } catch (err) {
      pushToast(
        'error',
        err instanceof RustApiError ? err.message : 'Chưa đủ nguyên tố trong họ này.',
      );
    } finally {
      setClaimingDex(null);
    }
  };

  // =========================================================================
  // 6. RANK LADDER CALCULATION
  // =========================================================================
  const playerElo = user?.rank_mmr ?? 1000;
  const currentRankIndex = useMemo(() => {
    let idx = 0;
    for (let i = 0; i < RANK_LADDER.length; i++) {
      if (playerElo >= RANK_LADDER[i].minElo) idx = i;
    }
    return idx;
  }, [playerElo]);

  const currentRank = RANK_LADDER[currentRankIndex];
  const nextRank = RANK_LADDER[currentRankIndex + 1] ?? null;
  const rankProgressPct = nextRank
    ? Math.min(
        100,
        Math.max(
          0,
          Math.round(
            ((playerElo - currentRank.minElo) /
              Math.max(1, nextRank.minElo - currentRank.minElo)) *
              100,
          ),
        ),
      )
    : 100;

  const navTabs: Array<{
    key: HubSection;
    label: string;
    icon: React.ReactNode;
    badge?: string | number;
  }> = [
    {
      key: 'checkin',
      label: 'Điểm Danh',
      icon: <Calendar className="h-4 w-4 shrink-0" />,
      badge: !checkedInToday ? '!' : undefined,
    },
    {
      key: 'quests',
      label: 'Nhiệm Vụ',
      icon: <ScrollText className="h-4 w-4 shrink-0" />,
      badge: claimableQuestsCount > 0 ? claimableQuestsCount : undefined,
    },
    {
      key: 'flashlab',
      label: 'Flash Lab 30s',
      icon: <Zap className="h-4 w-4 shrink-0" />,
    },
    {
      key: 'spin',
      label: 'Vòng Quay',
      icon: <Dices className="h-4 w-4 shrink-0" />,
      badge: !spunToday ? 'FREE' : undefined,
    },
    {
      key: 'dex',
      label: 'Bảng Tuần Hoàn',
      icon: <BookOpen className="h-4 w-4 shrink-0" />,
    },
    {
      key: 'rank',
      label: 'Xếp Hạng',
      icon: <Trophy className="h-4 w-4 shrink-0" />,
    },
  ];

  const activeFlashQuestion = flashQuestions[flashIndex];

  return (
    <section className="w-full max-w-7xl mx-auto px-3 sm:px-5 py-4 space-y-4 overflow-x-hidden">
      {/* Toast */}
      {toast && (
        <div
          role="status"
          className={`fixed bottom-4 right-4 left-4 sm:left-auto sm:max-w-sm z-50 flex items-center gap-2.5 rounded-2xl border px-4 py-3 text-xs font-bold shadow-2xl backdrop-blur-md animate-fadeIn ${
            toast.kind === 'error'
              ? 'border-rose-400/50 bg-rose-950/95 text-rose-100'
              : toast.kind === 'success'
                ? 'border-emerald-400/50 bg-emerald-950/95 text-emerald-100'
                : 'border-cyan-400/50 bg-slate-900/95 text-cyan-100'
          }`}
        >
          {toast.kind === 'error' ? (
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
          ) : (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
          )}
          <span className="min-w-0 break-words">{toast.text}</span>
        </div>
      )}

      {/* Top Hub Header + Live Balances */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-slate-900/85 p-3.5 sm:p-4">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-amber-400/40 bg-gradient-to-br from-amber-500/20 to-cyan-500/20 text-amber-300">
            <Coins className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h1 className="text-lg sm:text-xl font-extrabold text-white leading-snug">
              Trung Tâm Kinh Tế
            </h1>
            <p className="text-xs text-slate-400">
              10 Nguồn Thu ELC · ATM · Bụi Nguyên Tử
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 font-mono text-xs font-extrabold tabular-nums">
          <span className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-amber-200">
            <Coins className="h-4 w-4 text-amber-300" />
            {fmtNum(user?.elc ?? 0)} ELC
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-500/30 bg-cyan-500/10 px-3 py-2 text-cyan-200">
            <Atom className="h-4 w-4 text-cyan-300" />
            {fmtNum(user?.atm ?? 0)} ATM
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-xl border border-violet-500/30 bg-violet-500/10 px-3 py-2 text-violet-200">
            <Sparkles className="h-4 w-4 text-violet-300" />
            {fmtNum(user?.atom_dust ?? 0)} Bụi
          </span>
        </div>
      </div>

      {/* Section Navigation */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {navTabs.map((t) => {
          const active = section === t.key;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => {
                soundManagerV4.playSfx('ui_click');
                setSection(t.key);
              }}
              className={`flex min-h-[44px] shrink-0 items-center gap-2 rounded-xl border px-3.5 text-xs sm:text-sm font-extrabold transition ${
                active
                  ? 'border-cyan-400/70 bg-cyan-500 text-slate-950 shadow-md shadow-cyan-500/20'
                  : 'border-slate-800 bg-slate-900/75 text-slate-300 hover:border-slate-700 hover:text-white'
              }`}
            >
              {t.icon}
              <span>{t.label}</span>
              {t.badge !== undefined && (
                <span
                  className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] font-black ${
                    active
                      ? 'bg-slate-950 text-amber-300'
                      : 'bg-amber-400 text-slate-950'
                  }`}
                >
                  {t.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* ================================================================
          1. ĐIỂM DANH 7 / 30 NGÀY
      ================================================================ */}
      {section === 'checkin' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-400/35 bg-gradient-to-r from-amber-500/10 via-slate-900 to-slate-900 p-4">
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-400/20 border border-amber-400/45 font-mono text-lg font-black text-amber-300 tabular-nums">
                {streak}
              </div>
              <div>
                <h2 className="text-base font-extrabold text-white leading-snug">
                  Chuỗi Điểm Danh {streak} Ngày
                </h2>
                <p className="text-xs text-amber-200/80">
                  Ngày 7 nhận Gói Huyền Thoại + 100 ATM
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex rounded-xl bg-slate-950 p-1 border border-slate-800 text-xs font-extrabold">
                <button
                  type="button"
                  onClick={() => setCheckinView('7d')}
                  className={`min-h-[36px] rounded-lg px-3 ${
                    checkinView === '7d'
                      ? 'bg-cyan-500 text-slate-950'
                      : 'text-slate-400'
                  }`}
                >
                  7 Ngày
                </button>
                <button
                  type="button"
                  onClick={() => setCheckinView('30d')}
                  className={`min-h-[36px] rounded-lg px-3 ${
                    checkinView === '30d'
                      ? 'bg-cyan-500 text-slate-950'
                      : 'text-slate-400'
                  }`}
                >
                  30 Ngày
                </button>
              </div>

              <button
                type="button"
                disabled={checkedInToday || checkingIn}
                onClick={() => void handleCheckin()}
                className={`flex min-h-[44px] items-center gap-2 rounded-xl px-5 text-xs font-extrabold transition ${
                  checkedInToday
                    ? 'border border-emerald-400/40 bg-emerald-500/15 text-emerald-300 cursor-default'
                    : 'bg-gradient-to-r from-amber-400 to-orange-400 text-slate-950 shadow-lg shadow-amber-500/20 hover:brightness-110'
                }`}
              >
                {checkingIn ? (
                  <RefreshCw className="h-4 w-4 animate-spin" />
                ) : checkedInToday ? (
                  <CheckCircle2 className="h-4 w-4" />
                ) : (
                  <Gift className="h-4 w-4" />
                )}
                <span>{checkedInToday ? 'Đã Điểm Danh' : 'Điểm Danh Ngay'}</span>
              </button>
            </div>
          </div>

          {checkinView === '7d' ? (
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
              {CHECKIN_7_DAYS.map((d) => {
                const cycleDay = streak > 0 ? ((streak - 1) % 7) + 1 : 0;
                const claimed = d.day <= cycleDay && streak > 0;
                const isNext = !checkedInToday && d.day === (cycleDay % 7) + 1;
                const isDay7 = d.day === 7;

                return (
                  <div
                    key={d.day}
                    className={`relative flex flex-col justify-between rounded-2xl border p-3.5 text-center transition ${
                      isDay7
                        ? 'col-span-2 sm:col-span-2 lg:col-span-1 border-amber-400/65 bg-gradient-to-b from-amber-500/20 via-slate-900 to-slate-950 shadow-[0_0_24px_rgba(251,191,36,0.18)]'
                        : isNext
                          ? 'border-cyan-400/70 bg-cyan-500/10'
                          : claimed
                            ? 'border-emerald-500/35 bg-emerald-500/5 opacity-80'
                            : 'border-slate-800 bg-slate-900/80'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[11px] font-mono font-bold">
                      <span className={isDay7 ? 'text-amber-300' : 'text-slate-400'}>
                        Ngày {d.day}
                      </span>
                      {claimed && (
                        <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                      )}
                      {isNext && (
                        <span className="h-2 w-2 rounded-full bg-cyan-400 animate-ping" />
                      )}
                    </div>

                    <div className="my-3 flex flex-col items-center gap-1">
                      {d.pack ? (
                        <Crown
                          className={`h-7 w-7 ${
                            isDay7 ? 'text-amber-300' : 'text-cyan-300'
                          }`}
                        />
                      ) : (
                        <Coins className="h-6 w-6 text-amber-300" />
                      )}
                      <span className="font-mono text-sm font-black tabular-nums text-white">
                        +{d.elc} ELC
                      </span>
                      {d.atm > 0 && (
                        <span className="font-mono text-[11px] font-bold text-cyan-300">
                          +{d.atm} ATM
                        </span>
                      )}
                      <span className="font-mono text-[10px] text-violet-300">
                        +{d.dust} Bụi
                      </span>
                    </div>

                    {d.pack && (
                      <span
                        className={`rounded-lg px-2 py-1 text-[10px] font-extrabold ${
                          isDay7
                            ? 'bg-amber-400 text-slate-950'
                            : 'bg-cyan-500/20 text-cyan-200'
                        }`}
                      >
                        {d.pack}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-6 gap-2.5">
              {CHECKIN_30_DAYS.map((d) => {
                const cycle30 = streak > 0 ? ((streak - 1) % 30) + 1 : 0;
                const claimed = d.day <= cycle30 && streak > 0;
                const milestone = Boolean(d.pack);
                return (
                  <div
                    key={d.day}
                    className={`rounded-xl border p-2.5 text-center font-mono ${
                      d.day === 30
                        ? 'border-amber-400/65 bg-amber-500/15'
                        : milestone
                          ? 'border-cyan-400/40 bg-cyan-500/10'
                          : claimed
                            ? 'border-emerald-500/35 bg-emerald-500/5 opacity-75'
                            : 'border-slate-800 bg-slate-900/75'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[10px] text-slate-400">
                      <span>N{d.day}</span>
                      {claimed && (
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                      )}
                    </div>
                    <div className="mt-1 text-xs font-black tabular-nums text-amber-200">
                      +{d.elc} ELC
                    </div>
                    {d.atm > 0 && (
                      <div className="text-[10px] font-bold text-cyan-300">
                        +{d.atm} ATM
                      </div>
                    )}
                    {d.pack && (
                      <div className="mt-1 truncate rounded bg-slate-950/70 px-1 py-0.5 text-[9px] font-bold text-white">
                        {d.pack}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ================================================================
          2. NHIỆM VỤ NGÀY & TUẦN + 4 RƯƠNG MỐC 25/50/75/100%
      ================================================================ */}
      {section === 'quests' && (
        <div className="space-y-4">
          {/* Reset Timer + 4 Milestone Chests Bar */}
          <div className="rounded-2xl border border-slate-800 bg-slate-900/90 p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-mono">
                <Clock className="h-4 w-4 text-cyan-400" />
                <span className="text-slate-400">Làm mới 00:00 GMT+7:</span>
                <span className="rounded-lg bg-slate-950 border border-slate-800 px-2 py-0.5 font-black tabular-nums text-cyan-300">
                  {countdownGmt7}
                </span>
              </div>

              <button
                type="button"
                disabled={claimableQuestsCount === 0 || claimingQuestKey !== null}
                onClick={() => void handleClaimAllQuests()}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-400 to-orange-400 px-4 text-xs font-extrabold text-slate-950 hover:brightness-110 disabled:opacity-40 transition"
              >
                <CheckCheck className="h-4 w-4" />
                <span>Nhận Tất Cả ({claimableQuestsCount})</span>
              </button>
            </div>

            {/* Progress Bar */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs font-mono font-bold">
                <span className="text-slate-300">Tiến Độ Mốc Rương</span>
                <span className="text-amber-300 tabular-nums">{completionPct}%</span>
              </div>
              <div className="h-2.5 w-full rounded-full bg-slate-800 overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-cyan-400 via-amber-400 to-emerald-400 transition-all duration-300"
                  style={{ width: `${completionPct}%` }}
                />
              </div>

              {/* 4 Milestone Chests */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
                {milestones.map((ms) => {
                  const canClaim = ms.eligible && !ms.claimed;
                  return (
                    <button
                      key={ms.threshold}
                      type="button"
                      disabled={!canClaim || claimingQuestKey !== null}
                      onClick={() =>
                        void handleClaimQuest({ milestone: ms.threshold })
                      }
                      className={`rounded-xl border p-3 text-left transition ${
                        ms.claimed
                          ? 'border-emerald-500/35 bg-emerald-500/10 opacity-75'
                          : canClaim
                            ? 'border-amber-400 bg-amber-500/20 shadow-[0_0_20px_rgba(251,191,36,0.2)] animate-pulse'
                            : 'border-slate-800 bg-slate-950/75 opacity-80'
                      }`}
                    >
                      <div className="flex items-center justify-between text-xs font-mono font-black">
                        <span className="text-white">Rương {ms.threshold}%</span>
                        {ms.claimed ? (
                          <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                        ) : (
                          <Gift
                            className={`h-4 w-4 ${
                              canClaim ? 'text-amber-300' : 'text-slate-500'
                            }`}
                          />
                        )}
                      </div>
                      <div className="mt-1.5 flex flex-wrap gap-1.5 font-mono text-[10px] font-bold tabular-nums">
                        <span className="text-amber-300">+{ms.rewards.elc} ELC</span>
                        {ms.rewards.atm > 0 && (
                          <span className="text-cyan-300">+{ms.rewards.atm} ATM</span>
                        )}
                        <span className="text-violet-300">+{ms.rewards.atom_dust} Bụi</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Quest List */}
          {loadingQuests ? (
            <div className="py-8 text-center text-xs font-mono text-cyan-300">
              Đang nạp nhiệm vụ...
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {quests.map((q) => {
                const pct = Math.min(100, Math.round((q.progress / Math.max(1, q.target)) * 100));
                const ready = !q.claimed && q.progress >= q.target;

                return (
                  <article
                    key={q.quest_id}
                    className={`rounded-2xl border p-4 flex flex-col justify-between gap-3 ${
                      q.claimed
                        ? 'border-slate-800 bg-slate-900/50 opacity-70'
                        : ready
                          ? 'border-emerald-400/50 bg-emerald-950/20'
                          : 'border-slate-800 bg-slate-900/85'
                    }`}
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                            q.cadence === 'Daily'
                              ? 'bg-cyan-500/15 text-cyan-300 border border-cyan-400/35'
                              : 'bg-violet-500/15 text-violet-300 border border-violet-400/35'
                          }`}
                        >
                          {q.cadence === 'Daily' ? 'Ngày' : 'Tuần'}
                        </span>
                        <span className="font-mono text-xs font-black tabular-nums text-white">
                          {q.progress}/{q.target}
                        </span>
                      </div>

                      <h3 className="text-sm font-extrabold text-white leading-snug">
                        {q.title_vi}
                      </h3>

                      <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-cyan-400 to-emerald-400"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <div className="flex flex-wrap gap-2 font-mono text-[11px] font-bold tabular-nums">
                        <span className="text-amber-300">+{q.reward_elc} ELC</span>
                        <span className="text-violet-300">+{q.reward_dust} Bụi</span>
                        <span className="text-cyan-300">+{q.reward_xp} XP</span>
                      </div>

                      {q.claimed ? (
                        <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-400">
                          <CheckCircle2 className="h-4 w-4" />
                          Xong
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={!ready || claimingQuestKey !== null}
                          onClick={() =>
                            void handleClaimQuest({ quest_id: q.quest_id })
                          }
                          className={`min-h-[38px] rounded-xl px-3.5 text-xs font-extrabold transition ${
                            ready
                              ? 'bg-emerald-400 text-slate-950 hover:brightness-110'
                              : 'border border-slate-800 bg-slate-950 text-slate-500 cursor-not-allowed'
                          }`}
                        >
                          Nhận
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ================================================================
          3. PHÒNG LAB TIA CHỚP 30 GIÂY (PLAYABLE MINI-GAME)
      ================================================================ */}
      {section === 'flashlab' && (
        <div className="max-w-2xl mx-auto rounded-3xl border border-cyan-500/35 bg-gradient-to-b from-[#0E1B2E] via-slate-900 to-slate-950 p-5 sm:p-6 shadow-2xl space-y-5">
          {flashPhase === 'idle' && (
            <div className="text-center space-y-4 py-4">
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl border border-amber-400/50 bg-amber-400/15 text-amber-300">
                <Zap className="h-8 w-8" />
              </div>
              <div className="space-y-1">
                <h2 className="text-xl font-extrabold text-white leading-snug">
                  Phòng Lab Tia Chớp 30 Giây
                </h2>
                <p className="text-xs text-slate-400">
                  8 câu cân bằng phương trình & phản ứng · +25 ELC mỗi câu đúng
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2 font-mono text-xs font-bold">
                <span className="rounded-xl border border-amber-400/35 bg-amber-500/10 px-3 py-1.5 text-amber-300">
                  Tối đa +200 ELC
                </span>
                <span className="rounded-xl border border-violet-400/35 bg-violet-500/10 px-3 py-1.5 text-violet-300">
                  +40 Bụi
                </span>
                <span className="rounded-xl border border-cyan-400/35 bg-cyan-500/10 px-3 py-1.5 text-cyan-300">
                  30 Giây
                </span>
              </div>
              <button
                type="button"
                onClick={() => void startFlashLab()}
                className="inline-flex min-h-[48px] items-center gap-2 rounded-2xl bg-gradient-to-r from-amber-400 to-orange-400 px-7 text-sm font-black text-slate-950 shadow-lg shadow-amber-500/25 hover:brightness-110 transition"
              >
                <Play className="h-4 w-4 fill-current" />
                <span>Bắt Đầu 30 Giây</span>
              </button>
            </div>
          )}

          {flashPhase === 'playing' && activeFlashQuestion && (
            <div className="space-y-4 animate-fadeIn">
              {/* Timer + Counter */}
              <div className="flex items-center justify-between gap-3">
                <span className="rounded-xl bg-slate-950 border border-slate-800 px-3 py-1.5 font-mono text-xs font-extrabold text-cyan-300 tabular-nums">
                  Câu {flashIndex + 1}/{flashQuestions.length}
                </span>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 font-mono text-sm font-black tabular-nums ${
                    flashTimeLeft <= 10
                      ? 'border-rose-400/60 bg-rose-500/20 text-rose-200 animate-pulse'
                      : 'border-amber-400/45 bg-amber-500/15 text-amber-200'
                  }`}
                >
                  <Timer className="h-4 w-4" />
                  {flashTimeLeft}s
                </span>
              </div>

              {/* Time Progress Bar */}
              <div className="h-2 w-full rounded-full bg-slate-800 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-1000 linear ${
                    flashTimeLeft <= 10
                      ? 'bg-rose-500'
                      : 'bg-gradient-to-r from-cyan-400 to-amber-400'
                  }`}
                  style={{ width: `${Math.round((flashTimeLeft / 30) * 100)}%` }}
                />
              </div>

              {/* Question Card */}
              <div className="rounded-2xl border border-slate-700/80 bg-slate-950/85 p-4 sm:p-5">
                <div className="flex items-center justify-between text-[11px] font-mono text-slate-400 mb-2">
                  <span>Độ khó {'★'.repeat(activeFlashQuestion.difficulty)}</span>
                  {flashOfflineMode && <span>Chế độ Luyện Tập</span>}
                </div>
                <p className="text-base sm:text-lg font-extrabold text-white leading-relaxed">
                  {activeFlashQuestion.prompt_vi}
                </p>
              </div>

              {/* 4 Choices */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {activeFlashQuestion.choices.map((choice, idx) => (
                  <button
                    key={`${activeFlashQuestion.id}-${idx}`}
                    type="button"
                    onClick={() => handleSelectFlashAnswer(idx)}
                    className="flex min-h-[54px] items-center gap-3 rounded-2xl border border-slate-700 bg-slate-900/90 px-4 py-3 text-left text-sm font-bold text-white hover:border-cyan-400 hover:bg-cyan-500/15 transition"
                  >
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-slate-800 font-mono text-xs font-black text-cyan-300">
                      {String.fromCharCode(65 + idx)}
                    </span>
                    <span className="min-w-0 break-words leading-snug">
                      {choice}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {flashPhase === 'submitting' && (
            <div className="py-12 flex flex-col items-center gap-3 text-xs font-mono text-cyan-300">
              <RefreshCw className="h-6 w-6 animate-spin" />
              <span>Đang chấm điểm phản ứng...</span>
            </div>
          )}

          {flashPhase === 'result' && flashResult && (
            <div className="space-y-4 animate-fadeIn">
              <div className="text-center space-y-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/40 bg-emerald-500/15 px-3 py-1 font-mono text-xs font-black text-emerald-300">
                  {flashResult.correct}/{flashResult.total} CÂU ĐÚNG
                </span>
                <h2 className="text-xl font-extrabold text-white">
                  {flashResult.correct >= 5 ? 'Hoàn Thành Xuất Sắc!' : 'Hoàn Thành Phiên Lab'}
                </h2>
                <div className="flex flex-wrap justify-center gap-2 font-mono text-xs font-extrabold tabular-nums">
                  <span className="rounded-xl bg-amber-500/15 border border-amber-400/40 px-3 py-1.5 text-amber-300">
                    +{fmtNum(flashResult.elc)} ELC
                  </span>
                  <span className="rounded-xl bg-violet-500/15 border border-violet-400/40 px-3 py-1.5 text-violet-300">
                    +{flashResult.dust} Bụi
                  </span>
                  <span className="rounded-xl bg-cyan-500/15 border border-cyan-400/40 px-3 py-1.5 text-cyan-300">
                    +{flashResult.xp} XP
                  </span>
                </div>
                {flashResult.offline && (
                  <p className="text-[11px] text-slate-400">
                    Đăng nhập để cộng thưởng trực tiếp vào tài khoản máy chủ.
                  </p>
                )}
              </div>

              {/* Review Answers */}
              {flashResult.graded.length > 0 && (
                <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                  {flashResult.graded.map((g, idx) => (
                    <div
                      key={`${g.question_id}-${idx}`}
                      className={`rounded-xl border px-3 py-2 text-xs ${
                        g.correct
                          ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-100'
                          : 'border-rose-500/30 bg-rose-500/10 text-rose-100'
                      }`}
                    >
                      <div className="font-bold">
                        #{idx + 1}: {g.correct ? 'Đúng' : 'Sai'} · {g.explanation_vi}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="flex justify-center">
                <button
                  type="button"
                  onClick={() => void startFlashLab()}
                  className="inline-flex min-h-[46px] items-center gap-2 rounded-2xl bg-cyan-500 px-6 text-sm font-extrabold text-slate-950 hover:brightness-110 transition"
                >
                  <RotateCcw className="h-4 w-4" />
                  <span>Chơi Lại 30 Giây</span>
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ================================================================
          4. VÒNG QUAY NGUYÊN TỐ HẰNG NGÀY (DAILY LUCKY SPIN)
      ================================================================ */}
      {section === 'spin' && (
        <div className="max-w-3xl mx-auto rounded-3xl border border-cyan-500/30 bg-slate-900/90 p-5 sm:p-6 flex flex-col md:flex-row items-center gap-6">
          {/* Animated SVG Lucky Wheel */}
          <div className="relative shrink-0 flex flex-col items-center">
            {/* Pointer Triangle */}
            <div
              className="z-20 -mb-3 h-0 w-0 border-l-[12px] border-r-[12px] border-t-[22px] border-l-transparent border-r-transparent border-t-amber-400 drop-shadow-[0_4px_10px_rgba(251,191,36,0.7)]"
              aria-hidden="true"
            />
            <div className="relative h-64 w-64 sm:h-72 sm:w-72 rounded-full p-1.5 bg-gradient-to-tr from-cyan-400 via-amber-400 to-fuchsia-500 shadow-[0_0_40px_rgba(56,189,248,0.28)]">
              <svg
                viewBox="0 0 200 200"
                className="h-full w-full rounded-full bg-slate-950"
                style={{
                  transform: `rotate(${wheelAngle}deg)`,
                  transition: spinning
                    ? 'transform 3600ms cubic-bezier(0.16, 1, 0.22, 1)'
                    : 'none',
                }}
              >
                {SPIN_SLICES.map((slice, idx) => {
                  const n = SPIN_SLICES.length;
                  const startDeg = idx * (360 / n) - 90;
                  const endDeg = (idx + 1) * (360 / n) - 90;
                  const midDeg = (startDeg + endDeg) / 2;
                  const toRad = (d: number) => (d * Math.PI) / 180;
                  const x1 = 100 + 98 * Math.cos(toRad(startDeg));
                  const y1 = 100 + 98 * Math.sin(toRad(startDeg));
                  const x2 = 100 + 98 * Math.cos(toRad(endDeg));
                  const y2 = 100 + 98 * Math.sin(toRad(endDeg));
                  const tx = 100 + 62 * Math.cos(toRad(midDeg));
                  const ty = 100 + 62 * Math.sin(toRad(midDeg));

                  return (
                    <g key={slice.id}>
                      <path
                        d={`M 100 100 L ${x1} ${y1} A 98 98 0 0 1 ${x2} ${y2} Z`}
                        fill={slice.color}
                        stroke="#090D16"
                        strokeWidth="1.5"
                      />
                      <text
                        x={tx}
                        y={ty}
                        fill="#FFFFFF"
                        fontSize="8.5"
                        fontWeight="800"
                        textAnchor="middle"
                        dominantBaseline="middle"
                        transform={`rotate(${midDeg + 90}, ${tx}, ${ty})`}
                      >
                        {slice.shortLabel}
                      </text>
                    </g>
                  );
                })}
                <circle
                  cx="100"
                  cy="100"
                  r="19"
                  fill="#0B1120"
                  stroke="#FBBF24"
                  strokeWidth="3"
                />
                <text
                  x="100"
                  y="101"
                  fill="#FDE047"
                  fontSize="9"
                  fontWeight="900"
                  textAnchor="middle"
                  dominantBaseline="middle"
                >
                  SPIN
                </text>
              </svg>
            </div>
          </div>

          {/* Spin Controls & Prize Box */}
          <div className="flex-1 min-w-0 space-y-4 text-center md:text-left">
            <div>
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/15 border border-amber-400/40 px-2.5 py-0.5 font-mono text-[11px] font-black text-amber-300">
                1 LƯỢT MIỄN PHÍ / NGÀY
              </span>
              <h2 className="mt-2 text-xl font-extrabold text-white leading-snug">
                Vòng Quay Nguyên Tố
              </h2>
              <p className="mt-1 text-xs text-slate-400">
                Cơ hội trúng JACKPOT 500 ELC + 120 ATM + Gói Đồng Vị Lượng Tử.
              </p>
            </div>

            <button
              type="button"
              disabled={spinning || spunToday}
              onClick={() => void handleDailySpin()}
              className={`inline-flex min-h-[48px] w-full sm:w-auto items-center justify-center gap-2 rounded-2xl px-7 text-sm font-black transition ${
                spunToday
                  ? 'border border-emerald-400/40 bg-emerald-500/15 text-emerald-300 cursor-default'
                  : 'bg-gradient-to-r from-amber-400 via-orange-400 to-rose-400 text-slate-950 shadow-lg shadow-amber-500/25 hover:brightness-110 disabled:opacity-50'
              }`}
            >
              {spinning ? (
                <RefreshCw className="h-4 w-4 animate-spin" />
              ) : (
                <Dices className="h-4 w-4" />
              )}
              <span>
                {spinning
                  ? 'Đang Quay...'
                  : spunToday
                    ? 'Hôm Nay Đã Quay'
                    : 'Quay Miễn Phí'}
              </span>
            </button>

            {spinPrize && (
              <div className="rounded-2xl border border-emerald-400/45 bg-emerald-500/15 p-3.5 space-y-1.5 animate-fadeIn">
                <div className="text-xs font-extrabold text-emerald-200">
                  Trúng Thưởng: {spinPrize.label}
                </div>
                <div className="flex flex-wrap justify-center md:justify-start gap-2 font-mono text-xs font-bold tabular-nums">
                  {spinPrize.elc > 0 && (
                    <span className="text-amber-300">+{spinPrize.elc} ELC</span>
                  )}
                  {spinPrize.atm > 0 && (
                    <span className="text-cyan-300">+{spinPrize.atm} ATM</span>
                  )}
                  {spinPrize.dust > 0 && (
                    <span className="text-violet-300">+{spinPrize.dust} Bụi</span>
                  )}
                  {spinPrize.cards > 0 && (
                    <span className="text-sky-300">+{spinPrize.cards} Thẻ mới</span>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ================================================================
          5. BỘ SƯU TẬP BẢNG TUẦN HOÀN (10 ELEMENT FAMILY MILESTONES)
      ================================================================ */}
      {section === 'dex' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-800 bg-slate-900/85 px-4 py-3 text-xs">
            <span className="font-extrabold text-white">
              Bộ Sưu Tập 10 Họ Nguyên Tố
            </span>
            <span className="font-mono font-bold text-cyan-300 tabular-nums">
              Đã mở {user?.unlocked_elements.length ?? 0}/118 Nguyên Tố
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3">
            {dexProgressRows.map((row) => {
              const pct = Math.min(
                100,
                Math.round((row.unlocked / Math.max(1, row.total)) * 100),
              );
              return (
                <article
                  key={row.family}
                  className={`flex flex-col justify-between rounded-2xl border bg-gradient-to-b ${row.accent} bg-slate-900/90 p-4 space-y-3`}
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="rounded-md bg-slate-950/75 px-2 py-0.5 font-mono text-[10px] font-bold text-slate-200">
                        {row.shortTag}
                      </span>
                      <span className="font-mono text-xs font-black tabular-nums text-white">
                        {row.unlocked}/{row.total}
                      </span>
                    </div>

                    <h3 className="text-sm font-extrabold text-white leading-snug">
                      {row.name_vi}
                    </h3>

                    <div className="h-2 w-full rounded-full bg-slate-950/80 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-cyan-400 to-amber-400"
                        style={{ width: `${pct}%` }}
                      />
                    </div>

                    <div className="rounded-lg bg-slate-950/70 px-2.5 py-1.5 text-[11px] font-bold text-amber-200 truncate">
                      <Award className="inline h-3.5 w-3.5 mr-1 text-amber-400" />
                      {row.title_vi}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <div className="flex flex-wrap gap-1.5 font-mono text-[10px] font-bold tabular-nums">
                      <span className="text-amber-300">+{fmtNum(row.rewardElc)} ELC</span>
                      <span className="text-cyan-300">+{row.rewardAtm} ATM</span>
                      <span className="text-violet-300">+{row.rewardDust} Bụi</span>
                    </div>

                    {row.claimed ? (
                      <div className="flex min-h-[38px] items-center justify-center gap-1 rounded-xl border border-emerald-400/40 bg-emerald-500/15 text-xs font-extrabold text-emerald-300">
                        <CheckCircle2 className="h-4 w-4" />
                        <span>Đã Nhận</span>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={!row.eligible || claimingDex !== null}
                        onClick={() => void handleClaimDex(row.family)}
                        className={`flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl text-xs font-extrabold transition ${
                          row.eligible
                            ? 'bg-amber-400 text-slate-950 hover:brightness-110'
                            : 'border border-slate-800 bg-slate-950/70 text-slate-500 cursor-not-allowed'
                        }`}
                      >
                        <Gift className="h-3.5 w-3.5" />
                        <span>{row.eligible ? 'Nhận Rương' : `Cần ${row.total - row.unlocked} nữa`}</span>
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      )}

      {/* ================================================================
          6. HẠNG XẾP HẠNG & THƯỞNG MÙA (BRONZE -> LEGENDARY ISOTOPE)
      ================================================================ */}
      {section === 'rank' && (
        <div className="space-y-4">
          {/* Player Rank Banner */}
          <div className="rounded-2xl border border-amber-400/35 bg-gradient-to-r from-amber-500/15 via-slate-900 to-cyan-950/30 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-amber-400/50 bg-amber-400/15 text-amber-300">
                  <Trophy className="h-6 w-6" />
                </div>
                <div>
                  <div className="text-[11px] font-mono uppercase text-slate-400">
                    Hạng Hiện Tại
                  </div>
                  <h2 className="text-lg font-extrabold text-white leading-snug">
                    {currentRank.name_vi}
                  </h2>
                </div>
              </div>
              <div className="text-right font-mono tabular-nums">
                <div className="text-xl font-black text-amber-300">
                  {fmtNum(playerElo)} MMR
                </div>
                <div className="text-[11px] text-slate-400">
                  {nextRank
                    ? `Còn ${fmtNum(Math.max(0, nextRank.minElo - playerElo))} MMR → ${nextRank.name_vi}`
                    : 'Đỉnh Cao Huyền Thoại'}
                </div>
              </div>
            </div>

            <div className="h-2.5 w-full rounded-full bg-slate-950 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-amber-400 via-orange-400 to-cyan-400"
                style={{ width: `${rankProgressPct}%` }}
              />
            </div>
          </div>

          {/* 8 Rank Tier Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {RANK_LADDER.map((tier, idx) => {
              const reached = playerElo >= tier.minElo;
              const isCurrent = idx === currentRankIndex;
              return (
                <article
                  key={tier.id}
                  className={`rounded-2xl border bg-gradient-to-br ${tier.color} p-4 space-y-2.5 ${
                    isCurrent ? 'ring-2 ring-amber-400/70' : reached ? '' : 'opacity-75'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-black tabular-nums">
                      ≥ {fmtNum(tier.minElo)} MMR
                    </span>
                    {isCurrent ? (
                      <span className="rounded-full bg-amber-400 px-2 py-0.5 text-[10px] font-black text-slate-950">
                        HIỆN TẠI
                      </span>
                    ) : reached ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                    ) : null}
                  </div>
                  <h3 className="text-sm font-extrabold text-white leading-snug">
                    {tier.name_vi}
                  </h3>
                  <div className="flex flex-wrap gap-2 font-mono text-xs font-bold tabular-nums">
                    <span className="rounded-lg bg-slate-950/70 px-2 py-1 text-amber-300">
                      +{fmtNum(tier.elc)} ELC
                    </span>
                    {tier.atm > 0 && (
                      <span className="rounded-lg bg-slate-950/70 px-2 py-1 text-cyan-300">
                        +{fmtNum(tier.atm)} ATM
                      </span>
                    )}
                  </div>
                </article>
              );
            })}
          </div>

          {/* Top 10 Leaderboard */}
          <div className="rounded-2xl border border-slate-800 bg-slate-900/85 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-white flex items-center gap-2">
                <Crown className="h-4 w-4 text-amber-400" />
                <span>Bảng Xếp Hạng Top 10</span>
              </h3>
              <button
                type="button"
                onClick={() => void loadLeaderboard()}
                className="text-xs font-bold text-cyan-300 hover:text-white"
              >
                Làm mới
              </button>
            </div>
            {loadingLb ? (
              <div className="py-6 text-center text-xs font-mono text-cyan-300">
                Đang tải bảng xếp hạng...
              </div>
            ) : leaderboard.length === 0 ? (
              <div className="py-6 text-center text-xs text-slate-400">
                Chưa có dữ liệu xếp hạng máy chủ.
              </div>
            ) : (
              <div className="space-y-1.5">
                {leaderboard.map((row) => (
                  <div
                    key={row.user_id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950/70 px-3.5 py-2.5 text-xs"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg font-mono font-black ${
                          row.rank === 1
                            ? 'bg-amber-400 text-slate-950'
                            : row.rank === 2
                              ? 'bg-slate-300 text-slate-950'
                              : row.rank === 3
                                ? 'bg-orange-400 text-slate-950'
                                : 'bg-slate-800 text-slate-300'
                        }`}
                      >
                        {row.rank}
                      </span>
                      <div className="min-w-0">
                        <div className="truncate font-extrabold text-white">
                          {row.display_name}
                        </div>
                        <div className="truncate font-mono text-[10px] text-slate-400">
                          {row.rank_tier} · {row.wins}W/{row.losses}L
                        </div>
                      </div>
                    </div>
                    <span className="shrink-0 font-mono text-sm font-black tabular-nums text-amber-300">
                      {fmtNum(row.rank_mmr)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Quick Links to Other 4 Income Sources (Completing all 10 Sources) */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
        {[
          { label: 'Đấu Bài TCG', reward: '+120 ELC/trận', icon: <Layers className="h-4 w-4 text-cyan-300" />, tab: 'DUEL' },
          { label: 'MOBA 2.5D', reward: '+150 ELC/trận', icon: <Swords className="h-4 w-4 text-orange-300" />, tab: 'BATTLE' },
          { label: 'Tháp Lab 15T', reward: '+500 ELC/tầng', icon: <Flame className="h-4 w-4 text-rose-300" />, tab: 'CAMPAIGN' },
          { label: 'Cửa Hàng', reward: 'Đổi Quà / Gói', icon: <Ticket className="h-4 w-4 text-amber-300" />, tab: 'SHOP' },
        ].map((link) => (
          <button
            key={link.label}
            type="button"
            onClick={() => {
              soundManagerV4.playSfx('ui_click');
              if (link.tab === 'SHOP' && onOpenShop) {
                onOpenShop();
              } else {
                onNavigate?.(link.tab);
              }
            }}
            className="flex items-center gap-2.5 rounded-2xl border border-slate-800 bg-slate-900/75 p-3 text-left hover:border-cyan-400/45 transition"
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-950 border border-slate-800">
              {link.icon}
            </div>
            <div className="min-w-0">
              <div className="truncate text-xs font-extrabold text-white">
                {link.label}
              </div>
              <div className="truncate font-mono text-[10px] font-bold text-amber-300">
                {link.reward}
              </div>
            </div>
          </button>
        ))}
      </div>
    </section>
  );
};

export default EconomyHubTab;
