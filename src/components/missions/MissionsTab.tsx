// src/components/missions/MissionsTab.tsx
// Unified Nhiệm Vụ & Sự Kiện Hub: Daily/Weekly Quests, Thẻ Mùa Giải (Season Pass),
// Chuỗi Điểm Danh (Daily Check-in Streak), and Limited Community Events.

import React, { useEffect, useMemo, useState } from 'react';
import { PlayerProfile } from '../../domain/types';
import { MissionsEngine, MissionCategory } from '../../domain/missionsEngine';
import { EventsEngine, DAILY_LOGIN_CALENDAR } from '../../domain/eventsEngine';
import { sound } from '../../audio/soundEngine';
import { SeasonPassPanel, computeSeasonPassProgress, loadSeasonPassState } from './SeasonPassPanel';
import { EventsTab } from '../events/EventsTab';
import type { MissionSubView } from '../Navbar';
import {
  Atom,
  Award,
  Calendar,
  CheckCircle2,
  Coins,
  Crown,
  Flame,
  Gift,
  Sparkles,
} from 'lucide-react';

export interface MissionsTabProps {
  profile: PlayerProfile;
  updateProfile: (updater: (prev: PlayerProfile) => PlayerProfile) => void;
  onNavigateTab?: (tab: string) => void;
  initialView?: MissionSubView;
  onOpenDailyLogin?: () => void;
}

export const MissionsTab: React.FC<MissionsTabProps> = ({
  profile,
  updateProfile,
  onNavigateTab,
  initialView = 'QUESTS',
  onOpenDailyLogin,
}) => {
  const [activeView, setActiveView] = useState<MissionSubView>(initialView);
  const [selectedCategory, setSelectedCategory] = useState<MissionCategory | 'ALL'>('ALL');
  const [notification, setNotification] = useState<string | null>(null);
  const [checkinRefresh, setCheckinRefresh] = useState(0);

  useEffect(() => {
    setActiveView(initialView);
  }, [initialView]);

  const evaluatedMissions = useMemo(
    () => MissionsEngine.getEvaluatedMissions(profile),
    [profile],
  );

  const filteredMissions = useMemo(() => {
    if (selectedCategory === 'ALL') return evaluatedMissions;
    return evaluatedMissions.filter((m) => m.definition.category === selectedCategory);
  }, [evaluatedMissions, selectedCategory]);

  const loginState = useMemo(
    () => EventsEngine.getDailyLoginState(),
    [profile, checkinRefresh],
  );

  const seasonSummary = useMemo(
    () => computeSeasonPassProgress(profile, loadSeasonPassState()),
    [profile],
  );

  const categoryStats = useMemo(() => {
    const stats: Record<string, { total: number; completed: number; claimed: number; claimable: number }> = {
      ALL: { total: evaluatedMissions.length, completed: 0, claimed: 0, claimable: 0 },
      DAILY: { total: 0, completed: 0, claimed: 0, claimable: 0 },
      WEEKLY: { total: 0, completed: 0, claimed: 0, claimable: 0 },
      CHEMISTRY: { total: 0, completed: 0, claimed: 0, claimable: 0 },
      COLLECTION: { total: 0, completed: 0, claimed: 0, claimable: 0 },
      BEGINNER: { total: 0, completed: 0, claimed: 0, claimable: 0 },
    };

    evaluatedMissions.forEach((m) => {
      const cat = m.definition.category;
      if (!stats[cat]) stats[cat] = { total: 0, completed: 0, claimed: 0, claimable: 0 };
      stats[cat].total++;
      if (m.progress.isCompleted) {
        stats[cat].completed++;
        stats.ALL.completed++;
      }
      if (m.progress.isClaimed) {
        stats[cat].claimed++;
        stats.ALL.claimed++;
      }
      if (m.progress.isCompleted && !m.progress.isClaimed) {
        stats[cat].claimable++;
        stats.ALL.claimable++;
      }
    });

    return stats;
  }, [evaluatedMissions]);

  const handleClaim = (missionId: string) => {
    sound.playUiClick();
    const result = MissionsEngine.claimReward(missionId, profile, updateProfile);
    if (result.success) {
      sound.playVictory();
    }
    setNotification(result.message);
    setTimeout(() => setNotification(null), 4000);
  };

  const handleClaimAllQuests = () => {
    const claimable = evaluatedMissions.filter(
      (m) => m.progress.isCompleted && !m.progress.isClaimed,
    );
    if (claimable.length === 0) return;
    let claimedCount = 0;
    for (const m of claimable) {
      const res = MissionsEngine.claimReward(m.definition.id, profile, updateProfile);
      if (res.success) claimedCount++;
    }
    if (claimedCount > 0) {
      sound.playVictory();
      setNotification(`Đã nhận thành công phần thưởng của ${claimedCount} nhiệm vụ!`);
      setTimeout(() => setNotification(null), 4000);
    }
  };

  const handleInlineDailyCheckin = () => {
    sound.playUiClick();
    const res = EventsEngine.claimDailyLogin(profile, updateProfile);
    if (res.success) {
      sound.playVictory();
      setCheckinRefresh((n) => n + 1);
    }
    setNotification(res.message);
    setTimeout(() => setNotification(null), 4000);
  };

  return (
    <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 space-y-6 animate-fadeIn text-ivory">
      {/* Top Unified Navigation Strip for Nhiệm Vụ & Sự Kiện */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-[#0F1627]/90 p-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              {
                key: 'QUESTS',
                label: 'Nhiệm Vụ Ngày & Tuần',
                icon: <Award className="w-4 h-4" />,
                badge: categoryStats.ALL.claimable > 0 ? String(categoryStats.ALL.claimable) : null,
              },
              {
                key: 'SEASON_PASS',
                label: 'Thẻ Mùa Giải',
                icon: <Crown className="w-4 h-4" />,
                badge: seasonSummary.claimableCount > 0 ? String(seasonSummary.claimableCount) : `Cấp ${seasonSummary.currentTier}`,
              },
              {
                key: 'CHECKIN',
                label: 'Chuỗi Điểm Danh',
                icon: <Calendar className="w-4 h-4" />,
                badge: loginState.canClaimToday ? 'Nhận quà' : `${loginState.currentDay}/7`,
              },
              {
                key: 'EVENTS',
                label: 'Sự Kiện',
                icon: <Flame className="w-4 h-4" />,
                badge: null,
              },
            ] as const
          ).map((item) => {
            const active = activeView === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => {
                  sound.playUiClick();
                  setActiveView(item.key);
                }}
                className={`min-h-[44px] px-4 py-2 rounded-xl text-xs sm:text-sm font-extrabold flex items-center gap-2 transition ${
                  active
                    ? 'bg-gradient-to-r from-cyan-400 to-sky-500 text-slate-950 shadow-md shadow-cyan-500/20'
                    : 'text-slate-300 hover:text-white hover:bg-slate-800/80'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
                {item.badge && (
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-black ${
                      active
                        ? 'bg-slate-950/20 text-slate-950'
                        : 'bg-cyan-500/15 text-cyan-300 border border-cyan-400/30'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {activeView === 'QUESTS' && categoryStats.ALL.claimable > 0 && (
          <button
            type="button"
            onClick={handleClaimAllQuests}
            className="min-h-[42px] px-4 py-2 rounded-xl bg-gradient-to-r from-emerald-400 to-teal-400 text-slate-950 text-xs font-extrabold flex items-center gap-1.5 shadow-md hover:brightness-110 transition"
          >
            <Gift className="w-4 h-4" />
            <span>Nhận Tất Cả ({categoryStats.ALL.claimable})</span>
          </button>
        )}
      </div>

      {/* Floating Notification */}
      {notification && (
        <div className="p-3.5 rounded-2xl bg-emerald-950/90 border border-emerald-400/70 text-emerald-200 text-xs font-bold flex items-center gap-2 shadow-lg animate-fadeIn">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{notification}</span>
        </div>
      )}

      {/* VIEW 1: DAILY & WEEKLY QUESTS */}
      {activeView === 'QUESTS' && (
        <div className="space-y-5">
          {/* Header Banner */}
          <div className="relative rounded-3xl bg-gradient-to-r from-[#181533] via-[#11192C] to-[#0B0F19] border border-indigo-500/30 p-6 sm:p-7 shadow-2xl overflow-hidden">
            <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-indigo-500/20 border border-indigo-400/40 text-indigo-200 text-xs font-mono font-bold mb-2">
                  <Award className="w-3.5 h-3.5" /> NHIỆM VỤ TỰ ĐỘNG CỘNG THƯỞNG
                </div>
                <h1 className="font-serif font-black text-2xl sm:text-3xl text-white">
                  NHIỆM VỤ NGÀY &amp; TUẦN
                </h1>
                <p className="text-xs sm:text-sm text-slate-300 max-w-2xl mt-1">
                  Hoàn thành mục tiêu đấu trường TCG, MOBA và phản ứng hóa học để nhận ELC, ATM, Gói Bài và XP Thẻ Mùa Giải.
                </p>
              </div>

              <div className="flex items-center gap-4 bg-[#0B0F19]/85 p-4 rounded-2xl border border-slate-800 shrink-0">
                <div className="text-center">
                  <div className="text-2xl font-black font-mono text-cyan-300 tabular-nums">
                    {categoryStats.ALL.completed}/{categoryStats.ALL.total}
                  </div>
                  <div className="text-[10px] font-mono text-slate-400 uppercase">Hoàn Thành</div>
                </div>
                <div className="w-px h-10 bg-slate-800" />
                <div className="text-center">
                  <div className="text-2xl font-black font-mono text-emerald-400 tabular-nums">
                    {categoryStats.ALL.claimed}
                  </div>
                  <div className="text-[10px] font-mono text-slate-400 uppercase">Đã Nhận</div>
                </div>
              </div>
            </div>
          </div>

          {/* Filter Category Tabs */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none text-xs font-mono">
            {(
              [
                { key: 'ALL', label: 'TẤT CẢ' },
                { key: 'DAILY', label: 'HÀNG NGÀY' },
                { key: 'WEEKLY', label: 'HÀNG TUẦN' },
                { key: 'CHEMISTRY', label: 'CHUYÊN ĐỀ HÓA HỌC' },
                { key: 'COLLECTION', label: 'BỘ SƯU TẬP' },
                { key: 'BEGINNER', label: 'TÂN THỦ' },
              ] as const
            ).map((tab) => {
              const stats = categoryStats[tab.key] || { total: 0, completed: 0, claimed: 0 };
              const isSelected = selectedCategory === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => {
                    sound.playUiClick();
                    setSelectedCategory(tab.key);
                  }}
                  className={`min-h-[42px] px-4 py-2 rounded-xl font-bold flex items-center gap-2 whitespace-nowrap transition-all border ${
                    isSelected
                      ? 'bg-indigo-500 text-white border-indigo-400 shadow-lg shadow-indigo-500/25'
                      : 'bg-slate-900/70 text-slate-300 hover:text-white border-slate-800 hover:border-slate-700'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono ${
                      isSelected ? 'bg-black/30 text-indigo-100' : 'bg-slate-800 text-slate-400'
                    }`}
                  >
                    {stats.completed}/{stats.total}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Missions Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredMissions.map(({ definition, progress }) => {
              const percent = Math.min(
                100,
                Math.round((progress.currentCount / definition.targetCount) * 100),
              );
              const canClaim = progress.isCompleted && !progress.isClaimed;

              return (
                <div
                  key={definition.id}
                  className={`relative rounded-2xl p-5 border transition-all flex flex-col justify-between ${
                    progress.isClaimed
                      ? 'bg-[#0C111E]/70 border-slate-800/70 opacity-75'
                      : canClaim
                        ? 'bg-gradient-to-br from-emerald-950/35 via-[#11192B] to-[#0B0F19] border-emerald-400/60 shadow-xl'
                        : 'bg-[#101829]/90 border-slate-800 hover:border-slate-700'
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2 mb-2">
                      <div className="flex flex-wrap items-center gap-2 min-w-0">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase border ${
                            definition.category === 'DAILY'
                              ? 'bg-amber-500/15 text-amber-300 border-amber-500/40'
                              : definition.category === 'WEEKLY'
                                ? 'bg-sky-500/15 text-sky-300 border-sky-500/40'
                                : definition.category === 'CHEMISTRY'
                                  ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                                  : definition.category === 'COLLECTION'
                                    ? 'bg-cyan-500/15 text-cyan-300 border-cyan-500/40'
                                    : 'bg-purple-500/15 text-purple-300 border-purple-500/40'
                          }`}
                        >
                          {definition.category}
                        </span>
                        <h3 className="font-bold text-sm text-white">{definition.title}</h3>
                      </div>

                      {progress.isClaimed ? (
                        <span className="shrink-0 flex items-center gap-1 text-[10px] font-mono font-bold text-emerald-400 bg-emerald-950/60 px-2 py-0.5 rounded-full border border-emerald-500/30">
                          <CheckCircle2 className="w-3 h-3" /> Đã Nhận
                        </span>
                      ) : canClaim ? (
                        <span className="shrink-0 text-[10px] font-mono font-bold text-emerald-300 bg-emerald-950/80 px-2 py-0.5 rounded-full border border-emerald-400/60 animate-pulse">
                          Sẵn Sàng!
                        </span>
                      ) : (
                        <span className="shrink-0 text-[11px] font-mono text-slate-400 tabular-nums">
                          {progress.currentCount}/{definition.targetCount}
                        </span>
                      )}
                    </div>

                    <p className="text-xs text-slate-300 leading-relaxed mb-1.5">
                      {definition.description}
                    </p>
                    {definition.pedagogicalNote && (
                      <div className="text-[11px] text-cyan-300/90 font-mono mb-3">
                        {definition.pedagogicalNote}
                      </div>
                    )}
                  </div>

                  <div className="space-y-3 pt-3 border-t border-slate-800/80">
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-[11px] font-mono">
                        <span className="text-slate-400">Tiến độ</span>
                        <span className={percent === 100 ? 'text-emerald-400 font-bold' : 'text-slate-300'}>
                          {progress.currentCount}/{definition.targetCount} ({percent}%)
                        </span>
                      </div>
                      <div className="w-full bg-slate-950 h-2 rounded-full overflow-hidden border border-slate-800">
                        <div
                          className={`h-full transition-all duration-300 ${
                            percent === 100
                              ? 'bg-emerald-400'
                              : 'bg-gradient-to-r from-indigo-400 to-cyan-400'
                          }`}
                          style={{ width: `${percent}%` }}
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
                        {definition.reward.knowledgeTokens > 0 && (
                          <span className="text-amber-300 font-bold inline-flex items-center gap-1">
                            <Coins className="w-3.5 h-3.5 text-amber-400" />
                            +{definition.reward.knowledgeTokens} ELC
                          </span>
                        )}
                        {definition.reward.elementalShards > 0 && (
                          <span className="text-cyan-300 font-bold inline-flex items-center gap-1">
                            <Atom className="w-3.5 h-3.5 text-cyan-400" />
                            +{definition.reward.elementalShards} ATM
                          </span>
                        )}
                        {definition.reward.cardPackType && (
                          <span className="text-purple-300 font-bold inline-flex items-center gap-1">
                            <Gift className="w-3.5 h-3.5 text-purple-400" />
                            Gói {definition.reward.cardPackType}
                          </span>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => handleClaim(definition.id)}
                        disabled={!canClaim}
                        className={`min-h-[40px] px-4 py-1.5 rounded-xl text-xs font-extrabold transition ${
                          canClaim
                            ? 'bg-gradient-to-r from-emerald-400 to-teal-400 hover:brightness-110 text-slate-950 shadow-md'
                            : progress.isClaimed
                              ? 'bg-slate-900 text-slate-500 border border-slate-800 cursor-default'
                              : 'bg-slate-800/80 text-slate-400 cursor-not-allowed'
                        }`}
                      >
                        {progress.isClaimed ? 'Đã Nhận' : canClaim ? 'Nhận Thưởng' : 'Đang Làm'}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* VIEW 2: SEASON PASS */}
      {activeView === 'SEASON_PASS' && (
        <SeasonPassPanel profile={profile} updateProfile={updateProfile} />
      )}

      {/* VIEW 3: DAILY CHECK-IN STREAK */}
      {activeView === 'CHECKIN' && (
        <div className="space-y-5 animate-fadeIn">
          <div className="rounded-3xl border border-cyan-500/35 bg-gradient-to-br from-[#0F1B2E] via-[#0E1525] to-[#0B0F19] p-6 sm:p-7 space-y-6 shadow-2xl">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-cyan-500/15 border border-cyan-400/35 text-cyan-300 text-xs font-mono font-bold mb-2">
                  <Calendar className="w-3.5 h-3.5" /> CHUỖI ĐIỂM DANH 7 NGÀY
                </div>
                <h2 className="font-serif font-black text-2xl sm:text-3xl text-white">
                  PHÚC LỢI ĐĂNG NHẬP HẰNG NGÀY
                </h2>
                <p className="text-xs sm:text-sm text-slate-300 mt-1">
                  Duy trì chuỗi điểm danh liên tục để tích lũy ELC, ATM, Gói Bài và Hộp Quà Hoàng Kim ngày thứ 7.
                </p>
              </div>
              <button
                type="button"
                disabled={!loginState.canClaimToday}
                onClick={handleInlineDailyCheckin}
                className={`min-h-[48px] px-6 py-3 rounded-2xl text-sm font-extrabold flex items-center justify-center gap-2 shrink-0 transition ${
                  loginState.canClaimToday
                    ? 'bg-gradient-to-r from-amber-400 via-orange-400 to-amber-500 text-slate-950 shadow-lg shadow-amber-500/30 hover:brightness-110'
                    : 'bg-slate-800 text-slate-400 border border-slate-700 cursor-not-allowed'
                }`}
              >
                <Sparkles className="w-4 h-4" />
                <span>{loginState.canClaimToday ? 'Điểm Danh Hôm Nay' : 'Hôm Nay Đã Điểm Danh'}</span>
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
              {DAILY_LOGIN_CALENDAR.map((day) => {
                const isClaimed = loginState.claimedDays.includes(day.day);
                const isCurrent = loginState.currentDay === day.day;
                return (
                  <div
                    key={day.day}
                    className={`rounded-2xl p-4 flex flex-col items-center justify-between text-center border transition ${
                      isClaimed
                        ? 'bg-emerald-950/30 border-emerald-500/40'
                        : isCurrent
                          ? 'bg-amber-950/35 border-amber-400 ring-2 ring-amber-400/30 shadow-lg'
                          : 'bg-[#0B0F19]/80 border-slate-800'
                    }`}
                  >
                    <span className="text-[11px] font-mono font-bold text-slate-400 uppercase">
                      Ngày {day.day}
                    </span>
                    <div className="my-3 text-3xl">{day.icon}</div>
                    <div className="text-xs font-bold text-white leading-snug">
                      {day.shards ? `+${day.shards} ATM` : day.tokens ? `+${day.tokens} ELC` : day.packType || 'Thẻ Độc Quyền'}
                    </div>
                    <div className="mt-3">
                      {isClaimed ? (
                        <span className="inline-flex items-center gap-1 text-[10px] font-mono font-bold text-emerald-300 bg-emerald-950/80 px-2 py-0.5 rounded-full border border-emerald-500/40">
                          <CheckCircle2 className="w-3 h-3" /> Đã Nhận
                        </span>
                      ) : isCurrent ? (
                        <span className="text-[10px] font-mono font-bold text-amber-300 bg-amber-950/80 px-2 py-0.5 rounded-full border border-amber-400/50">
                          Hôm Nay
                        </span>
                      ) : (
                        <span className="text-[10px] font-mono text-slate-500">Chưa Mở</span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* VIEW 4: COMMUNITY EVENTS */}
      {activeView === 'EVENTS' && (
        <EventsTab
          profile={profile}
          updateProfile={updateProfile}
          onNavigateTab={onNavigateTab}
          onOpenDailyLogin={onOpenDailyLogin}
        />
      )}
    </div>
  );
};
