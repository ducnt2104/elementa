// src/components/Navbar.tsx
// Consolidated 5-Tab Navigation Shell (P0 + P1 + P3):
// - Desktop (>= 1024px): Single Sticky Top Bar (70px, bg-slate-950/90 backdrop-blur-md border-b border-slate-800)
// - Mobile (< 1024px): Compact Top Bar (Logo + ELC/ATM + Avatar) + Fixed Bottom Tab Bar (max 5 tabs, pb-safe)
// - Battle Guard: Completely hides navigation during active TCG/MOBA matches.

import React, { useEffect, useState } from 'react';
import { PlayerProfile } from '../domain/types';
import { sound } from '../audio/soundEngine';
import type { PublicUser } from '../services/rustApiClient';
import { LivingAvatarFrame } from '../vfx/LivingAvatarFrame';
import { ModalPortal } from './ui/ModalPortal';
import { formatShortcut } from '../domain/shortcutsManager';
import {
  Atom,
  Bell,
  BookOpen,
  Coins,
  Gauge,
  HelpCircle,
  Keyboard,
  Layers,
  Maximize2,
  RotateCw,
  Search,
  ShieldAlert,
  ShoppingBag,
  Swords,
  Volume2,
  VolumeX,
} from 'lucide-react';

export type CoreRouteTab = 'PLAY' | 'DECK' | 'REWARDS' | 'CODEX' | 'ADMIN';

// Kept for backward compatibility with existing child tabs & legacy redirects
export type ActiveTab =
  | CoreRouteTab
  | 'MENU'
  | 'DUEL'
  | 'BATTLE'
  | 'CAMPAIGN'
  | 'COLLECTION'
  | 'SHOP'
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
  | 'HANDBOOK'
  | 'DECK_V4';

export type MissionSubView = 'QUESTS' | 'SEASON_PASS' | 'CHECKIN' | 'EVENTS';

export interface NavbarProps {
  activeTab: CoreRouteTab;
  onSelectTab: (tab: CoreRouteTab) => void;
  isInActiveMatch?: boolean;
  profile: PlayerProfile;
  rustUser?: PublicUser | null;
  unreadInboxCount?: number;
  isMuted: boolean;
  toggleMute: () => void;
  openTutorial: () => void;
  openShortcuts?: () => void;
  openCommandPalette?: () => void;
  openGraphics?: () => void;
  openInbox: () => void;
  openAuth: () => void;
}

function formatBalance(value: number): string {
  const safe = Math.max(0, Math.floor(value));
  if (safe >= 1_000_000) return `${(safe / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (safe >= 10_000) return `${Math.round(safe / 1_000)}K`;
  return safe.toLocaleString('vi-VN');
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

/**
 * Landscape suggestion overlay on portrait mobile when inside an active match.
 */
export const LandscapeMatchPrompt: React.FC<{ active: boolean }> = ({ active }) => {
  const [isPortraitMobile, setIsPortraitMobile] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if (!active) {
      setDismissed(false);
      return;
    }
    const check = () => {
      if (typeof window === 'undefined') return;
      setIsPortraitMobile(window.innerWidth < 768 && window.innerHeight > window.innerWidth);
    };
    check();
    window.addEventListener('resize', check);
    window.addEventListener('orientationchange', check);
    return () => {
      window.removeEventListener('resize', check);
      window.removeEventListener('orientationchange', check);
    };
  }, [active]);

  if (!active || !isPortraitMobile || dismissed) return null;

  const handleRequestFullscreen = async () => {
    sound.playUiClick();
    try {
      if (document.documentElement.requestFullscreen) {
        await document.documentElement.requestFullscreen();
      }
      const orientation = screen.orientation as ScreenOrientation & {
        lock?: (mode: string) => Promise<void>;
      };
      if (orientation?.lock) {
        await orientation.lock('landscape').catch(() => {});
      }
    } catch {
      // Browser may restrict orientation lock
    }
    setDismissed(true);
  };

  return (
    <ModalPortal
      isOpen={true}
      onClose={() => setDismissed(true)}
      ariaLabel="Gợi ý xoay ngang màn hình"
      maxWidthClass="max-w-sm"
      zIndexClass="z-[70]"
    >
      <div className="p-6 text-center space-y-5">
        <div className="mx-auto w-16 h-16 rounded-2xl bg-cyan-500/15 border border-cyan-400/40 flex items-center justify-center text-cyan-300">
          <RotateCw className="w-8 h-8 animate-spin" style={{ animationDuration: '5s' }} />
        </div>
        <div className="space-y-2">
          <h2 className="text-xl font-extrabold text-white">Xoay Ngang Toàn Màn Hình</h2>
          <p className="text-sm text-slate-300 leading-relaxed">
            Đấu trường TCG và MOBA dễ thao tác nhất ở chế độ ngang để quan sát trọn vẹn bàn đấu và kỹ năng.
          </p>
        </div>
        <div className="space-y-2.5">
          <button
            type="button"
            onClick={() => void handleRequestFullscreen()}
            className="w-full min-h-[48px] px-4 rounded-xl bg-gradient-to-r from-cyan-400 to-sky-500 text-slate-950 text-base font-extrabold flex items-center justify-center gap-2 shadow-lg hover:brightness-110 transition"
          >
            <Maximize2 className="w-5 h-5" />
            <span>Bật Toàn Màn Hình Ngang</span>
          </button>
          <button
            type="button"
            onClick={() => {
              sound.playUiClick();
              setDismissed(true);
            }}
            className="w-full min-h-[44px] px-4 rounded-xl border border-slate-700 bg-slate-800 text-slate-200 hover:text-white text-sm font-semibold transition"
          >
            Tiếp tục ở màn hình dọc
          </button>
        </div>
      </div>
    </ModalPortal>
  );
};

interface NavTabItem {
  id: CoreRouteTab;
  label: string;
  compactLabel: string;
  mobileLabel: string;
  path: string;
  icon: React.ReactNode;
}

export const Navbar: React.FC<NavbarProps> = ({
  activeTab,
  onSelectTab,
  isInActiveMatch = false,
  profile,
  rustUser = null,
  unreadInboxCount = 0,
  isMuted,
  toggleMute,
  openTutorial,
  openShortcuts,
  openCommandPalette,
  openGraphics,
  openInbox,
  openAuth,
}) => {
  if (isInActiveMatch) {
    return <LandscapeMatchPrompt active={true} />;
  }

  const isAdmin = rustUser?.role === 'admin' || rustUser?.role === 'super_admin';
  const elcBalance = rustUser ? rustUser.elc : profile.knowledgeTokens;
  const atmBalance = rustUser ? rustUser.atm : (profile.elementalShards || 0);
  const displayName = rustUser?.display_name || 'Đăng Nhập';

  const coreTabs: NavTabItem[] = [
    {
      id: 'PLAY',
      label: 'Sảnh Chiến Đấu',
      compactLabel: 'Chiến Đấu',
      mobileLabel: 'Chiến Đấu',
      path: '/play',
      icon: <Swords className="w-4 h-4 xl:w-5 xl:h-5 shrink-0" />,
    },
    {
      id: 'DECK',
      label: 'Bộ Bài & Tướng',
      compactLabel: 'Bộ Bài',
      mobileLabel: 'Bộ Bài',
      path: '/deck',
      icon: <Layers className="w-4 h-4 xl:w-5 xl:h-5 shrink-0" />,
    },
    {
      id: 'REWARDS',
      label: 'Cửa Hàng & Nhiệm Vụ',
      compactLabel: 'Cửa Hàng',
      mobileLabel: 'Thưởng',
      path: '/rewards',
      icon: <ShoppingBag className="w-4 h-4 xl:w-5 xl:h-5 shrink-0" />,
    },
    {
      id: 'CODEX',
      label: 'Cẩm Nang Hóa Học',
      compactLabel: 'Cẩm Nang',
      mobileLabel: 'Cẩm Nang',
      path: '/codex',
      icon: <BookOpen className="w-4 h-4 xl:w-5 xl:h-5 shrink-0" />,
    },
  ];

  if (isAdmin) {
    coreTabs.push({
      id: 'ADMIN',
      label: 'Quản Trị',
      compactLabel: 'Quản Trị',
      mobileLabel: 'Quản Trị',
      path: '/admin',
      icon: <ShieldAlert className="w-4 h-4 xl:w-5 xl:h-5 shrink-0" />,
    });
  }

  const handleSelect = (tab: CoreRouteTab) => {
    sound.playUiClick();
    onSelectTab(tab);
  };

  return (
    <>
      {/* =====================================================================
          SINGLE STICKY TOP BAR (Desktop >= 1024px: Full Nav | Mobile < 1024px: Compact)
          ===================================================================== */}
      <header
        role="banner"
        className="sticky top-0 z-40 w-full h-[68px] lg:h-[72px] bg-slate-950/90 backdrop-blur-md border-b border-slate-800 safe-pt overflow-x-clip"
      >
        <div className="max-w-[1440px] mx-auto h-full px-2.5 sm:px-4 xl:px-5 flex items-center justify-between gap-1.5 xl:gap-3 min-w-0">
          {/* LEFT: ELEMENTA Brand Logo */}
          <button
            type="button"
            onClick={() => handleSelect('PLAY')}
            aria-label="Về Sảnh Chiến Đấu ELEMENTA"
            className="flex items-center gap-1.5 sm:gap-2 min-h-[44px] px-1 rounded-xl hover:bg-slate-800/70 transition shrink-0"
          >
            <div className="w-8 h-8 xl:w-9 xl:h-9 rounded-xl bg-gradient-to-br from-cyan-400 via-sky-500 to-indigo-600 p-[1.5px] shadow-md shadow-cyan-500/20 shrink-0">
              <div className="w-full h-full rounded-[10px] bg-slate-950 flex items-center justify-center">
                <Atom className="w-4 h-4 xl:w-5 xl:h-5 text-cyan-300" />
              </div>
            </div>
            <span className="font-serif font-black text-base sm:text-lg xl:text-xl tracking-wide text-white whitespace-nowrap">
              ELEMENTA
            </span>
          </button>

          {/* CENTER: 4 or 5 CORE NAVIGATION TABS (Desktop >= 1024px ONLY, zero overlap) */}
          <nav
            aria-label="Điều hướng chính"
            className="hidden lg:flex flex-1 items-center justify-center gap-1 xl:gap-1.5 min-w-0"
          >
            {coreTabs.map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => handleSelect(tab.id)}
                  aria-current={isActive ? 'page' : undefined}
                  title={tab.label}
                  className={`min-h-[44px] px-2 xl:px-3.5 py-2 rounded-xl text-[15px] font-semibold whitespace-nowrap inline-flex items-center gap-1.5 border transition shrink-0 ${
                    isActive
                      ? tab.id === 'ADMIN'
                        ? 'bg-amber-500/20 text-amber-200 border-amber-400/50 shadow-sm'
                        : 'bg-cyan-500/15 text-cyan-200 border-cyan-400/50 shadow-sm'
                      : 'text-slate-200 hover:text-white hover:bg-slate-800/80 border-transparent'
                  }`}
                >
                  <span
                    className={
                      isActive
                        ? tab.id === 'ADMIN'
                          ? 'text-amber-300'
                          : 'text-cyan-300'
                        : 'text-slate-400'
                    }
                  >
                    {tab.icon}
                  </span>
                  <span className="hidden 2xl:inline">{tab.label}</span>
                  <span className="2xl:hidden">{tab.compactLabel}</span>
                </button>
              );
            })}
          </nav>

          {/* RIGHT: Clean Wallet (ELC / ATM) + Inbox + Mute + Help (?) + Account Avatar */}
          <div className="flex items-center gap-1 sm:gap-1.5 xl:gap-2 shrink-0">
            {/* ELC / ATM Wallet with clear 10:1 value differentiation tooltip */}
            <button
              type="button"
              onClick={() => handleSelect('REWARDS')}
              data-ux-tip="ELC (Phổ thông) · ATM (Cao cấp: 1 ATM ≈ 10 ELC)"
              data-ux-tip-pos="bottom"
              title={`Ví Thống Nhất: ${Math.floor(elcBalance).toLocaleString('vi-VN')} ELC (Tiền phổ thông) · ${Math.floor(atmBalance).toLocaleString('vi-VN')} ATM (Tinh thể cao cấp, 1 ATM ≈ 10 ELC) — Nhấn để mở Cửa Hàng`}
              className="min-h-[44px] px-2 xl:px-3 py-1.5 rounded-xl border border-slate-700 bg-slate-900/90 hover:border-cyan-400/50 flex items-center gap-1.5 xl:gap-2 font-mono text-[13px] xl:text-sm font-bold tabular-nums transition shrink-0"
            >
              <span className="inline-flex items-center gap-1 text-amber-300 whitespace-nowrap">
                <Coins className="hidden sm:inline w-4 h-4 text-amber-400 shrink-0" />
                <span>{formatBalance(elcBalance)}</span>
                <span className="text-amber-200/90 font-semibold">ELC</span>
              </span>
              <span className="w-px h-4 bg-slate-700 shrink-0" aria-hidden="true" />
              <span className="inline-flex items-center gap-1 text-cyan-300 whitespace-nowrap">
                <Atom className="hidden sm:inline w-4 h-4 text-cyan-400 shrink-0" />
                <span>{formatBalance(atmBalance)}</span>
                <span className="text-cyan-200/90 font-semibold">ATM</span>
              </span>
            </button>

            {/* Quick Search / Command Palette (Ctrl+K) */}
            {openCommandPalette && (
              <button
                type="button"
                onClick={() => {
                  sound.playUiClick();
                  openCommandPalette();
                }}
                aria-label="Tìm nhanh và bảng lệnh"
                data-ux-tip={`Tìm nhanh (${formatShortcut('Mod + K')} hoặc /)`}
                data-ux-tip-pos="bottom"
                title={`Tìm nhanh & Lệnh (${formatShortcut('Mod + K')} hoặc /)`}
                className="hidden md:flex min-w-[40px] xl:min-w-[44px] min-h-[44px] items-center justify-center rounded-xl border border-slate-700 bg-slate-900/90 text-slate-200 hover:text-cyan-300 hover:border-cyan-400/50 transition shrink-0"
              >
                <Search className="w-5 h-5" />
              </button>
            )}

            {/* Notifications / Inbox */}
            <button
              type="button"
              onClick={() => {
                sound.playUiClick();
                openInbox();
              }}
              aria-label={
                unreadInboxCount > 0
                  ? `Thông báo & Hộp thư (${unreadInboxCount} chưa đọc)`
                  : 'Thông báo & Hộp thư'
              }
              data-ux-tip="Thông báo & Hộp thư"
              data-ux-tip-pos="bottom"
              title="Thông báo & Hộp thư"
              className="hidden sm:flex relative min-w-[40px] xl:min-w-[44px] min-h-[44px] items-center justify-center rounded-xl border border-slate-700 bg-slate-900/90 text-slate-200 hover:text-white hover:border-cyan-400/50 transition shrink-0"
            >
              <Bell className="w-5 h-5" />
              {unreadInboxCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[20px] h-[20px] px-1 rounded-full bg-rose-500 text-white text-xs font-mono font-bold flex items-center justify-center shadow">
                  {unreadInboxCount > 99 ? '99+' : unreadInboxCount}
                </span>
              )}
            </button>

            {/* Sound Toggle */}
            <button
              type="button"
              onClick={toggleMute}
              aria-label={isMuted ? 'Bật âm thanh' : 'Tắt âm thanh'}
              data-ux-tip={isMuted ? 'Bật âm thanh' : 'Tắt âm thanh'}
              data-ux-tip-pos="bottom"
              title={isMuted ? 'Bật âm thanh' : 'Tắt âm thanh'}
              className="hidden sm:flex min-w-[40px] xl:min-w-[44px] min-h-[44px] items-center justify-center rounded-xl border border-slate-700 bg-slate-900/90 text-slate-200 hover:text-white hover:border-cyan-400/50 transition shrink-0"
            >
              {isMuted ? (
                <VolumeX className="w-5 h-5 text-rose-400" />
              ) : (
                <Volume2 className="w-5 h-5 text-cyan-300" />
              )}
            </button>

            {/* Graphics & 530+ VFX Control Center */}
            {openGraphics && (
              <button
                type="button"
                onClick={() => {
                  sound.playUiClick();
                  openGraphics();
                }}
                aria-label="Cài đặt đồ họa và 530+ VFX"
                data-ux-tip="Đồ Họa 4 Mức & 530+ VFX"
                data-ux-tip-pos="bottom"
                title="Trung tâm Đồ Họa 4 Mức & Kho 530+ VFX"
                className="hidden md:flex min-w-[40px] xl:min-w-[44px] min-h-[44px] items-center justify-center rounded-xl border border-slate-700 bg-slate-900/90 text-emerald-300 hover:text-emerald-200 hover:border-emerald-400/60 transition shrink-0"
              >
                <Gauge className="w-5 h-5" />
              </button>
            )}

            {/* Shortcuts Cheat Sheet & Help (?) */}
            <button
              type="button"
              onClick={() => {
                sound.playUiClick();
                if (openShortcuts) openShortcuts();
                else openTutorial();
              }}
              aria-label="Bảng phím tắt và hướng dẫn"
              data-ux-tip="Phím tắt & Trợ giúp (?)"
              data-ux-tip-pos="bottom"
              title="Bảng tra cứu phím tắt & Hướng dẫn (?)"
              className="hidden sm:flex min-w-[40px] xl:min-w-[44px] min-h-[44px] items-center justify-center rounded-xl border border-slate-700 bg-slate-900/90 text-slate-200 hover:text-cyan-300 hover:border-cyan-400/50 transition shrink-0"
            >
              {openShortcuts ? <Keyboard className="w-5 h-5" /> : <HelpCircle className="w-5 h-5" />}
            </button>

            {/* Account Avatar */}
            <button
              type="button"
              onClick={() => {
                sound.playUiClick();
                openAuth();
              }}
              aria-label="Tài khoản người chơi"
              className="min-h-[44px] min-w-[44px] px-1.5 2xl:pr-3 py-1 rounded-xl border border-slate-700 bg-slate-900/90 hover:border-cyan-400/50 flex items-center justify-center gap-2 transition shrink-0"
            >
              <LivingAvatarFrame
                frameId={rustUser?.equipped?.avatar_frame ?? 'frame_default'}
                size={30}
                avatarText={getUserInitials(rustUser?.display_name || profile.name)}
              />
              <span className="hidden 2xl:inline text-sm font-bold text-slate-100 max-w-[96px] truncate">
                {displayName}
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* =====================================================================
          FIXED MOBILE BOTTOM TAB BAR (< 1024px, max 5 buttons, pb-safe)
          ===================================================================== */}
      <nav
        aria-label="Điều hướng di động"
        className="flex lg:hidden fixed bottom-0 inset-x-0 z-40 bg-slate-950/95 backdrop-blur-md border-t border-slate-800 pb-safe"
      >
        <div
          className={`w-full grid h-[64px] px-1 ${
            coreTabs.length === 5 ? 'grid-cols-5' : 'grid-cols-4'
          }`}
        >
          {coreTabs.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleSelect(tab.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`min-h-[52px] flex flex-col items-center justify-center gap-1 rounded-xl transition px-1 ${
                  isActive
                    ? tab.id === 'ADMIN'
                      ? 'text-amber-300 bg-amber-500/10'
                      : 'text-cyan-300 bg-cyan-500/10'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {tab.icon}
                <span className="text-[13px] font-semibold leading-none truncate max-w-full">
                  {tab.mobileLabel}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
};
