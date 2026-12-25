// src/components/unified/RewardsHubTab.tsx
// Consolidated Tab 3 (/rewards — Cửa Hàng & Nhiệm Vụ) — Phase 2 AAA Redesign:
// Eliminates redundant 2-layer shop buttons; renders 3 crisp top tabs (Nhiệm Vụ & Phúc Lợi | Cửa Hàng | Sự Kiện)
// and mounts the unified single-row Liquid Pill Commercial Shop Hub directly under Cửa Hàng!

import React, { Suspense, useState } from 'react';
import { PlayerProfile } from '../../domain/types';
import type { PublicUser } from '../../services/rustApiClient';
import { MissionsTab } from '../missions/MissionsTab';
import { EventsTab } from '../events/EventsTab';
import { CurrencyValueGuide } from '../ui/CurrencyValueGuide';
import type { GachaPackOpenSession } from '../../domain/gachaChoreography';
import { sound } from '../../audio/soundEngine';
import { Award, ShoppingBag, Flame, Gift, Sparkles } from 'lucide-react';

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
  onOpenVfxVault?: () => void;
  onNavigateCoreTab: (tab: 'PLAY' | 'DECK' | 'REWARDS' | 'CODEX') => void;
}

export const RewardsHubTab: React.FC<RewardsHubTabProps> = ({
  profile,
  rustUser,
  initialSubTab = 'SHOP',
  onUserChange,
  onUpdateProfile,
  onStartPackOpenSession,
  onRequireAuth,
  onOpenGiftcode,
  onOpenDailyLogin,
  onOpenVfxVault,
  onNavigateCoreTab,
}) => {
  const [subTab, setSubTab] = useState<'MISSIONS' | 'SHOP' | 'EVENTS'>(initialSubTab);

  const displayElc = rustUser ? rustUser.elc : profile.knowledgeTokens;
  const displayAtm = rustUser ? rustUser.atm : (profile.elementalShards || 0);

  return (
    <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 space-y-5 animate-fadeIn">
      {/* Header + 3 Core Sub-Tabs (Single clean row on desktop) */}
      <div className="rounded-2xl border border-slate-800/90 bg-slate-900/90 backdrop-blur-md p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4 shadow-xl">
        <div className="space-y-1">
          <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
            Cửa Hàng &amp; Nhiệm Vụ
          </h1>
          <p className="text-sm sm:text-base text-slate-300">
            Hệ thống tiền tệ thống nhất: <strong className="text-amber-300">ELC</strong> (phổ thông) &amp;{' '}
            <strong className="text-cyan-300">ATM</strong> (cao cấp · 1 ATM ≈ 10 ELC) · 480+ Ngoại Trang &amp; 530+ VFX.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              sound.playUiClick();
              setSubTab('MISSIONS');
            }}
            className={`min-h-[44px] px-4 py-2 rounded-xl text-sm sm:text-base font-bold inline-flex items-center gap-2 border transition whitespace-nowrap ${
              subTab === 'MISSIONS'
                ? 'bg-cyan-400 text-slate-950 border-cyan-300 shadow'
                : 'bg-slate-950 text-slate-200 border-slate-700 hover:border-slate-500'
            }`}
          >
            <Award className="w-4 h-4 sm:w-5 sm:h-5" />
            <span>Nhiệm Vụ</span>
          </button>

          <button
            type="button"
            onClick={() => {
              sound.playUiClick();
              setSubTab('SHOP');
            }}
            className={`min-h-[44px] px-4 py-2 rounded-xl text-sm sm:text-base font-bold inline-flex items-center gap-2 border transition whitespace-nowrap ${
              subTab === 'SHOP'
                ? 'bg-amber-400 text-slate-950 border-amber-300 shadow'
                : 'bg-slate-950 text-slate-200 border-slate-700 hover:border-slate-500'
            }`}
          >
            <ShoppingBag className="w-4 h-4 sm:w-5 sm:h-5" />
            <span>Cửa Hàng AAA</span>
          </button>

          <button
            type="button"
            onClick={() => {
              sound.playUiClick();
              setSubTab('EVENTS');
            }}
            className={`min-h-[44px] px-4 py-2 rounded-xl text-sm sm:text-base font-bold inline-flex items-center gap-2 border transition whitespace-nowrap ${
              subTab === 'EVENTS'
                ? 'bg-rose-400 text-slate-950 border-rose-300 shadow'
                : 'bg-slate-950 text-slate-200 border-slate-700 hover:border-slate-500'
            }`}
          >
            <Flame className="w-4 h-4 sm:w-5 sm:h-5" />
            <span>Sự Kiện</span>
          </button>

          <button
            type="button"
            onClick={() => {
              sound.playUiClick();
              onOpenGiftcode();
            }}
            className="min-h-[44px] px-3.5 py-2 rounded-xl text-sm sm:text-base font-bold inline-flex items-center gap-1.5 border border-emerald-400/45 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25 transition whitespace-nowrap"
          >
            <Gift className="w-4 h-4 sm:w-5 sm:h-5" />
            <span>Giftcode</span>
          </button>

          {onOpenVfxVault && (
            <button
              type="button"
              onClick={() => {
                sound.playUiClick();
                onOpenVfxVault();
              }}
              className="min-h-[44px] px-3.5 py-2 rounded-xl text-sm sm:text-base font-bold inline-flex items-center gap-1.5 border border-fuchsia-400/50 bg-fuchsia-500/15 text-fuchsia-200 hover:bg-fuchsia-500/25 transition whitespace-nowrap"
            >
              <Sparkles className="w-4 h-4 sm:w-5 sm:h-5" />
              <span>530+ VFX</span>
            </button>
          )}
        </div>
      </div>

      {/* Unified Currency Value Guide (collapsed by default inside Shop for clean viewport) */}
      <CurrencyValueGuide
        elcBalance={displayElc}
        atmBalance={displayAtm}
        defaultExpanded={false}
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
        <Suspense
          fallback={
            <div className="p-10 text-center text-base text-slate-300">
              Đang tải Cửa Hàng AAA ELEMENTA...
            </div>
          }
        >
          <CosmeticShopV4Tab
            user={rustUser}
            profile={profile}
            onUserChange={onUserChange}
            onUpdateProfile={onUpdateProfile}
            onRequireAuth={onRequireAuth}
            onStartPackOpenSession={onStartPackOpenSession}
            onOpenVfxVault={onOpenVfxVault}
          />
        </Suspense>
      )}

      {subTab === 'EVENTS' && (
        <EventsTab
          profile={profile}
          updateProfile={onUpdateProfile}
          onOpenDailyLogin={onOpenDailyLogin}
          onNavigateTab={(legacyTab) => {
            if (legacyTab === 'SHOP' || legacyTab === 'COSMETIC_SHOP') setSubTab('SHOP');
            else if (legacyTab === 'DECK') onNavigateCoreTab('DECK');
            else onNavigateCoreTab('PLAY');
          }}
        />
      )}
    </div>
  );
};
