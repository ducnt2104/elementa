// src/components/missions/SeasonPassPanel.tsx
// Thẻ Mùa Giải (Season Pass) with Free & Premium Tracks unlocking ELC, ATM, Booster Packs, and Season Skins.

import React, { useMemo, useState } from 'react';
import { PlayerProfile } from '../../domain/types';
import { UNIFIED_ECONOMY_PRICES } from '../../domain/currencySystem';
import { sound } from '../../audio/soundEngine';
import {
  Atom,
  Award,
  CheckCircle2,
  Coins,
  Crown,
  Gift,
  Lock,
  Package,
  Sparkles,
  Star,
} from 'lucide-react';

export interface SeasonPassRewardItem {
  label: string;
  elc?: number;
  atm?: number;
  packName?: string;
  skinOrCosmeticId?: string;
  cardId?: string;
  highlight?: boolean;
}

export interface SeasonPassTier {
  tier: number;
  requiredXp: number;
  free: SeasonPassRewardItem;
  premium: SeasonPassRewardItem;
}

export interface SeasonPassState {
  seasonId: string;
  isPremiumUnlocked: boolean;
  claimedFreeTiers: number[];
  claimedPremiumTiers: number[];
  bonusSeasonXp: number;
}

const SEASON_PASS_STORAGE_KEY = 'elementa_season_pass_s1_2026';
const PREMIUM_UNLOCK_COST_ATM = UNIFIED_ECONOMY_PRICES.SEASON_PASS_PREMIUM_ATM;
const PREMIUM_UNLOCK_COST_ELC = UNIFIED_ECONOMY_PRICES.SEASON_PASS_PREMIUM_ELC;

export const SEASON_PASS_TIERS: SeasonPassTier[] = [
  {
    tier: 1,
    requiredXp: 0,
    free: { label: '+200 ELC', elc: 200 },
    premium: { label: 'Gói Nguyên Tố Khởi Đầu + 15 ATM', atm: 15, packName: 'Gói Nguyên Tố' },
  },
  {
    tier: 2,
    requiredXp: 250,
    free: { label: '+10 ATM', atm: 10 },
    premium: { label: '+350 ELC', elc: 350 },
  },
  {
    tier: 3,
    requiredXp: 550,
    free: { label: 'Gói Phản Ứng Cơ Bản (+150 ELC)', elc: 150, packName: 'Gói Phản Ứng' },
    premium: { label: 'Khung Ảnh Tinh Thể Lượng Tử (+20 ATM)', atm: 20, skinOrCosmeticId: 'frame_quantum_crystal', highlight: true },
  },
  {
    tier: 4,
    requiredXp: 900,
    free: { label: '+250 ELC', elc: 250 },
    premium: { label: '+20 ATM', atm: 20 },
  },
  {
    tier: 5,
    requiredXp: 1300,
    free: { label: '+15 ATM', atm: 15 },
    premium: { label: 'Lưng Bài Hạt Nhân Sáng (+450 ELC)', elc: 450, skinOrCosmeticId: 'cardback_nuclear_core', highlight: true },
  },
  {
    tier: 6,
    requiredXp: 1750,
    free: { label: '+300 ELC', elc: 300 },
    premium: { label: 'Gói Kim Loại Kiềm x2 (+15 ATM)', elc: 300, atm: 15, packName: 'Gói Kim Loại Kiềm' },
  },
  {
    tier: 7,
    requiredXp: 2250,
    free: { label: 'Gói Hợp Chất Hiếm (+15 ATM)', atm: 15, packName: 'Gói Hợp Chất' },
    premium: { label: '+550 ELC', elc: 550 },
  },
  {
    tier: 8,
    requiredXp: 2800,
    free: { label: '+350 ELC', elc: 350 },
    premium: { label: 'Bàn Đấu Quang Phổ (+25 ATM)', atm: 25, skinOrCosmeticId: 'board_spectro_lab', highlight: true },
  },
  {
    tier: 9,
    requiredXp: 3400,
    free: { label: '+20 ATM', atm: 20 },
    premium: { label: '+650 ELC', elc: 650 },
  },
  {
    tier: 10,
    requiredXp: 4050,
    free: { label: 'Gói Sử Thi Nguyên Tố (+450 ELC)', elc: 450, packName: 'Gói Sử Thi', highlight: true },
    premium: { label: 'Skin Natri — Ngọn Lửa Plasma (+30 ATM)', atm: 30, skinOrCosmeticId: 'skin_na_plasma_vanguard', highlight: true },
  },
  {
    tier: 11,
    requiredXp: 4750,
    free: { label: '+500 ELC', elc: 500 },
    premium: { label: '+30 ATM', atm: 30 },
  },
  {
    tier: 12,
    requiredXp: 5500,
    free: { label: '+25 ATM', atm: 25 },
    premium: { label: 'Gói Phản Ứng Cực Đại x2 (+700 ELC)', elc: 700, packName: 'Gói Cực Đại' },
  },
  {
    tier: 13,
    requiredXp: 6300,
    free: { label: '+650 ELC', elc: 650 },
    premium: { label: 'Hiệu Ứng Hạ Gục Siêu Tân Tinh (+40 ATM)', atm: 40, skinOrCosmeticId: 'fx_kill_supernova', highlight: true },
  },
  {
    tier: 14,
    requiredXp: 7150,
    free: { label: '+35 ATM', atm: 35 },
    premium: { label: '+1.000 ELC + 35 ATM', elc: 1000, atm: 35 },
  },
  {
    tier: 15,
    requiredXp: 8100,
    free: { label: 'Rương Huyền Thoại Mùa 1 (+900 ELC + 40 ATM)', elc: 900, atm: 40, highlight: true },
    premium: {
      label: 'Skin Tối Thượng Sắt — Chiến Giáp Lượng Tử (+1.500 ELC + 65 ATM)',
      elc: 1500,
      atm: 65,
      skinOrCosmeticId: 'skin_fe_quantum_warden_s1',
      highlight: true,
    },
  },
];

export function loadSeasonPassState(): SeasonPassState {
  try {
    const raw = localStorage.getItem(SEASON_PASS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<SeasonPassState>;
      return {
        seasonId: parsed.seasonId || 'SEASON_1_2026',
        isPremiumUnlocked: Boolean(parsed.isPremiumUnlocked),
        claimedFreeTiers: Array.isArray(parsed.claimedFreeTiers) ? parsed.claimedFreeTiers : [],
        claimedPremiumTiers: Array.isArray(parsed.claimedPremiumTiers) ? parsed.claimedPremiumTiers : [],
        bonusSeasonXp: Number(parsed.bonusSeasonXp) || 0,
      };
    }
  } catch {
    // fallback default
  }
  return {
    seasonId: 'SEASON_1_2026',
    isPremiumUnlocked: false,
    claimedFreeTiers: [],
    claimedPremiumTiers: [],
    bonusSeasonXp: 0,
  };
}

function saveSeasonPassState(state: SeasonPassState): void {
  try {
    localStorage.setItem(SEASON_PASS_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage quota errors
  }
}

export function computeSeasonPassProgress(profile: PlayerProfile, state: SeasonPassState) {
  const totalSeasonXp =
    (profile.xp || 0) +
    (profile.stats?.battlesPlayed || 0) * 120 +
    (profile.stats?.reactionsTriggered || 0) * 35 +
    state.bonusSeasonXp;

  let currentTier = 1;
  for (const t of SEASON_PASS_TIERS) {
    if (totalSeasonXp >= t.requiredXp) currentTier = t.tier;
  }

  const nextTierObj = SEASON_PASS_TIERS.find((t) => t.tier === currentTier + 1) || null;
  const currentTierObj = SEASON_PASS_TIERS.find((t) => t.tier === currentTier) || SEASON_PASS_TIERS[0];

  const tierPct = nextTierObj
    ? Math.min(
        100,
        Math.max(
          0,
          Math.round(
            ((totalSeasonXp - currentTierObj.requiredXp) /
              Math.max(1, nextTierObj.requiredXp - currentTierObj.requiredXp)) *
              100,
          ),
        ),
      )
    : 100;

  let claimableCount = 0;
  for (const t of SEASON_PASS_TIERS) {
    if (totalSeasonXp >= t.requiredXp) {
      if (!state.claimedFreeTiers.includes(t.tier)) claimableCount++;
      if (state.isPremiumUnlocked && !state.claimedPremiumTiers.includes(t.tier)) claimableCount++;
    }
  }

  return {
    totalSeasonXp,
    currentTier,
    maxTier: SEASON_PASS_TIERS.length,
    nextTierXp: nextTierObj?.requiredXp ?? currentTierObj.requiredXp,
    tierPct,
    claimableCount,
  };
}

export interface SeasonPassPanelProps {
  profile: PlayerProfile;
  updateProfile: (updater: (prev: PlayerProfile) => PlayerProfile) => void;
}

export const SeasonPassPanel: React.FC<SeasonPassPanelProps> = ({ profile, updateProfile }) => {
  const [passState, setPassState] = useState<SeasonPassState>(() => loadSeasonPassState());
  const [feedback, setFeedback] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);

  const progress = useMemo(
    () => computeSeasonPassProgress(profile, passState),
    [profile, passState],
  );

  const pushFeedback = (kind: 'success' | 'error', text: string) => {
    setFeedback({ kind, text });
    setTimeout(() => setFeedback(null), 3800);
  };

  const applyRewardToProfile = (reward: SeasonPassRewardItem) => {
    const addElc = reward.elc || 0;
    const addAtm = reward.atm || 0;
    updateProfile((prev) => ({
      ...prev,
      knowledgeTokens: (prev.knowledgeTokens || 0) + addElc,
      elementalShards: (prev.elementalShards || 0) + addAtm,
    }));
  };

  const handleClaimTier = (tier: SeasonPassTier, track: 'FREE' | 'PREMIUM') => {
    if (progress.totalSeasonXp < tier.requiredXp) return;
    if (track === 'PREMIUM' && !passState.isPremiumUnlocked) {
      sound.playErrorFizzle();
      pushFeedback('error', 'Hãy mở khóa Thẻ Mùa Giải Cao Cấp để nhận thưởng nhánh Premium.');
      return;
    }

    const alreadyClaimed =
      track === 'FREE'
        ? passState.claimedFreeTiers.includes(tier.tier)
        : passState.claimedPremiumTiers.includes(tier.tier);
    if (alreadyClaimed) return;

    const reward = track === 'FREE' ? tier.free : tier.premium;
    applyRewardToProfile(reward);

    const nextState: SeasonPassState = {
      ...passState,
      claimedFreeTiers:
        track === 'FREE' ? [...passState.claimedFreeTiers, tier.tier] : passState.claimedFreeTiers,
      claimedPremiumTiers:
        track === 'PREMIUM'
          ? [...passState.claimedPremiumTiers, tier.tier]
          : passState.claimedPremiumTiers,
    };
    setPassState(nextState);
    saveSeasonPassState(nextState);
    sound.playVictory();
    pushFeedback('success', `Đã nhận mốc ${tier.tier} (${track === 'FREE' ? 'Miễn Phí' : 'Cao Cấp'}): ${reward.label}`);
  };

  const handleClaimAll = () => {
    let totalElc = 0;
    let totalAtm = 0;
    let count = 0;
    const nextFree = [...passState.claimedFreeTiers];
    const nextPrem = [...passState.claimedPremiumTiers];

    for (const t of SEASON_PASS_TIERS) {
      if (progress.totalSeasonXp < t.requiredXp) continue;
      if (!nextFree.includes(t.tier)) {
        nextFree.push(t.tier);
        totalElc += t.free.elc || 0;
        totalAtm += t.free.atm || 0;
        count++;
      }
      if (passState.isPremiumUnlocked && !nextPrem.includes(t.tier)) {
        nextPrem.push(t.tier);
        totalElc += t.premium.elc || 0;
        totalAtm += t.premium.atm || 0;
        count++;
      }
    }

    if (count === 0) return;

    updateProfile((prev) => ({
      ...prev,
      knowledgeTokens: (prev.knowledgeTokens || 0) + totalElc,
      elementalShards: (prev.elementalShards || 0) + totalAtm,
    }));

    const nextState: SeasonPassState = {
      ...passState,
      claimedFreeTiers: nextFree,
      claimedPremiumTiers: nextPrem,
    };
    setPassState(nextState);
    saveSeasonPassState(nextState);
    sound.playVictory();
    pushFeedback(
      'success',
      `Đã nhận ${count} mốc phần thưởng (+${totalElc.toLocaleString('vi-VN')} ELC, +${totalAtm.toLocaleString('vi-VN')} ATM)!`,
    );
  };

  const handleUnlockPremium = (currency: 'ATM' | 'ELC') => {
    sound.playUiClick();
    if (passState.isPremiumUnlocked) return;

    if (currency === 'ATM') {
      if ((profile.elementalShards || 0) < PREMIUM_UNLOCK_COST_ATM) {
        sound.playErrorFizzle();
        pushFeedback('error', `Cần ${PREMIUM_UNLOCK_COST_ATM} ATM để mở khóa Nhánh Cao Cấp.`);
        return;
      }
      updateProfile((prev) => ({
        ...prev,
        elementalShards: Math.max(0, (prev.elementalShards || 0) - PREMIUM_UNLOCK_COST_ATM),
      }));
    } else {
      if ((profile.knowledgeTokens || 0) < PREMIUM_UNLOCK_COST_ELC) {
        sound.playErrorFizzle();
        pushFeedback('error', `Cần ${PREMIUM_UNLOCK_COST_ELC.toLocaleString('vi-VN')} ELC để mở khóa Nhánh Cao Cấp.`);
        return;
      }
      updateProfile((prev) => ({
        ...prev,
        knowledgeTokens: Math.max(0, (prev.knowledgeTokens || 0) - PREMIUM_UNLOCK_COST_ELC),
      }));
    }

    const nextState: SeasonPassState = { ...passState, isPremiumUnlocked: true };
    setPassState(nextState);
    saveSeasonPassState(nextState);
    sound.playVictory();
    pushFeedback('success', 'Chúc mừng! Bạn đã kích hoạt Thẻ Mùa Giải Cao Cấp (Premium Track)!');
  };

  return (
    <div className="space-y-5 animate-fadeIn">
      {/* Season Pass Hero Banner */}
      <div className="relative rounded-3xl border border-amber-400/35 bg-gradient-to-br from-[#1B1730] via-[#10182A] to-[#0B0F19] p-5 sm:p-7 overflow-hidden shadow-2xl">
        <div className="absolute -right-12 -top-12 w-64 h-64 bg-amber-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-2.5 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/20 border border-amber-400/40 text-amber-200 text-xs font-mono font-bold">
                <Crown className="w-3.5 h-3.5 text-amber-300" />
                MÙA 1: KỶ NGUYÊN LƯỢNG TỬ
              </span>
              {passState.isPremiumUnlocked ? (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 text-xs font-bold">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Đã Mở Khóa Cao Cấp
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-800 border border-slate-700 text-slate-300 text-xs font-bold">
                  Nhánh Miễn Phí
                </span>
              )}
            </div>

            <h2 className="font-serif font-black text-2xl sm:text-3xl text-white">
              THẺ MÙA GIẢI — SEASON PASS
            </h2>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              Tích lũy XP từ đấu trường TCG, MOBA và Nhiệm vụ ngày/tuần để mở khóa 15 mốc phần thưởng ELC, ATM, Gói Bài, Khung Ảnh và Trang Phục Mùa Giải độc quyền.
            </p>

            {/* Progress bar */}
            <div className="pt-2 space-y-1.5 max-w-lg">
              <div className="flex items-center justify-between text-xs font-mono">
                <span className="text-amber-300 font-bold">
                  Cấp Mùa {progress.currentTier} / {progress.maxTier}
                </span>
                <span className="text-slate-300 tabular-nums">
                  {progress.totalSeasonXp.toLocaleString('vi-VN')} / {progress.nextTierXp.toLocaleString('vi-VN')} XP
                </span>
              </div>
              <div className="w-full h-2.5 rounded-full bg-slate-900 border border-slate-700/80 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-cyan-400 via-amber-400 to-orange-500 transition-all duration-500"
                  style={{ width: `${progress.tierPct}%` }}
                />
              </div>
            </div>
          </div>

          {/* Right Action Stack */}
          <div className="flex flex-col gap-2.5 shrink-0 min-w-[240px]">
            {progress.claimableCount > 0 && (
              <button
                type="button"
                onClick={handleClaimAll}
                className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-gradient-to-r from-emerald-400 to-teal-400 text-slate-950 font-extrabold text-sm flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/25 hover:brightness-110 transition"
              >
                <Gift className="w-4 h-4" />
                <span>Nhận Tất Cả ({progress.claimableCount})</span>
              </button>
            )}

            {!passState.isPremiumUnlocked && (
              <div className="rounded-2xl border border-amber-400/35 bg-amber-950/25 p-3 space-y-2">
                <div className="text-xs font-extrabold text-amber-200 flex items-center gap-1.5">
                  <Crown className="w-4 h-4 text-amber-400" />
                  <span>Mở Khóa Nhánh Cao Cấp</span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => handleUnlockPremium('ATM')}
                    className="min-h-[40px] px-2.5 py-2 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/45 text-cyan-200 font-mono text-xs font-extrabold flex items-center justify-center gap-1 transition"
                  >
                    <Atom className="w-3.5 h-3.5" />
                    <span>{PREMIUM_UNLOCK_COST_ATM} ATM</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleUnlockPremium('ELC')}
                    className="min-h-[40px] px-2.5 py-2 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/45 text-amber-200 font-mono text-xs font-extrabold flex items-center justify-center gap-1 transition"
                  >
                    <Coins className="w-3.5 h-3.5" />
                    <span>{PREMIUM_UNLOCK_COST_ELC} ELC</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {feedback && (
        <div
          className={`p-3.5 rounded-2xl border text-xs font-bold flex items-center gap-2 animate-fadeIn ${
            feedback.kind === 'success'
              ? 'bg-emerald-950/80 border-emerald-400/60 text-emerald-200'
              : 'bg-rose-950/80 border-rose-400/60 text-rose-200'
          }`}
        >
          <Sparkles className="w-4 h-4 shrink-0" />
          <span>{feedback.text}</span>
        </div>
      )}

      {/* 15-Tier Track Grid */}
      <div className="space-y-2.5">
        {SEASON_PASS_TIERS.map((tier) => {
          const unlocked = progress.totalSeasonXp >= tier.requiredXp;
          const freeClaimed = passState.claimedFreeTiers.includes(tier.tier);
          const premClaimed = passState.claimedPremiumTiers.includes(tier.tier);

          return (
            <div
              key={tier.tier}
              className={`rounded-2xl border p-3.5 sm:p-4 grid grid-cols-1 md:grid-cols-12 gap-3 items-center transition ${
                unlocked
                  ? 'border-slate-700/80 bg-[#111829]/95'
                  : 'border-slate-800/70 bg-[#0C111E]/75 opacity-80'
              }`}
            >
              {/* Tier Badge */}
              <div className="md:col-span-2 flex items-center gap-3">
                <div
                  className={`w-11 h-11 rounded-xl flex items-center justify-center font-mono font-black text-base border shrink-0 ${
                    unlocked
                      ? 'bg-gradient-to-br from-cyan-400 to-sky-500 text-slate-950 border-cyan-300 shadow-md shadow-cyan-500/20'
                      : 'bg-slate-900 text-slate-500 border-slate-800'
                  }`}
                >
                  {tier.tier}
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-extrabold text-white">Cấp {tier.tier}</div>
                  <div className="text-[11px] font-mono text-slate-400">
                    {tier.requiredXp.toLocaleString('vi-VN')} XP
                  </div>
                </div>
              </div>

              {/* Free Track Reward */}
              <div className="md:col-span-5 rounded-xl border border-slate-800 bg-[#0B0F19]/90 p-3 flex items-center justify-between gap-2.5">
                <div className="min-w-0">
                  <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-cyan-400">
                    Nhánh Miễn Phí
                  </div>
                  <div className="text-xs sm:text-sm font-bold text-slate-100 mt-0.5 break-words">
                    {tier.free.label}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={!unlocked || freeClaimed}
                  onClick={() => handleClaimTier(tier, 'FREE')}
                  className={`shrink-0 min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-extrabold transition ${
                    freeClaimed
                      ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 cursor-default'
                      : unlocked
                        ? 'bg-cyan-500 hover:bg-cyan-400 text-slate-950 shadow'
                        : 'bg-slate-800/80 text-slate-500 cursor-not-allowed'
                  }`}
                >
                  {freeClaimed ? 'Đã nhận' : unlocked ? 'Nhận' : 'Khóa'}
                </button>
              </div>

              {/* Premium Track Reward */}
              <div
                className={`md:col-span-5 rounded-xl border p-3 flex items-center justify-between gap-2.5 ${
                  tier.premium.highlight
                    ? 'border-amber-400/45 bg-gradient-to-r from-amber-950/35 to-[#0B0F19]'
                    : 'border-amber-500/20 bg-amber-950/15'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1 text-[10px] font-mono font-bold uppercase tracking-wider text-amber-300">
                    <Crown className="w-3 h-3" />
                    <span>Nhánh Cao Cấp</span>
                    {tier.premium.highlight && <Star className="w-3 h-3 fill-amber-400 text-amber-400" />}
                  </div>
                  <div className="text-xs sm:text-sm font-bold text-amber-100 mt-0.5 break-words">
                    {tier.premium.label}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={!unlocked || premClaimed || !passState.isPremiumUnlocked}
                  onClick={() => handleClaimTier(tier, 'PREMIUM')}
                  className={`shrink-0 min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-extrabold inline-flex items-center gap-1 transition ${
                    premClaimed
                      ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 cursor-default'
                      : unlocked && passState.isPremiumUnlocked
                        ? 'bg-gradient-to-r from-amber-400 to-orange-400 text-slate-950 shadow'
                        : 'bg-slate-800/80 text-slate-500 cursor-not-allowed'
                  }`}
                >
                  {!passState.isPremiumUnlocked && <Lock className="w-3 h-3" />}
                  <span>
                    {premClaimed ? 'Đã nhận' : unlocked && passState.isPremiumUnlocked ? 'Nhận' : 'Premium'}
                  </span>
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Reward Legend */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-800 bg-[#0D1322] px-4 py-3 text-xs text-slate-400">
        <span className="inline-flex items-center gap-1.5">
          <Package className="w-4 h-4 text-cyan-400" />
          Phần thưởng ELC &amp; ATM được cộng ngay vào hồ sơ người chơi sau khi nhấn Nhận.
        </span>
        <span className="inline-flex items-center gap-1.5 font-mono text-amber-300">
          <Award className="w-4 h-4" />
          15 Cấp Độ Mùa 1
        </span>
      </div>
    </div>
  );
};
