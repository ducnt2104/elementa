// src/components/MainMenuTab.tsx
// Refined ELEMENTA Lobby showcasing the 2 unified core modes (ELEMENTA TCG 8000 LP & ELEMENTA MOBA 3v3/5v5),
// live Cross-Mode Synergy progress, prominent Học Viện Tân Thủ CTA, Season Pass widget, and Match Replay access.

import React, { useEffect, useMemo, useState } from 'react';
import { PlayerProfile } from '../domain/types';
import { ActiveTab, MissionSubView } from './Navbar';
import { sound } from '../audio/soundEngine';
import { PLAYABLE_CARDS } from '../data/playableCardsData';
import { HEROES_CATALOG } from '../game/data/heroesData';
import { evaluateCrossModeSynergy } from '../domain/crossModeSynergy';
import {
  computeSeasonPassProgress,
  loadSeasonPassState,
} from './missions/SeasonPassPanel';
import { RankedDashboardSection } from './ranked/RankedDashboardSection';
import {
  ArrowRight,
  Atom,
  Award,
  BookOpen,
  Clock,
  Crown,
  Film,
  Flame,
  Gamepad2,
  GraduationCap,
  Layers,
  Link2,
  ShoppingBag,
  Sparkles,
  Sword,
  Users,
} from 'lucide-react';

export interface MainMenuTabProps {
  profile: PlayerProfile;
  setActiveTab: (tab: ActiveTab) => void;
  onEnterTcg?: () => void;
  onEnterMoba?: () => void;
  onUpdateProfile?: (updater: (prev: PlayerProfile) => PlayerProfile) => void;
  onOpenCompendium?: () => void;
  onOpenMultiplayerLobby?: () => void;
  onOpenRookieAcademy?: () => void;
  onOpenMatchReplay?: () => void;
  onOpenControlsEditor?: () => void;
  onOpenMissionsSection?: (section: MissionSubView) => void;
}

export const MainMenuTab: React.FC<MainMenuTabProps> = ({
  profile,
  setActiveTab,
  onEnterTcg,
  onEnterMoba,
  onUpdateProfile,
  onOpenCompendium,
  onOpenMultiplayerLobby,
  onOpenRookieAcademy,
  onOpenMatchReplay,
  onOpenControlsEditor,
  onOpenMissionsSection,
}) => {
  const totalCardsCount = PLAYABLE_CARDS.length.toLocaleString('vi-VN');
  const collection = profile.cardCollection || {};
  const ownedCardCopies = Object.values(collection).reduce(
    (s, c) => s + (Number(c) || 0),
    0,
  );
  const ownedUniqueCards = Object.keys(collection).filter(
    (id) => (collection[id] || 0) > 0,
  ).length;
  const unlockedElementsCount = (profile.unlockedElementZ || []).length;
  const unlockedHeroes = profile.unlockedHeroes || [
    'hero_na_brawler',
    'hero_fe_warden',
    'hero_h_scout',
  ];
  const totalHeroes = Math.max(HEROES_CATALOG.length, 8);
  const tcgBotRank = profile.tcgBotRank || {
    tier: 'BRONZE',
    division: 4,
    mmr: 100,
    wins: 0,
    losses: 0,
  };
  const mobaBotRank = profile.mobaBotRank || {
    tier: 'BRONZE',
    division: 4,
    mmr: 100,
    wins: 0,
    losses: 0,
  };

  // Live Cross-Mode Synergy calculation (TCG element ownership <-> MOBA Heroes & Passives)
  const synergyStats = useMemo(() => {
    const evalRes = evaluateCrossModeSynergy(profile);
    const totalLinkedHeroes = Math.max(1, evalRes.totalLinkedHeroes);
    const linkedHeroesUnlocked = evalRes.heroesUnlockedBySynergy;
    const synergyPct = Math.min(
      100,
      Math.round((linkedHeroesUnlocked / totalLinkedHeroes) * 100),
    );
    return {
      linkedHeroesUnlocked,
      totalLinkedHeroes,
      synergyPct,
      passiveBonusPct: Math.min(30, evalRes.passivesUnlockedCount * 6 + linkedHeroesUnlocked * 2),
    };
  }, [profile]);

  const seasonPass = useMemo(
    () => computeSeasonPassProgress(profile, loadSeasonPassState()),
    [profile],
  );

  // Real-time Golden Hour Detection (14:00-16:00 & 19:00-21:00 ICT)
  const [isGoldenHour, setIsGoldenHour] = useState<boolean>(() => {
    const h = new Date().getHours();
    return (h >= 14 && h < 16) || (h >= 19 && h < 21);
  });

  useEffect(() => {
    const timer = setInterval(() => {
      const h = new Date().getHours();
      setIsGoldenHour((h >= 14 && h < 16) || (h >= 19 && h < 21));
    }, 60000);
    return () => clearInterval(timer);
  }, []);

  const handleAction = (tab: ActiveTab) => {
    sound.playUiClick();
    setActiveTab(tab);
  };

  return (
    <div className="space-y-8 animate-fadeIn pb-10 select-none overflow-x-hidden w-full min-w-0">
      {/* =====================================================================
          HERO SECTION — 2 UNIFIED CORE MODES + CROSS-MODE SYNERGY
          ===================================================================== */}
      <section
        data-tour="play-center"
        className="relative rounded-3xl overflow-hidden border border-slate-800/90 bg-gradient-to-br from-[#131D33] via-[#0D1322] to-[#080B14] p-5 sm:p-8 lg:p-10 shadow-2xl"
      >
        <div
          aria-hidden="true"
          className="absolute inset-0 opacity-[0.07] pointer-events-none bg-[radial-gradient(#38D9D9_1px,transparent_1px)] [background-size:18px_18px]"
        />
        <div
          aria-hidden="true"
          className="absolute -right-24 -top-24 w-80 h-80 rounded-full bg-cyan-500/10 blur-3xl pointer-events-none"
        />

        <div className="relative z-10 space-y-6">
          {/* Top Badges & Headline */}
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
            <div className="space-y-3 max-w-3xl">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-cyan-500/15 border border-cyan-400/35 text-cyan-300 text-xs font-mono font-bold">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>ĐẤU TRƯỜNG NGUYÊN TỐ HÓA HỌC</span>
                </span>
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-900/90 border border-slate-700/80 text-slate-300 text-xs font-mono font-semibold">
                  <Atom className="w-3.5 h-3.5 text-cyan-400" />
                  <span>118 Nguyên Tố • {totalCardsCount} Thẻ Bài</span>
                </span>
                {isGoldenHour && (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/20 border border-amber-400/45 text-amber-200 text-xs font-mono font-bold animate-pulse">
                    <Clock className="w-3.5 h-3.5 text-amber-400" />
                    <span>KHUNG GIỜ VÀNG • X2 XP &amp; ELC</span>
                  </span>
                )}
              </div>

              <h1 className="font-serif text-3xl sm:text-5xl font-black text-white tracking-tight">
                ELEMENTA
                <span className="block text-base sm:text-xl text-cyan-300/90 font-sans font-semibold mt-1">
                  Đấu Trường Chiến Thuật TCG &amp; MOBA 2D/3D Chuẩn IUPAC
                </span>
              </h1>
            </div>

            {/* Live Cross-Mode Synergy Pill */}
            <div className="rounded-2xl border border-emerald-500/35 bg-[#0B1220]/90 p-3.5 sm:p-4 w-full sm:min-w-[260px] max-w-sm space-y-2 shadow-lg min-w-0">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-emerald-300">
                  <Link2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  Liên Thông Chế Độ (Cross-Mode)
                </span>
                <span className="font-mono text-xs font-black text-white tabular-nums">
                  {synergyStats.synergyPct}%
                </span>
              </div>
              <div className="h-2 w-full rounded-full bg-slate-900 border border-slate-800 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-amber-400 via-emerald-400 to-cyan-400 transition-all duration-500"
                  style={{ width: `${Math.max(8, synergyStats.synergyPct)}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-[11px] font-mono text-slate-400">
                <span>
                  Tướng cộng hưởng: <strong className="text-slate-200">{synergyStats.linkedHeroesUnlocked}/{synergyStats.totalLinkedHeroes}</strong>
                </span>
                <span className="text-emerald-300 font-bold">
                  +{synergyStats.passiveBonusPct}% Nội Tại
                </span>
              </div>
            </div>
          </div>

          {/* ONLY 2 UNIFIED CORE MODES */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {/* CORE MODE 1: ELEMENTA TCG — 8000 LP */}
            <div
              data-tour="duel-cta"
              role="button"
              tabIndex={0}
              aria-label="ELEMENTA TCG — ĐẤU TRƯỜNG THẺ BÀI"
              onClick={() => {
                sound.playUiClick();
                if (onEnterTcg) onEnterTcg();
                else handleAction('TCG_MENU');
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  if (onEnterTcg) onEnterTcg();
                  else handleAction('TCG_MENU');
                }
              }}
              className="group relative rounded-2xl border-2 border-amber-500/50 hover:border-amber-400 bg-gradient-to-br from-[#231814] via-[#131A2C] to-[#0B0F19] p-6 cursor-pointer shadow-xl hover:shadow-amber-500/15 el-card-hover flex flex-col justify-between overflow-hidden"
            >
              <div
                aria-hidden="true"
                className="absolute -right-10 -top-10 w-44 h-44 bg-amber-500/10 rounded-full blur-2xl pointer-events-none"
              />
              <div>
                <div className="flex items-center justify-between gap-2">
                  <div className="w-12 h-12 rounded-2xl bg-amber-500/20 border border-amber-400/35 text-amber-300 flex items-center justify-center group-hover:bg-amber-500/30 transition-colors">
                    <Sword className="w-6 h-6" />
                  </div>
                  <span className="px-3 py-1 rounded-full bg-amber-500/20 border border-amber-400/40 text-amber-200 font-mono text-xs font-extrabold">
                    TCG • 8000 LP
                  </span>
                </div>

                <h2 className="font-serif font-black text-xl sm:text-2xl text-white mt-4 group-hover:text-amber-200 transition-colors">
                  ELEMENTA TCG — 8000 LP
                </h2>
                <p className="text-xs sm:text-sm text-slate-300 mt-1.5 leading-relaxed">
                  Đấu bài chiến thuật 5 ô Nguyên Tố + 5 ô Phép/Bẫy + 1 Môi Trường • 10 Bộ Bài Mẫu • Kích hoạt phương trình phản ứng cân bằng.
                </p>

                <div className="flex flex-wrap items-center gap-2 mt-4 text-xs font-mono">
                  <span className="px-2.5 py-1 rounded-lg bg-[#0B0F19]/85 border border-slate-800 text-cyan-300">
                    Sở hữu: {ownedCardCopies} lá ({ownedUniqueCards} loại)
                  </span>
                  <span className="px-2.5 py-1 rounded-lg bg-[#0B0F19]/85 border border-slate-800 text-amber-300">
                    Hạng: {tcgBotRank.tier} {tcgBotRank.division}
                  </span>
                </div>
              </div>

              <div className="mt-6 pt-3.5 border-t border-amber-500/25 flex items-center justify-between text-xs sm:text-sm text-amber-300 font-extrabold">
                <span>VÀO ĐẤU TRƯỜNG TCG</span>
                <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
              </div>
            </div>

            {/* CORE MODE 2: ELEMENTA MOBA — 3v3 / 5v5 */}
            <div
              role="button"
              tabIndex={0}
              aria-label="ELEMENTA MOBA — ĐẤU TRƯỜNG NGUYÊN TỐ"
              onClick={() => {
                sound.playUiClick();
                if (onEnterMoba) onEnterMoba();
                else handleAction('MOBA_MENU');
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  if (onEnterMoba) onEnterMoba();
                  else handleAction('MOBA_MENU');
                }
              }}
              className="group relative rounded-2xl border-2 border-cyan-500/50 hover:border-cyan-400 bg-gradient-to-br from-[#0F2430] via-[#121B2E] to-[#0B0F19] p-6 cursor-pointer shadow-xl hover:shadow-cyan-500/15 el-card-hover flex flex-col justify-between overflow-hidden"
            >
              <div
                aria-hidden="true"
                className="absolute -right-10 -top-10 w-44 h-44 bg-cyan-500/10 rounded-full blur-2xl pointer-events-none"
              />
              <div>
                <div className="flex items-center justify-between gap-2">
                  <div className="w-12 h-12 rounded-2xl bg-cyan-500/20 border border-cyan-400/35 text-cyan-300 flex items-center justify-center group-hover:bg-cyan-500/30 transition-colors">
                    <Flame className="w-6 h-6" />
                  </div>
                  <span className="px-3 py-1 rounded-full bg-cyan-500/20 border border-cyan-400/40 text-cyan-200 font-mono text-xs font-extrabold">
                    MOBA • 3v3 / 5v5
                  </span>
                </div>

                <h2 className="font-serif font-black text-xl sm:text-2xl text-white mt-4 group-hover:text-cyan-200 transition-colors">
                  ELEMENTA MOBA — 3v3 / 5v5
                </h2>
                <p className="text-xs sm:text-sm text-slate-300 mt-1.5 leading-relaxed">
                  Đấu trường thời gian thực đa làn • Trụ, Quái Rừng Nguyên Tố &amp; Giao Thoa Kỹ Năng • Hỗ trợ phím tắt &amp; Mobile HUD tùy chỉnh.
                </p>

                <div className="flex flex-wrap items-center gap-2 mt-4 text-xs font-mono">
                  <span className="px-2.5 py-1 rounded-lg bg-[#0B0F19]/85 border border-slate-800 text-cyan-300">
                    Tướng mở khóa: {unlockedHeroes.length}/{totalHeroes}
                  </span>
                  <span className="px-2.5 py-1 rounded-lg bg-[#0B0F19]/85 border border-slate-800 text-emerald-300">
                    Hạng: {mobaBotRank.tier} {mobaBotRank.division}
                  </span>
                </div>
              </div>

              <div className="mt-6 pt-3.5 border-t border-cyan-500/25 flex items-center justify-between text-xs sm:text-sm text-cyan-300 font-extrabold">
                <span>VÀO ĐẤU TRƯỜNG MOBA</span>
                <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
              </div>
            </div>
          </div>

          {/* PROMINENT ROOKIE ACADEMY CTA + MATCHMAKING BAR */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Prominent Học Viện Tân Thủ Banner */}
            <div className="lg:col-span-8 rounded-2xl border border-emerald-500/40 bg-gradient-to-r from-emerald-950/45 via-[#0F1B29] to-[#0B0F19] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3.5">
                <div className="w-12 h-12 rounded-2xl bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 flex items-center justify-center shrink-0">
                  <GraduationCap className="w-6 h-6" />
                </div>
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm sm:text-base font-extrabold text-white">
                      Học Viện Tân Thủ — Thực Hành Tương Tác
                    </h3>
                    {!profile.tutorialCompleted && (
                      <span className="px-2 py-0.5 rounded-full bg-emerald-400 text-slate-950 text-[10px] font-black uppercase">
                        Khuyên Dùng
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    Nhận Bộ Bài Khởi Nguyên 40 lá + 3 Tướng cơ bản. Hướng dẫn trực quan từng bước cho cả TCG và MOBA.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  sound.playUiClick();
                  if (onOpenRookieAcademy) onOpenRookieAcademy();
                  else handleAction('TUTORIAL');
                }}
                className="shrink-0 min-h-[46px] px-5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-400 to-teal-400 hover:brightness-110 text-slate-950 text-xs sm:text-sm font-extrabold flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/20 transition"
              >
                <span>Vào Học Viện</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>

            {/* Quick PvP / Friend Room Gateway */}
            <button
              type="button"
              onClick={() => {
                sound.playUiClick();
                if (onOpenMultiplayerLobby) onOpenMultiplayerLobby();
                else handleAction('PLAY');
              }}
              className="lg:col-span-4 rounded-2xl border border-indigo-500/35 bg-gradient-to-r from-indigo-950/45 to-[#0D1425] hover:border-indigo-400/60 p-4 sm:p-5 flex items-center justify-between gap-3 text-left transition"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-11 h-11 rounded-xl bg-indigo-500/20 border border-indigo-400/35 text-indigo-300 flex items-center justify-center shrink-0">
                  <Users className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-extrabold text-white truncate">Ghép Trận &amp; Phòng Bạn Bè</div>
                  <div className="text-xs text-slate-400 truncate">Xếp hạng PvP • Mã phòng 6 ký tự</div>
                </div>
              </div>
              <ArrowRight className="w-4 h-4 text-indigo-300 shrink-0" />
            </button>
          </div>
        </div>
      </section>

      {/* =====================================================================
          SEASON PASS WIDGET + MATCH REPLAY + QUICK NAVIGATION
          ===================================================================== */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Season Pass Progress Widget */}
        <div className="lg:col-span-7 rounded-2xl border border-amber-400/35 bg-gradient-to-br from-[#1A162D] via-[#11182A] to-[#0B0F19] p-5 flex flex-col justify-between gap-4 shadow-xl">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-amber-500/20 border border-amber-400/40 text-amber-300 flex items-center justify-center shrink-0">
                <Crown className="w-5 h-5" />
              </div>
              <div>
                <div className="text-[11px] font-mono font-bold text-amber-300 uppercase">
                  Thẻ Mùa Giải • Mùa 1
                </div>
                <h2 className="text-base sm:text-lg font-extrabold text-white">
                  Cấp {seasonPass.currentTier} / {seasonPass.maxTier} — Kỷ Nguyên Lượng Tử
                </h2>
              </div>
            </div>

            {seasonPass.claimableCount > 0 && (
              <span className="px-2.5 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/45 text-emerald-300 text-xs font-mono font-extrabold animate-pulse">
                {seasonPass.claimableCount} quà chờ nhận
              </span>
            )}
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs font-mono text-slate-300">
              <span>Tiến trình cấp tiếp theo</span>
              <span className="tabular-nums">
                {seasonPass.totalSeasonXp.toLocaleString('vi-VN')} / {seasonPass.nextTierXp.toLocaleString('vi-VN')} XP
              </span>
            </div>
            <div className="h-2.5 w-full rounded-full bg-slate-900 border border-slate-800 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-cyan-400 via-amber-400 to-orange-500 transition-all duration-500"
                style={{ width: `${seasonPass.tierPct}%` }}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <span className="text-xs text-slate-400">
              Mở khóa ELC, ATM, Gói Bài &amp; Trang phục Mùa Giải
            </span>
            <button
              type="button"
              onClick={() => {
                sound.playUiClick();
                if (onOpenMissionsSection) onOpenMissionsSection('SEASON_PASS');
                else handleAction('MISSIONS');
              }}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold inline-flex items-center gap-1.5 transition"
            >
              <span>Mở Thẻ Mùa Giải</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Match Replay Quick Access + Controls Quick Card */}
        <div className="lg:col-span-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-4">
          <button
            type="button"
            onClick={() => {
              sound.playUiClick();
              if (onOpenMatchReplay) onOpenMatchReplay();
              else handleAction('RANKED');
            }}
            className="rounded-2xl border border-sky-500/35 bg-[#10192B]/90 hover:border-sky-400/70 p-4 flex items-center justify-between gap-3 text-left transition"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-11 h-11 rounded-xl bg-sky-500/15 border border-sky-400/35 text-sky-300 flex items-center justify-center shrink-0">
                <Film className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-extrabold text-white">Xem Lại Trận Đấu (Replay)</div>
                <div className="text-xs text-slate-400">Phân tích chuỗi phản ứng &amp; lượt đánh nổi bật</div>
              </div>
            </div>
            <ArrowRight className="w-4 h-4 text-sky-300 shrink-0" />
          </button>

          <button
            type="button"
            onClick={() => {
              sound.playUiClick();
              if (onOpenControlsEditor) onOpenControlsEditor();
            }}
            className="rounded-2xl border border-violet-500/35 bg-[#10192B]/90 hover:border-violet-400/70 p-4 flex items-center justify-between gap-3 text-left transition"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-11 h-11 rounded-xl bg-violet-500/15 border border-violet-400/35 text-violet-300 flex items-center justify-center shrink-0">
                <Gamepad2 className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-extrabold text-white">Tùy Chỉnh Phím &amp; Mobile HUD</div>
                <div className="text-xs text-slate-400">Gán phím tắt PC &amp; kéo thả cụm nút di động</div>
              </div>
            </div>
            <ArrowRight className="w-4 h-4 text-violet-300 shrink-0" />
          </button>
        </div>
      </section>

      {/* =====================================================================
          EXPLORE ECOSYSTEM — 4 CORE HUB CARDS (ZERO LEGACY / AI FORGE CARDS)
          ===================================================================== */}
      <section data-tour="collection-zone" className="space-y-4">
        <div className="flex items-center justify-between border-b border-slate-800 pb-2">
          <div className="flex items-center gap-2">
            <Layers className="w-5 h-5 text-cyan-400" />
            <h2 className="font-serif font-black text-lg text-white">
              KHO BÀI, BẢNG TUẦN HOÀN &amp; CỬA HÀNG
            </h2>
          </div>
          <span className="text-xs font-mono text-cyan-300 font-bold">
            {unlockedElementsCount}/118 Nguyên Tố
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <button
            type="button"
            onClick={() => handleAction('CODEX')}
            className="p-5 rounded-2xl border border-slate-800 bg-[#101829]/90 hover:border-amber-400/55 text-left el-card-hover flex flex-col justify-between gap-4"
          >
            <div>
              <div className="flex items-center justify-between">
                <div className="w-10 h-10 rounded-xl bg-amber-500/15 text-amber-300 flex items-center justify-center">
                  <Atom className="w-5 h-5" />
                </div>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 font-bold">
                  118 NGUYÊN TỐ
                </span>
              </div>
              <h3 className="font-bold text-base text-white mt-3">Bảng Tuần Hoàn 3D</h3>
              <p className="text-xs text-slate-400 mt-1">
                Mô hình nguyên tử 3D, liên kết thẻ TCG/Tướng MOBA &amp; quà sưu tập theo nhóm.
              </p>
            </div>
            <span className="text-xs font-mono font-bold text-amber-300 inline-flex items-center gap-1">
              Mở Bảng Tuần Hoàn <ArrowRight className="w-3.5 h-3.5" />
            </span>
          </button>

          <button
            type="button"
            onClick={() => handleAction('DECK')}
            className="p-5 rounded-2xl border border-slate-800 bg-[#101829]/90 hover:border-emerald-400/55 text-left el-card-hover flex flex-col justify-between gap-4"
          >
            <div>
              <div className="flex items-center justify-between">
                <div className="w-10 h-10 rounded-xl bg-emerald-500/15 text-emerald-300 flex items-center justify-center">
                  <Layers className="w-5 h-5" />
                </div>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 font-bold">
                  10 BỘ MẪU
                </span>
              </div>
              <h3 className="font-bold text-base text-white mt-3">Xây Dựng Bộ Bài</h3>
              <p className="text-xs text-slate-400 mt-1">
                Tùy biến Main 40–60 lá, Extra 15 lá và trải nghiệm 10 Bộ Bài Chiến Thuật chuẩn.
              </p>
            </div>
            <span className="text-xs font-mono font-bold text-emerald-300 inline-flex items-center gap-1">
              Mở Xưởng Bộ Bài <ArrowRight className="w-3.5 h-3.5" />
            </span>
          </button>

          <button
            type="button"
            onClick={() => handleAction('COSMETIC_SHOP')}
            className="p-5 rounded-2xl border border-slate-800 bg-[#101829]/90 hover:border-fuchsia-400/55 text-left el-card-hover flex flex-col justify-between gap-4"
          >
            <div>
              <div className="flex items-center justify-between">
                <div className="w-10 h-10 rounded-xl bg-fuchsia-500/15 text-fuchsia-300 flex items-center justify-center">
                  <ShoppingBag className="w-5 h-5" />
                </div>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-fuchsia-500/15 text-fuchsia-300 font-bold">
                  96+ TÙY CHỈNH
                </span>
              </div>
              <h3 className="font-bold text-base text-white mt-3">Cửa Hàng &amp; Mở Gói 3D</h3>
              <p className="text-xs text-slate-400 mt-1">
                Mở gói bài 3D vuốt xé, Skin Tướng, Bàn Đấu, Lưng Bài và Nhạc Nền.
              </p>
            </div>
            <span className="text-xs font-mono font-bold text-fuchsia-300 inline-flex items-center gap-1">
              Ghé Cửa Hàng <ArrowRight className="w-3.5 h-3.5" />
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              sound.playUiClick();
              if (onOpenCompendium) onOpenCompendium();
              else handleAction('HANDBOOK');
            }}
            className="p-5 rounded-2xl border border-slate-800 bg-[#101829]/90 hover:border-cyan-400/55 text-left el-card-hover flex flex-col justify-between gap-4"
          >
            <div>
              <div className="flex items-center justify-between">
                <div className="w-10 h-10 rounded-xl bg-cyan-500/15 text-cyan-300 flex items-center justify-center">
                  <BookOpen className="w-5 h-5" />
                </div>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-cyan-500/15 text-cyan-300 font-bold">
                  CẨM NANG
                </span>
              </div>
              <h3 className="font-bold text-base text-white mt-3">Cẩm Nang Phản Ứng</h3>
              <p className="text-xs text-slate-400 mt-1">
                Tra cứu phương trình cân bằng, sơ đồ VSEPR 3D và máy tính hóa học.
              </p>
            </div>
            <span className="text-xs font-mono font-bold text-cyan-300 inline-flex items-center gap-1">
              Mở Cẩm Nang <ArrowRight className="w-3.5 h-3.5" />
            </span>
          </button>
        </div>
      </section>

      {/* =====================================================================
          RANKED & DAILY QUESTS OVERVIEW
          ===================================================================== */}
      <section data-tour="quests-section" className="space-y-4">
        <div className="flex items-center justify-between border-b border-slate-800 pb-2">
          <div className="flex items-center gap-2">
            <Award className="w-5 h-5 text-emerald-400" />
            <h2 className="font-serif font-black text-lg text-white">
              XẾP HẠNG &amp; NHIỆM VỤ NHANH
            </h2>
          </div>
          <button
            type="button"
            onClick={() => handleAction('MISSIONS')}
            className="text-xs font-mono font-bold text-cyan-300 hover:text-cyan-200 inline-flex items-center gap-1"
          >
            <span>Xem tất cả</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <RankedDashboardSection
          onStartRankedDuel={() => handleAction('DUEL')}
          onOpenReplay={onOpenMatchReplay}
          onRewardClaimed={(xp, shards) => {
            onUpdateProfile?.((prev) => ({
              ...prev,
              xp: prev.xp + xp,
              elementalShards: (prev.elementalShards || 0) + shards,
            }));
          }}
        />
      </section>
    </div>
  );
};
