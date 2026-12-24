// src/components/rewards/DailyLoginModal.tsx
// 7-Day Daily Check-in Streak Modal for ELEMENTA

import React, { useEffect, useState } from 'react';
import { PlayerProfile } from '../../domain/types';
import { EventsEngine, DAILY_LOGIN_CALENDAR } from '../../domain/eventsEngine';
import { sound } from '../../audio/soundEngine';
import {
  CheckCircle2,
  Clock,
  Gift,
  Sparkles,
  X,
} from 'lucide-react';

export interface DailyLoginModalProps {
  isOpen: boolean;
  onClose: () => void;
  profile: PlayerProfile;
  updateProfile: (updater: (prev: PlayerProfile) => PlayerProfile) => void;
}

export const DailyLoginModal: React.FC<DailyLoginModalProps> = ({
  isOpen,
  onClose,
  profile,
  updateProfile,
}) => {
  const [claimFeedback, setClaimFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const loginState = EventsEngine.getDailyLoginState();

  const handleClaim = () => {
    sound.playUiClick();
    const result = EventsEngine.claimDailyLogin(profile, updateProfile);
    if (result.success) {
      sound.playVictory();
    }
    setClaimFeedback(result.message);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Chuỗi Điểm Danh 7 Ngày"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-md animate-fadeIn overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-2xl rounded-3xl bg-gradient-to-b from-[#131C30] via-[#0E1525] to-[#0B0F19] border border-amber-400/35 p-5 sm:p-6 shadow-2xl text-ivory my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Đóng lịch điểm danh"
          className="absolute top-4 right-4 w-10 h-10 rounded-xl bg-slate-900 border border-slate-700/80 hover:border-cyan-400/50 text-slate-400 hover:text-white flex items-center justify-center transition"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Modal Header */}
        <div className="flex items-center gap-3 mb-5 pr-12">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 flex items-center justify-center text-slate-950 shadow-lg shadow-amber-500/25 shrink-0">
            <Gift className="w-6 h-6" />
          </div>
          <div>
            <h2 className="font-serif font-black text-lg sm:text-xl text-white">
              CHUỖI ĐIỂM DANH 7 NGÀY
            </h2>
            <p className="text-xs text-slate-400">
              Đăng nhập mỗi ngày để tích lũy ATM, ELC, Gói Bài &amp; Thẻ Độc Quyền!
            </p>
          </div>
        </div>

        {claimFeedback && (
          <div className="mb-4 p-3 rounded-xl bg-emerald-950/80 border border-emerald-400/70 text-emerald-200 text-xs font-bold flex items-center gap-2 animate-fadeIn">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{claimFeedback}</span>
          </div>
        )}

        {/* 7-Day Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5 mb-6">
          {DAILY_LOGIN_CALENDAR.map((day) => {
            const isClaimed = loginState.claimedDays.includes(day.day);
            const isCurrent = loginState.currentDay === day.day;

            return (
              <div
                key={day.day}
                className={`relative rounded-2xl p-3 flex flex-col items-center justify-between text-center transition border ${
                  isClaimed
                    ? 'bg-emerald-950/30 border-emerald-500/40 opacity-80'
                    : isCurrent
                      ? 'bg-amber-950/45 border-amber-400 ring-2 ring-amber-400/35 shadow-lg'
                      : 'bg-[#0B0F19]/80 border-slate-800'
                }`}
              >
                <div className="text-[10px] font-mono font-bold uppercase text-slate-400">
                  Ngày {day.day}
                </div>

                <div className="my-2 text-2xl">{day.icon}</div>

                <div className="text-[11px] font-bold text-amber-200 truncate w-full">
                  {day.shards ? `+${day.shards} ATM` : day.tokens ? `+${day.tokens} ELC` : day.packType || 'Thẻ Bài'}
                </div>

                <div className="mt-2 w-full">
                  {isClaimed ? (
                    <span className="inline-flex items-center gap-0.5 text-[10px] font-mono font-bold text-emerald-300 bg-emerald-950/80 px-1.5 py-0.5 rounded border border-emerald-700">
                      <CheckCircle2 className="w-3 h-3" /> Đã Nhận
                    </span>
                  ) : isCurrent ? (
                    <span className="inline-flex items-center gap-0.5 text-[10px] font-mono font-bold text-amber-200 bg-amber-950/80 px-1.5 py-0.5 rounded border border-amber-500">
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

        {/* Claim Action Button */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-4 border-t border-slate-800">
          <div className="flex items-center gap-2 text-xs font-mono text-slate-400">
            <Clock className="w-4 h-4 text-amber-400 shrink-0" />
            <span>Làm mới chuỗi quà lúc 00:00 (ICT)</span>
          </div>

          <button
            type="button"
            onClick={handleClaim}
            disabled={!loginState.canClaimToday}
            className={`w-full sm:w-auto min-h-[46px] px-6 py-3 rounded-2xl font-extrabold text-sm tracking-wide flex items-center justify-center gap-2 shadow-xl transition ${
              loginState.canClaimToday
                ? 'bg-gradient-to-r from-amber-400 via-amber-500 to-orange-400 text-slate-950 hover:brightness-110 shadow-amber-500/30'
                : 'bg-slate-800 text-slate-400 border border-slate-700 cursor-not-allowed'
            }`}
          >
            <Sparkles className="w-4 h-4" />
            <span>{loginState.canClaimToday ? 'ĐIỂM DANH & NHẬN QUÀ' : 'HÔM NAY ĐÃ ĐIỂM DANH'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
