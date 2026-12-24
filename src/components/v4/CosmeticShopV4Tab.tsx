import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Atom,
  CheckCircle2,
  Coins,
  Crown,
  Eye,
  Flame,
  Layers,
  Lock,
  Music2,
  Package,
  Palette,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Swords,
  Volume2,
  Zap,
} from 'lucide-react';
import {
  isDefaultFreeCosmetic,
  RustApiError,
  rustApiClient,
  type BoosterDropRates,
  type CosmeticSlot,
  type PublicUser,
  type ShopCatalogItem,
  type ShopCatalogResponse,
} from '../../services/rustApiClient';
import type { CardRarity, CoreTcgCard } from '../../services/wasmBridge';
import {
  BoosterTearModal,
  type BoosterRevealCard,
} from '../../vfx/BoosterTearModal';
import { LivingAvatarFrame } from '../../vfx/LivingAvatarFrame';
import { soundManagerV4 } from '../../vfx/soundManagerV4';
import {
  applyTheme,
  isThemeOwned,
  revertPreviewTheme,
  UI_THEMES,
  type ThemeDefinition,
} from '../../vfx/themeRegistry';

export interface CosmeticShopV4TabProps {
  user?: PublicUser | null;
  onUserChange?: (user: PublicUser) => void;
  onRequireAuth?: () => void;
}

type ShopTabKey = 'packs' | 'themes' | 'boards' | 'moba' | 'identity';

interface ToastNotice {
  id: number;
  kind: 'success' | 'error' | 'info';
  text: string;
}

interface BoosterDisplayCard {
  displayId: string;
  backendPackId: string;
  name_vi: string;
  tag_vi: string;
  rarity: CardRarity;
  currency: 'Atoms' | 'QuantumCrystals' | 'AtomDust';
  price: number;
  gradient: string;
  rates: BoosterDropRates;
  badge_vi: string;
}

const RARITY_STYLES: Record<
  CardRarity,
  { label: string; badge: string; border: string }
> = {
  Common: {
    label: 'Thường',
    badge: 'bg-slate-700/90 text-slate-200',
    border: 'border-slate-700/80',
  },
  Rare: {
    label: 'Hiếm',
    badge: 'bg-sky-500/20 text-sky-300 border border-sky-400/40',
    border: 'border-sky-500/35',
  },
  Epic: {
    label: 'Sử Thi',
    badge: 'bg-fuchsia-500/20 text-fuchsia-300 border border-fuchsia-400/40',
    border: 'border-fuchsia-500/35',
  },
  Legendary: {
    label: 'Huyền Thoại',
    badge: 'bg-amber-500/20 text-amber-300 border border-amber-400/45',
    border: 'border-amber-400/45',
  },
  MythicIsotope: {
    label: 'Thần Thoại',
    badge: 'bg-gradient-to-r from-rose-500/30 to-amber-400/30 text-rose-200 border border-rose-400/50',
    border: 'border-rose-400/50',
  },
};

const DEFAULT_STANDARD_RATES: BoosterDropRates = {
  common_bps: 5500,
  rare_bps: 3000,
  epic_bps: 1100,
  legendary_bps: 350,
  mythic_bps: 50,
};

const DEFAULT_NONMETAL_RATES: BoosterDropRates = {
  common_bps: 4800,
  rare_bps: 3300,
  epic_bps: 1400,
  legendary_bps: 430,
  mythic_bps: 70,
};

const DEFAULT_QUANTUM_RATES: BoosterDropRates = {
  common_bps: 3000,
  rare_bps: 4000,
  epic_bps: 2000,
  legendary_bps: 850,
  mythic_bps: 150,
};

const THEME_FALLBACK_PRICE: Record<
  string,
  { currency: 'Atoms' | 'QuantumCrystals'; price: number }
> = {
  theme_default: { currency: 'Atoms', price: 0 },
  theme_quantum_obsidian: { currency: 'Atoms', price: 600 },
  theme_cherenkov_blue: { currency: 'Atoms', price: 1200 },
  theme_alchemist_gold: { currency: 'QuantumCrystals', price: 450 },
  theme_cryo_crystal: { currency: 'Atoms', price: 950 },
  theme_oled_minimal: { currency: 'Atoms', price: 500 },
};

function fmtNum(n: number): string {
  return new Intl.NumberFormat('vi-VN').format(n);
}

function bpsToPct(bps: number): string {
  const pct = bps / 100;
  return Number.isInteger(pct) ? `${pct}%` : `${pct.toFixed(1)}%`;
}

function currencyLabel(c: string): string {
  if (c === 'QuantumCrystals') return 'ATM';
  if (c === 'AtomDust') return 'Bụi';
  return 'ELC';
}

function resolveSlotForItem(item: ShopCatalogItem): CosmeticSlot | null {
  switch (item.category) {
    case 'UiTheme':
      return 'theme';
    case 'InteractivePlaymat':
      return 'playmat';
    case 'AnimatedCardBack':
      return 'card_back';
    case 'MobaSkin':
      return 'moba_skin';
    case 'RecallKillFx':
      return item.id.includes('recall') ? 'recall_fx' : 'kill_fx';
    case 'LivingAvatarFrame':
      return 'avatar_frame';
    case 'Title':
      return 'title';
    case 'Banner':
      return 'banner';
    case 'Emote':
      return 'emote_pack';
    case 'AudioPack':
      return 'audio_pack';
    default:
      return null;
  }
}

function isItemEquipped(user: PublicUser | null, slot: CosmeticSlot, itemId: string): boolean {
  if (!user) return isDefaultFreeCosmetic(itemId);
  return user.equipped[slot] === itemId;
}

export const CosmeticShopV4Tab: React.FC<CosmeticShopV4TabProps> = ({
  user: controlledUser,
  onUserChange,
  onRequireAuth,
}) => {
  const [user, setUser] = useState<PublicUser | null>(
    controlledUser ?? rustApiClient.getCachedUser(),
  );
  const [activeTab, setActiveTab] = useState<ShopTabKey>('packs');
  const [shopData, setShopData] = useState<ShopCatalogResponse | null>(null);
  const [cardLookup, setCardLookup] = useState<Record<string, CoreTcgCard>>({});
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Live theme preview state (never persisted!)
  const [previewThemeId, setPreviewThemeId] = useState<string | null>(null);

  // Booster tear modal state
  const [tearOpen, setTearOpen] = useState(false);
  const [tearPack, setTearPack] = useState<BoosterDisplayCard | null>(null);
  const [tearCards, setTearCards] = useState<BoosterRevealCard[]>([]);
  const [tearPity, setTearPity] = useState(0);
  const [tearPityTriggered, setTearPityTriggered] = useState(false);
  const [tearDustGained, setTearDustGained] = useState(0);

  const [toast, setToast] = useState<ToastNotice | null>(null);

  const pushToast = useCallback((kind: ToastNotice['kind'], text: string) => {
    const id = Date.now();
    setToast({ id, kind, text });
    setTimeout(() => {
      setToast((curr) => (curr?.id === id ? null : curr));
    }, 3600);
  }, []);

  useEffect(() => {
    if (controlledUser !== undefined) setUser(controlledUser);
  }, [controlledUser]);

  useEffect(() => {
    return rustApiClient.subscribeUser((next) => setUser(next));
  }, []);

  // Auto-revert preview if component unmounts while previewing
  useEffect(() => {
    return () => {
      const current = rustApiClient.getCachedUser();
      revertPreviewTheme(current?.equipped.theme ?? 'theme_default');
    };
  }, []);

  const loadCatalog = useCallback(async () => {
    setLoading(true);
    try {
      const [shopRes, cardsRes] = await Promise.all([
        rustApiClient.getShop(),
        rustApiClient.getCards(),
      ]);
      setShopData(shopRes);
      const map: Record<string, CoreTcgCard> = {};
      for (const c of cardsRes.cards) {
        map[c.id] = c;
      }
      setCardLookup(map);
    } catch {
      pushToast('error', 'Không tải được dữ liệu Cửa Hàng.');
    } finally {
      setLoading(false);
    }
  }, [pushToast]);

  useEffect(() => {
    void loadCatalog();
  }, [loadCatalog]);

  const ownedSet = useMemo(() => new Set(user?.owned_items ?? []), [user]);

  const shopItemById = useMemo(() => {
    const map: Record<string, ShopCatalogItem> = {};
    for (const item of shopData?.items ?? []) {
      map[item.id] = item;
    }
    return map;
  }, [shopData]);

  // 4 Signature Booster Packs mapped cleanly to authoritative Rust pack IDs
  const boosterPacks: BoosterDisplayCard[] = useMemo(() => {
    const stdRates = shopData?.standard_drop_rates ?? DEFAULT_STANDARD_RATES;
    const qRates = shopData?.quantum_drop_rates ?? DEFAULT_QUANTUM_RATES;
    const pBasic = shopItemById['pack_periodic_standard'];
    const pMetal = shopItemById['pack_alkali_fusion'];
    const pMythic = shopItemById['pack_quantum_premium'];

    return [
      {
        displayId: 'pack_basic',
        backendPackId: pBasic?.id ?? 'pack_periodic_standard',
        name_vi: 'Gói Cơ Bản',
        tag_vi: '5 Lá · Chuẩn Bảng Tuần Hoàn',
        rarity: 'Common',
        currency: pBasic?.currency ?? 'Atoms',
        price: pBasic?.price ?? 100,
        gradient: 'from-slate-800 via-sky-950 to-slate-950',
        rates: stdRates,
        badge_vi: '≥1 Hiếm',
      },
      {
        displayId: 'pack_metal',
        backendPackId: pMetal?.id ?? 'pack_alkali_fusion',
        name_vi: 'Gói Kim Loại',
        tag_vi: 'Nhóm IA · Nhiệt Nhôm · Hợp Kim',
        rarity: 'Rare',
        currency: pMetal?.currency ?? 'Atoms',
        price: pMetal?.price ?? 150,
        gradient: 'from-amber-950 via-orange-950 to-slate-950',
        rates: stdRates,
        badge_vi: 'Tỏa Nhiệt',
      },
      {
        displayId: 'pack_nonmetal_rx',
        backendPackId: 'pack_nonmetal_reactions',
        name_vi: 'Phi Kim & Phản Ứng',
        tag_vi: 'Halogen · Axit-Bazơ · Xúc Tác',
        rarity: 'Epic',
        currency: shopItemById['pack_nonmetal_reactions']?.currency ?? 'Atoms',
        price: shopItemById['pack_nonmetal_reactions']?.price ?? 150,
        gradient: 'from-violet-950 via-indigo-950 to-slate-950',
        rates: DEFAULT_NONMETAL_RATES,
        badge_vi: 'Combo Hóa',
      },
      {
        displayId: 'pack_radioactive_mythic',
        backendPackId: pMythic?.id ?? 'pack_quantum_premium',
        name_vi: 'Phóng Xạ Thần Thoại',
        tag_vi: 'Actini · Đồng Vị · Tỷ Lệ Cao',
        rarity: 'MythicIsotope',
        currency: pMythic?.currency ?? 'QuantumCrystals',
        price: pMythic?.price ?? 180,
        gradient: 'from-rose-950 via-fuchsia-950 to-slate-950',
        rates: qRates,
        badge_vi: 'x2.5 Leg/Mythic',
      },
    ];
  }, [shopData, shopItemById]);

  const boardItems = useMemo(
    () =>
      (shopData?.items ?? []).filter(
        (i) =>
          i.category === 'InteractivePlaymat' ||
          i.category === 'AnimatedCardBack',
      ),
    [shopData],
  );

  const mobaItems = useMemo(
    () =>
      (shopData?.items ?? []).filter(
        (i) => i.category === 'MobaSkin' || i.category === 'RecallKillFx',
      ),
    [shopData],
  );

  const identityItems = useMemo(
    () =>
      (shopData?.items ?? []).filter(
        (i) =>
          i.category === 'LivingAvatarFrame' ||
          i.category === 'Title' ||
          i.category === 'Banner' ||
          i.category === 'Emote' ||
          i.category === 'AudioPack',
      ),
    [shopData],
  );

  const handleOpenPack = async (pack: BoosterDisplayCard, count = 1) => {
    if (!rustApiClient.getToken()) {
      pushToast('info', 'Đăng nhập để mở gói thẻ và lưu bộ sưu tập.');
      onRequireAuth?.();
      return;
    }

    setBusyId(`${pack.displayId}:${count}`);
    soundManagerV4.playSfx('ui_click');
    try {
      const res = await rustApiClient.openBoosterPack(pack.backendPackId, count);
      const revealCards: BoosterRevealCard[] = [];
      for (const p of res.packs) {
        p.cards.forEach((cid, idx) => {
          const meta = cardLookup[cid];
          const rarity = p.rarities[idx] ?? meta?.rarity ?? 'Common';
          revealCards.push({
            id: cid,
            name_vi: meta?.name_vi ?? cid,
            symbol_or_formula: meta?.symbol_or_formula ?? cid.slice(0, 4).toUpperCase(),
            rarity,
            atk: meta?.atk,
            hp: meta?.hp,
            electron_cost: meta?.electron_cost,
            kind: meta?.kind,
          });
        });
      }

      setUser(res.user);
      onUserChange?.(res.user);
      setTearPack(pack);
      setTearCards(revealCards);
      setTearPity(res.pity_counter);
      setTearPityTriggered(res.packs.some((p) => p.pity_triggered));
      setTearDustGained(res.duplicate_dust_gained);
      setTearOpen(true);
    } catch (err) {
      if (err instanceof RustApiError) {
        pushToast('error', err.message);
      } else {
        pushToast('error', 'Không mở được gói thẻ.');
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleBuyCosmetic = async (itemId: string) => {
    if (!rustApiClient.getToken()) {
      pushToast('info', 'Đăng nhập để mua vật phẩm.');
      onRequireAuth?.();
      return;
    }
    setBusyId(`buy:${itemId}`);
    soundManagerV4.playSfx('ui_click');
    try {
      const res = await rustApiClient.buyShopItem(itemId, 1);
      setUser(res.user);
      onUserChange?.(res.user);
      soundManagerV4.playSfx('coin_drop');
      pushToast('success', `Đã mua ${res.item.name_vi}!`);
    } catch (err) {
      if (err instanceof RustApiError) {
        pushToast('error', err.message);
      } else {
        pushToast('error', 'Giao dịch thất bại.');
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleEquipCosmetic = async (
    slot: CosmeticSlot,
    itemId: string,
    label: string,
    themeDef?: ThemeDefinition,
  ) => {
    if (!rustApiClient.getToken()) {
      pushToast('info', 'Đăng nhập để trang bị vật phẩm.');
      onRequireAuth?.();
      return;
    }

    // Strict client-side Ownership Lock guard (mirroring server 403)
    const owned = themeDef
      ? isThemeOwned(themeDef.id, user?.owned_items)
      : isDefaultFreeCosmetic(itemId) || ownedSet.has(itemId);
    if (!owned) {
      pushToast(
        'error',
        'Khóa Sở Hữu (403): Hãy mua vật phẩm trước khi trang bị!',
      );
      return;
    }

    setBusyId(`equip:${itemId}`);
    soundManagerV4.playSfx('ui_click');
    try {
      const res = await rustApiClient.equipItem(slot, itemId);
      setUser(res.user);
      onUserChange?.(res.user);

      if (slot === 'theme') {
        const applied = applyTheme(
          themeDef?.id ?? itemId,
          false,
          res.user.owned_items,
        );
        if (applied.applied) {
          setPreviewThemeId(null);
        }
      }
      soundManagerV4.playSfx('card_place');
      pushToast('success', `Đã trang bị: ${label}`);
    } catch (err) {
      if (err instanceof RustApiError) {
        if (err.isOwnershipLock || err.status === 403) {
          pushToast(
            'error',
            'Khóa Sở Hữu (403): Vật phẩm chưa sở hữu — không thể trang bị!',
          );
        } else {
          pushToast('error', err.message);
        }
      } else {
        pushToast('error', 'Không thể trang bị vật phẩm.');
      }
    } finally {
      setBusyId(null);
    }
  };

  const handlePreviewTheme = (theme: ThemeDefinition) => {
    soundManagerV4.playSfx('ui_click');
    if (previewThemeId === theme.id) {
      revertPreviewTheme(user?.equipped.theme ?? 'theme_default');
      setPreviewThemeId(null);
      pushToast('info', 'Đã khôi phục giao diện đang dùng.');
      return;
    }
    applyTheme(theme.id, true);
    setPreviewThemeId(theme.id);
    pushToast('info', `Đang xem trước: ${theme.name_vi} (chưa lưu)`);
  };

  const handleExitPreview = () => {
    soundManagerV4.playSfx('ui_click');
    revertPreviewTheme(user?.equipped.theme ?? 'theme_default');
    setPreviewThemeId(null);
  };

  const pityCount = user?.pity_counter ?? 0;
  const pityPct = Math.min(100, Math.round((pityCount / 10) * 100));

  const tabs: Array<{ key: ShopTabKey; label: string; icon: React.ReactNode }> = [
    { key: 'packs', label: 'Gói Thẻ', icon: <Package className="h-4 w-4 shrink-0" /> },
    { key: 'themes', label: 'Giao Diện App', icon: <Palette className="h-4 w-4 shrink-0" /> },
    { key: 'boards', label: 'Bàn Đấu & Lưng Bài', icon: <Layers className="h-4 w-4 shrink-0" /> },
    { key: 'moba', label: 'Skin MOBA & FX', icon: <Swords className="h-4 w-4 shrink-0" /> },
    { key: 'identity', label: 'Khung & Âm Thanh', icon: <Crown className="h-4 w-4 shrink-0" /> },
  ];

  return (
    <section className="w-full max-w-7xl mx-auto px-3 sm:px-5 py-4 space-y-4 overflow-x-hidden">
      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          className={`fixed bottom-4 right-4 left-4 sm:left-auto sm:max-w-sm z-50 flex items-center gap-2.5 rounded-2xl border px-4 py-3 text-xs font-bold shadow-2xl backdrop-blur-md animate-fadeIn ${
            toast.kind === 'error'
              ? 'border-rose-400/50 bg-rose-950/95 text-rose-100'
              : toast.kind === 'success'
                ? 'border-emerald-400/50 bg-emerald-950/95 text-emerald-100'
                : 'border-cyan-400/50 bg-slate-900/95 text-cyan-100'
          }`}
        >
          {toast.kind === 'error' ? (
            <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400" />
          ) : (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
          )}
          <span className="min-w-0 break-words">{toast.text}</span>
        </div>
      )}

      {/* Top Header + Live Currency Strip */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-slate-900/80 p-3.5 sm:p-4">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-cyan-500/20 to-amber-500/20 border border-cyan-400/35 text-cyan-300">
            <ShoppingBag className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-lg sm:text-xl font-extrabold tracking-tight text-white leading-snug">
                Cửa Hàng Lượng Tử
              </h1>
              {shopData?.x2_reward_event && (
                <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/50 bg-amber-400/15 px-2.5 py-0.5 text-[10px] font-black uppercase text-amber-300">
                  <Flame className="h-3 w-3" />
                  x2 Sự Kiện
                </span>
              )}
            </div>
            <p className="text-xs text-slate-400">
              Gói Thẻ · Giao Diện · Ngoại Trang · Khung Động
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 font-mono text-xs font-extrabold tabular-nums">
          <div className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-amber-200">
            <Coins className="h-4 w-4 text-amber-300 shrink-0" />
            <span>{fmtNum(user?.elc ?? 0)}</span>
            <span className="text-[10px] text-amber-400">ELC</span>
          </div>
          <div className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-500/30 bg-cyan-500/10 px-3 py-2 text-cyan-200">
            <Atom className="h-4 w-4 text-cyan-300 shrink-0" />
            <span>{fmtNum(user?.atm ?? 0)}</span>
            <span className="text-[10px] text-cyan-400">ATM</span>
          </div>
          <div className="inline-flex items-center gap-1.5 rounded-xl border border-violet-500/30 bg-violet-500/10 px-3 py-2 text-violet-200">
            <Sparkles className="h-4 w-4 text-violet-300 shrink-0" />
            <span>{fmtNum(user?.atom_dust ?? 0)}</span>
            <span className="text-[10px] text-violet-400">Bụi</span>
          </div>
        </div>
      </div>

      {/* Live Preview Banner */}
      {previewThemeId && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-cyan-400/45 bg-cyan-500/15 px-4 py-2.5 text-xs">
          <div className="flex items-center gap-2 font-bold text-cyan-100">
            <Eye className="h-4 w-4 text-cyan-300 shrink-0" />
            <span>
              Chế độ Xem Trước:{' '}
              {UI_THEMES.find((t) => t.id === previewThemeId)?.name_vi ??
                previewThemeId}
            </span>
          </div>
          <button
            type="button"
            onClick={handleExitPreview}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-slate-950/90 border border-cyan-400/40 px-3 font-extrabold text-cyan-200 hover:text-white transition"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Thoát Xem Trước</span>
          </button>
        </div>
      )}

      {/* Category Navigation Bar */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {tabs.map((t) => {
          const active = activeTab === t.key;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => {
                soundManagerV4.playSfx('ui_click');
                setActiveTab(t.key);
              }}
              className={`flex min-h-[44px] shrink-0 items-center gap-2 rounded-xl border px-3.5 text-xs sm:text-sm font-extrabold transition ${
                active
                  ? 'border-cyan-400/70 bg-cyan-500 text-slate-950 shadow-md shadow-cyan-500/20'
                  : 'border-slate-800 bg-slate-900/75 text-slate-300 hover:border-slate-700 hover:text-white'
              }`}
            >
              {t.icon}
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {loading ? (
        <div className="flex items-center justify-center gap-2 py-16 text-xs font-mono text-cyan-300">
          <RefreshCw className="h-4 w-4 animate-spin" />
          <span>Đang nạp danh mục cửa hàng...</span>
        </div>
      ) : (
        <>
          {/* TAB 1: BOOSTER PACKS */}
          {activeTab === 'packs' && (
            <div className="space-y-4">
              {/* Live 10-Pack Legendary Pity Bar */}
              <div className="rounded-2xl border border-amber-400/35 bg-gradient-to-r from-amber-500/10 via-slate-900/90 to-slate-900/90 p-3.5 sm:p-4">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 font-extrabold text-amber-200">
                    <ShieldCheck className="h-4 w-4 text-amber-400 shrink-0" />
                    <span>Bảo Hiểm Huyền Thoại</span>
                  </div>
                  <span className="font-mono font-black tabular-nums text-amber-300">
                    Pity {pityCount}/10 Legendary
                  </span>
                </div>
                <div className="mt-2.5 h-2.5 w-full rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-cyan-400 via-amber-400 to-rose-400 transition-all duration-300"
                    style={{ width: `${pityPct}%` }}
                  />
                </div>
                <div className="mt-2 flex items-center justify-between text-[11px] font-mono text-slate-400">
                  <span>Gói thứ 10 chắc chắn Legendary+</span>
                  <span>Thẻ trùng &gt;3 tự phân giải Bụi</span>
                </div>
              </div>

              {/* 4 Booster Pack Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {boosterPacks.map((pack) => {
                  const rStyle = RARITY_STYLES[pack.rarity];
                  const isBusy1 = busyId === `${pack.displayId}:1`;
                  const isBusy5 = busyId === `${pack.displayId}:5`;
                  const cur = currencyLabel(pack.currency);

                  return (
                    <article
                      key={pack.displayId}
                      className={`flex flex-col justify-between rounded-2xl border ${rStyle.border} bg-slate-900/90 overflow-hidden shadow-lg`}
                    >
                      {/* Foil Pack Visual Header */}
                      <div
                        className={`relative p-4 bg-gradient-to-br ${pack.gradient} border-b border-white/10`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${rStyle.badge}`}
                          >
                            {pack.badge_vi}
                          </span>
                          <span className="font-mono text-xs font-black tabular-nums text-white bg-slate-950/60 border border-white/15 rounded-lg px-2 py-0.5">
                            {fmtNum(pack.price)} {cur}
                          </span>
                        </div>

                        <div className="my-5 flex flex-col items-center text-center">
                          <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-white/20 bg-slate-950/60 shadow-inner">
                            <Sparkles className="h-8 w-8 text-amber-300" />
                          </div>
                          <h2 className="mt-3 text-base font-extrabold text-white leading-snug">
                            {pack.name_vi}
                          </h2>
                          <p className="mt-0.5 text-[11px] font-medium text-slate-300">
                            {pack.tag_vi}
                          </p>
                        </div>

                        {/* Disclosed Drop Rate Chips */}
                        <div className="grid grid-cols-5 gap-1 font-mono text-[10px] font-bold tabular-nums text-center">
                          <div className="rounded-md bg-slate-950/70 py-1 text-slate-300">
                            <div>C</div>
                            <div>{bpsToPct(pack.rates.common_bps)}</div>
                          </div>
                          <div className="rounded-md bg-sky-950/70 py-1 text-sky-300">
                            <div>R</div>
                            <div>{bpsToPct(pack.rates.rare_bps)}</div>
                          </div>
                          <div className="rounded-md bg-fuchsia-950/70 py-1 text-fuchsia-300">
                            <div>E</div>
                            <div>{bpsToPct(pack.rates.epic_bps)}</div>
                          </div>
                          <div className="rounded-md bg-amber-950/70 py-1 text-amber-300">
                            <div>L</div>
                            <div>{bpsToPct(pack.rates.legendary_bps)}</div>
                          </div>
                          <div className="rounded-md bg-rose-950/70 py-1 text-rose-300">
                            <div>M</div>
                            <div>{bpsToPct(pack.rates.mythic_bps)}</div>
                          </div>
                        </div>
                      </div>

                      {/* Pack Open Actions */}
                      <div className="p-3 grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          disabled={busyId !== null}
                          onClick={() => void handleOpenPack(pack, 1)}
                          className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-cyan-400 to-sky-500 px-3 text-xs font-extrabold text-slate-950 hover:brightness-110 disabled:opacity-50 transition"
                        >
                          {isBusy1 ? (
                            <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Zap className="h-3.5 w-3.5" />
                          )}
                          <span>Mở x1</span>
                        </button>
                        <button
                          type="button"
                          disabled={busyId !== null}
                          onClick={() => void handleOpenPack(pack, 5)}
                          className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-amber-400/45 bg-amber-500/15 px-3 text-xs font-extrabold text-amber-200 hover:bg-amber-500/25 disabled:opacity-50 transition"
                        >
                          {isBusy5 ? (
                            <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Sparkles className="h-3.5 w-3.5" />
                          )}
                          <span>Mở x5</span>
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 2: 6 ANIMATED APP THEMES */}
          {activeTab === 'themes' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {UI_THEMES.map((theme) => {
                const catalogEntry = shopItemById[theme.shopItemId];
                const fallbackPrice = THEME_FALLBACK_PRICE[theme.shopItemId] ?? {
                  currency: 'Atoms' as const,
                  price: 800,
                };
                const price = catalogEntry?.price ?? fallbackPrice.price;
                const currency = catalogEntry?.currency ?? fallbackPrice.currency;
                const owned = isThemeOwned(theme.id, user?.owned_items);
                const equipped = isItemEquipped(user, 'theme', theme.shopItemId);
                const previewing = previewThemeId === theme.id;
                const rStyle = RARITY_STYLES[theme.rarity];
                const canPurchaseOnline = !theme.isFreeStarter;

                return (
                  <article
                    key={theme.id}
                    className={`flex flex-col justify-between rounded-2xl border ${
                      equipped
                        ? 'border-emerald-400/60'
                        : previewing
                          ? 'border-cyan-400/70'
                          : rStyle.border
                    } bg-slate-900/90 overflow-hidden`}
                  >
                    {/* Live Theme Swatch Preview */}
                    <div
                      className="relative h-36 p-4 flex flex-col justify-between border-b border-white/10"
                      style={{ background: theme.previewGradient }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${rStyle.badge}`}
                        >
                          {theme.badge_vi}
                        </span>
                        {equipped ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/25 border border-emerald-400/50 px-2.5 py-0.5 text-[10px] font-extrabold text-emerald-200">
                            <CheckCircle2 className="h-3 w-3" />
                            Đang Dùng
                          </span>
                        ) : owned ? (
                          <span className="rounded-full bg-slate-950/75 border border-white/15 px-2.5 py-0.5 text-[10px] font-bold text-cyan-200">
                            Đã Sở Hữu
                          </span>
                        ) : (
                          <span className="rounded-lg bg-slate-950/75 border border-white/15 px-2 py-0.5 font-mono text-xs font-black tabular-nums text-white">
                            {fmtNum(price)} {currencyLabel(currency)}
                          </span>
                        )}
                      </div>

                      <div className="flex items-end justify-between gap-2">
                        <h3 className="text-base font-extrabold text-white drop-shadow leading-snug">
                          {theme.name_vi}
                        </h3>
                        <div className="flex items-center gap-1.5">
                          <span
                            className="h-4 w-4 rounded-full border border-white/40"
                            style={{ backgroundColor: theme.vars['--accent-primary'] }}
                          />
                          <span
                            className="h-4 w-4 rounded-full border border-white/40"
                            style={{ backgroundColor: theme.vars['--accent-secondary'] }}
                          />
                        </div>
                      </div>
                    </div>

                    {/* Preview + Buy / Locked Equip Actions */}
                    <div className="p-3 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => handlePreviewTheme(theme)}
                        className={`flex flex-1 min-h-[44px] items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-extrabold transition ${
                          previewing
                            ? 'border-cyan-400 bg-cyan-500/20 text-cyan-100'
                            : 'border-slate-700 bg-slate-950/80 text-slate-200 hover:border-cyan-400/50 hover:text-white'
                        }`}
                      >
                        <Eye className="h-4 w-4 shrink-0" />
                        <span>{previewing ? 'Đang Xem' : 'Xem Trước'}</span>
                      </button>

                      {!owned && canPurchaseOnline && (
                        <button
                          type="button"
                          disabled={busyId !== null}
                          onClick={() => void handleBuyCosmetic(theme.shopItemId)}
                          className="flex flex-1 min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-400 to-orange-400 px-3 text-xs font-extrabold text-slate-950 hover:brightness-110 disabled:opacity-50 transition"
                        >
                          <ShoppingBag className="h-4 w-4 shrink-0" />
                          <span>
                            {fmtNum(price)} {currencyLabel(currency)}
                          </span>
                        </button>
                      )}

                      <button
                        type="button"
                        disabled={!owned || equipped || busyId !== null}
                        title={
                          !owned
                            ? 'Khóa sở hữu: Mua giao diện trước khi trang bị'
                            : undefined
                        }
                        onClick={() =>
                          void handleEquipCosmetic(
                            'theme',
                            theme.shopItemId,
                            theme.name_vi,
                            theme,
                          )
                        }
                        className={`flex flex-1 min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-extrabold transition ${
                          equipped
                            ? 'border border-emerald-500/40 bg-emerald-500/15 text-emerald-300 cursor-default'
                            : owned
                              ? 'bg-cyan-500 text-slate-950 hover:brightness-110'
                              : 'border border-slate-800 bg-slate-950/60 text-slate-500 cursor-not-allowed'
                        }`}
                      >
                        {!owned ? (
                          <Lock className="h-3.5 w-3.5 shrink-0" />
                        ) : (
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                        )}
                        <span>
                          {equipped
                            ? 'Đã Trang Bị'
                            : owned
                              ? 'Trang Bị'
                              : 'Chưa Mở'}
                        </span>
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {/* TAB 3: PLAYMATS & CARD BACKS */}
          {activeTab === 'boards' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {boardItems.map((item) => {
                const slot = resolveSlotForItem(item) ?? 'playmat';
                const owned =
                  isDefaultFreeCosmetic(item.id) || ownedSet.has(item.id);
                const equipped = isItemEquipped(user, slot, item.id);
                const rStyle = RARITY_STYLES[item.rarity];
                const isMat = item.category === 'InteractivePlaymat';

                return (
                  <article
                    key={item.id}
                    className={`flex flex-col justify-between rounded-2xl border ${
                      equipped ? 'border-emerald-400/60' : rStyle.border
                    } bg-slate-900/90 overflow-hidden`}
                  >
                    <div className="p-4 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="rounded-full bg-slate-800 border border-slate-700 px-2.5 py-0.5 text-[10px] font-bold text-cyan-300">
                          {isMat ? 'Bàn Đấu' : 'Lưng Bài'}
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${rStyle.badge}`}
                        >
                          {rStyle.label}
                        </span>
                      </div>

                      <div
                        className={`h-28 rounded-xl border border-white/10 flex items-center justify-center ${
                          isMat
                            ? 'bg-gradient-to-r from-cyan-950 via-indigo-950 to-slate-950'
                            : 'bg-gradient-to-br from-fuchsia-950 via-violet-950 to-slate-950'
                        }`}
                      >
                        <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-cyan-400/40 bg-slate-950/60">
                          {isMat ? (
                            <Atom className="h-7 w-7 text-cyan-300 animate-spin" style={{ animationDuration: '9s' }} />
                          ) : (
                            <Layers className="h-7 w-7 text-fuchsia-300" />
                          )}
                        </div>
                      </div>

                      <div>
                        <h3 className="text-sm font-extrabold text-white leading-snug">
                          {item.name_vi}
                        </h3>
                        <p className="mt-1 text-xs text-slate-400 line-clamp-2 leading-relaxed">
                          {item.description_vi}
                        </p>
                      </div>
                    </div>

                    <div className="p-3 pt-0 flex gap-2">
                      {!owned && (
                        <button
                          type="button"
                          disabled={busyId !== null}
                          onClick={() => void handleBuyCosmetic(item.id)}
                          className="flex flex-1 min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-400 to-orange-400 px-3 text-xs font-extrabold text-slate-950 hover:brightness-110 disabled:opacity-50"
                        >
                          <ShoppingBag className="h-3.5 w-3.5" />
                          <span>
                            {fmtNum(item.price)} {currencyLabel(item.currency)}
                          </span>
                        </button>
                      )}

                      <button
                        type="button"
                        disabled={!owned || equipped || busyId !== null}
                        onClick={() =>
                          void handleEquipCosmetic(slot, item.id, item.name_vi)
                        }
                        className={`flex flex-1 min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-extrabold transition ${
                          equipped
                            ? 'border border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                            : owned
                              ? 'bg-cyan-500 text-slate-950 hover:brightness-110'
                              : 'border border-slate-800 bg-slate-950/60 text-slate-500 cursor-not-allowed'
                        }`}
                      >
                        {!owned ? (
                          <Lock className="h-3.5 w-3.5" />
                        ) : (
                          <CheckCircle2 className="h-3.5 w-3.5" />
                        )}
                        <span>
                          {equipped ? 'Đang Dùng' : owned ? 'Trang Bị' : 'Khóa'}
                        </span>
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {/* TAB 4: MOBA SKINS & RECALL/KILL FX */}
          {activeTab === 'moba' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {mobaItems.map((item) => {
                const slot = resolveSlotForItem(item) ?? 'moba_skin';
                const owned =
                  isDefaultFreeCosmetic(item.id) || ownedSet.has(item.id);
                const equipped = isItemEquipped(user, slot, item.id);
                const rStyle = RARITY_STYLES[item.rarity];
                const isSkin = item.category === 'MobaSkin';

                return (
                  <article
                    key={item.id}
                    className={`flex flex-col justify-between rounded-2xl border ${
                      equipped ? 'border-emerald-400/60' : rStyle.border
                    } bg-slate-900/90 overflow-hidden`}
                  >
                    <div className="p-4 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="rounded-full bg-orange-500/15 border border-orange-400/35 px-2.5 py-0.5 text-[10px] font-bold text-orange-300">
                          {isSkin
                            ? 'Skin MOBA'
                            : slot === 'recall_fx'
                              ? 'Hiệu Ứng Biến Về'
                              : 'Hiệu Ứng Hạ Gục'}
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${rStyle.badge}`}
                        >
                          {rStyle.label}
                        </span>
                      </div>

                      <div className="h-28 rounded-xl border border-white/10 bg-gradient-to-br from-orange-950/70 via-slate-900 to-cyan-950/70 flex items-center justify-center">
                        <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-amber-400/40 bg-slate-950/70">
                          {isSkin ? (
                            <Swords className="h-7 w-7 text-amber-300" />
                          ) : (
                            <Flame className="h-7 w-7 text-orange-400" />
                          )}
                        </div>
                      </div>

                      <div>
                        <h3 className="text-sm font-extrabold text-white leading-snug">
                          {item.name_vi}
                        </h3>
                        <p className="mt-1 text-xs text-slate-400 line-clamp-2 leading-relaxed">
                          {item.description_vi}
                        </p>
                      </div>
                    </div>

                    <div className="p-3 pt-0 flex gap-2">
                      {!owned && (
                        <button
                          type="button"
                          disabled={busyId !== null}
                          onClick={() => void handleBuyCosmetic(item.id)}
                          className="flex flex-1 min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-400 to-orange-400 px-3 text-xs font-extrabold text-slate-950 hover:brightness-110 disabled:opacity-50"
                        >
                          <ShoppingBag className="h-3.5 w-3.5" />
                          <span>
                            {fmtNum(item.price)} {currencyLabel(item.currency)}
                          </span>
                        </button>
                      )}

                      <button
                        type="button"
                        disabled={!owned || equipped || busyId !== null}
                        onClick={() =>
                          void handleEquipCosmetic(slot, item.id, item.name_vi)
                        }
                        className={`flex flex-1 min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-extrabold transition ${
                          equipped
                            ? 'border border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                            : owned
                              ? 'bg-cyan-500 text-slate-950 hover:brightness-110'
                              : 'border border-slate-800 bg-slate-950/60 text-slate-500 cursor-not-allowed'
                        }`}
                      >
                        {!owned ? (
                          <Lock className="h-3.5 w-3.5" />
                        ) : (
                          <CheckCircle2 className="h-3.5 w-3.5" />
                        )}
                        <span>
                          {equipped ? 'Đang Dùng' : owned ? 'Trang Bị' : 'Khóa'}
                        </span>
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {/* TAB 5: LIVING AVATAR FRAMES, TITLES, BANNERS, EMOTES, AUDIO PACKS */}
          {activeTab === 'identity' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {identityItems.map((item) => {
                const slot = resolveSlotForItem(item) ?? 'avatar_frame';
                const owned =
                  isDefaultFreeCosmetic(item.id) || ownedSet.has(item.id);
                const equipped = isItemEquipped(user, slot, item.id);
                const rStyle = RARITY_STYLES[item.rarity];
                const isFrame = item.category === 'LivingAvatarFrame';
                const isAudio = item.category === 'AudioPack';
                const isTitle = item.category === 'Title';

                const typeLabel =
                  item.category === 'LivingAvatarFrame'
                    ? 'Khung Động'
                    : item.category === 'Title'
                      ? 'Danh Hiệu'
                      : item.category === 'Banner'
                        ? 'Cờ Hồ Sơ'
                        : item.category === 'Emote'
                          ? 'Biểu Cảm'
                          : 'Âm Thanh';

                return (
                  <article
                    key={item.id}
                    className={`flex flex-col justify-between rounded-2xl border ${
                      equipped ? 'border-emerald-400/60' : rStyle.border
                    } bg-slate-900/90 overflow-hidden`}
                  >
                    <div className="p-4 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="rounded-full bg-slate-800 border border-slate-700 px-2.5 py-0.5 text-[10px] font-bold text-amber-300">
                          {typeLabel}
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${rStyle.badge}`}
                        >
                          {rStyle.label}
                        </span>
                      </div>

                      {/* Live Visual Preview */}
                      <div className="h-32 rounded-xl border border-white/10 bg-slate-950/85 flex flex-col items-center justify-center p-2">
                        {isFrame ? (
                          <LivingAvatarFrame
                            frameId={item.id}
                            size={74}
                            avatarText={
                              item.id.includes('dragon')
                                ? 'Au'
                                : item.id.includes('black_hole')
                                  ? 'Og'
                                  : 'Na'
                            }
                          />
                        ) : isTitle ? (
                          <span className="rounded-full border border-amber-400/50 bg-gradient-to-r from-amber-500/20 via-yellow-400/20 to-cyan-400/20 px-3.5 py-1.5 text-xs font-black tracking-wide text-amber-200 shadow-[0_0_20px_rgba(251,191,36,0.25)] text-center">
                            {item.name_vi.replace(/^Danh Hiệu:\s*/i, '')}
                          </span>
                        ) : isAudio ? (
                          <button
                            type="button"
                            onClick={() => {
                              soundManagerV4.playSfx('pack_reveal_legendary');
                              pushToast('info', `Đang phát thử: ${item.name_vi}`);
                            }}
                            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-cyan-400/45 bg-cyan-500/15 px-4 text-xs font-extrabold text-cyan-200 hover:bg-cyan-500/25 transition"
                          >
                            <Volume2 className="h-4 w-4" />
                            <span>Nghe Thử</span>
                          </button>
                        ) : (
                          <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-violet-400/35 bg-violet-500/15 text-violet-300">
                            {item.category === 'AudioPack' ? (
                              <Music2 className="h-7 w-7" />
                            ) : (
                              <Crown className="h-7 w-7" />
                            )}
                          </div>
                        )}
                      </div>

                      <div>
                        <h3 className="text-sm font-extrabold text-white leading-snug">
                          {item.name_vi}
                        </h3>
                        <p className="mt-1 text-xs text-slate-400 line-clamp-2 leading-relaxed">
                          {item.description_vi}
                        </p>
                      </div>
                    </div>

                    <div className="p-3 pt-0 flex gap-2">
                      {!owned && (
                        <button
                          type="button"
                          disabled={busyId !== null}
                          onClick={() => void handleBuyCosmetic(item.id)}
                          className="flex flex-1 min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-400 to-orange-400 px-3 text-xs font-extrabold text-slate-950 hover:brightness-110 disabled:opacity-50"
                        >
                          <ShoppingBag className="h-3.5 w-3.5" />
                          <span>
                            {fmtNum(item.price)} {currencyLabel(item.currency)}
                          </span>
                        </button>
                      )}

                      <button
                        type="button"
                        disabled={!owned || equipped || busyId !== null}
                        onClick={() =>
                          void handleEquipCosmetic(slot, item.id, item.name_vi)
                        }
                        className={`flex flex-1 min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-extrabold transition ${
                          equipped
                            ? 'border border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                            : owned
                              ? 'bg-cyan-500 text-slate-950 hover:brightness-110'
                              : 'border border-slate-800 bg-slate-950/60 text-slate-500 cursor-not-allowed'
                        }`}
                      >
                        {!owned ? (
                          <Lock className="h-3.5 w-3.5" />
                        ) : (
                          <CheckCircle2 className="h-3.5 w-3.5" />
                        )}
                        <span>
                          {equipped ? 'Đang Dùng' : owned ? 'Trang Bị' : 'Khóa'}
                        </span>
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* Interactive Booster Tear Gacha Modal */}
      <BoosterTearModal
        isOpen={tearOpen}
        onClose={() => setTearOpen(false)}
        packName={tearPack?.name_vi ?? 'Gói Nguyên Tố'}
        packId={tearPack?.backendPackId}
        cards={tearCards}
        pityCounter={tearPity}
        pityThreshold={10}
        pityTriggered={tearPityTriggered}
        duplicateDustGained={tearDustGained}
        canOpenAnother={tearPack !== null && busyId === null}
        isLoading={busyId !== null}
        onOpenAnother={() => {
          if (tearPack) {
            void handleOpenPack(tearPack, 1);
          }
        }}
      />
    </section>
  );
};

export default CosmeticShopV4Tab;
