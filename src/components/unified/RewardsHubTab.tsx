// src/components/unified/RewardsHubTab.tsx
// Consolidated Tab 3 (/rewards — Cửa Hàng & Nhiệm Vụ):
// 3 clean sub-tabs: Nhiệm Vụ & Phúc Lợi | Cửa Hàng | Sự Kiện

import React, { Suspense, useState } from 'react';
import { PlayerProfile } from '../../domain/types';
import type { PublicUser } from '../../services/rustApiClient';
import { MissionsTab } from '../missions/MissionsTab';
import { BoosterShopTab } from '../shop/BoosterShopTab';
import { EventsTab } from '../events/EventsTab';
import { CurrencyValueGuide } from '../ui/CurrencyValueGuide';
import type { GachaPackOpenSession } from '../../domain/gachaChoreography';
import { sound } from '../../audio/soundEngine';
import { Award, ShoppingBag, Flame, Gift, Sparkles, Palette } from 'lucide-react';

const CosmeticShopV4Tab = React.lazy(() =>
  import('../v4/CosmeticShopV4Tab').then((m) => ({ default: m.CosmeticShopV4Tab })),
);

export interface RewardsHubTabProps {
  profile: PlayerProfile;
  rustUser: PublicUser | null;
  initialSubTab?: 'MISSIONS' | 'SHOP' | 'EVENTS';
  onUserChange: (user: PublicUser) => void;
  onUpdateProfile: (updater: (prev: PlayerProfile) => PlayerProfile) => void;
  onStartPackOpenSession: (session: GachaPackOpenSession) => void;
  onRequireAuth: () => void;
  onOpenGiftcode: () => void;
  onOpenDailyLogin: () => void;
  onNavigateCoreTab: (tab: 'PLAY' | 'DECK' | 'REWARDS' | 'CODEX') => void;
}

export const RewardsHubTab: React.FC<RewardsHubTabProps> = ({
  profile,
  rustUser,
  initialSubTab = 'MISSIONS',
  onUserChange,
  onUpdateProfile,
  onStartPackOpenSession,
  onRequireAuth,
  onOpenGiftcode,
  onOpenDailyLogin,
  onNavigateCoreTab,
}) => {
  const [subTab, setSubTab] = useState<'MISSIONS' | 'SHOP' | 'EVENTS'>(initialSubTab);
  const [shopMode, setShopMode] = useState<'PACKS' | 'COSMETICS'>('PACKS');

  const displayElc = rustUser ? rustUser.elc : profile.knowledgeTokens;
  const displayAtm = rustUser ? rustUser.atm : (profile.elementalShards || 0);

  return (
    <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 space-y-6 animate-fadeIn">
      {/* Header + 3 Core Sub-Tabs */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/90 p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl sm:text-3xl font-black text-white">
            Cửa Hàng &amp; Nhiệm Vụ
          </h1>
          <p className="text-base text-slate-300">
            Hệ thống tiền tệ thống nhất: <strong className="text-amber-300">ELC</strong> (phổ thông) &amp;{' '}
            <strong className="text-cyan-300">ATM</strong> (cao cấp · 1 ATM ≈ 10 ELC).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              sound.playUiClick();
              setSubTab('MISSIONS');
            }}
            className={`min-h-[46px] px-4 py-2 rounded-xl text-base font-bold inline-flex items-center gap-2 border transition ${
              subTab === 'MISSIONS'
                ? 'bg-cyan-400 text-slate-950 border-cyan-300 shadow'
                : 'bg-slate-950 text-slate-200 border-slate-700 hover:border-slate-500'
            }`}
          >
            <Award className="w-5 h-5" />
            <span>Nhiệm Vụ &amp; Phúc Lợi</span>
          </button>

          <button
            type="button"
            onClick={() => {
              sound.playUiClick();
              setSubTab('SHOP');
            }}
            className={`min-h-[46px] px-4 py-2 rounded-xl text-base font-bold inline-flex items-center gap-2 border transition ${
              subTab === 'SHOP'
                ? 'bg-amber-400 text-slate-950 border-amber-300 shadow'
                : 'bg-slate-950 text-slate-200 border-slate-700 hover:border-slate-500'
            }`}
          >
            <ShoppingBag className="w-5 h-5" />
            <span>Cửa Hàng</span>
          </button>

          <button
            type="button"
            onClick={() => {
              sound.playUiClick();
              setSubTab('EVENTS');
            }}
            className={`min-h-[46px] px-4 py-2 rounded-xl text-base font-bold inline-flex items-center gap-2 border transition ${
              subTab === 'EVENTS'
                ? 'bg-rose-400 text-slate-950 border-rose-300 shadow'
                : 'bg-slate-950 text-slate-200 border-slate-700 hover:border-slate-500'
            }`}
          >
            <Flame className="w-5 h-5" />
            <span>Sự Kiện</span>
          </button>

          <button
            type="button"
            onClick={() => {
              sound.playUiClick();
              onOpenGiftcode();
            }}
            className="min-h-[46px] px-4 py-2 rounded-xl text-base font-bold inline-flex items-center gap-2 border border-emerald-400/45 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25 transition"
          >
            <Gift className="w-5 h-5" />
            <span>Giftcode</span>
          </button>
        </div>
      </div>

      {/* Unified Currency Value Guide (ELC vs ATM · 1 ATM ≈ 10 ELC) */}
      <CurrencyValueGuide
        elcBalance={displayElc}
        atmBalance={displayAtm}
        defaultExpanded={subTab === 'SHOP'}
      />

      {/* Sub-Tab Content */}
      {subTab === 'MISSIONS' && (
        <MissionsTab
          profile={profile}
          updateProfile={onUpdateProfile}
          initialView="QUESTS"
          onOpenDailyLogin={onOpenDailyLogin}
          onNavigateTab={(legacyTab) => {
            if (legacyTab === 'SHOP' || legacyTab === 'COSMETIC_SHOP') setSubTab('SHOP');
            else if (legacyTab === 'EVENTS') setSubTab('EVENTS');
            else if (legacyTab === 'DECK' || legacyTab === 'COLLECTION') onNavigateCoreTab('DECK');
            else if (legacyTab === 'CODEX') onNavigateCoreTab('CODEX');
            else onNavigateCoreTab('PLAY');
          }}
        />
      )}

      {subTab === 'SHOP' && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                sound.playUiClick();
                setShopMode('PACKS');
              }}
              className={`min-h-[44px] px-4 py-2 rounded-xl text-base font-bold inline-flex items-center gap-2 border transition ${
                shopMode === 'PACKS'
                  ? 'bg-amber-500/20 text-amber-200 border-amber-400'
                  : 'bg-slate-900 text-slate-300 border-slate-700 hover:text-white'
              }`}
            >
              <Sparkles className="w-5 h-5" />
              <span>Gói Bài Nguyên Tố</span>
            </button>

            <button
              type="button"
              onClick={() => {
                sound.playUiClick();
                setShopMode('COSMETICS');
              }}
              className={`min-h-[44px] px-4 py-2 rounded-xl text-base font-bold inline-flex items-center gap-2 border transition ${
                shopMode === 'COSMETICS'
                  ? 'bg-fuchsia-500/20 text-fuchsia-200 border-fuchsia-400'
                  : 'bg-slate-900 text-slate-300 border-slate-700 hover:text-white'
              }`}
            >
              <Palette className="w-5 h-5" />
              <span>Ngoại Trang &amp; Chủ Đề</span>
            </button>
          </div>

          {shopMode === 'PACKS' ? (
            <BoosterShopTab
              profile={profile}
              onUpdateProfile={onUpdateProfile}
              onStartPackOpenSession={onStartPackOpenSession}
            />
          ) : (
            <Suspense
              fallback={
                <div className="p-10 text-center text-base text-slate-300">
                  Đang tải Cửa Hàng Ngoại Trang...
                </div>
              }
            >
              <CosmeticShopV4Tab
                user={rustUser}
                onUserChange={onUserChange}
                onRequireAuth={onRequireAuth}
                onStartPackOpenSession={onStartPackOpenSession}
              />
            </Suspense>
          )}
        </div>
      )}

      {subTab === 'EVENTS' && (
        <EventsTab
          profile={profile}
          updateProfile={onUpdateProfile}
          onOpenDailyLogin={onOpenDailyLogin}
          onNavigateTab={(legacyTab) => {
            if (legacyTab === 'SHOP' || legacyTab === 'COSMETIC_SHOP') setSubTab('SHOP');
            else if (legacyTab === 'DECK') onNavigateCoreTab('DECK');
            else if (legacyTab === 'CODEX') onNavigateCoreTab('CODEX');
            else onNavigateCoreTab('PLAY');
          }}
        />
      )}
    </div>
  );
};
