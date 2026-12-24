// src/components/Navbar.tsx
// Universal Navigation Bar for ELEMENTA v4.0 / v4.5
// Mobile-first 360px safe layout, WCAG 2.1 AA ARIA landmarks, ELC/ATM wallet,
// Inbox bell badge, Living Avatar account button, and conditional Admin link.

import React from 'react';
import { PlayerProfile } from '../domain/types';
import { sound } from '../audio/soundEngine';
import type { PublicUser } from '../services/rustApiClient';
import { LivingAvatarFrame } from '../vfx/LivingAvatarFrame';
import {
  BookOpen,
  Sword,
  Palette,
  Volume2,
  VolumeX,
  HelpCircle,
  Flame,
  Coins,
  Atom,
  Home,
  Cloud,
  Gift,
  Gamepad2,
  Award,
  CheckSquare,
  Bell,
  User,
  ShoppingBag,
  Layers,
  BookMarked,
  Castle,
  ShieldAlert,
  Sliders,
  Wand2,
  Play,
  Zap,
} from 'lucide-react';
import { UnifiedResourceTab } from './resources/UnifiedResourcesModal';
import { EventsEngine } from '../domain/eventsEngine';

export type ActiveTab =
  | 'MENU'
  | 'PLAY'
  | 'DUEL'
  | 'BATTLE'
  | 'CAMPAIGN'
  | 'COLLECTION'
  | 'DECK'
  | 'SHOP'
  | 'CODEX'
  | 'WORKSHOP'
  | 'TUTORIAL'
  | 'TEACHER'
  | 'TCG_MENU'
  | 'MOBA_MENU'
  | 'LIBRARY'
  | 'ROSTER'
  | 'SKILLS'
  | 'RANKED'
  | 'QUESTS'
  | 'MISSIONS'
  | 'EVENTS'
  | 'ECONOMY'
  | 'COSMETIC_SHOP'
  | 'ADMIN'
  | 'HANDBOOK'
  | 'TOWER'
  | 'DECK_V4'
  | 'YUGIOH_DUEL'
  | 'SKILL_FORGE'
  | 'PRO_MOBA';

interface NavbarProps {
  activeTab: ActiveTab;
  setActiveTab: (tab: ActiveTab) => void;
  systemMode?: 'HOME' | 'TCG' | 'MOBA';
  onNavigateHome?: () => void;
  onEnterTcg?: () => void;
  onEnterMoba?: () => void;
  profile: PlayerProfile;
  rustUser?: PublicUser | null;
  unreadInboxCount?: number;
  isMuted: boolean;
  toggleMute: () => void;
  openTutorial: () => void;
  openCompendium: () => void;
  openCalculator: () => void;
  openBondingLab: () => void;
  openUnifiedResources?: (tab?: UnifiedResourceTab) => void;
  openMultiplayerLobby?: () => void;
  openJudgeDemo?: () => void;
  openAuthModal?: () => void;
  openDailyLogin?: () => void;
  openInbox?: (tab?: 'inbox' | 'giftcode') => void;
  openAuthV4?: () => void;
  openAudioVfx?: () => void;
  openHeroForge?: () => void;
  openPlayableTutorial?: () => void;
}

function formatCompactBalance(value: number): string {
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
  if (value >= 10_000) return `${(value / 1_000).toFixed(1)}K`;
  return value.toLocaleString('vi-VN');
}

function getUserInitials(name?: string | null): string {
  const clean = (name ?? '').trim();
  if (!clean) return 'EL';
  const parts = clean.split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0] ?? ''}${parts[parts.length - 1][0] ?? ''}`.toUpperCase();
  }
  return clean.slice(0, 2).toUpperCase();
}

const V4_STANDALONE_TABS: ReadonlySet<ActiveTab> = new Set([
  'MENU',
  'PLAY',
  'MISSIONS',
  'EVENTS',
  'ECONOMY',
  'COSMETIC_SHOP',
  'ADMIN',
  'HANDBOOK',
  'TOWER',
  'DECK_V4',
  'YUGIOH_DUEL',
  'SKILL_FORGE',
  'PRO_MOBA',
  'CODEX',
  'WORKSHOP',
]);

export const Navbar: React.FC<NavbarProps> = ({
  activeTab,
  setActiveTab,
  systemMode = 'HOME',
  onNavigateHome,
  onEnterTcg,
  onEnterMoba,
  profile,
  rustUser = null,
  unreadInboxCount = 0,
  isMuted,
  toggleMute,
  openTutorial,
  openUnifiedResources,
  openAuthModal,
  openDailyLogin,
  openInbox,
  openAuthV4,
  openAudioVfx,
  openHeroForge,
  openPlayableTutorial,
}) => {
  const loginState = EventsEngine.getDailyLoginState();
  const isAdmin = rustUser?.role === 'admin' || rustUser?.role === 'super_admin';
  const elcBalance = rustUser ? rustUser.elc : profile.knowledgeTokens;
  const atmBalance = rustUser ? rustUser.atm : (profile.elementalShards || 0);
  const isInActiveMatch =
    activeTab === 'BATTLE' ||
    activeTab === 'DUEL' ||
    activeTab === 'YUGIOH_DUEL' ||
    activeTab === 'PRO_MOBA';

  const isTcgActive =
    activeTab === 'TCG_MENU' ||
    activeTab === 'DUEL' ||
    activeTab === 'CAMPAIGN' ||
    activeTab === 'COLLECTION' ||
    activeTab === 'DECK' ||
    activeTab === 'SHOP' ||
    (systemMode === 'TCG' && !V4_STANDALONE_TABS.has(activeTab));

  const isMobaActive =
    activeTab === 'MOBA_MENU' ||
    activeTab === 'BATTLE' ||
    activeTab === 'ROSTER' ||
    activeTab === 'SKILLS' ||
    (systemMode === 'MOBA' && !V4_STANDALONE_TABS.has(activeTab));

  const handleBrandClick = () => {
    sound.playUiClick();
    if (onNavigateHome) {
      onNavigateHome();
    } else {
      setActiveTab('MENU');
    }
  };

  const handleTcgClick = () => {
    sound.playUiClick();
    if (onEnterTcg) {
      onEnterTcg();
    } else {
      setActiveTab('TCG_MENU');
    }
  };

  const handleMobaClick = () => {
    sound.playUiClick();
    if (onEnterMoba) {
      onEnterMoba();
    } else {
      setActiveTab('MOBA_MENU');
    }
  };

  const navigateTab = (tab: ActiveTab) => {
    sound.playUiClick();
    setActiveTab(tab);
  };

  return (
    <>
      <header
        className="sticky top-0 z-40 bg-obsidian/95 backdrop-blur-md border-b border-navy-light/60 shadow-xl select-none w-full max-w-full overflow-x-clip"
        role="banner"
      >
        {/* Row 1: Brand + Primary Navigation + Right Utility Cluster */}
        <div className="max-w-7xl mx-auto px-2.5 sm:px-6 py-2.5 sm:py-3 flex items-center justify-between gap-1.5 sm:gap-3">
          {/* Brand / Logo */}
          <div
            role="button"
            tabIndex={0}
            onClick={handleBrandClick}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                handleBrandClick();
              }
            }}
            className="flex items-center gap-2 cursor-pointer group select-none shrink-0 focus-visible:ring-2 focus-visible:ring-cyan-ion focus-visible:outline-none rounded-xl p-0.5"
            title="Về Trang Chủ Sảnh Chính"
            aria-label="Về trang chủ Sảnh chính ELEMENTA"
          >
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-gradient-to-br from-cyan-ion via-navy to-coral-reaction p-0.5 shadow-md shadow-cyan-ion/20 group-hover:shadow-cyan-ion/50 transition-all shrink-0">
              <div className="w-full h-full bg-obsidian rounded-[10px] flex items-center justify-center">
                <span className="font-serif font-black text-ivory text-base sm:text-lg tracking-wider">E</span>
              </div>
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="font-serif font-black tracking-wider sm:tracking-widest text-ivory text-xs sm:text-base">
                  ELEMENTA
                </span>
                <span className="text-[9px] uppercase font-mono px-1.5 py-0.2 rounded bg-cyan-ion/20 text-cyan-ion border border-cyan-ion/40 font-bold hidden xl:inline">
                  v4.5
                </span>
              </div>
              <p className="hidden sm:block text-[10px] text-ivory-muted tracking-tight font-sans">
                Trận Chiến Nguyên Tố
              </p>
            </div>
          </div>

          {/* Primary High-Level Navigation (Desktop >=768px) */}
          <nav
            aria-label="Điều hướng chính"
            className="hidden md:flex items-center gap-1 bg-navy/90 p-1 rounded-xl border border-navy-light/60 shadow-inner min-w-0 overflow-x-auto"
          >
            <button
              onClick={handleBrandClick}
              aria-current={activeTab === 'MENU' ? 'page' : undefined}
              className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all shrink-0 focus-visible:ring-2 focus-visible:ring-cyan-ion focus-visible:outline-none ${
                activeTab === 'MENU'
                  ? 'bg-cyan-ion text-obsidian shadow-sm shadow-cyan-ion/40'
                  : 'text-ivory-muted hover:text-ivory hover:bg-navy-light/60'
              }`}
            >
              <Home className="w-3.5 h-3.5" />
              <span>Sảnh</span>
            </button>

            <button
              onClick={() => navigateTab('PLAY')}
              aria-current={activeTab === 'PLAY' ? 'page' : undefined}
              className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all shrink-0 focus-visible:ring-2 focus-visible:ring-sky-400 focus-visible:outline-none ${
                activeTab === 'PLAY'
                  ? 'bg-gradient-to-r from-sky-500 to-blue-600 text-obsidian shadow-md shadow-sky-500/30'
                  : 'text-ivory-muted hover:text-sky-300 hover:bg-navy-light/60'
              }`}
            >
              <Gamepad2 className="w-3.5 h-3.5 text-sky-400" />
              <span>Chơi</span>
            </button>

            <button
              onClick={handleTcgClick}
              aria-current={isTcgActive ? 'page' : undefined}
              className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all shrink-0 focus-visible:ring-2 focus-visible:ring-amber-400 focus-visible:outline-none ${
                isTcgActive
                  ? 'bg-gradient-to-r from-amber-500 to-amber-600 text-obsidian shadow-md shadow-amber-500/30'
                  : 'text-ivory-muted hover:text-amber-300 hover:bg-navy-light/60'
              }`}
            >
              <Sword className="w-3.5 h-3.5 text-amber-400" />
              <span>TCG</span>
            </button>

            <button
              onClick={handleMobaClick}
              aria-current={isMobaActive ? 'page' : undefined}
              className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all shrink-0 focus-visible:ring-2 focus-visible:ring-cyan-ion focus-visible:outline-none ${
                isMobaActive
                  ? 'bg-gradient-to-r from-cyan-500 to-cyan-600 text-obsidian shadow-md shadow-cyan-500/30'
                  : 'text-ivory-muted hover:text-cyan-300 hover:bg-navy-light/60'
              }`}
            >
              <Flame className="w-3.5 h-3.5 text-cyan-400" />
              <span>MOBA</span>
            </button>

            <button
              onClick={() => navigateTab('MISSIONS')}
              aria-current={activeTab === 'MISSIONS' ? 'page' : undefined}
              className={`hidden xl:flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs font-semibold transition-all shrink-0 focus-visible:ring-2 focus-visible:ring-emerald-400 focus-visible:outline-none ${
                activeTab === 'MISSIONS'
                  ? 'bg-navy-light text-emerald-300 font-bold border border-emerald-400/40'
                  : 'text-ivory-muted hover:text-emerald-300 hover:bg-navy-light/60'
              }`}
            >
              <CheckSquare className="w-3.5 h-3.5 text-emerald-400" />
              <span>Nhiệm Vụ</span>
            </button>

            <button
              onClick={() => navigateTab('EVENTS')}
              aria-current={activeTab === 'EVENTS' ? 'page' : undefined}
              className={`hidden xl:flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs font-semibold transition-all shrink-0 focus-visible:ring-2 focus-visible:ring-rose-400 focus-visible:outline-none ${
                activeTab === 'EVENTS'
                  ? 'bg-navy-light text-rose-300 font-bold border border-rose-400/40'
                  : 'text-ivory-muted hover:text-rose-300 hover:bg-navy-light/60'
              }`}
            >
              <Award className="w-3.5 h-3.5 text-rose-400" />
              <span>Sự Kiện</span>
            </button>

            <span className="w-px h-5 bg-navy-light/60 mx-0.5 shrink-0" aria-hidden="true" />

            <button
              onClick={() => navigateTab('CODEX')}
              aria-current={activeTab === 'CODEX' ? 'page' : undefined}
              className={`flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs font-semibold transition-all shrink-0 focus-visible:ring-2 focus-visible:ring-yellow-400 focus-visible:outline-none ${
                activeTab === 'CODEX'
                  ? 'bg-navy-light text-yellow-300 font-bold border border-yellow-400/40'
                  : 'text-ivory-muted hover:text-yellow-300 hover:bg-navy-light/60'
              }`}
            >
              <BookOpen className="w-3.5 h-3.5 text-yellow-400" />
              <span>Bảng TH</span>
            </button>

            <button
              onClick={() => navigateTab('WORKSHOP')}
              aria-current={activeTab === 'WORKSHOP' ? 'page' : undefined}
              className={`flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs font-semibold transition-all shrink-0 focus-visible:ring-2 focus-visible:ring-teal-400 focus-visible:outline-none ${
                activeTab === 'WORKSHOP'
                  ? 'bg-navy-light text-teal-300 font-bold border border-teal-400/40'
                  : 'text-ivory-muted hover:text-teal-300 hover:bg-navy-light/60'
              }`}
            >
              <Palette className="w-3.5 h-3.5 text-teal-400" />
              <span>Xưởng AI</span>
            </button>
          </nav>

          {/* Right Action Cluster: ELC/ATM + Inbox Bell + Account Avatar + Audio/VFX + Mute */}
          <div className="flex items-center gap-1 sm:gap-2 shrink-0">
            {/* Compact ELC / ATM Currency Chips */}
            <button
              type="button"
              onClick={() => navigateTab('ECONOMY')}
              className="flex items-center gap-1.5 px-2 py-1 rounded-xl bg-navy/90 hover:bg-navy-light border border-navy-light text-[10px] sm:text-xs font-mono transition-all focus-visible:ring-2 focus-visible:ring-cyan-ion focus-visible:outline-none"
              aria-label={`Tài sản: ${elcBalance} ELC, ${atmBalance} ATM`}
              title="Mở Trung Tâm Phúc Lợi (ELC & ATM)"
            >
              <span className="inline-flex items-center gap-0.5 text-amber-300 font-bold">
                <Coins className="w-3 h-3 text-amber-400 shrink-0" />
                <span>{formatCompactBalance(elcBalance)}</span>
                <span className="hidden sm:inline text-[10px] text-amber-400/80">ELC</span>
              </span>
              <span className="text-navy-light" aria-hidden="true">|</span>
              <span className="inline-flex items-center gap-0.5 text-cyan-300 font-bold">
                <Atom className="w-3 h-3 text-cyan-400 shrink-0" />
                <span>{formatCompactBalance(atmBalance)}</span>
                <span className="hidden sm:inline text-[10px] text-cyan-400/80">ATM</span>
              </span>
            </button>

            {/* Compact Inbox Bell with Red Unread Badge */}
            {openInbox && (
              <button
                type="button"
                onClick={() => {
                  sound.playUiClick();
                  openInbox('inbox');
                }}
                className="relative p-1.5 sm:p-2 rounded-xl bg-navy hover:bg-navy-light text-cyan-200 border border-navy-light/70 transition-all shadow-sm focus-visible:ring-2 focus-visible:ring-cyan-ion focus-visible:outline-none"
                title="Hòm Thư & Giftcode"
                aria-label={
                  unreadInboxCount > 0
                    ? `Hòm thư có ${unreadInboxCount} thư chưa nhận`
                    : 'Mở Hòm thư và Giftcode'
                }
              >
                <Bell className="w-4 h-4 text-cyan-300" />
                {unreadInboxCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-rose-500 text-white text-[9px] font-black flex items-center justify-center shadow ring-1 ring-obsidian">
                    {unreadInboxCount > 99 ? '99+' : unreadInboxCount}
                  </span>
                )}
              </button>
            )}

            {/* Account / Living Avatar Button (Opens AuthV4Modal) */}
            {openAuthV4 && (
              <button
                type="button"
                onClick={() => {
                  sound.playUiClick();
                  openAuthV4();
                }}
                className="flex items-center gap-1.5 px-1.5 sm:px-2 py-1 rounded-xl bg-navy hover:bg-navy-light text-ivory border border-cyan-500/40 text-xs font-bold transition-all shadow-sm focus-visible:ring-2 focus-visible:ring-cyan-ion focus-visible:outline-none"
                title={rustUser ? `Tài khoản: ${rustUser.display_name}` : 'Đăng nhập / Đăng ký tài khoản'}
                aria-label={rustUser ? `Tài khoản ${rustUser.display_name}` : 'Đăng nhập tài khoản ELEMENTA'}
              >
                {rustUser ? (
                  <>
                    <LivingAvatarFrame
                      frameId={rustUser.equipped?.avatar_frame}
                      size={24}
                      avatarText={getUserInitials(rustUser.display_name)}
                    />
                    <span className="hidden xl:inline max-w-[84px] truncate text-cyan-200">
                      {rustUser.display_name}
                    </span>
                  </>
                ) : (
                  <>
                    <User className="w-4 h-4 text-cyan-300" />
                    <span className="hidden lg:inline text-cyan-200">Tài Khoản</span>
                  </>
                )}
              </button>
            )}

            {/* Audio / VFX Settings Button (Desktop/Tablet) */}
            {openAudioVfx && (
              <button
                type="button"
                onClick={() => {
                  sound.playUiClick();
                  openAudioVfx();
                }}
                className="hidden sm:flex p-2 rounded-xl bg-navy hover:bg-navy-light text-fuchsia-300 border border-fuchsia-500/35 transition-all shadow-sm focus-visible:ring-2 focus-visible:ring-cyan-ion focus-visible:outline-none"
                title="Cài Đặt Âm Thanh & Hiệu Ứng VFX"
                aria-label="Mở cài đặt âm thanh và hiệu ứng VFX"
              >
                <Sliders className="w-4 h-4" />
              </button>
            )}

            {/* Daily Login Rewards Gift Button (Desktop) */}
            {openDailyLogin && (
              <button
                type="button"
                onClick={() => {
                  sound.playUiClick();
                  openDailyLogin();
                }}
                className="hidden lg:flex relative p-2 rounded-xl bg-navy hover:bg-navy-light text-amber-300 border border-amber-500/40 transition-all shadow-sm focus-visible:ring-2 focus-visible:ring-amber-400 focus-visible:outline-none"
                title="Điểm danh 7 ngày nhận quà"
                aria-label="Điểm danh nhận quà hàng ngày"
              >
                <Gift className="w-4 h-4 text-amber-400" />
                {loginState.canClaimToday && (
                  <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-rose-500" />
                )}
              </button>
            )}

            {/* Spotlight Tour Guided Help Button (Desktop) */}
            <button
              type="button"
              onClick={() => {
                sound.playUiClick();
                openTutorial();
              }}
              className="hidden md:flex p-2 rounded-xl bg-navy hover:bg-navy-light text-ivory-muted hover:text-cyan-ion border border-navy-light/60 transition-all shadow-sm focus-visible:ring-2 focus-visible:ring-cyan-ion focus-visible:outline-none"
              title="Mở Spotlight Tour Hướng Dẫn"
              aria-label="Mở Spotlight Tour hướng dẫn người chơi"
            >
              <HelpCircle className="w-4 h-4" />
            </button>

            {/* Sound Toggle Button */}
            <button
              type="button"
              onClick={toggleMute}
              className="p-1.5 sm:p-2 rounded-xl bg-navy hover:bg-navy-light text-ivory-muted hover:text-ivory border border-navy-light/60 transition-all shadow-sm focus-visible:ring-2 focus-visible:ring-cyan-ion focus-visible:outline-none"
              title={isMuted ? 'Bật âm thanh' : 'Tắt âm thanh'}
              aria-label={isMuted ? 'Bật âm thanh trò chơi' : 'Tắt âm thanh trò chơi'}
            >
              {isMuted ? (
                <VolumeX className="w-4 h-4 text-coral-reaction" />
              ) : (
                <Volume2 className="w-4 h-4 text-cyan-ion" />
              )}
            </button>
          </div>
        </div>

        {/* Row 2 (Desktop >=768px): Slim v4.5 Hub Strip + Quick Modals + Conditional Admin */}
        <div className="hidden md:block border-t border-navy-light/40 bg-navy/55">
          <div className="max-w-7xl mx-auto px-3 sm:px-6 py-1.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 overflow-x-auto">
              <button
                type="button"
                onClick={() => navigateTab('YUGIOH_DUEL')}
                aria-current={activeTab === 'YUGIOH_DUEL' ? 'page' : undefined}
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-black transition-all shrink-0 focus-visible:ring-2 focus-visible:ring-amber-400 focus-visible:outline-none ${
                  activeTab === 'YUGIOH_DUEL'
                    ? 'bg-amber-500/25 text-amber-200 border border-amber-400/60'
                    : 'text-ivory-muted hover:text-amber-300 hover:bg-navy-light/50'
                }`}
              >
                <Sword className="w-3.5 h-3.5 text-amber-400" />
                <span>Đấu Bài YGO</span>
              </button>

              <button
                type="button"
                onClick={() => navigateTab('PRO_MOBA')}
                aria-current={activeTab === 'PRO_MOBA' ? 'page' : undefined}
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-black transition-all shrink-0 focus-visible:ring-2 focus-visible:ring-cyan-ion focus-visible:outline-none ${
                  activeTab === 'PRO_MOBA'
                    ? 'bg-cyan-500/25 text-cyan-200 border border-cyan-400/60'
                    : 'text-ivory-muted hover:text-cyan-300 hover:bg-navy-light/50'
                }`}
              >
                <Flame className="w-3.5 h-3.5 text-cyan-400" />
                <span>MOBA Pro</span>
              </button>

              <button
                type="button"
                onClick={() => navigateTab('SKILL_FORGE')}
                aria-current={activeTab === 'SKILL_FORGE' ? 'page' : undefined}
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all shrink-0 focus-visible:ring-2 focus-visible:ring-fuchsia-400 focus-visible:outline-none ${
                  activeTab === 'SKILL_FORGE'
                    ? 'bg-fuchsia-500/20 text-fuchsia-200 border border-fuchsia-400/60'
                    : 'text-ivory-muted hover:text-fuchsia-300 hover:bg-navy-light/50'
                }`}
              >
                <Zap className="w-3.5 h-3.5 text-fuchsia-400" />
                <span>Xưởng Kỹ Năng</span>
              </button>

              <span className="w-px h-4 bg-navy-light/50 shrink-0" aria-hidden="true" />

              <button
                type="button"
                onClick={() => navigateTab('ECONOMY')}
                aria-current={activeTab === 'ECONOMY' ? 'page' : undefined}
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all shrink-0 focus-visible:ring-2 focus-visible:ring-cyan-ion focus-visible:outline-none ${
                  activeTab === 'ECONOMY'
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/50'
                    : 'text-ivory-muted hover:text-emerald-300 hover:bg-navy-light/50'
                }`}
              >
                <Coins className="w-3.5 h-3.5 text-emerald-400" />
                <span>Phúc Lợi</span>
              </button>

              <button
                type="button"
                onClick={() => navigateTab('COSMETIC_SHOP')}
                aria-current={activeTab === 'COSMETIC_SHOP' ? 'page' : undefined}
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all shrink-0 focus-visible:ring-2 focus-visible:ring-cyan-ion focus-visible:outline-none ${
                  activeTab === 'COSMETIC_SHOP'
                    ? 'bg-amber-500/20 text-amber-300 border border-amber-400/50'
                    : 'text-ivory-muted hover:text-amber-300 hover:bg-navy-light/50'
                }`}
              >
                <ShoppingBag className="w-3.5 h-3.5 text-amber-400" />
                <span>Shop Ngoại Trang</span>
              </button>

              <button
                type="button"
                onClick={() => navigateTab('TOWER')}
                aria-current={activeTab === 'TOWER' ? 'page' : undefined}
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all shrink-0 focus-visible:ring-2 focus-visible:ring-cyan-ion focus-visible:outline-none ${
                  activeTab === 'TOWER'
                    ? 'bg-rose-500/20 text-rose-300 border border-rose-400/50'
                    : 'text-ivory-muted hover:text-rose-300 hover:bg-navy-light/50'
                }`}
              >
                <Castle className="w-3.5 h-3.5 text-rose-400" />
                <span>Tháp 15T</span>
              </button>

              <button
                type="button"
                onClick={() => navigateTab('DECK_V4')}
                aria-current={activeTab === 'DECK_V4' ? 'page' : undefined}
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all shrink-0 focus-visible:ring-2 focus-visible:ring-cyan-ion focus-visible:outline-none ${
                  activeTab === 'DECK_V4'
                    ? 'bg-sky-500/20 text-sky-300 border border-sky-400/50'
                    : 'text-ivory-muted hover:text-sky-300 hover:bg-navy-light/50'
                }`}
              >
                <Layers className="w-3.5 h-3.5 text-sky-400" />
                <span>Bộ Bài v4</span>
              </button>

              <button
                type="button"
                onClick={() => navigateTab('HANDBOOK')}
                aria-current={activeTab === 'HANDBOOK' ? 'page' : undefined}
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all shrink-0 focus-visible:ring-2 focus-visible:ring-cyan-ion focus-visible:outline-none ${
                  activeTab === 'HANDBOOK'
                    ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-400/50'
                    : 'text-ivory-muted hover:text-cyan-300 hover:bg-navy-light/50'
                }`}
              >
                <BookMarked className="w-3.5 h-3.5 text-cyan-400" />
                <span>Sổ Tay</span>
              </button>

              {isAdmin && (
                <button
                  type="button"
                  onClick={() => navigateTab('ADMIN')}
                  aria-current={activeTab === 'ADMIN' ? 'page' : undefined}
                  className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-black transition-all shrink-0 focus-visible:ring-2 focus-visible:ring-rose-400 focus-visible:outline-none ${
                    activeTab === 'ADMIN'
                      ? 'bg-rose-500 text-white shadow-sm'
                      : 'bg-rose-500/15 text-rose-300 border border-rose-400/45 hover:bg-rose-500/25'
                  }`}
                >
                  <ShieldAlert className="w-3.5 h-3.5" />
                  <span>Quản Trị</span>
                </button>
              )}
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {openHeroForge && (
                <button
                  type="button"
                  onClick={() => {
                    sound.playUiClick();
                    openHeroForge();
                  }}
                  className="hidden lg:flex items-center gap-1 px-2.5 py-1 rounded-lg bg-fuchsia-500/15 hover:bg-fuchsia-500/25 text-fuchsia-300 border border-fuchsia-400/40 text-[11px] font-bold transition-all focus-visible:ring-2 focus-visible:ring-cyan-ion focus-visible:outline-none"
                >
                  <Wand2 className="w-3.5 h-3.5" />
                  <span>Tạo Tướng AI</span>
                </button>
              )}

              {openPlayableTutorial && (
                <button
                  type="button"
                  onClick={() => {
                    sound.playUiClick();
                    openPlayableTutorial();
                  }}
                  className="hidden lg:flex items-center gap-1 px-2.5 py-1 rounded-lg bg-lime-500/15 hover:bg-lime-500/25 text-lime-300 border border-lime-400/40 text-[11px] font-bold transition-all focus-visible:ring-2 focus-visible:ring-cyan-ion focus-visible:outline-none"
                >
                  <Play className="w-3 h-3" />
                  <span>Thực Chiến 3p</span>
                </button>
              )}

              {openUnifiedResources && (
                <button
                  type="button"
                  data-tour="compendium-btn"
                  onClick={() => {
                    sound.playUiClick();
                    openUnifiedResources();
                  }}
                  className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-navy/90 hover:bg-navy-light text-cyan-300 border border-cyan-500/40 text-[11px] font-bold transition-all focus-visible:ring-2 focus-visible:ring-cyan-ion focus-visible:outline-none"
                  title="Cẩm Nang & Tài Nguyên Hóa Học Chuẩn GDPT 2018"
                  aria-label="Cẩm Nang & Tài Nguyên Hóa Học Chuẩn GDPT 2018"
                >
                  <BookOpen className="w-3.5 h-3.5 text-cyan-400" />
                  <span>Cẩm Nang & Tài Nguyên</span>
                </button>
              )}

              {openAuthModal && (
                <button
                  type="button"
                  onClick={() => {
                    sound.playUiClick();
                    openAuthModal();
                  }}
                  className="hidden xl:flex items-center gap-1 px-2 py-1 rounded-lg bg-navy hover:bg-navy-light text-cyan-300 border border-navy-light/70 text-[11px] font-semibold transition-all focus-visible:ring-2 focus-visible:ring-cyan-ion focus-visible:outline-none"
                  title="Đồng bộ Cloud Firestore"
                  aria-label="Cổng tài khoản và đồng bộ Cloud"
                >
                  <Cloud className="w-3.5 h-3.5 text-cyan-400" />
                  <span>Cloud</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Mobile Fixed Bottom Navigation Bar (<768px, hidden during live BATTLE/DUEL to prevent overlap) */}
      <nav
        aria-label="Điều hướng di động"
        className={`md:hidden fixed bottom-0 inset-x-0 z-40 bg-obsidian/95 backdrop-blur-md border-t border-navy-light/70 safe-pb shadow-[0_-8px_24px_rgba(0,0,0,0.45)] ${
          isInActiveMatch ? 'hidden' : 'block'
        }`}
      >
        <div className="flex items-center gap-0.5 px-1.5 py-1.5 overflow-x-auto text-[10px] font-mono w-full max-w-full">
          <button
            type="button"
            onClick={handleBrandClick}
            aria-current={activeTab === 'MENU' ? 'page' : undefined}
            aria-label="Về Sảnh chính"
            className={`flex flex-col items-center gap-0.5 px-2 py-1 rounded-lg min-w-[50px] shrink-0 focus-visible:ring-1 focus-visible:ring-cyan-ion focus-visible:outline-none ${
              activeTab === 'MENU' ? 'bg-cyan-ion/15 text-cyan-ion font-bold' : 'text-ivory-muted'
            }`}
          >
            <Home className="w-3.5 h-3.5" />
            <span>Sảnh</span>
          </button>

          <button
            type="button"
            onClick={() => navigateTab('PLAY')}
            aria-current={activeTab === 'PLAY' ? 'page' : undefined}
            aria-label="Chọn chế độ chơi"
            className={`flex flex-col items-center gap-0.5 px-2 py-1 rounded-lg min-w-[50px] shrink-0 focus-visible:ring-1 focus-visible:ring-sky-400 focus-visible:outline-none ${
              activeTab === 'PLAY' ? 'bg-sky-500/15 text-sky-400 font-bold' : 'text-ivory-muted'
            }`}
          >
            <Gamepad2 className="w-3.5 h-3.5" />
            <span>Chơi</span>
          </button>

          <button
            type="button"
            onClick={handleTcgClick}
            aria-current={isTcgActive ? 'page' : undefined}
            aria-label="Đấu Bài TCG"
            className={`flex flex-col items-center gap-0.5 px-2 py-1 rounded-lg min-w-[50px] shrink-0 focus-visible:ring-1 focus-visible:ring-amber-400 focus-visible:outline-none ${
              isTcgActive ? 'bg-amber-500/15 text-amber-400 font-bold' : 'text-ivory-muted'
            }`}
          >
            <Sword className="w-3.5 h-3.5" />
            <span>TCG</span>
          </button>

          <button
            type="button"
            onClick={handleMobaClick}
            aria-current={isMobaActive ? 'page' : undefined}
            aria-label="Đấu Trường MOBA"
            className={`flex flex-col items-center gap-0.5 px-2 py-1 rounded-lg min-w-[50px] shrink-0 focus-visible:ring-1 focus-visible:ring-cyan-ion focus-visible:outline-none ${
              isMobaActive ? 'bg-cyan-500/15 text-cyan-400 font-bold' : 'text-ivory-muted'
            }`}
          >
            <Flame className="w-3.5 h-3.5" />
            <span>MOBA</span>
          </button>

          <button
            type="button"
            onClick={() => navigateTab('YUGIOH_DUEL')}
            aria-current={activeTab === 'YUGIOH_DUEL' ? 'page' : undefined}
            aria-label="Đấu Bài Chuẩn Yu-Gi-Oh! v4.5"
            className={`flex flex-col items-center gap-0.5 px-2 py-1 rounded-lg min-w-[54px] shrink-0 focus-visible:ring-1 focus-visible:ring-amber-400 focus-visible:outline-none ${
              activeTab === 'YUGIOH_DUEL' ? 'bg-amber-500/20 text-amber-300 font-bold' : 'text-ivory-muted'
            }`}
          >
            <Sword className="w-3.5 h-3.5" />
            <span>Bài v4.5</span>
          </button>

          <button
            type="button"
            onClick={() => navigateTab('PRO_MOBA')}
            aria-current={activeTab === 'PRO_MOBA' ? 'page' : undefined}
            aria-label="Đấu Trường MOBA Pro 2.5D"
            className={`flex flex-col items-center gap-0.5 px-2 py-1 rounded-lg min-w-[56px] shrink-0 focus-visible:ring-1 focus-visible:ring-cyan-ion focus-visible:outline-none ${
              activeTab === 'PRO_MOBA' ? 'bg-cyan-500/20 text-cyan-300 font-bold' : 'text-ivory-muted'
            }`}
          >
            <Flame className="w-3.5 h-3.5" />
            <span>MOBA Pro</span>
          </button>

          <button
            type="button"
            onClick={() => navigateTab('SKILL_FORGE')}
            aria-current={activeTab === 'SKILL_FORGE' ? 'page' : undefined}
            aria-label="Xưởng Kỹ Năng Liên Thông"
            className={`flex flex-col items-center gap-0.5 px-2 py-1 rounded-lg min-w-[54px] shrink-0 focus-visible:ring-1 focus-visible:ring-fuchsia-400 focus-visible:outline-none ${
              activeTab === 'SKILL_FORGE' ? 'bg-fuchsia-500/20 text-fuchsia-300 font-bold' : 'text-ivory-muted'
            }`}
          >
            <Zap className="w-3.5 h-3.5" />
            <span>Kỹ Năng</span>
          </button>

          <button
            type="button"
            onClick={() => navigateTab('ECONOMY')}
            aria-current={activeTab === 'ECONOMY' ? 'page' : undefined}
            aria-label="Trung tâm Phúc Lợi"
            className={`flex flex-col items-center gap-0.5 px-2 py-1 rounded-lg min-w-[54px] shrink-0 focus-visible:ring-1 focus-visible:ring-emerald-400 focus-visible:outline-none ${
              activeTab === 'ECONOMY' ? 'bg-emerald-500/15 text-emerald-400 font-bold' : 'text-ivory-muted'
            }`}
          >
            <Coins className="w-3.5 h-3.5" />
            <span>Phúc Lợi</span>
          </button>

          <button
            type="button"
            onClick={() => navigateTab('COSMETIC_SHOP')}
            aria-current={activeTab === 'COSMETIC_SHOP' ? 'page' : undefined}
            aria-label="Shop Ngoại Trang"
            className={`flex flex-col items-center gap-0.5 px-2 py-1 rounded-lg min-w-[50px] shrink-0 focus-visible:ring-1 focus-visible:ring-amber-400 focus-visible:outline-none ${
              activeTab === 'COSMETIC_SHOP' ? 'bg-amber-500/15 text-amber-300 font-bold' : 'text-ivory-muted'
            }`}
          >
            <ShoppingBag className="w-3.5 h-3.5" />
            <span>Shop</span>
          </button>

          <button
            type="button"
            onClick={() => navigateTab('TOWER')}
            aria-current={activeTab === 'TOWER' ? 'page' : undefined}
            aria-label="Tháp Thí Nghiệm 15 Tầng"
            className={`flex flex-col items-center gap-0.5 px-2 py-1 rounded-lg min-w-[50px] shrink-0 focus-visible:ring-1 focus-visible:ring-rose-400 focus-visible:outline-none ${
              activeTab === 'TOWER' ? 'bg-rose-500/15 text-rose-400 font-bold' : 'text-ivory-muted'
            }`}
          >
            <Castle className="w-3.5 h-3.5" />
            <span>Tháp</span>
          </button>

          <button
            type="button"
            onClick={() => navigateTab('DECK_V4')}
            aria-current={activeTab === 'DECK_V4' ? 'page' : undefined}
            aria-label="Xưởng Bộ Bài"
            className={`flex flex-col items-center gap-0.5 px-2 py-1 rounded-lg min-w-[54px] shrink-0 focus-visible:ring-1 focus-visible:ring-sky-400 focus-visible:outline-none ${
              activeTab === 'DECK_V4' ? 'bg-sky-500/15 text-sky-400 font-bold' : 'text-ivory-muted'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Bộ Bài</span>
          </button>

          <button
            type="button"
            onClick={() => navigateTab('HANDBOOK')}
            aria-current={activeTab === 'HANDBOOK' ? 'page' : undefined}
            aria-label="Sổ Tay Toàn Diện"
            className={`flex flex-col items-center gap-0.5 px-2 py-1 rounded-lg min-w-[54px] shrink-0 focus-visible:ring-1 focus-visible:ring-cyan-400 focus-visible:outline-none ${
              activeTab === 'HANDBOOK' ? 'bg-cyan-500/15 text-cyan-300 font-bold' : 'text-ivory-muted'
            }`}
          >
            <BookMarked className="w-3.5 h-3.5" />
            <span>Sổ Tay</span>
          </button>

          <button
            type="button"
            onClick={() => navigateTab('CODEX')}
            aria-current={activeTab === 'CODEX' ? 'page' : undefined}
            aria-label="Bảng Tuần Hoàn Hóa Học"
            className={`flex flex-col items-center gap-0.5 px-2 py-1 rounded-lg min-w-[54px] shrink-0 focus-visible:ring-1 focus-visible:ring-yellow-400 focus-visible:outline-none ${
              activeTab === 'CODEX' ? 'bg-yellow-500/15 text-yellow-400 font-bold' : 'text-ivory-muted'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>Bảng TH</span>
          </button>

          {isAdmin && (
            <button
              type="button"
              onClick={() => navigateTab('ADMIN')}
              aria-current={activeTab === 'ADMIN' ? 'page' : undefined}
              aria-label="Bảng Điều Khiển Quản Trị"
              className={`flex flex-col items-center gap-0.5 px-2 py-1 rounded-lg min-w-[54px] shrink-0 focus-visible:ring-1 focus-visible:ring-rose-400 focus-visible:outline-none ${
                activeTab === 'ADMIN' ? 'bg-rose-500/20 text-rose-300 font-bold' : 'text-rose-400/80'
              }`}
            >
              <ShieldAlert className="w-3.5 h-3.5" />
              <span>Admin</span>
            </button>
          )}
        </div>
      </nav>
    </>
  );
};
