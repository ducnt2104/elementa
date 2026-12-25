// src/components/moba/MobaDebriefModal.tsx
// Clean High-Contrast Post-Match Summary Modal for MOBA (P4)
// Shows Outcome, Damage Dealt, Reactions Triggered, Persisted ELC/ATM Rewards, and Play Again / Lobby buttons.

import React from 'react';
import { MobaMatchDebrief } from '../../game/types';
import { HEROES_CATALOG } from '../../game/data/heroesData';
import { ModalPortal } from '../ui/ModalPortal';
import { sound } from '../../audio/soundEngine';
import { Coins, FlaskConical, RotateCcw, Skull, Trophy } from 'lucide-react';

export interface MobaPersistedRewards {
  elc: number;
  atm: number;
  xp: number;
  syncedToServer: boolean;
}

export interface MobaDebriefModalProps {
  debrief: MobaMatchDebrief | null;
  persistedRewards?: MobaPersistedRewards | null;
  savingRewards?: boolean;
  onClose: () => void;
  onRematch: () => void;
}

export const MobaDebriefModal: React.FC<MobaDebriefModalProps> = ({
  debrief,
  persistedRewards = null,
  savingRewards = false,
  onClose,
  onRematch,
}) => {
  if (!debrief) return null;

  const isVictory = debrief.outcome === 'VICTORY';
  const hero = HEROES_CATALOG.find((h) => h.id === debrief.playerHeroId) || HEROES_CATALOG[0];
  const minutes = Math.floor(debrief.matchDurationSeconds / 60)
    .toString()
    .padStart(2, '0');
  const seconds = Math.floor(debrief.matchDurationSeconds % 60)
    .toString()
    .padStart(2, '0');

  const uniqueEquations = Array.from(
    new Set(debrief.reactionsTriggered.map((rx) => rx.equation).filter(Boolean)),
  ).slice(0, 6);

  return (
    <ModalPortal
      isOpen={true}
      ariaLabel="Tổng kết trận đấu MOBA"
      maxWidthClass="max-w-xl"
      closeOnBackdrop={false}
    >
      <div className="p-6 sm:p-8 space-y-6">
        {/* Header */}
        <div className="flex items-center gap-4 border-b border-slate-800 pb-5">
          <div
            className={`w-16 h-16 rounded-2xl flex items-center justify-center shrink-0 border ${
              isVictory
                ? 'bg-amber-500/20 border-amber-400 text-amber-300'
                : 'bg-rose-500/20 border-rose-400 text-rose-300'
            }`}
          >
            {isVictory ? <Trophy className="w-8 h-8" /> : <Skull className="w-8 h-8" />}
          </div>
          <div>
            <span className="text-sm font-mono font-bold text-cyan-300">
              {hero.name_vi.split('—')[0].trim()} • {minutes}:{seconds}
            </span>
            <h2
              className={`text-3xl font-black mt-0.5 ${
                isVictory ? 'text-amber-300' : 'text-rose-300'
              }`}
            >
              {isVictory ? 'CHIẾN THẮNG!' : 'THẤT BẠI'}
            </h2>
          </div>
        </div>

        {/* Core Stats */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          <div className="p-4 rounded-xl bg-slate-950 border border-slate-800">
            <div className="text-sm text-slate-400">Tổng Sát Thương</div>
            <div className="text-2xl font-mono font-black text-emerald-300 mt-1">
              {Math.round(debrief.kda.damageDealt).toLocaleString('vi-VN')}
            </div>
          </div>

          <div className="p-4 rounded-xl bg-slate-950 border border-slate-800">
            <div className="text-sm text-slate-400">Phản Ứng Hóa Học</div>
            <div className="text-2xl font-mono font-black text-amber-300 mt-1">
              {debrief.reactionsTriggered.length}
            </div>
          </div>

          <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 col-span-2 sm:col-span-1">
            <div className="text-sm text-slate-400">K / D / A</div>
            <div className="text-2xl font-mono font-black text-cyan-300 mt-1">
              {debrief.kda.kills}/{debrief.kda.deaths}/{debrief.kda.assists}
            </div>
          </div>
        </div>

        {/* Triggered Chemical Equations */}
        {uniqueEquations.length > 0 && (
          <div className="space-y-2">
            <div className="text-sm font-bold text-cyan-300 flex items-center gap-1.5">
              <FlaskConical className="w-4 h-4" />
              <span>Phản Ứng Đã Kích Hoạt:</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {uniqueEquations.map((eq) => (
                <span
                  key={eq}
                  className="px-3 py-1.5 rounded-lg bg-slate-950 border border-cyan-500/35 font-mono text-sm font-bold text-cyan-200"
                >
                  {eq}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Real DB Persisted Rewards */}
        <div className="p-4 rounded-xl bg-slate-950 border border-amber-400/40 space-y-2">
          <div className="flex items-center justify-between text-sm font-bold">
            <span className="text-amber-200 flex items-center gap-1.5">
              <Coins className="w-4 h-4 text-amber-300" />
              Phần Thưởng Thực Tế
            </span>
            <span className="text-emerald-300 font-mono">
              {savingRewards
                ? 'Đang lưu vào DB...'
                : persistedRewards?.syncedToServer
                  ? '✓ Đã cộng vào DB'
                  : '✓ Đã cộng ví'}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-4 font-mono text-lg font-extrabold">
            <span className="text-amber-300">
              +{persistedRewards?.elc ?? debrief.knowledgeTokensEarned} ELC
            </span>
            <span className="text-cyan-300">
              +{persistedRewards?.atm ?? (isVictory ? 20 : 5)} ATM
            </span>
            <span className="text-emerald-300">
              +{persistedRewards?.xp ?? debrief.xpEarned} XP
            </span>
          </div>
        </div>

        {/* 2 Clear Action Buttons */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
          <button
            type="button"
            onClick={() => {
              sound.playUiClick();
              onRematch();
            }}
            className="min-h-[50px] px-5 rounded-xl bg-gradient-to-r from-cyan-400 to-sky-500 hover:brightness-110 text-slate-950 text-base font-extrabold inline-flex items-center justify-center gap-2 transition"
          >
            <RotateCcw className="w-5 h-5" />
            <span>Chơi Lại</span>
          </button>

          <button
            type="button"
            onClick={() => {
              sound.playUiClick();
              onClose();
            }}
            className="min-h-[50px] px-5 rounded-xl border border-slate-700 bg-slate-800 hover:bg-slate-700 text-white text-base font-bold transition"
          >
            Về Sảnh
          </button>
        </div>
      </div>
    </ModalPortal>
  );
};
