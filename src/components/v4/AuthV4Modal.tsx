import React, { useCallback, useEffect, useState } from 'react';
import {
  Atom,
  Award,
  CheckCircle2,
  Coins,
  Crown,
  Eye,
  EyeOff,
  Flame,
  KeyRound,
  Layers,
  Lock,
  LogIn,
  LogOut,
  Mail,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Trophy,
  User,
  UserPlus,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import {
  RustApiError,
  rustApiClient,
  type PublicUser,
  type UserRole,
} from '../../services/rustApiClient';
import { wsClient } from '../../services/wsClient';
import { LivingAvatarFrame } from '../../vfx/LivingAvatarFrame';
import { soundManagerV4 } from '../../vfx/soundManagerV4';
import {
  restorePersistedTheme,
  revertPreviewTheme,
} from '../../vfx/themeRegistry';

export interface AuthV4ModalProps {
  isOpen: boolean;
  onClose: () => void;
  user?: PublicUser | null;
  onAuthChange?: (user: PublicUser | null) => void;
  onOpenShop?: () => void;
  onOpenAdmin?: () => void;
}

type AuthTab = 'login' | 'register';

const ROLE_META: Record<
  UserRole,
  { label: string; className: string; icon: React.ReactNode }
> = {
  super_admin: {
    label: 'SUPER ADMIN',
    className:
      'bg-gradient-to-r from-rose-500/25 to-amber-500/25 text-amber-300 border-amber-400/50',
    icon: <Crown className="h-3.5 w-3.5 shrink-0" />,
  },
  admin: {
    label: 'ADMIN',
    className: 'bg-rose-500/20 text-rose-300 border-rose-400/45',
    icon: <ShieldAlert className="h-3.5 w-3.5 shrink-0" />,
  },
  moderator: {
    label: 'MOD',
    className: 'bg-violet-500/20 text-violet-300 border-violet-400/45',
    icon: <ShieldCheck className="h-3.5 w-3.5 shrink-0" />,
  },
  user: {
    label: 'USER',
    className: 'bg-cyan-500/15 text-cyan-300 border-cyan-400/40',
    icon: <Atom className="h-3.5 w-3.5 shrink-0" />,
  },
};

function getInitials(name: string): string {
  const clean = name.trim();
  if (!clean) return 'EL';
  const parts = clean.split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0] ?? ''}${parts[parts.length - 1][0] ?? ''}`.toUpperCase();
  }
  return clean.slice(0, 2).toUpperCase();
}

function formatNumber(n: number): string {
  return new Intl.NumberFormat('vi-VN').format(n);
}

export const AuthV4Modal: React.FC<AuthV4ModalProps> = ({
  isOpen,
  onClose,
  user: controlledUser,
  onAuthChange,
  onOpenShop,
  onOpenAdmin,
}) => {
  const [user, setUser] = useState<PublicUser | null>(
    controlledUser ?? rustApiClient.getCachedUser(),
  );
  const [tab, setTab] = useState<AuthTab>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [serverOnline, setServerOnline] = useState<boolean | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    if (controlledUser !== undefined) {
      setUser(controlledUser);
    }
  }, [controlledUser]);

  useEffect(() => {
    return rustApiClient.subscribeUser((next) => {
      setUser(next);
    });
  }, []);

  const syncSession = useCallback(async () => {
    setRefreshing(true);
    try {
      const health = await rustApiClient.checkHealth(true);
      setServerOnline(health !== null);

      if (health && rustApiClient.getToken()) {
        const res = await rustApiClient.me();
        setUser(res.user);
        onAuthChange?.(res.user);
        restorePersistedTheme(res.user.equipped.theme, res.user.owned_items);
      }
    } catch (err) {
      if (err instanceof RustApiError && err.isUnauthorized) {
        setUser(null);
        onAuthChange?.(null);
      }
    } finally {
      setRefreshing(false);
    }
  }, [onAuthChange]);

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg(null);
    setStatusMsg(null);
    void syncSession();
  }, [isOpen, syncSession]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setStatusMsg(null);

    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail.includes('@') || trimmedEmail.length < 5) {
      setErrorMsg('Email không hợp lệ.');
      return;
    }
    if (password.length < 6) {
      setErrorMsg('Mật khẩu tối thiểu 6 ký tự.');
      return;
    }

    setSubmitting(true);
    soundManagerV4.playSfx('ui_click');

    try {
      const res =
        tab === 'login'
          ? await rustApiClient.login(trimmedEmail, password)
          : await rustApiClient.register(
              trimmedEmail,
              password,
              displayName.trim() || undefined,
            );

      setUser(res.user);
      setServerOnline(true);
      setPassword('');
      setStatusMsg(
        tab === 'login' ? 'Đăng nhập thành công!' : 'Tạo tài khoản thành công!',
      );
      soundManagerV4.playSfx('rank_up');
      restorePersistedTheme(res.user.equipped.theme, res.user.owned_items);
      wsClient.connect(res.token);
      onAuthChange?.(res.user);
    } catch (err) {
      if (err instanceof RustApiError) {
        if (err.code === 'ACCOUNT_BANNED') {
          setErrorMsg(`Tài khoản bị khóa: ${err.message}`);
        } else if (err.status === 401) {
          setErrorMsg('Sai email hoặc mật khẩu.');
        } else if (err.status === 409) {
          setErrorMsg('Email đã tồn tại.');
        } else {
          setErrorMsg(err.message);
        }
      } else {
        setErrorMsg('Không thể xác thực lúc này.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleLogout = () => {
    soundManagerV4.playSfx('ui_click');
    rustApiClient.logout();
    wsClient.disconnect();
    revertPreviewTheme('theme_default');
    setUser(null);
    setStatusMsg('Đã đăng xuất.');
    setErrorMsg(null);
    onAuthChange?.(null);
  };

  const roleMeta = user ? ROLE_META[user.role] : ROLE_META.user;
  const isAdmin = user?.role === 'admin' || user?.role === 'super_admin';
  const totalCardsOwned = user
    ? Object.values(user.owned_cards).reduce((sum, qty) => sum + qty, 0)
    : 0;
  const xpIntoLevel = user ? user.xp % 500 : 0;
  const xpPct = Math.min(100, Math.round((xpIntoLevel / 500) * 100));

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 backdrop-blur-sm p-3 sm:p-5 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Tài Khoản ELEMENTA"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative w-full max-w-md rounded-2xl border border-cyan-500/25 bg-[#0E1624] text-ivory shadow-[0_24px_80px_rgba(0,0,0,0.65)] overflow-hidden animate-fadeIn">
        {/* Top Accent Strip */}
        <div className="h-1 w-full bg-gradient-to-r from-cyan-400 via-sky-500 to-amber-400" />

        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-slate-800/90 px-4 py-3.5 sm:px-5">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-cyan-500/15 border border-cyan-400/30 text-cyan-300">
              <KeyRound className="h-4.5 w-4.5" />
            </div>
            <div className="min-w-0">
              <h2 className="truncate text-base font-extrabold tracking-tight text-white leading-snug">
                {user ? 'Hồ Sơ Nguyên Tử' : 'Cổng Tài Khoản'}
              </h2>
              <div className="flex items-center gap-1.5 text-[11px] font-mono">
                {serverOnline === true ? (
                  <span className="inline-flex items-center gap-1 text-emerald-400">
                    <Wifi className="h-3 w-3" /> Máy Chủ Sẵn Sàng
                  </span>
                ) : serverOnline === false ? (
                  <span className="inline-flex items-center gap-1 text-amber-400">
                    <WifiOff className="h-3 w-3" /> Chế Độ Offline
                  </span>
                ) : (
                  <span className="text-slate-400">Đang kiểm tra kết nối...</span>
                )}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-700/70 bg-slate-900/70 text-slate-400 hover:border-cyan-400/50 hover:text-white transition"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-5 space-y-4 max-h-[82vh] overflow-y-auto overflow-x-hidden">
          {errorMsg && (
            <div className="flex items-start gap-2.5 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs font-medium text-rose-200 leading-relaxed">
              <ShieldAlert className="h-4 w-4 shrink-0 text-rose-400 mt-0.5" />
              <span className="min-w-0 break-words">{errorMsg}</span>
            </div>
          )}

          {statusMsg && (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3.5 py-2.5 text-xs font-semibold text-emerald-200">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
              <span className="min-w-0 break-words">{statusMsg}</span>
            </div>
          )}

          {!user ? (
            <>
              {/* Auth Switcher Tabs */}
              <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-950/80 p-1 border border-slate-800">
                <button
                  type="button"
                  onClick={() => {
                    soundManagerV4.playSfx('ui_click');
                    setTab('login');
                    setErrorMsg(null);
                  }}
                  className={`flex min-h-[44px] items-center justify-center gap-2 rounded-lg text-sm font-bold transition ${
                    tab === 'login'
                      ? 'bg-cyan-500 text-slate-950 shadow-sm'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <LogIn className="h-4 w-4" />
                  <span>Đăng Nhập</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    soundManagerV4.playSfx('ui_click');
                    setTab('register');
                    setErrorMsg(null);
                  }}
                  className={`flex min-h-[44px] items-center justify-center gap-2 rounded-lg text-sm font-bold transition ${
                    tab === 'register'
                      ? 'bg-cyan-500 text-slate-950 shadow-sm'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <UserPlus className="h-4 w-4" />
                  <span>Đăng Ký</span>
                </button>
              </div>

              <form onSubmit={handleSubmit} className="space-y-3.5">
                {tab === 'register' && (
                  <div className="space-y-1.5">
                    <label
                      htmlFor="auth-v4-name"
                      className="block text-xs font-bold uppercase tracking-wider text-slate-300"
                    >
                      Tên Hiển Thị
                    </label>
                    <div className="relative">
                      <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        id="auth-v4-name"
                        type="text"
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        maxLength={48}
                        placeholder="Nhà Giả Kim"
                        autoComplete="nickname"
                        className="w-full min-h-[44px] rounded-xl border border-slate-700/80 bg-slate-950/90 pl-10 pr-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none focus:ring-2 focus:ring-cyan-400/25"
                      />
                    </div>
                  </div>
                )}

                <div className="space-y-1.5">
                  <label
                    htmlFor="auth-v4-email"
                    className="block text-xs font-bold uppercase tracking-wider text-slate-300"
                  >
                    Email
                  </label>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      id="auth-v4-email"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="player@elementa.lab"
                      autoComplete="email"
                      className="w-full min-h-[44px] rounded-xl border border-slate-700/80 bg-slate-950/90 pl-10 pr-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none focus:ring-2 focus:ring-cyan-400/25"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="auth-v4-password"
                    className="block text-xs font-bold uppercase tracking-wider text-slate-300"
                  >
                    Mật Khẩu
                  </label>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      id="auth-v4-password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••"
                      autoComplete={
                        tab === 'login' ? 'current-password' : 'new-password'
                      }
                      className="w-full min-h-[44px] rounded-xl border border-slate-700/80 bg-slate-950/90 pl-10 pr-11 py-2.5 text-sm text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none focus:ring-2 focus:ring-cyan-400/25"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                      className="absolute right-2 top-1/2 -translate-y-1/2 flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 hover:text-white"
                    >
                      {showPassword ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="flex w-full min-h-[46px] items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-400 to-sky-500 px-4 py-2.5 text-sm font-extrabold text-slate-950 shadow-lg shadow-cyan-500/20 hover:brightness-110 disabled:opacity-50 transition"
                >
                  {submitting ? (
                    <RefreshCw className="h-4 w-4 animate-spin" />
                  ) : tab === 'login' ? (
                    <LogIn className="h-4 w-4" />
                  ) : (
                    <UserPlus className="h-4 w-4" />
                  )}
                  <span>
                    {submitting
                      ? 'Đang Xác Thực...'
                      : tab === 'login'
                        ? 'Đăng Nhập Ngay'
                        : 'Tạo Tài Khoản'}
                  </span>
                </button>
              </form>

              {/* Starter Pack Bonus Strip */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-900/60 px-3.5 py-2.5 text-xs">
                <span className="font-semibold text-slate-300">Quà Tân Thủ</span>
                <div className="flex items-center gap-2 font-mono font-bold tabular-nums">
                  <span className="text-amber-300">+500 ELC</span>
                  <span className="text-cyan-300">+100 ATM</span>
                  <span className="text-violet-300">+120 Bụi</span>
                </div>
              </div>
            </>
          ) : (
            <>
              {/* Logged-in Identity Card with Living Avatar Frame */}
              <div className="flex items-center gap-4 rounded-2xl border border-slate-800 bg-gradient-to-br from-slate-900/95 via-[#132035] to-slate-950 p-4">
                <div className="shrink-0">
                  <LivingAvatarFrame
                    frameId={user.equipped.avatar_frame}
                    size={74}
                    avatarText={getInitials(user.display_name)}
                    badge={`Lv.${user.level}`}
                  />
                </div>
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="truncate text-base font-extrabold text-white leading-snug">
                      {user.display_name}
                    </h3>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-extrabold tracking-wider ${roleMeta.className}`}
                    >
                      {roleMeta.icon}
                      {roleMeta.label}
                    </span>
                  </div>
                  <p className="truncate text-xs font-mono text-slate-400">
                    {user.email}
                  </p>
                  {/* Level XP Bar */}
                  <div className="space-y-1 pt-0.5">
                    <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-400">
                      <span className="text-cyan-300 font-bold">
                        {user.rank_tier}
                      </span>
                      <span>
                        {xpIntoLevel}/500 XP
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-cyan-400 to-amber-400 transition-all duration-300"
                        style={{ width: `${xpPct}%` }}
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Live Currency Balances */}
              <div className="grid grid-cols-3 gap-2">
                <div className="rounded-xl border border-amber-500/25 bg-amber-500/10 p-2.5 text-center min-w-0">
                  <div className="flex items-center justify-center gap-1 text-[10px] font-bold uppercase tracking-wider text-amber-300">
                    <Coins className="h-3.5 w-3.5 shrink-0" />
                    <span>ELC</span>
                  </div>
                  <div className="mt-1 truncate font-mono text-base font-extrabold tabular-nums text-white">
                    {formatNumber(user.elc)}
                  </div>
                </div>

                <div className="rounded-xl border border-cyan-500/25 bg-cyan-500/10 p-2.5 text-center min-w-0">
                  <div className="flex items-center justify-center gap-1 text-[10px] font-bold uppercase tracking-wider text-cyan-300">
                    <Atom className="h-3.5 w-3.5 shrink-0" />
                    <span>ATM</span>
                  </div>
                  <div className="mt-1 truncate font-mono text-base font-extrabold tabular-nums text-white">
                    {formatNumber(user.atm)}
                  </div>
                </div>

                <div className="rounded-xl border border-violet-500/25 bg-violet-500/10 p-2.5 text-center min-w-0">
                  <div className="flex items-center justify-center gap-1 text-[10px] font-bold uppercase tracking-wider text-violet-300">
                    <Sparkles className="h-3.5 w-3.5 shrink-0" />
                    <span>Bụi</span>
                  </div>
                  <div className="mt-1 truncate font-mono text-base font-extrabold tabular-nums text-white">
                    {formatNumber(user.atom_dust)}
                  </div>
                </div>
              </div>

              {/* Mastery & Record Grid */}
              <div className="grid grid-cols-2 gap-2.5">
                <div className="rounded-xl border border-slate-800 bg-slate-900/75 p-3 min-w-0">
                  <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-400">
                    <Trophy className="h-3.5 w-3.5 text-amber-400 shrink-0" />
                    <span>Xếp Hạng</span>
                  </div>
                  <div className="mt-1 font-mono text-sm font-extrabold tabular-nums text-white truncate">
                    {formatNumber(user.rank_mmr)} MMR
                  </div>
                  <div className="text-[11px] font-mono tabular-nums text-emerald-400">
                    {user.wins}W · {user.losses}L · Chuỗi {user.win_streak}
                  </div>
                </div>

                <div className="rounded-xl border border-slate-800 bg-slate-900/75 p-3 min-w-0">
                  <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-400">
                    <Layers className="h-3.5 w-3.5 text-cyan-400 shrink-0" />
                    <span>Thông Thạo</span>
                  </div>
                  <div className="mt-1 font-mono text-sm font-extrabold tabular-nums text-white">
                    {user.unlocked_elements.length}/118 Nguyên Tố
                  </div>
                  <div className="text-[11px] font-mono tabular-nums text-slate-400">
                    {totalCardsOwned} lá · {user.owned_items.length} vật phẩm
                  </div>
                </div>

                <div className="rounded-xl border border-slate-800 bg-slate-900/75 p-3 min-w-0">
                  <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-400">
                    <Flame className="h-3.5 w-3.5 text-orange-400 shrink-0" />
                    <span>Bộ Bài &amp; Bảo Hiểm</span>
                  </div>
                  <div className="mt-1 font-mono text-sm font-extrabold tabular-nums text-white">
                    {user.decks.length} Bộ Bài Đã Lưu
                  </div>
                  <div className="text-[11px] font-mono tabular-nums text-slate-400">
                    Pity {user.pity_counter}/10
                  </div>
                </div>

                <div className="rounded-xl border border-slate-800 bg-slate-900/75 p-3 min-w-0">
                  <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-400">
                    <Award className="h-3.5 w-3.5 text-violet-400 shrink-0" />
                    <span>Điểm Danh</span>
                  </div>
                  <div className="mt-1 font-mono text-sm font-extrabold tabular-nums text-white">
                    {user.checkin_streak} Ngày
                  </div>
                  <div className="text-[11px] font-mono text-slate-400 truncate">
                    {user.equipped.theme.replace('theme_', '')}
                  </div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-wrap gap-2 pt-1">
                {isAdmin && onOpenAdmin && (
                  <button
                    type="button"
                    onClick={() => {
                      soundManagerV4.playSfx('ui_click');
                      onClose();
                      onOpenAdmin();
                    }}
                    className="flex flex-1 min-w-[140px] min-h-[44px] items-center justify-center gap-2 rounded-xl border border-amber-400/45 bg-amber-500/15 px-3 py-2 text-xs font-extrabold text-amber-200 hover:bg-amber-500/25 transition"
                  >
                    <ShieldAlert className="h-4 w-4 shrink-0" />
                    <span>Quản Trị /admin</span>
                  </button>
                )}

                {onOpenShop && (
                  <button
                    type="button"
                    onClick={() => {
                      soundManagerV4.playSfx('ui_click');
                      onClose();
                      onOpenShop();
                    }}
                    className="flex flex-1 min-w-[120px] min-h-[44px] items-center justify-center gap-2 rounded-xl border border-cyan-400/40 bg-cyan-500/15 px-3 py-2 text-xs font-extrabold text-cyan-200 hover:bg-cyan-500/25 transition"
                  >
                    <ShoppingBag className="h-4 w-4 shrink-0" />
                    <span>Cửa Hàng</span>
                  </button>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2 pt-1 border-t border-slate-800/80">
                <button
                  type="button"
                  disabled={refreshing}
                  onClick={() => {
                    soundManagerV4.playSfx('ui_click');
                    void syncSession();
                  }}
                  className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-bold text-slate-200 hover:border-cyan-400/40 hover:text-white disabled:opacity-50 transition"
                >
                  <RefreshCw
                    className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`}
                  />
                  <span>Đồng Bộ</span>
                </button>

                <button
                  type="button"
                  onClick={handleLogout}
                  className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-rose-500/35 bg-rose-500/15 px-3 py-2 text-xs font-extrabold text-rose-200 hover:bg-rose-500/25 transition"
                >
                  <LogOut className="h-4 w-4" />
                  <span>Đăng Xuất</span>
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default AuthV4Modal;
