// src/components/Navbar.tsx
// Single-Tier Desktop Navigation (6 grouped items, zero horizontal overflow),
// 5-button Mobile Bottom Bar (>= 44x44px targets), Battle Guard Lock, and Portrait Landscape Prompt.

import React, { useEffect, useRef, useState } from 'react';
import { PlayerProfile } from '../domain/types';
import { sound } from '../audio/soundEngine';
import type { PublicUser } from '../services/rustApiClient';
import { LivingAvatarFrame } from '../vfx/LivingAvatarFrame';
import { EventsEngine } from '../domain/eventsEngine';
import type { UnifiedResourceTab } from './resources/UnifiedResourcesModal';
import {
  Atom,
  Award,
  Bell,
  BookMarked,
  BookOpen,
  Calendar,
  ChevronDown,
  Coins,
  Film,
  Flame,
  Gamepad2,
  Gift,
  GraduationCap,
  Home,
  Layers,
  Maximize2,
  RotateCw,
  Settings,
  ShieldAlert,
  ShoppingBag,
  Sliders,
  Sparkles,
  Sword,
  Swords,
  Trophy,
  User,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';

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
  | 'DECK_V4';

export type MissionSubView = 'QUESTS' | 'SEASON_PASS' | 'CHECKIN' | 'EVENTS';

export interface NavbarProps {
  activeTab: ActiveTab;
  setActiveTab: (tab: ActiveTab) => void;
  /** When true (active TCG or MOBA match), completely hides & locks Desktop Topbar and Mobile Bottom Bar */
  isInActiveMatch?: boolean;
  systemMode?: 'HOME' | 'TCG' | 'MOBA';
  onNavigateHome?: () => void;
  onEnterTcg?: () => void;
  onEnterMoba?: () => void;
  onOpenMissionsSection?: (section: MissionSubView) => void;
  profile: PlayerProfile;
  rustUser?: PublicUser | null;
  unreadInboxCount?: number;
  isMuted: boolean;
  toggleMute: () => void;
  openSettings: () => void;
  openTutorial: () => void;
  openUnifiedResources?: (tab?: UnifiedResourceTab) => void;
  openMultiplayerLobby?: () => void;
  openDailyLogin?: () => void;
  openInbox?: (tab?: 'inbox' | 'giftcode') => void;
  openAuth?: () => void;
  openAudioVfx?: () => void;
  openControlsEditor?: () => void;
  openMatchReplay?: () => void;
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

type DesktopDropdownId = 'play' | 'vault' | 'shop' | 'missions' | 'profile' | null;

/**
 * Sleek Landscape Fullscreen prompt/helper overlay when entering TCG or MOBA on portrait mobile.
 */
export const LandscapeMatchPrompt: React.FC<{ active: boolean }> = ({ active }) => {
  const [isPortraitMobile, setIsPortraitMobile] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if (!active) {
      setDismissed(false);
      return;
    }

    const checkOrientation = () => {
      if (typeof window === 'undefined') return;
      const w = window.innerWidth;
      const h = window.innerHeight;
      setIsPortraitMobile(w < 768 && h > w);
    };

    checkOrientation();
    window.addEventListener('resize', checkOrientation);
    window.addEventListener('orientationchange', checkOrientation);
    return () => {
      window.removeEventListener('resize', checkOrientation);
      window.removeEventListener('orientationchange', checkOrientation);
    };
  }, [active]);

  if (!active || !isPortraitMobile || dismissed) return null;

  const handleRequestLandscapeFullscreen = async () => {
    sound.playUiClick();
    try {
      const el = document.documentElement;
      if (el.requestFullscreen) {
        await el.requestFullscreen();
      }
      const orientation = screen.orientation as ScreenOrientation & {
        lock?: (orientation: string) => Promise<void>;
      };
      if (orientation?.lock) {
        await orientation.lock('landscape').catch(() => {});
      }
    } catch {
      // Browsers may restrict orientation lock outside PWA fullscreen
    }
    setDismissed(true);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Gợi ý xoay ngang màn hình toàn cảnh"
      className="fixed inset-0 z-[70] flex items-center justify-center bg-[#070B14]/92 backdrop-blur-md p-5 animate-fadeIn"
    >
      <div className="w-full max-w-sm rounded-3xl border border-cyan-400/35 bg-[#0E1627] p-6 text-center space-y-5 shadow-2xl">
        <div className="mx-auto w-16 h-16 rounded-2xl bg-cyan-500/15 border border-cyan-400/40 flex items-center justify-center text-cyan-300">
          <RotateCw className="w-8 h-8 animate-spin" style={{ animationDuration: '5s' }} />
        </div>
        <div className="space-y-2">
          <h2 className="text-lg font-extrabold text-white">Xoay Ngang Toàn Màn Hình</h2>
          <p className="text-xs text-slate-300 leading-relaxed">
            Đấu trường TCG và MOBA hiển thị tối ưu nhất ở chế độ ngang (Landscape) để quan sát trọn vẹn bàn đấu, bản đồ nhỏ và phím kỹ năng.
          </p>
        </div>
        <div className="space-y-2.5">
          <button
            type="button"
            onClick={() => void handleRequestLandscapeFullscreen()}
            className="w-full min-h-[48px] rounded-xl bg-gradient-to-r from-cyan-400 to-sky-500 text-slate-950 text-sm font-extrabold flex items-center justify-center gap-2 shadow-lg shadow-cyan-500/25 hover:brightness-110 transition"
          >
            <Maximize2 className="w-4 h-4" />
            <span>Bật Toàn Màn Hình Ngang</span>
          </button>
          <button
            type="button"
            onClick={() => {
              sound.playUiClick();
              setDismissed(true);
            }}
            className="w-full min-h-[44px] rounded-xl border border-slate-700 bg-slate-900/70 text-slate-300 hover:text-white text-xs font-bold transition"
          >
            Tiếp tục ở màn hình dọc
          </button>
        </div>
      </div>
    </div>
  );
};

export const Navbar: React.FC<NavbarProps> = ({
  activeTab,
  setActiveTab,
  isInActiveMatch = false,
  onNavigateHome,
  onEnterTcg,
  onEnterMoba,
  onOpenMissionsSection,
  profile,
  rustUser = null,
  unreadInboxCount = 0,
  isMuted,
  toggleMute,
  openSettings,
  openTutorial,
  openUnifiedResources,
  openMultiplayerLobby,
  openDailyLogin,
  openInbox,
  openAuth,
  openAudioVfx,
  openControlsEditor,
  openMatchReplay,
  openPlayableTutorial,
}) => {
  const [openDropdown, setOpenDropdown] = useState<DesktopDropdownId>(null);
  const [mobileProfileSheetOpen, setMobileProfileSheetOpen] = useState(false);
  const navRef = useRef<HTMLDivElement | null>(null);

  const loginState = EventsEngine.getDailyLoginState();
  const isAdmin = rustUser?.role === 'admin' || rustUser?.role === 'super_admin';
  const elcBalance = rustUser ? rustUser.elc : profile.knowledgeTokens;
  const atmBalance = rustUser ? rustUser.atm : (profile.elementalShards || 0);
  const displayName = rustUser?.display_name || profile.name || 'Học Giả';

  const effectiveInMatch =
    isInActiveMatch || activeTab === 'BATTLE' || activeTab === 'DUEL';

  // Close dropdown on outside click or Escape
  useEffect(() => {
    if (!openDropdown) return;
    const onPointerDown = (e: MouseEvent) => {
      if (navRef.current && !navRef.current.contains(e.target as Node)) {
        setOpenDropdown(null);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenDropdown(null);
    };
    document.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [openDropdown]);

  useEffect(() => {
    setOpenDropdown(null);
    setMobileProfileSheetOpen(false);
  }, [activeTab]);

  // BATTLE GUARD LOCK: Completely hide Topbar & Bottom Bar during active TCG/MOBA matches
  if (effectiveInMatch) {
    return <LandscapeMatchPrompt active={true} />;
  }

  const goTab = (tab: ActiveTab) => {
    sound.playUiClick();
    setOpenDropdown(null);
    setMobileProfileSheetOpen(false);
    setActiveTab(tab);
  };

  const handleBrandClick = () => {
    sound.playUiClick();
    setOpenDropdown(null);
    if (onNavigateHome) onNavigateHome();
    else setActiveTab('MENU');
  };

  const handleEnterTcg = () => {
    sound.playUiClick();
    setOpenDropdown(null);
    if (onEnterTcg) onEnterTcg();
    else setActiveTab('TCG_MENU');
  };

  const handleEnterMoba = () => {
    sound.playUiClick();
    setOpenDropdown(null);
    if (onEnterMoba) onEnterMoba();
    else setActiveTab('MOBA_MENU');
  };

  const handleMissionJump = (section: MissionSubView) => {
    sound.playUiClick();
    setOpenDropdown(null);
    setMobileProfileSheetOpen(false);
    if (section === 'CHECKIN' && openDailyLogin) {
      openDailyLogin();
      return;
    }
    if (onOpenMissionsSection) {
      onOpenMissionsSection(section);
    } else if (section === 'EVENTS') {
      setActiveTab('EVENTS');
    } else {
      setActiveTab('MISSIONS');
    }
  };

  // Active states for the 6 primary desktop groups
  const isHomeActive = activeTab === 'MENU';
  const isPlayActive =
    activeTab === 'PLAY' ||
    activeTab === 'TCG_MENU' ||
    activeTab === 'MOBA_MENU' ||
    activeTab === 'CAMPAIGN' ||
    activeTab === 'TUTORIAL';
  const isVaultActive =
    activeTab === 'COLLECTION' ||
    activeTab === 'LIBRARY' ||
    activeTab === 'DECK' ||
    activeTab === 'DECK_V4' ||
    activeTab === 'CODEX' ||
    activeTab === 'ROSTER' ||
    activeTab === 'SKILLS';
  const isShopActive = activeTab === 'COSMETIC_SHOP' || activeTab === 'SHOP' || activeTab === 'ECONOMY';
  const isMissionsActive =
    activeTab === 'MISSIONS' || activeTab === 'QUESTS' || activeTab === 'EVENTS';
  const isRankedActive = activeTab === 'RANKED';

  const navItemClass = (active: boolean) =>
    `inline-flex items-center gap-1 lg:gap-1.5 px-2 xl:px-2.5 2xl:px-3 py-2 rounded-xl text-xs 2xl:text-[13px] font-bold whitespace-nowrap shrink-0 transition-colors min-h-[38px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-ion ${
      active
        ? 'bg-cyan-500/15 text-cyan-200 border border-cyan-400/40 shadow-sm shadow-cyan-500/10'
        : 'text-slate-300 hover:text-white hover:bg-slate-800/75 border border-transparent'
    }`;

  return (
    <>
      {/* =====================================================================
          SINGLE-TIER UNIVERSAL TOP HEADER (DESKTOP + COMPACT MOBILE HEADER)
          ===================================================================== */}
      <header
        ref={navRef}
        role="banner"
        className="sticky top-0 z-40 w-full border-b border-slate-800/90 bg-[#0B0F19]/92 backdrop-blur-md safe-pt"
      >
        <div className="max-w-[1440px] mx-auto px-2.5 sm:px-4 lg:px-5 h-16 flex items-center justify-between gap-2 min-w-0">
          {/* LEFT: Clean ELEMENTA Logo (NO version badge!) */}
          <button
            type="button"
            onClick={handleBrandClick}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                handleBrandClick();
              }
            }}
            className="flex items-center gap-2 shrink-0 rounded-xl px-1 py-1 hover:bg-slate-800/50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-ion"
            aria-label="Về trang chủ Sảnh chính ELEMENTA"
          >
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-gradient-to-br from-cyan-400 via-sky-500 to-indigo-600 p-[1.5px] shadow-md shadow-cyan-500/20 shrink-0">
              <div className="w-full h-full rounded-[10px] bg-[#0B0F19] flex items-center justify-center">
                <Atom className="w-4 h-4 sm:w-5 sm:h-5 text-cyan-300" />
              </div>
            </div>
            <span className="font-serif font-black text-base sm:text-lg xl:text-xl tracking-wider text-white">
              ELEMENTA
            </span>
          </button>

          {/* CENTER: EXACTLY 6 GROUPED NAVIGATION ITEMS (Desktop >= md, 1 row, ZERO overlap/scroll) */}
          <nav
            aria-label="Điều hướng chính"
            className="hidden md:flex items-center justify-center gap-0.5 lg:gap-1 min-w-0 shrink"
          >
            {/* 1. Sảnh */}
            <button
              type="button"
              onClick={handleBrandClick}
              aria-current={activeTab === 'MENU' ? 'page' : undefined}
              className={navItemClass(isHomeActive)}
            >
              <Home className="w-4 h-4 shrink-0 text-cyan-400" />
              <span>Sảnh</span>
            </button>

            {/* 2. Chơi (Dropdown: TCG, MOBA, Học Viện Tân Thủ, Ghép Trận) */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  sound.playUiClick();
                  setOpenDropdown((prev) => (prev === 'play' ? null : 'play'));
                }}
                aria-expanded={openDropdown === 'play'}
                aria-haspopup="menu"
                className={navItemClass(isPlayActive)}
              >
                <Swords className="w-4 h-4 shrink-0 text-amber-400" />
                <span>Chơi</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 text-slate-400 transition-transform ${
                    openDropdown === 'play' ? 'rotate-180 text-cyan-300' : ''
                  }`}
                />
              </button>

              {openDropdown === 'play' && (
                <div
                  role="menu"
                  className="absolute left-0 top-full mt-2 w-72 rounded-2xl border border-slate-700/80 bg-[#0E1627]/98 backdrop-blur-xl shadow-2xl p-2 space-y-1 z-50 animate-slideDown"
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => goTab('PLAY')}
                    className="w-full p-2.5 rounded-xl hover:bg-slate-800/85 flex items-center gap-3 text-left transition"
                  >
                    <div className="w-9 h-9 rounded-lg bg-cyan-500/15 border border-cyan-400/30 flex items-center justify-center text-cyan-300 shrink-0">
                      <Gamepad2 className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-extrabold text-white">Trung Tâm Đấu Trường</div>
                      <div className="text-[11px] text-slate-400">Chọn chế độ, ghép trận &amp; đấu máy</div>
                    </div>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={handleEnterTcg}
                    className="w-full p-2.5 rounded-xl hover:bg-amber-500/10 flex items-center gap-3 text-left transition"
                  >
                    <div className="w-9 h-9 rounded-lg bg-amber-500/15 border border-amber-400/30 flex items-center justify-center text-amber-300 shrink-0">
                      <Sword className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-extrabold text-amber-200">ELEMENTA TCG</div>
                      <div className="text-[11px] text-slate-400">Đấu thẻ bài 8000 LP • 5+5+1 ô</div>
                    </div>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={handleEnterMoba}
                    className="w-full p-2.5 rounded-xl hover:bg-sky-500/10 flex items-center gap-3 text-left transition"
                  >
                    <div className="w-9 h-9 rounded-lg bg-sky-500/15 border border-sky-400/30 flex items-center justify-center text-sky-300 shrink-0">
                      <Flame className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-extrabold text-sky-200">ELEMENTA MOBA</div>
                      <div className="text-[11px] text-slate-400">Đấu trường 3v3 / 5v5 thời gian thực</div>
                    </div>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      sound.playUiClick();
                      setOpenDropdown(null);
                      if (openPlayableTutorial) openPlayableTutorial();
                      else setActiveTab('TUTORIAL');
                    }}
                    className="w-full p-2.5 rounded-xl hover:bg-emerald-500/10 flex items-center gap-3 text-left transition"
                  >
                    <div className="w-9 h-9 rounded-lg bg-emerald-500/15 border border-emerald-400/30 flex items-center justify-center text-emerald-300 shrink-0">
                      <GraduationCap className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-extrabold text-emerald-200">Học Viện Tân Thủ</div>
                      <div className="text-[11px] text-slate-400">Thực hành TCG &amp; MOBA nhận gói tân thủ</div>
                    </div>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      sound.playUiClick();
                      setOpenDropdown(null);
                      if (openMultiplayerLobby) openMultiplayerLobby();
                      else setActiveTab('PLAY');
                    }}
                    className="w-full p-2.5 rounded-xl hover:bg-indigo-500/10 flex items-center gap-3 text-left transition"
                  >
                    <div className="w-9 h-9 rounded-lg bg-indigo-500/15 border border-indigo-400/30 flex items-center justify-center text-indigo-300 shrink-0">
                      <Users className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-extrabold text-indigo-200">Ghép Trận &amp; Phòng Bạn Bè</div>
                      <div className="text-[11px] text-slate-400">PvP Xếp hạng &amp; mã phòng 6 ký tự</div>
                    </div>
                  </button>
                </div>
              )}
            </div>

            {/* 3. Kho Bài & Tướng */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  sound.playUiClick();
                  setOpenDropdown((prev) => (prev === 'vault' ? null : 'vault'));
                }}
                aria-expanded={openDropdown === 'vault'}
                aria-haspopup="menu"
                className={navItemClass(isVaultActive)}
              >
                <Layers className="w-4 h-4 shrink-0 text-emerald-400" />
                <span className="hidden 2xl:inline">Kho Bài &amp; Tướng</span>
                <span className="hidden lg:inline 2xl:hidden">Kho Bài</span>
                <span className="lg:hidden">Kho</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 text-slate-400 transition-transform ${
                    openDropdown === 'vault' ? 'rotate-180 text-cyan-300' : ''
                  }`}
                />
              </button>

              {openDropdown === 'vault' && (
                <div
                  role="menu"
                  className="absolute left-0 top-full mt-2 w-72 rounded-2xl border border-slate-700/80 bg-[#0E1627]/98 backdrop-blur-xl shadow-2xl p-2 space-y-1 z-50 animate-slideDown"
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => goTab('COLLECTION')}
                    className="w-full p-2.5 rounded-xl hover:bg-slate-800/85 flex items-center gap-3 text-left transition"
                  >
                    <Layers className="w-4 h-4 text-cyan-400 shrink-0" />
                    <div>
                      <div className="text-xs font-extrabold text-white">Kho Thẻ Bài &amp; Tướng</div>
                      <div className="text-[11px] text-slate-400">Quản lý bộ sưu tập &amp; Liên thông chế độ</div>
                    </div>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => goTab('DECK')}
                    className="w-full p-2.5 rounded-xl hover:bg-slate-800/85 flex items-center gap-3 text-left transition"
                  >
                    <Sparkles className="w-4 h-4 text-emerald-400 shrink-0" />
                    <div>
                      <div className="text-xs font-extrabold text-white">Xây Dựng Bộ Bài</div>
                      <div className="text-[11px] text-slate-400">Main 40–60 • Extra 15 • 10 Bộ Bài Mẫu</div>
                    </div>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => goTab('CODEX')}
                    className="w-full p-2.5 rounded-xl hover:bg-slate-800/85 flex items-center gap-3 text-left transition"
                  >
                    <Atom className="w-4 h-4 text-amber-400 shrink-0" />
                    <div>
                      <div className="text-xs font-extrabold text-white">Bảng Tuần Hoàn 118 Nguyên Tố</div>
                      <div className="text-[11px] text-slate-400">Mô hình nguyên tử 3D &amp; thưởng theo nhóm</div>
                    </div>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      sound.playUiClick();
                      setOpenDropdown(null);
                      if (openControlsEditor) openControlsEditor();
                      else openSettings();
                    }}
                    className="w-full p-2.5 rounded-xl hover:bg-slate-800/85 flex items-center gap-3 text-left transition"
                  >
                    <Gamepad2 className="w-4 h-4 text-violet-400 shrink-0" />
                    <div>
                      <div className="text-xs font-extrabold text-white">Cài Đặt Điều Khiển &amp; HUD</div>
                      <div className="text-[11px] text-slate-400">Phím tắt Desktop &amp; kéo thả Mobile HUD</div>
                    </div>
                  </button>
                </div>
              )}
            </div>

            {/* 4. Cửa Hàng */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  sound.playUiClick();
                  setOpenDropdown((prev) => (prev === 'shop' ? null : 'shop'));
                }}
                aria-expanded={openDropdown === 'shop'}
                aria-haspopup="menu"
                className={navItemClass(isShopActive)}
              >
                <ShoppingBag className="w-4 h-4 shrink-0 text-fuchsia-400" />
                <span>Cửa Hàng</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 text-slate-400 transition-transform ${
                    openDropdown === 'shop' ? 'rotate-180 text-cyan-300' : ''
                  }`}
                />
              </button>

              {openDropdown === 'shop' && (
                <div
                  role="menu"
                  className="absolute left-0 top-full mt-2 w-72 rounded-2xl border border-slate-700/80 bg-[#0E1627]/98 backdrop-blur-xl shadow-2xl p-2 space-y-1 z-50 animate-slideDown"
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => goTab('COSMETIC_SHOP')}
                    className="w-full p-2.5 rounded-xl hover:bg-slate-800/85 flex items-center gap-3 text-left transition"
                  >
                    <ShoppingBag className="w-4 h-4 text-fuchsia-400 shrink-0" />
                    <div>
                      <div className="text-xs font-extrabold text-white">Cửa Hàng Tổng Hợp &amp; Tùy Chỉnh</div>
                      <div className="text-[11px] text-slate-400">Skin, Tùy chỉnh giao diện, Bàn đấu, Nhạc nền</div>
                    </div>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => goTab('SHOP')}
                    className="w-full p-2.5 rounded-xl hover:bg-slate-800/85 flex items-center gap-3 text-left transition"
                  >
                    <Sparkles className="w-4 h-4 text-amber-400 shrink-0" />
                    <div>
                      <div className="text-xs font-extrabold text-white">Gói Bài &amp; Bộ Bài Dựng Sẵn</div>
                      <div className="text-[11px] text-slate-400">Mở gói bài 3D, Pity minh bạch &amp; Chế tác</div>
                    </div>
                  </button>
                </div>
              )}
            </div>

            {/* 5. Nhiệm Vụ & Sự Kiện */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  sound.playUiClick();
                  setOpenDropdown((prev) => (prev === 'missions' ? null : 'missions'));
                }}
                aria-expanded={openDropdown === 'missions'}
                aria-haspopup="menu"
                className={navItemClass(isMissionsActive)}
              >
                <Award className="w-4 h-4 shrink-0 text-amber-400" />
                <span className="hidden 2xl:inline">Nhiệm Vụ &amp; Sự Kiện</span>
                <span className="2xl:hidden">Nhiệm Vụ</span>
                {loginState.canClaimToday && (
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" aria-hidden="true" />
                )}
                <ChevronDown
                  className={`w-3.5 h-3.5 text-slate-400 transition-transform ${
                    openDropdown === 'missions' ? 'rotate-180 text-cyan-300' : ''
                  }`}
                />
              </button>

              {openDropdown === 'missions' && (
                <div
                  role="menu"
                  className="absolute right-0 lg:left-0 top-full mt-2 w-72 rounded-2xl border border-slate-700/80 bg-[#0E1627]/98 backdrop-blur-xl shadow-2xl p-2 space-y-1 z-50 animate-slideDown"
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => handleMissionJump('QUESTS')}
                    className="w-full p-2.5 rounded-xl hover:bg-slate-800/85 flex items-center gap-3 text-left transition"
                  >
                    <Award className="w-4 h-4 text-purple-400 shrink-0" />
                    <div>
                      <div className="text-xs font-extrabold text-white">Nhiệm Vụ Ngày &amp; Tuần</div>
                      <div className="text-[11px] text-slate-400">Tự động cộng thưởng ELC, ATM &amp; Gói bài</div>
                    </div>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => handleMissionJump('SEASON_PASS')}
                    className="w-full p-2.5 rounded-xl hover:bg-slate-800/85 flex items-center gap-3 text-left transition"
                  >
                    <Sparkles className="w-4 h-4 text-amber-400 shrink-0" />
                    <div>
                      <div className="text-xs font-extrabold text-amber-200">Thẻ Mùa Giải (Season Pass)</div>
                      <div className="text-[11px] text-slate-400">Nhánh Miễn Phí &amp; Cao Cấp • Trang phục mùa</div>
                    </div>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => handleMissionJump('CHECKIN')}
                    className="w-full p-2.5 rounded-xl hover:bg-slate-800/85 flex items-center justify-between gap-2 text-left transition"
                  >
                    <div className="flex items-center gap-3">
                      <Calendar className="w-4 h-4 text-cyan-400 shrink-0" />
                      <div>
                        <div className="text-xs font-extrabold text-white">Chuỗi Điểm Danh</div>
                        <div className="text-[11px] text-slate-400">Ngày {loginState.currentDay}/7</div>
                      </div>
                    </div>
                    {loginState.canClaimToday && (
                      <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 text-[10px] font-bold">
                        Nhận quà
                      </span>
                    )}
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => handleMissionJump('EVENTS')}
                    className="w-full p-2.5 rounded-xl hover:bg-slate-800/85 flex items-center gap-3 text-left transition"
                  >
                    <Flame className="w-4 h-4 text-rose-400 shrink-0" />
                    <div>
                      <div className="text-xs font-extrabold text-white">Sự Kiện Giới Hạn</div>
                      <div className="text-[11px] text-slate-400">Chiến dịch cộng đồng &amp; Thẻ Foil</div>
                    </div>
                  </button>
                </div>
              )}
            </div>

            {/* 6. Xếp Hạng */}
            <button
              type="button"
              onClick={() => goTab('RANKED')}
              aria-current={isRankedActive ? 'page' : undefined}
              className={navItemClass(isRankedActive)}
            >
              <Trophy className="w-4 h-4 shrink-0 text-yellow-400" />
              <span>Xếp Hạng</span>
            </button>
          </nav>

          {/* RIGHT: ELC & ATM Balance | Inbox | Player Profile Dropdown */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* ELC & ATM Wallet Pill */}
            <button
              type="button"
              onClick={() => goTab('COSMETIC_SHOP')}
              title="Số dư ELC & ATM — Nhấn để mở Cửa Hàng"
              className="flex items-center gap-1.5 px-2 py-1.5 rounded-xl border border-slate-800 bg-slate-900/90 hover:border-cyan-500/40 transition-colors min-h-[38px] font-mono text-[11px] sm:text-xs tabular-nums shrink-0"
            >
              <span className="inline-flex items-center gap-1 font-bold text-amber-300">
                <Coins className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span>{formatCompactBalance(elcBalance)}</span>
                <span className="hidden sm:inline text-[10px] text-amber-400/80">ELC</span>
              </span>
              <span className="w-px h-3.5 bg-slate-700" aria-hidden="true" />
              <span className="inline-flex items-center gap-1 font-bold text-cyan-300">
                <Atom className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                <span>{formatCompactBalance(atmBalance)}</span>
                <span className="hidden sm:inline text-[10px] text-cyan-400/80">ATM</span>
              </span>
            </button>

            {/* Inbox Bell with Unread Badge */}
            <button
              type="button"
              onClick={() => {
                sound.playUiClick();
                if (openInbox) openInbox('inbox');
              }}
              aria-label={
                unreadInboxCount > 0
                  ? `Hộp thư (${unreadInboxCount} thư chưa nhận)`
                  : 'Hộp thư và Giftcode'
              }
              title="Hộp thư & Giftcode"
              className="relative flex items-center justify-center w-10 h-10 rounded-xl border border-slate-800 bg-slate-900/90 text-slate-300 hover:text-white hover:border-cyan-500/40 transition"
            >
              <Bell className="w-4 h-4" />
              {unreadInboxCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-mono font-black flex items-center justify-center shadow">
                  {unreadInboxCount > 99 ? '99+' : unreadInboxCount}
                </span>
              )}
            </button>

            {/* Player Profile Dropdown (Desktop >= md) */}
            <div className="relative hidden md:block">
              <button
                type="button"
                onClick={() => {
                  sound.playUiClick();
                  setOpenDropdown((prev) => (prev === 'profile' ? null : 'profile'));
                }}
                aria-expanded={openDropdown === 'profile'}
                aria-haspopup="menu"
                aria-label="Hồ sơ người chơi và cài đặt"
                className="flex items-center gap-2 pl-1.5 pr-2.5 py-1 rounded-xl border border-slate-800 bg-slate-900/90 hover:border-cyan-500/45 transition min-h-[42px]"
              >
                <div className="shrink-0">
                  <LivingAvatarFrame
                    frameId={rustUser?.equipped?.avatar_frame ?? 'frame_default'}
                    size={30}
                    avatarText={getUserInitials(displayName)}
                  />
                </div>
                <div className="hidden xl:block text-left min-w-0 max-w-[100px]">
                  <div className="text-xs font-bold text-white truncate leading-tight">
                    {displayName}
                  </div>
                  <div className="text-[10px] font-mono text-slate-400 leading-tight">
                    Lv.{rustUser?.level ?? profile.level}
                  </div>
                </div>
                <ChevronDown
                  className={`w-3.5 h-3.5 text-slate-400 transition-transform ${
                    openDropdown === 'profile' ? 'rotate-180 text-cyan-300' : ''
                  }`}
                />
              </button>

              {openDropdown === 'profile' && (
                <div
                  role="menu"
                  className="absolute right-0 top-full mt-2 w-64 rounded-2xl border border-slate-700/80 bg-[#0E1627]/98 backdrop-blur-xl shadow-2xl p-2 space-y-1 z-50 animate-slideDown"
                >
                  {/* Profile header */}
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      sound.playUiClick();
                      setOpenDropdown(null);
                      if (openAuth) openAuth();
                    }}
                    className="w-full p-2.5 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-slate-800 flex items-center justify-between gap-2 text-left transition"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-extrabold text-white truncate">
                        {displayName}
                      </div>
                      <div className="text-[11px] text-cyan-300 truncate">
                        {rustUser ? rustUser.email : 'Đăng nhập / Đăng ký tài khoản'}
                      </div>
                    </div>
                    <User className="w-4 h-4 text-cyan-400 shrink-0" />
                  </button>

                  <div className="h-px bg-slate-800 my-1" />

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      sound.playUiClick();
                      setOpenDropdown(null);
                      openSettings();
                    }}
                    className="w-full px-3 py-2 rounded-xl hover:bg-slate-800/80 text-xs font-bold text-slate-200 flex items-center gap-2.5 transition"
                  >
                    <Settings className="w-4 h-4 text-cyan-400 shrink-0" />
                    <span>Cài đặt</span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      sound.playUiClick();
                      setOpenDropdown(null);
                      if (openUnifiedResources) openUnifiedResources('REACTIONS');
                      else goTab('HANDBOOK');
                    }}
                    className="w-full px-3 py-2 rounded-xl hover:bg-slate-800/80 text-xs font-bold text-slate-200 flex items-center gap-2.5 transition"
                  >
                    <BookMarked className="w-4 h-4 text-amber-400 shrink-0" />
                    <span>Cẩm nang</span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      sound.playUiClick();
                      setOpenDropdown(null);
                      if (openAudioVfx) openAudioVfx();
                      else openSettings();
                    }}
                    className="w-full px-3 py-2 rounded-xl hover:bg-slate-800/80 text-xs font-bold text-slate-200 flex items-center gap-2.5 transition"
                  >
                    <Sliders className="w-4 h-4 text-fuchsia-400 shrink-0" />
                    <span>Âm thanh &amp; Đồ họa</span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      sound.playUiClick();
                      setOpenDropdown(null);
                      if (openControlsEditor) openControlsEditor();
                      else openSettings();
                    }}
                    className="w-full px-3 py-2 rounded-xl hover:bg-slate-800/80 text-xs font-bold text-slate-200 flex items-center gap-2.5 transition"
                  >
                    <Gamepad2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span>Tùy chỉnh phím / HUD</span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      sound.playUiClick();
                      setOpenDropdown(null);
                      if (openMatchReplay) openMatchReplay();
                    }}
                    className="w-full px-3 py-2 rounded-xl hover:bg-slate-800/80 text-xs font-bold text-slate-200 flex items-center gap-2.5 transition"
                  >
                    <Film className="w-4 h-4 text-sky-400 shrink-0" />
                    <span>Xem lại trận đấu</span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      sound.playUiClick();
                      setOpenDropdown(null);
                      if (openInbox) openInbox('giftcode');
                    }}
                    className="w-full px-3 py-2 rounded-xl hover:bg-slate-800/80 text-xs font-bold text-slate-200 flex items-center gap-2.5 transition"
                  >
                    <Gift className="w-4 h-4 text-amber-400 shrink-0" />
                    <span>Nhập Giftcode</span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    aria-label={isMuted ? 'Bật âm thanh trò chơi' : 'Tắt âm thanh trò chơi'}
                    onClick={() => {
                      toggleMute();
                    }}
                    className="w-full px-3 py-2 rounded-xl hover:bg-slate-800/80 text-xs font-bold text-slate-200 flex items-center justify-between gap-2.5 transition"
                  >
                    <span className="flex items-center gap-2.5">
                      {isMuted ? (
                        <VolumeX className="w-4 h-4 text-rose-400 shrink-0" />
                      ) : (
                        <Volume2 className="w-4 h-4 text-cyan-400 shrink-0" />
                      )}
                      <span>{isMuted ? 'Đang tắt âm thanh' : 'Âm thanh đang bật'}</span>
                    </span>
                  </button>

                  {/* RBAC: ONLY show Quản trị when role is admin or super_admin */}
                  {isAdmin && (
                    <>
                      <div className="h-px bg-slate-800 my-1" />
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => goTab('ADMIN')}
                        className="w-full px-3 py-2.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/35 text-xs font-extrabold text-amber-200 flex items-center gap-2.5 transition"
                      >
                        <ShieldAlert className="w-4 h-4 text-amber-300 shrink-0" />
                        <span>Quản trị</span>
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* =====================================================================
          CLEAN 5-BUTTON MOBILE BOTTOM BAR (< md, touch targets >= 44x44px)
          ===================================================================== */}
      <nav
        aria-label="Điều hướng di động"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 border-t border-slate-800/90 bg-[#0B0F19]/96 backdrop-blur-md safe-pb"
      >
        <div className="grid grid-cols-5 h-16 px-1">
          <button
            type="button"
            onClick={handleBrandClick}
            className={`min-h-[48px] min-w-[44px] flex flex-col items-center justify-center gap-1 rounded-xl transition ${
              isHomeActive ? 'text-cyan-300' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Home className="w-5 h-5" />
            <span className="text-[11px] font-bold leading-none">Sảnh</span>
          </button>

          <button
            type="button"
            onClick={() => goTab('PLAY')}
            className={`min-h-[48px] min-w-[44px] flex flex-col items-center justify-center gap-1 rounded-xl transition ${
              isPlayActive ? 'text-amber-300' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Swords className="w-5 h-5" />
            <span className="text-[11px] font-bold leading-none">Chơi</span>
          </button>

          <button
            type="button"
            onClick={() => goTab('COLLECTION')}
            className={`min-h-[48px] min-w-[44px] flex flex-col items-center justify-center gap-1 rounded-xl transition ${
              isVaultActive ? 'text-emerald-300' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Layers className="w-5 h-5" />
            <span className="text-[11px] font-bold leading-none">Kho</span>
          </button>

          <button
            type="button"
            onClick={() => goTab('COSMETIC_SHOP')}
            className={`min-h-[48px] min-w-[44px] flex flex-col items-center justify-center gap-1 rounded-xl transition ${
              isShopActive ? 'text-fuchsia-300' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <ShoppingBag className="w-5 h-5" />
            <span className="text-[11px] font-bold leading-none">Shop</span>
          </button>

          <button
            type="button"
            onClick={() => {
              sound.playUiClick();
              setMobileProfileSheetOpen(true);
            }}
            className={`relative min-h-[48px] min-w-[44px] flex flex-col items-center justify-center gap-1 rounded-xl transition ${
              mobileProfileSheetOpen || isMissionsActive || isRankedActive || activeTab === 'ADMIN'
                ? 'text-cyan-300'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <User className="w-5 h-5" />
            <span className="text-[11px] font-bold leading-none">Hồ sơ</span>
            {(unreadInboxCount > 0 || loginState.canClaimToday) && (
              <span className="absolute top-2.5 right-4 w-2 h-2 rounded-full bg-rose-500" />
            )}
          </button>
        </div>
      </nav>

      {/* =====================================================================
          MOBILE PROFILE & TOOLS SHEET
          ===================================================================== */}
      {mobileProfileSheetOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Hồ sơ và tính năng khác"
          className="md:hidden fixed inset-0 z-50 flex items-end bg-slate-950/75 backdrop-blur-xs animate-fadeIn"
          onClick={() => setMobileProfileSheetOpen(false)}
        >
          <div
            className="w-full max-h-[85vh] overflow-y-auto rounded-t-3xl border-t border-slate-700/80 bg-[#0D1424] p-4 pb-8 space-y-4 shadow-2xl safe-pb"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-2 border-b border-slate-800">
              <div className="flex items-center gap-3 min-w-0">
                <LivingAvatarFrame
                  frameId={rustUser?.equipped?.avatar_frame ?? 'frame_default'}
                  size={44}
                  avatarText={getUserInitials(displayName)}
                />
                <div className="min-w-0">
                  <div className="text-sm font-extrabold text-white truncate">{displayName}</div>
                  <div className="text-xs text-slate-400 truncate">
                    {rustUser ? rustUser.email : `Cấp ${profile.level}`}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMobileProfileSheetOpen(false)}
                aria-label="Đóng"
                className="w-11 h-11 rounded-xl border border-slate-800 bg-slate-900 text-slate-400 hover:text-white flex items-center justify-center"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setMobileProfileSheetOpen(false);
                  if (openAuth) openAuth();
                }}
                className="min-h-[48px] px-3 py-2.5 rounded-xl border border-cyan-500/35 bg-cyan-500/15 text-cyan-200 text-xs font-extrabold flex items-center gap-2"
              >
                <User className="w-4 h-4 shrink-0" />
                <span>Tài khoản</span>
              </button>

              <button
                type="button"
                onClick={() => handleMissionJump('QUESTS')}
                className="min-h-[48px] px-3 py-2.5 rounded-xl border border-slate-800 bg-slate-900/90 text-slate-200 text-xs font-bold flex items-center gap-2"
              >
                <Award className="w-4 h-4 text-amber-400 shrink-0" />
                <span>Nhiệm Vụ &amp; Pass</span>
              </button>

              <button
                type="button"
                onClick={() => goTab('RANKED')}
                className="min-h-[48px] px-3 py-2.5 rounded-xl border border-slate-800 bg-slate-900/90 text-slate-200 text-xs font-bold flex items-center gap-2"
              >
                <Trophy className="w-4 h-4 text-yellow-400 shrink-0" />
                <span>Xếp Hạng</span>
              </button>

              <button
                type="button"
                onClick={() => goTab('CODEX')}
                className="min-h-[48px] px-3 py-2.5 rounded-xl border border-slate-800 bg-slate-900/90 text-slate-200 text-xs font-bold flex items-center gap-2"
              >
                <Atom className="w-4 h-4 text-cyan-400 shrink-0" />
                <span>118 Nguyên Tố</span>
              </button>

              <button
                type="button"
                onClick={() => goTab('DECK')}
                className="min-h-[48px] px-3 py-2.5 rounded-xl border border-slate-800 bg-slate-900/90 text-slate-200 text-xs font-bold flex items-center gap-2"
              >
                <Sparkles className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>Bộ Bài</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setMobileProfileSheetOpen(false);
                  if (openPlayableTutorial) openPlayableTutorial();
                  else openTutorial();
                }}
                className="min-h-[48px] px-3 py-2.5 rounded-xl border border-slate-800 bg-slate-900/90 text-slate-200 text-xs font-bold flex items-center gap-2"
              >
                <GraduationCap className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>Học Viện Tân Thủ</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setMobileProfileSheetOpen(false);
                  if (openControlsEditor) openControlsEditor();
                  else openSettings();
                }}
                className="min-h-[48px] px-3 py-2.5 rounded-xl border border-slate-800 bg-slate-900/90 text-slate-200 text-xs font-bold flex items-center gap-2"
              >
                <Gamepad2 className="w-4 h-4 text-violet-400 shrink-0" />
                <span>Phím / Mobile HUD</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setMobileProfileSheetOpen(false);
                  if (openAudioVfx) openAudioVfx();
                  else openSettings();
                }}
                className="min-h-[48px] px-3 py-2.5 rounded-xl border border-slate-800 bg-slate-900/90 text-slate-200 text-xs font-bold flex items-center gap-2"
              >
                <Sliders className="w-4 h-4 text-fuchsia-400 shrink-0" />
                <span>Âm Thanh &amp; Đồ Họa</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setMobileProfileSheetOpen(false);
                  if (openMatchReplay) openMatchReplay();
                }}
                className="min-h-[48px] px-3 py-2.5 rounded-xl border border-slate-800 bg-slate-900/90 text-slate-200 text-xs font-bold flex items-center gap-2"
              >
                <Film className="w-4 h-4 text-sky-400 shrink-0" />
                <span>Xem Lại Trận Đấu</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setMobileProfileSheetOpen(false);
                  if (openUnifiedResources) openUnifiedResources('REACTIONS');
                  else goTab('HANDBOOK');
                }}
                className="min-h-[48px] px-3 py-2.5 rounded-xl border border-slate-800 bg-slate-900/90 text-slate-200 text-xs font-bold flex items-center gap-2"
              >
                <BookOpen className="w-4 h-4 text-amber-400 shrink-0" />
                <span>Cẩm Nang</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setMobileProfileSheetOpen(false);
                  openSettings();
                }}
                className="min-h-[48px] px-3 py-2.5 rounded-xl border border-slate-800 bg-slate-900/90 text-slate-200 text-xs font-bold flex items-center gap-2"
              >
                <Settings className="w-4 h-4 text-slate-300 shrink-0" />
                <span>Cài Đặt</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setMobileProfileSheetOpen(false);
                  if (openInbox) openInbox('giftcode');
                }}
                className="min-h-[48px] px-3 py-2.5 rounded-xl border border-slate-800 bg-slate-900/90 text-slate-200 text-xs font-bold flex items-center gap-2"
              >
                <Gift className="w-4 h-4 text-amber-400 shrink-0" />
                <span>Giftcode</span>
              </button>
            </div>

            {isAdmin && (
              <button
                type="button"
                onClick={() => goTab('ADMIN')}
                className="w-full min-h-[48px] px-4 py-3 rounded-xl border border-amber-400/45 bg-amber-500/15 text-amber-200 text-sm font-extrabold flex items-center justify-center gap-2"
              >
                <ShieldAlert className="w-4 h-4" />
                <span>Bảng Quản Trị</span>
              </button>
            )}
          </div>
        </div>
      )}
    </>
  );
};
