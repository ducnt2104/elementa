import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Atom,
  CheckCheck,
  CheckCircle2,
  ClipboardPaste,
  Clock,
  Coins,
  Gift,
  Globe2,
  Inbox,
  Layers,
  Mail,
  Package,
  RefreshCw,
  Sparkles,
  Ticket,
  X,
} from 'lucide-react';
import {
  RustApiError,
  rustApiClient,
  type InboxItemView,
  type PublicUser,
  type RewardBundle,
} from '../../services/rustApiClient';
import { wsClient } from '../../services/wsClient';
import { LivingVfxEngine } from '../../vfx/livingVfxEngine';
import { soundManagerV4 } from '../../vfx/soundManagerV4';

export interface InboxGiftcodeModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialTab?: 'inbox' | 'giftcode';
  user?: PublicUser | null;
  onUserChange?: (user: PublicUser) => void;
  onUnreadCountChange?: (count: number) => void;
}

type ModalTab = 'inbox' | 'giftcode';

interface ClaimBanner {
  title: string;
  rewards: RewardBundle;
}

function fmtNum(n: number): string {
  return new Intl.NumberFormat('vi-VN').format(n);
}

function formatShortDate(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toLocaleString('vi-VN', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

function mapGiftcodeError(err: unknown): string {
  if (err instanceof RustApiError) {
    const code = err.code.toUpperCase();
    if (code.includes('NOT_FOUND') || err.status === 404) {
      return 'Mã không tồn tại hoặc nhập sai.';
    }
    if (code.includes('EXPIRED')) {
      return 'Mã quà tặng đã hết hạn.';
    }
    if (code.includes('ALREADY') || err.status === 409) {
      return 'Bạn đã nhận mã quà tặng này rồi.';
    }
    if (code.includes('DEPLETED') || code.includes('INACTIVE') || code.includes('MAX')) {
      return 'Mã đã hết lượt sử dụng hoặc tạm khóa.';
    }
    if (err.isUnauthorized) {
      return 'Vui lòng đăng nhập để nhập Giftcode.';
    }
    return err.message;
  }
  return 'Không thể đổi mã lúc này.';
}

const RewardPills: React.FC<{ rewards: RewardBundle; compact?: boolean }> = ({
  rewards,
  compact = false,
}) => {
  const pad = compact ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-1 text-xs';
  const hasAny =
    rewards.elc > 0 ||
    rewards.atm > 0 ||
    rewards.atom_dust > 0 ||
    rewards.cards.length > 0 ||
    rewards.items.length > 0;

  if (!hasAny) return null;

  return (
    <div className="flex flex-wrap gap-1.5 font-mono font-bold tabular-nums">
      {rewards.elc > 0 && (
        <span
          className={`inline-flex items-center gap-1 rounded-lg border border-amber-400/35 bg-amber-500/15 text-amber-200 ${pad}`}
        >
          <Coins className="h-3.5 w-3.5 shrink-0 text-amber-300" />
          +{fmtNum(rewards.elc)} ELC
        </span>
      )}
      {rewards.atm > 0 && (
        <span
          className={`inline-flex items-center gap-1 rounded-lg border border-cyan-400/35 bg-cyan-500/15 text-cyan-200 ${pad}`}
        >
          <Atom className="h-3.5 w-3.5 shrink-0 text-cyan-300" />
          +{fmtNum(rewards.atm)} ATM
        </span>
      )}
      {rewards.atom_dust > 0 && (
        <span
          className={`inline-flex items-center gap-1 rounded-lg border border-violet-400/35 bg-violet-500/15 text-violet-200 ${pad}`}
        >
          <Sparkles className="h-3.5 w-3.5 shrink-0 text-violet-300" />
          +{fmtNum(rewards.atom_dust)} Bụi
        </span>
      )}
      {rewards.cards.length > 0 && (
        <span
          className={`inline-flex items-center gap-1 rounded-lg border border-sky-400/35 bg-sky-500/15 text-sky-200 ${pad}`}
        >
          <Layers className="h-3.5 w-3.5 shrink-0 text-sky-300" />
          +{rewards.cards.length} Thẻ
        </span>
      )}
      {rewards.items.length > 0 && (
        <span
          className={`inline-flex items-center gap-1 rounded-lg border border-emerald-400/35 bg-emerald-500/15 text-emerald-200 ${pad}`}
        >
          <Package className="h-3.5 w-3.5 shrink-0 text-emerald-300" />
          +{rewards.items.length} Vật phẩm
        </span>
      )}
    </div>
  );
};

export const InboxGiftcodeModal: React.FC<InboxGiftcodeModalProps> = ({
  isOpen,
  onClose,
  initialTab = 'inbox',
  user: controlledUser,
  onUserChange,
  onUnreadCountChange,
}) => {
  const [tab, setTab] = useState<ModalTab>(initialTab);
  const [mails, setMails] = useState<InboxItemView[]>([]);
  const [filterMode, setFilterMode] = useState<'all' | 'unclaimed'>('all');
  const [loadingInbox, setLoadingInbox] = useState(false);
  const [claimingId, setClaimingId] = useState<string | null>(null);
  const [claimingAll, setClaimingAll] = useState(false);
  const [inboxError, setInboxError] = useState<string | null>(null);

  const [codeInput, setCodeInput] = useState('');
  const [redeeming, setRedeeming] = useState(false);
  const [codeError, setCodeError] = useState<string | null>(null);
  const [recentCodes, setRecentCodes] = useState<string[]>([]);
  const [claimBanner, setClaimBanner] = useState<ClaimBanner | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const vfxRef = useRef<LivingVfxEngine | null>(null);

  const activeUser = controlledUser ?? rustApiClient.getCachedUser();

  useEffect(() => {
    if (isOpen) {
      setTab(initialTab);
      setClaimBanner(null);
      setCodeError(null);
      setInboxError(null);
    }
  }, [isOpen, initialTab]);

  // Attach gift-burst VFX canvas while modal is open
  useEffect(() => {
    if (!isOpen) return;
    const engine = new LivingVfxEngine();
    vfxRef.current = engine;
    if (canvasRef.current) {
      engine.attachCanvas(canvasRef.current);
      engine.start();
    }
    const onResize = () => engine.resize();
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      engine.destroy();
      vfxRef.current = null;
    };
  }, [isOpen]);

  const fireGiftBurst = useCallback((rewards: RewardBundle) => {
    const engine = vfxRef.current;
    const canvas = canvasRef.current;
    if (engine && canvas) {
      const rect = canvas.getBoundingClientRect();
      const cx = rect.width * 0.5;
      const cy = rect.height * 0.36;
      engine.triggerMythicFireworks(cx, cy, rewards.atm >= 100 || rewards.items.length > 0);
      if (rewards.elc > 0) {
        engine.spawnFloatingNumber(cx, cy - 12, rewards.elc, 'GOLD');
      }
    }
    soundManagerV4.playSfx(
      rewards.atm > 0 || rewards.items.length > 0
        ? 'pack_reveal_legendary'
        : 'coin_drop',
    );
  }, []);

  const loadInbox = useCallback(async () => {
    if (!rustApiClient.getToken()) {
      setMails([]);
      onUnreadCountChange?.(0);
      return;
    }
    setLoadingInbox(true);
    setInboxError(null);
    try {
      const res = await rustApiClient.getInbox();
      setMails(res.items);
      onUnreadCountChange?.(res.unclaimed_count);
    } catch (err) {
      if (err instanceof RustApiError) {
        setInboxError(err.message);
      } else {
        setInboxError('Không tải được hòm thư.');
      }
    } finally {
      setLoadingInbox(false);
    }
  }, [onUnreadCountChange]);

  useEffect(() => {
    if (!isOpen) return;
    void loadInbox();
  }, [isOpen, loadInbox]);

  // Realtime WS badge push listener
  useEffect(() => {
    const unsub = wsClient.on('INBOX_NOTIFICATION', () => {
      void loadInbox();
    });
    return unsub;
  }, [loadInbox]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const unclaimedCount = useMemo(
    () => mails.filter((m) => !m.claimed).length,
    [mails],
  );

  const visibleMails = useMemo(
    () => (filterMode === 'unclaimed' ? mails.filter((m) => !m.claimed) : mails),
    [mails, filterMode],
  );

  if (!isOpen) return null;

  const handleClaimSingle = async (mail: InboxItemView) => {
    if (mail.claimed || claimingId) return;
    setClaimingId(mail.id);
    setInboxError(null);
    try {
      const res = await rustApiClient.claimMail(mail.id);
      setMails((prev) => {
        const next = prev.map((m) =>
          m.id === mail.id
            ? { ...m, claimed: true, claimed_at: new Date().toISOString() }
            : m,
        );
        onUnreadCountChange?.(next.filter((m) => !m.claimed).length);
        return next;
      });
      onUserChange?.(res.user);
      setClaimBanner({ title: mail.title, rewards: res.rewards_applied });
      fireGiftBurst(res.rewards_applied);
    } catch (err) {
      setInboxError(
        err instanceof RustApiError ? err.message : 'Nhận quà thất bại.',
      );
    } finally {
      setClaimingId(null);
    }
  };

  const handleClaimAll = async () => {
    if (unclaimedCount === 0 || claimingAll) return;
    setClaimingAll(true);
    setInboxError(null);
    try {
      const res = await rustApiClient.claimAllMail();
      const claimedSet = new Set(res.claimed_mail_ids);
      setMails((prev) => {
        const next = prev.map((m) =>
          claimedSet.has(m.id)
            ? { ...m, claimed: true, claimed_at: new Date().toISOString() }
            : m,
        );
        onUnreadCountChange?.(next.filter((m) => !m.claimed).length);
        return next;
      });
      onUserChange?.(res.user);
      setClaimBanner({
        title: `Đã nhận ${res.claimed_count} thư quà`,
        rewards: res.total_rewards,
      });
      fireGiftBurst(res.total_rewards);
    } catch (err) {
      setInboxError(
        err instanceof RustApiError ? err.message : 'Không thể nhận tất cả.',
      );
    } finally {
      setClaimingAll(false);
    }
  };

  const handleRedeemCode = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = codeInput.trim().toUpperCase();
    if (cleaned.length < 3) {
      setCodeError('Nhập mã tối thiểu 3 ký tự.');
      return;
    }
    setRedeeming(true);
    setCodeError(null);
    setClaimBanner(null);
    soundManagerV4.playSfx('ui_click');

    try {
      const res = await rustApiClient.redeemGiftcode(cleaned);
      setCodeInput('');
      setRecentCodes((prev) => [res.code, ...prev.filter((c) => c !== res.code)].slice(0, 5));
      onUserChange?.(res.user);
      setClaimBanner({
        title: `${res.code} · ${res.title}`,
        rewards: res.rewards_applied,
      });
      fireGiftBurst(res.rewards_applied);
    } catch (err) {
      setCodeError(mapGiftcodeError(err));
    } finally {
      setRedeeming(false);
    }
  };

  const handlePaste = async () => {
    try {
      if (navigator.clipboard?.readText) {
        const text = await navigator.clipboard.readText();
        if (text) setCodeInput(text.trim().toUpperCase().slice(0, 64));
      }
    } catch {
      // Clipboard permission ignored silently
    }
  };

  const isLoggedIn = Boolean(rustApiClient.getToken() || activeUser);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 backdrop-blur-sm p-3 sm:p-5 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Hòm Thư và Giftcode"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      {/* Gift Burst Fireworks Overlay */}
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-40 h-full w-full"
      />

      <div className="relative z-50 w-full max-w-2xl rounded-2xl border border-cyan-500/25 bg-[#0D1523] text-ivory shadow-[0_24px_80px_rgba(0,0,0,0.7)] overflow-hidden animate-fadeIn">
        {/* Header + Compact Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 px-4 py-3.5 sm:px-5">
          <div className="flex items-center gap-1.5 rounded-xl bg-slate-950/80 p-1 border border-slate-800">
            <button
              type="button"
              onClick={() => {
                soundManagerV4.playSfx('ui_click');
                setTab('inbox');
              }}
              className={`flex min-h-[40px] items-center gap-2 rounded-lg px-3.5 text-sm font-extrabold transition ${
                tab === 'inbox'
                  ? 'bg-cyan-500 text-slate-950'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Inbox className="h-4 w-4 shrink-0" />
              <span>Hòm Thư</span>
              {unclaimedCount > 0 && (
                <span
                  className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] font-black tabular-nums ${
                    tab === 'inbox'
                      ? 'bg-slate-950 text-cyan-300'
                      : 'bg-rose-500 text-white'
                  }`}
                >
                  {unclaimedCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                soundManagerV4.playSfx('ui_click');
                setTab('giftcode');
              }}
              className={`flex min-h-[40px] items-center gap-2 rounded-lg px-3.5 text-sm font-extrabold transition ${
                tab === 'giftcode'
                  ? 'bg-amber-400 text-slate-950'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Ticket className="h-4 w-4 shrink-0" />
              <span>Giftcode</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-700/80 bg-slate-900/70 text-slate-400 hover:border-cyan-400/50 hover:text-white transition"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Instant Claim Celebration Banner */}
        {claimBanner && (
          <div className="mx-4 mt-3.5 sm:mx-5 rounded-xl border border-emerald-400/40 bg-emerald-500/15 p-3.5 space-y-2 animate-fadeIn">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-extrabold text-emerald-200 min-w-0">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                <span className="truncate">{claimBanner.title}</span>
              </div>
              <button
                type="button"
                onClick={() => setClaimBanner(null)}
                aria-label="Ẩn thông báo"
                className="text-emerald-300/70 hover:text-emerald-200"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <RewardPills rewards={claimBanner.rewards} />
          </div>
        )}

        {/* Content Body */}
        <div className="p-4 sm:p-5 max-h-[72vh] overflow-y-auto overflow-x-hidden">
          {tab === 'inbox' ? (
            <div className="space-y-3.5">
              {/* Toolbar */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setFilterMode('all')}
                    className={`min-h-[36px] rounded-lg px-3 text-xs font-bold border transition ${
                      filterMode === 'all'
                        ? 'border-cyan-400/50 bg-cyan-500/15 text-cyan-200'
                        : 'border-slate-800 bg-slate-900 text-slate-400 hover:text-white'
                    }`}
                  >
                    Tất Cả ({mails.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setFilterMode('unclaimed')}
                    className={`min-h-[36px] rounded-lg px-3 text-xs font-bold border transition ${
                      filterMode === 'unclaimed'
                        ? 'border-amber-400/50 bg-amber-500/15 text-amber-200'
                        : 'border-slate-800 bg-slate-900 text-slate-400 hover:text-white'
                    }`}
                  >
                    Chưa Nhận ({unclaimedCount})
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={loadingInbox}
                    onClick={() => {
                      soundManagerV4.playSfx('ui_click');
                      void loadInbox();
                    }}
                    aria-label="Làm mới hòm thư"
                    className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-700 bg-slate-900 text-slate-300 hover:border-cyan-400/50 hover:text-white disabled:opacity-50"
                  >
                    <RefreshCw
                      className={`h-4 w-4 ${loadingInbox ? 'animate-spin' : ''}`}
                    />
                  </button>

                  <button
                    type="button"
                    disabled={unclaimedCount === 0 || claimingAll}
                    onClick={handleClaimAll}
                    className="flex min-h-[40px] items-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-400 to-orange-400 px-3.5 text-xs font-extrabold text-slate-950 shadow-md shadow-amber-500/20 hover:brightness-110 disabled:opacity-40 disabled:cursor-not-allowed transition"
                  >
                    {claimingAll ? (
                      <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <CheckCheck className="h-4 w-4" />
                    )}
                    <span>Nhận Tất Cả</span>
                  </button>
                </div>
              </div>

              {inboxError && (
                <div className="flex items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs font-medium text-rose-200">
                  <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
                  <span>{inboxError}</span>
                </div>
              )}

              {!isLoggedIn ? (
                <div className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-slate-800 bg-slate-900/60 py-10 px-4 text-center">
                  <Mail className="h-9 w-9 text-slate-500" />
                  <p className="text-sm font-bold text-slate-200">
                    Đăng Nhập Để Xem Thư
                  </p>
                </div>
              ) : loadingInbox && mails.length === 0 ? (
                <div className="flex items-center justify-center gap-2 py-12 text-xs font-mono text-cyan-300">
                  <RefreshCw className="h-4 w-4 animate-spin" />
                  <span>Đang tải hòm thư...</span>
                </div>
              ) : visibleMails.length === 0 ? (
                <div className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-slate-800 bg-slate-900/50 py-10 px-4 text-center">
                  <Gift className="h-9 w-9 text-slate-600" />
                  <p className="text-sm font-bold text-slate-300">
                    Hòm Thư Trống
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {visibleMails.map((mail) => (
                    <article
                      key={mail.id}
                      className={`rounded-2xl border p-3.5 sm:p-4 transition ${
                        mail.claimed
                          ? 'border-slate-800/80 bg-slate-900/45 opacity-75'
                          : mail.is_global
                            ? 'border-cyan-400/35 bg-gradient-to-r from-cyan-950/35 via-slate-900/90 to-slate-900/90'
                            : 'border-slate-700/80 bg-slate-900/85'
                      }`}
                    >
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                        <div className="min-w-0 flex-1 space-y-2">
                          <div className="flex flex-wrap items-center gap-2">
                            {mail.is_global ? (
                              <span className="inline-flex items-center gap-1 rounded-full border border-cyan-400/40 bg-cyan-500/15 px-2 py-0.5 text-[10px] font-extrabold text-cyan-300">
                                <Globe2 className="h-3 w-3" />
                                Toàn Server
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 rounded-full border border-slate-700 bg-slate-800 px-2 py-0.5 text-[10px] font-bold text-slate-300">
                                <Mail className="h-3 w-3" />
                                Cá Nhân
                              </span>
                            )}
                            <span className="text-[11px] font-mono text-slate-400">
                              {mail.sender_name} · {formatShortDate(mail.created_at)}
                            </span>
                            {mail.expires_at && !mail.claimed && (
                              <span className="inline-flex items-center gap-1 text-[10px] font-mono text-amber-300">
                                <Clock className="h-3 w-3" />
                                Hạn {formatShortDate(mail.expires_at)}
                              </span>
                            )}
                          </div>

                          <h3 className="text-sm font-extrabold text-white leading-snug break-words">
                            {mail.title}
                          </h3>
                          <p className="text-xs text-slate-300 leading-relaxed break-words">
                            {mail.body}
                          </p>

                          <RewardPills rewards={mail.rewards} compact />
                        </div>

                        <div className="shrink-0 flex sm:flex-col items-end justify-end">
                          {mail.claimed ? (
                            <span className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 text-xs font-bold text-emerald-300">
                              <CheckCircle2 className="h-4 w-4" />
                              Đã Nhận
                            </span>
                          ) : (
                            <button
                              type="button"
                              disabled={claimingId === mail.id}
                              onClick={() => void handleClaimSingle(mail)}
                              className="flex min-h-[42px] w-full sm:w-auto items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-cyan-400 to-sky-500 px-4 text-xs font-extrabold text-slate-950 hover:brightness-110 disabled:opacity-50 transition"
                            >
                              {claimingId === mail.id ? (
                                <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Gift className="h-4 w-4" />
                              )}
                              <span>Nhận Quà</span>
                            </button>
                          )}
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </div>
          ) : (
            /* GIFTCODE TAB */
            <div className="space-y-4">
              <div className="rounded-2xl border border-amber-400/25 bg-gradient-to-br from-amber-500/10 via-slate-900 to-slate-950 p-4 sm:p-5 space-y-4">
                <div className="flex items-center gap-3">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-amber-400/20 border border-amber-400/40 text-amber-300">
                    <Ticket className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-base font-extrabold text-white leading-snug">
                      Đổi Mã Quà Tặng
                    </h3>
                    <p className="text-xs text-slate-400">
                      Nhận ELC, ATM, Gói Thẻ và Skin tức thì.
                    </p>
                  </div>
                </div>

                <form onSubmit={handleRedeemCode} className="space-y-3">
                  <div className="flex flex-col sm:flex-row gap-2">
                    <div className="relative flex-1 min-w-0">
                      <input
                        type="text"
                        value={codeInput}
                        onChange={(e) => {
                          setCodeInput(e.target.value.toUpperCase());
                          if (codeError) setCodeError(null);
                        }}
                        maxLength={64}
                        placeholder="NHẬP MÃ (VD: ELEMENTA2026)"
                        className="w-full min-h-[46px] rounded-xl border border-slate-700 bg-slate-950 pl-3.5 pr-11 py-2.5 font-mono text-sm font-bold tracking-wider text-white uppercase placeholder-slate-500 focus:border-amber-400 focus:outline-none focus:ring-2 focus:ring-amber-400/25"
                      />
                      <button
                        type="button"
                        onClick={() => void handlePaste()}
                        aria-label="Dán mã"
                        title="Dán mã"
                        className="absolute right-2 top-1/2 -translate-y-1/2 flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-800 hover:text-white"
                      >
                        <ClipboardPaste className="h-4 w-4" />
                      </button>
                    </div>

                    <button
                      type="submit"
                      disabled={redeeming || !codeInput.trim()}
                      className="flex min-h-[46px] shrink-0 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-400 to-orange-400 px-5 text-sm font-extrabold text-slate-950 shadow-lg shadow-amber-500/20 hover:brightness-110 disabled:opacity-45 transition"
                    >
                      {redeeming ? (
                        <RefreshCw className="h-4 w-4 animate-spin" />
                      ) : (
                        <Gift className="h-4 w-4" />
                      )}
                      <span>Nhập Mã</span>
                    </button>
                  </div>

                  {codeError && (
                    <div className="flex items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs font-semibold text-rose-200">
                      <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
                      <span className="break-words">{codeError}</span>
                    </div>
                  )}
                </form>

                {recentCodes.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-800/80">
                    <span className="text-[11px] font-bold text-slate-400 mr-1">
                      Vừa nhận:
                    </span>
                    {recentCodes.map((c) => (
                      <span
                        key={c}
                        className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/35 bg-emerald-500/15 px-2 py-0.5 font-mono text-[11px] font-bold text-emerald-300"
                      >
                        <CheckCircle2 className="h-3 w-3" />
                        {c}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default InboxGiftcodeModal;
