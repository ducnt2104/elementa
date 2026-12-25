// src/components/v4/CosmeticShopV4Tab.tsx
// ELEMENTA Unified AAA Commercial Shop Hub (Phase 2 — Parts 1.1 & 3)
// Single-Row Non-Wrapping Scrollable Liquid Pill Navigation across ALL 9 Massive Categories (54+ unique items each!):
//   1. Gói Bài 3D (54) [+ Chế Tác ATM & Gói GDPT]
//   2. Bộ Bài Dựng Sẵn (54)
//   3. Skin Tướng & Lá Bài (54)
//   4. Hiệu Ứng VFX (54)
//   5. Đấu Trường 2D/3D (54)
//   6. Lưng Bài 3D (54)
//   7. Nhạc Nền BGM (54)
//   8. Giao Diện UI (54)
//   9. Biểu Cảm, Khung & Danh Hiệu (54)
// Uses strict integer ELC/ATM atomic purchases, Interactive 2D/3D Live Showcase Preview & Combo Loadout Equipping.

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Atom,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Coins,
  Eye,
  Flame,
  Gift,
  Layers,
  Map as MapIcon,
  Music2,
  Package,
  Palette,
  Play,
  Search,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Square,
  Swords,
  X,
  Zap,
} from 'lucide-react';
import {
  RustApiError,
  rustApiClient,
  type PublicUser,
} from '../../services/rustApiClient';
import type { CardRarity, CoreTcgCard } from '../../services/wasmBridge';
import type { BoosterRevealCard } from '../../vfx/BoosterTearModal';
import { adaptiveAudio } from '../../vfx/soundManagerV4';
import { ModalPortal } from '../ui/ModalPortal';
import {
  resolvePrebuiltDeck40Cards,
  type PrebuiltDeckCatalogItem,
} from '../../data/prebuiltDecksCatalog';
import { PLAYABLE_CARDS } from '../../data/playableCardsData';
import type { CardRarity as PlayableCardRarity, PlayableCardDef } from '../../domain/cardGameTypes';
import type { GachaPackOpenSession } from '../../domain/gachaChoreography';
import type { PlayerProfile } from '../../domain/types';
import { BoosterShopTab, THEMATIC_BOOSTER_BOXES } from '../shop/BoosterShopTab';
import {
  LiveShowcasePreviewModal,
  type ShowcaseTarget,
} from '../shop/LiveShowcasePreviewModal';
import {
  getActiveComboLoadout,
  subscribeComboLoadout,
  updateActiveLoadoutSlot,
  type ComboLoadout,
} from '../../vfx/loadoutPresets';
import { PHASE2_SKINS_54, type Phase2SkinItem } from '../../data/phase2/skinsCatalog50';
import { PHASE2_BGM_54, type Phase2BgmTrack } from '../../data/phase2/bgmCatalog50';
import {
  PHASE2_ARENAS_54,
  PHASE2_CARDBACKS_54,
  type Phase2ArenaItem,
  type Phase2CardBackItem,
} from '../../data/phase2/arenasAndCardBacks50';
import {
  applyPhase2Theme,
  PHASE2_THEMES_54,
  type Phase2UiTheme,
} from '../../data/phase2/themesCatalog50';
import {
  PHASE2_DECKS_54,
  PHASE2_PACKS_54,
  type Phase2Pack3DItem,
} from '../../data/phase2/packsAndDecks50';
import {
  PHASE2_ITEMS_EMOTES_54,
  PHASE2_SHOP_VFX_54,
  type Phase2MiscCosmeticItem,
  type Phase2ShopVfxPack,
} from '../../data/phase2/itemsEmotesFrames50';
import { TOTAL_UNIQUE_VFX_COUNT, type VfxRarityTier } from '../../vfx/vfxCatalog500';
import { triggerGlobalSystemVfx } from '../vfx/GlobalSystemVfxLayer';
import { sound } from '../../audio/soundEngine';

export type ShopSectionKey =
  | 'packs'
  | 'decks'
  | 'skins'
  | 'vfx'
  | 'arenas'
  | 'cardbacks'
  | 'audio'
  | 'themes'
  | 'items';

export interface CosmeticShopV4TabProps {
  user?: PublicUser | null;
  profile?: PlayerProfile;
  onUserChange?: (user: PublicUser) => void;
  onUpdateProfile?: (updater: (prev: PlayerProfile) => PlayerProfile) => void;
  onRequireAuth?: () => void;
  onStartPackOpenSession?: (session: GachaPackOpenSession) => void;
  onOpenVfxVault?: () => void;
  initialSection?: ShopSectionKey;
}

interface ToastNotice {
  id: number;
  kind: 'success' | 'error' | 'info';
  text: string;
}

interface LocalShopState {
  elc: number;
  atm: number;
  pity: number;
  ownedIds: string[];
  ownedCardIds: string[];
}

const LOCAL_SHOP_KEY = 'elementa_v4_commercial_shop_state';
const ITEMS_PER_PAGE = 24;

function loadLocalShopState(): LocalShopState {
  const defaults: LocalShopState = {
    elc: 3200,
    atm: 680,
    pity: 0,
    ownedIds: [
      'deck_tan_thu_can_bang',
      'theme_cyber_lab_obsidian',
      'arena_quantum_collider',
      'cardback_bohr_prism',
      'bgm_quantum_symphony',
      'audio_default',
      'emote_gg_golden_flask',
      'frame_quantum_orbital',
      'title_alchemist_architect',
    ],
    ownedCardIds: ['elem_h', 'elem_o', 'elem_na', 'elem_cl', 'elem_fe', 'elem_c'],
  };
  if (typeof window === 'undefined' || typeof window.localStorage === 'undefined') {
    return defaults;
  }
  try {
    const raw = window.localStorage.getItem(LOCAL_SHOP_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<LocalShopState>;
    return {
      elc: Math.max(0, Math.trunc(Number(parsed.elc ?? defaults.elc) || 0)),
      atm: Math.max(0, Math.trunc(Number(parsed.atm ?? defaults.atm) || 0)),
      pity: Math.max(0, Math.trunc(Number(parsed.pity ?? 0) || 0)),
      ownedIds: Array.from(new Set([...defaults.ownedIds, ...(parsed.ownedIds ?? [])])),
      ownedCardIds: Array.isArray(parsed.ownedCardIds) ? parsed.ownedCardIds : defaults.ownedCardIds,
    };
  } catch {
    return defaults;
  }
}

function saveLocalShopState(state: LocalShopState): void {
  if (typeof window === 'undefined' || typeof window.localStorage === 'undefined') return;
  try {
    window.localStorage.setItem(LOCAL_SHOP_KEY, JSON.stringify(state));
  } catch {
    // ignore storage limits
  }
}

function fmtInt(n: number): string {
  return Math.max(0, Math.trunc(Number(n) || 0)).toLocaleString('vi-VN');
}

function mapV4RarityToPlayable(r: CardRarity): PlayableCardRarity {
  switch (r) {
    case 'Rare':
      return 'RARE';
    case 'Epic':
      return 'SUPER_RARE';
    case 'Legendary':
      return 'ULTRA_RARE';
    case 'MythicIsotope':
      return 'SECRET_RARE';
    default:
      return 'COMMON';
  }
}

function convertRevealToPlayableCard(c: BoosterRevealCard): PlayableCardDef {
  const symLower = (c.symbol_or_formula || '').trim().toLowerCase();
  const matched = PLAYABLE_CARDS.find(
    (p) =>
      p.id.toLowerCase() === c.id.toLowerCase() ||
      (p.chemicalFormula ?? '').toLowerCase() === symLower,
  );
  if (matched) return matched;
  return {
    id: c.id,
    name: c.name_vi,
    name_en: c.name_vi,
    cardType: c.kind === 'ReactionSpell' ? 'REACTION_SPELL' : 'ELEMENT_MONSTER',
    rarity: mapV4RarityToPlayable(c.rarity),
    attribute: 'PYRO',
    manaCost: Math.max(1, Math.min(8, c.electron_cost ?? 2)),
    level: Math.max(1, Math.min(8, c.electron_cost ?? 3)),
    atk: c.atk ?? 1400,
    def: c.hp ?? 1200,
    chemicalFormula: c.symbol_or_formula,
    effectCode: 'NONE',
    effectText: 'Thẻ nguyên tố thu thập từ Gói Bài 3D ELEMENTA.',
    scientificLore: 'Kết hợp nguyên tố trên bàn đấu 10 ô để kích hoạt phản ứng hóa học thật.',
  };
}

const RARITY_PILL: Record<VfxRarityTier | 'MythicIsotope', string> = {
  Common: 'bg-slate-700/85 text-slate-200 border-slate-600/60',
  Rare: 'bg-sky-500/20 text-sky-200 border-sky-400/50',
  Epic: 'bg-fuchsia-500/20 text-fuchsia-200 border-fuchsia-400/50',
  Legendary: 'bg-amber-500/20 text-amber-200 border-amber-400/55',
  Mythic: 'bg-rose-500/25 text-rose-200 border-rose-400/60',
  MythicIsotope: 'bg-rose-500/25 text-rose-200 border-rose-400/60',
  Cosmic: 'bg-gradient-to-r from-amber-500/35 via-fuchsia-500/35 to-cyan-500/35 text-white border-amber-300/70',
};

const RARITY_LABEL_VI: Record<VfxRarityTier | 'MythicIsotope', string> = {
  Common: 'Thường',
  Rare: 'Hiếm',
  Epic: 'Sử Thi',
  Legendary: 'Huyền Thoại',
  Mythic: 'Thần Thoại',
  MythicIsotope: 'Thần Thoại',
  Cosmic: 'Hữu Hạn SSS',
};

interface ShopTabMeta {
  id: ShopSectionKey;
  label: string;
  count: number;
  icon: React.ReactNode;
}

const SHOP_TABS: readonly ShopTabMeta[] = [
  { id: 'packs', label: 'Gói Bài 3D', count: PHASE2_PACKS_54.length, icon: <Package className="w-4 h-4" /> },
  { id: 'decks', label: 'Bộ Bài Mẫu', count: PHASE2_DECKS_54.length, icon: <BookOpen className="w-4 h-4" /> },
  { id: 'skins', label: 'Skin Tướng & Thẻ', count: PHASE2_SKINS_54.length, icon: <Swords className="w-4 h-4" /> },
  { id: 'vfx', label: 'Hiệu Ứng VFX', count: PHASE2_SHOP_VFX_54.length, icon: <Sparkles className="w-4 h-4" /> },
  { id: 'arenas', label: 'Đấu Trường', count: PHASE2_ARENAS_54.length, icon: <MapIcon className="w-4 h-4" /> },
  { id: 'cardbacks', label: 'Lưng Bài 3D', count: PHASE2_CARDBACKS_54.length, icon: <Layers className="w-4 h-4" /> },
  { id: 'audio', label: 'Nhạc Nền BGM', count: PHASE2_BGM_54.length, icon: <Music2 className="w-4 h-4" /> },
  { id: 'themes', label: 'Giao Diện UI', count: PHASE2_THEMES_54.length, icon: <Palette className="w-4 h-4" /> },
  { id: 'items', label: 'Biểu Cảm & Khung', count: PHASE2_ITEMS_EMOTES_54.length, icon: <Gift className="w-4 h-4" /> },
];

// 3D Tiltable Booster Pack Card Component
const Pack3DTiltCard: React.FC<{
  pack: Phase2Pack3DItem;
  busyKey: string | null;
  onOpen: (pack: Phase2Pack3DItem, count: 1 | 10) => void;
}> = ({ pack, busyKey, onOpen }) => {
  const [tilt, setTilt] = useState({ rx: 0, ry: 0, sx: 50, sy: 50 });
  const cost10 = Math.trunc(pack.price * 9);

  return (
    <div
      onMouseMove={(e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        const nx = (e.clientX - rect.left) / rect.width;
        const ny = (e.clientY - rect.top) / rect.height;
        setTilt({
          rx: (0.5 - ny) * 14,
          ry: (nx - 0.5) * 16,
          sx: Math.round(nx * 100),
          sy: Math.round(ny * 100),
        });
      }}
      onMouseLeave={() => setTilt({ rx: 0, ry: 0, sx: 50, sy: 50 })}
      className="group relative rounded-2xl border border-slate-700/80 bg-slate-950/90 p-4 flex flex-col justify-between gap-3.5 transition-all hover:border-cyan-400/70 hover:shadow-[0_14px_38px_rgba(0,0,0,0.55)]"
      style={{
        transform: `perspective(800px) rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)`,
        transformStyle: 'preserve-3d',
      }}
    >
      {/* 3D Foil Pack Visual */}
      <div
        className="relative h-36 rounded-xl border border-white/15 overflow-hidden p-3 flex flex-col justify-between"
        style={{ background: pack.gradientCss }}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-40 transition-opacity group-hover:opacity-75"
          style={{
            background: `radial-gradient(circle at ${tilt.sx}% ${tilt.sy}%, ${pack.accentHex}88 0%, transparent 58%)`,
          }}
        />
        <div className="relative z-10 flex items-center justify-between gap-1.5">
          <span className={`px-2 py-0.5 rounded-md text-[11px] font-extrabold border ${RARITY_PILL[pack.rarity]}`}>
            {RARITY_LABEL_VI[pack.rarity]}
          </span>
          <span className="px-2 py-0.5 rounded-md bg-slate-950/70 text-[11px] font-bold text-slate-200 truncate max-w-[130px]">
            {pack.eraTagVi}
          </span>
        </div>

        <div className="relative z-10 flex items-center justify-center gap-1.5 flex-wrap">
          {pack.featuredSymbols.slice(0, 5).map((sym) => (
            <span
              key={sym}
              className="w-8 h-8 rounded-lg bg-slate-950/80 border text-xs font-black flex items-center justify-center shadow"
              style={{ borderColor: pack.accentHex, color: pack.accentHex }}
            >
              {sym}
            </span>
          ))}
        </div>
      </div>

      {/* Info */}
      <div className="space-y-1">
        <h3 className="text-base font-extrabold text-white line-clamp-1">{pack.nameVi}</h3>
        <p className="text-xs text-slate-400 line-clamp-2 min-h-[32px]">{pack.descVi}</p>
      </div>

      {/* 1x & 10x (50 Cards) Direct Gacha Pull Buttons */}
      <div className="grid grid-cols-2 gap-2 pt-1">
        <button
          type="button"
          disabled={busyKey !== null}
          onClick={() => onOpen(pack, 1)}
          className="min-h-[42px] px-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 hover:border-cyan-400 text-white text-xs font-extrabold flex flex-col items-center justify-center transition disabled:opacity-50"
        >
          <span>Mở x1 (5 Lá)</span>
          <span className={pack.currency === 'ATM' ? 'text-cyan-300' : 'text-amber-300'}>
            {fmtInt(pack.price)} {pack.currency}
          </span>
        </button>
        <button
          type="button"
          disabled={busyKey !== null}
          onClick={() => onOpen(pack, 10)}
          className="min-h-[42px] px-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-fuchsia-500 hover:brightness-110 text-slate-950 text-xs font-black flex flex-col items-center justify-center shadow transition disabled:opacity-50"
        >
          <span>Mở x10 (50 Lá)</span>
          <span>
            {fmtInt(cost10)} {pack.currency}
          </span>
        </button>
      </div>
    </div>
  );
};

export const CosmeticShopV4Tab: React.FC<CosmeticShopV4TabProps> = ({
  user: controlledUser,
  profile,
  onUserChange,
  onUpdateProfile,
  onStartPackOpenSession,
  onOpenVfxVault,
  initialSection = 'packs',
}) => {
  const railRef = useRef<HTMLDivElement | null>(null);
  const [user, setUser] = useState<PublicUser | null>(
    controlledUser ?? rustApiClient.getCachedUser(),
  );
  const [localWallet, setLocalWallet] = useState<LocalShopState>(() => loadLocalShopState());
  const [activeSection, setActiveSection] = useState<ShopSectionKey>(initialSection);
  const [packSubView, setPackSubView] = useState<'3D_PACKS' | 'GDPT_CRAFT'>('3D_PACKS');
  const [searchQuery, setSearchQuery] = useState('');
  const [rarityFilter, setRarityFilter] = useState<string>('ALL');
  const [page, setPage] = useState(1);

  const [cardLookup, setCardLookup] = useState<Record<string, CoreTcgCard>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [loadout, setLoadout] = useState<ComboLoadout>(() => getActiveComboLoadout());
  const [playingBgmId, setPlayingBgmId] = useState<string | null>(null);
  const [showcaseTarget, setShowcaseTarget] = useState<ShowcaseTarget | null>(null);
  const [previewDeck, setPreviewDeck] = useState<PrebuiltDeckCatalogItem | null>(null);
  const [toast, setToast] = useState<ToastNotice | null>(null);

  const pushToast = useCallback((kind: ToastNotice['kind'], text: string) => {
    const id = Date.now();
    setToast({ id, kind, text });
    window.setTimeout(() => {
      setToast((curr) => (curr?.id === id ? null : curr));
    }, 3400);
  }, []);

  useEffect(() => {
    if (controlledUser !== undefined) setUser(controlledUser);
  }, [controlledUser]);

  // Synchronize integer wallet mirror with live MongoDB user
  useEffect(() => {
    if (!user) return;
    setLocalWallet((prev) => {
      const nextElc = Math.max(0, Math.trunc(Number(user.elc) || 0));
      const nextAtm = Math.max(0, Math.trunc(Number(user.atm) || 0));
      const mergedOwned = Array.from(new Set([...prev.ownedIds, ...(user.owned_items ?? [])]));
      if (
        prev.elc === nextElc &&
        prev.atm === nextAtm &&
        mergedOwned.length === prev.ownedIds.length
      ) {
        return prev;
      }
      const next = { ...prev, elc: nextElc, atm: nextAtm, ownedIds: mergedOwned };
      saveLocalShopState(next);
      return next;
    });
  }, [user]);

  useEffect(() => {
    const unsubUser = rustApiClient.subscribeUser((next) => setUser(next));
    const unsubLoadout = subscribeComboLoadout((l) => setLoadout(l));
    return () => {
      unsubUser();
      unsubLoadout();
    };
  }, []);

  useEffect(() => {
    let alive = true;
    void rustApiClient
      .getCards()
      .then((cardsRes) => {
        if (!alive || !cardsRes?.cards) return;
        const map: Record<string, CoreTcgCard> = {};
        for (const c of cardsRes.cards) map[c.id] = c;
        setCardLookup(map);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  const ownedSet = useMemo(() => {
    const s = new Set<string>(localWallet.ownedIds);
    for (const id of user?.owned_items ?? []) s.add(id);
    return s;
  }, [user, localWallet.ownedIds]);

  const displayElc = Math.max(0, Math.trunc(Number(user ? user.elc : localWallet.elc) || 0));
  const displayAtm = Math.max(0, Math.trunc(Number(user ? user.atm : localWallet.atm) || 0));
  const pityCount = Math.max(0, Math.trunc(Number(user ? user.pity_counter : localWallet.pity) || 0));

  const updateLocalWallet = useCallback((updater: (prev: LocalShopState) => LocalShopState) => {
    setLocalWallet((prev) => {
      const next = updater(prev);
      saveLocalShopState(next);
      return next;
    });
  }, []);

  const isOwned = useCallback(
    (id: string, isFree?: boolean): boolean => Boolean(isFree || ownedSet.has(id)),
    [ownedSet],
  );

  // Unified Atomic Integer Purchase Handler (MongoDB server first -> clean guest fallback)
  const purchaseCatalogItem = useCallback(
    async (opts: {
      id: string;
      nameVi: string;
      price: number;
      currency: 'ELC' | 'ATM';
      onSuccessEquip?: () => void;
    }): Promise<boolean> => {
      const intPrice = Math.max(0, Math.trunc(Number(opts.price) || 0));
      if (isOwned(opts.id, intPrice === 0)) {
        opts.onSuccessEquip?.();
        return true;
      }

      const currentBalance = opts.currency === 'ATM' ? displayAtm : displayElc;
      if (currentBalance < intPrice) {
        sound.playErrorFizzle();
        pushToast(
          'error',
          `Không đủ ${opts.currency}! Cần ${fmtInt(intPrice)} ${opts.currency} (Hiện có: ${fmtInt(currentBalance)} ${opts.currency}).`,
        );
        return false;
      }

      setBusyId(opts.id);
      adaptiveAudio.unlock();
      adaptiveAudio.playSfx('ui_click');

      if (!rustApiClient.getToken()) {
        updateLocalWallet((prev) => ({
          ...prev,
          elc: opts.currency === 'ELC' ? Math.max(0, Math.trunc(prev.elc - intPrice)) : prev.elc,
          atm: opts.currency === 'ATM' ? Math.max(0, Math.trunc(prev.atm - intPrice)) : prev.atm,
          ownedIds: Array.from(new Set([...prev.ownedIds, opts.id])),
        }));
        opts.onSuccessEquip?.();
        adaptiveAudio.playSfx('coin_drop');
        triggerGlobalSystemVfx('vfx_cur_celestial_wish_chime', undefined, undefined, 0.9);
        pushToast('success', `Đã mở khóa "${opts.nameVi}" thành công!`);
        setBusyId(null);
        return true;
      }

      try {
        const res = await rustApiClient.buyShopItem(opts.id, 1, undefined, {
          price: intPrice,
          currency: opts.currency,
          name_vi: opts.nameVi,
        });
        setUser(res.user);
        onUserChange?.(res.user);
        updateLocalWallet((prev) => ({
          ...prev,
          elc: Math.max(0, Math.trunc(res.user.elc)),
          atm: Math.max(0, Math.trunc(res.user.atm)),
          ownedIds: Array.from(new Set([...prev.ownedIds, ...(res.user.owned_items ?? []), opts.id])),
        }));
        opts.onSuccessEquip?.();
        adaptiveAudio.playSfx('coin_drop');
        triggerGlobalSystemVfx('vfx_cur_celestial_wish_chime', undefined, undefined, 0.9);
        pushToast('success', `Đã sở hữu "${opts.nameVi}" · Đồng bộ kho thành công!`);
        setBusyId(null);
        return true;
      } catch (err) {
        if (err instanceof RustApiError && err.isOffline) {
          updateLocalWallet((prev) => ({
            ...prev,
            elc: opts.currency === 'ELC' ? Math.max(0, Math.trunc(prev.elc - intPrice)) : prev.elc,
            atm: opts.currency === 'ATM' ? Math.max(0, Math.trunc(prev.atm - intPrice)) : prev.atm,
            ownedIds: Array.from(new Set([...prev.ownedIds, opts.id])),
          }));
          opts.onSuccessEquip?.();
          pushToast('success', `Đã mở khóa "${opts.nameVi}" (chế độ cục bộ)!`);
          setBusyId(null);
          return true;
        }
        const msg = err instanceof Error ? err.message : 'Giao dịch thất bại.';
        sound.playErrorFizzle();
        pushToast('error', msg);
        setBusyId(null);
        return false;
      }
    },
    [displayAtm, displayElc, isOwned, onUserChange, pushToast, updateLocalWallet],
  );

  // Equip helpers wired directly to ComboLoadout + Live Theme/Audio engines
  const equipShowcaseTarget = useCallback(
    (target: ShowcaseTarget) => {
      sound.playUiClick();
      switch (target.kind) {
        case 'skin':
          updateActiveLoadoutSlot('heroSkinId', target.item.id);
          updateActiveLoadoutSlot('explosionFxId', target.item.skillVfxId);
          updateActiveLoadoutSlot('recallFxId', target.item.recallVfxId);
          triggerGlobalSystemVfx(target.item.skillVfxId);
          pushToast('success', `Đã trang bị Skin "${target.item.nameVi}" (+ Hiệu ứng kèm theo)!`);
          break;
        case 'vfx':
          updateActiveLoadoutSlot(target.item.loadoutSlot, target.item.vfxId);
          triggerGlobalSystemVfx(target.item.vfxId);
          pushToast('success', `Đã gắn Hiệu Ứng "${target.item.nameVi}" vào Loadout!`);
          break;
        case 'arena':
          updateActiveLoadoutSlot('arenaId', target.item.id);
          updateActiveLoadoutSlot('backdropFxId', target.item.ambientShaderId);
          triggerGlobalSystemVfx(target.item.tapVfxId);
          pushToast('success', `Đã trang bị Đấu Trường "${target.item.nameVi}"!`);
          break;
        case 'cardback':
          updateActiveLoadoutSlot('cardBackId', target.item.id);
          triggerGlobalSystemVfx(target.item.foilVfxId);
          pushToast('success', `Đã trang bị Lưng Bài "${target.item.nameVi}"!`);
          break;
        case 'theme':
          applyPhase2Theme(target.item);
          updateActiveLoadoutSlot('themeId', target.item.id);
          updateActiveLoadoutSlot('backdropFxId', target.item.ambientShaderId);
          updateActiveLoadoutSlot('clickFxId', target.item.clickVfxId);
          triggerGlobalSystemVfx(target.item.clickVfxId);
          pushToast('success', `Đã áp dụng Chủ Đề Giao Diện "${target.item.nameVi}" toàn hệ thống!`);
          break;
        case 'bgm':
          adaptiveAudio.unlock();
          adaptiveAudio.setLobbyTrack(target.item.id, true);
          updateActiveLoadoutSlot('bgmId', target.item.id);
          setPlayingBgmId(target.item.id);
          pushToast('success', `Đang phát nhạc nền "${target.item.name_vi}"!`);
          break;
        case 'misc':
          if (target.item.kindVi === 'Khung Avatar Động') {
            updateActiveLoadoutSlot('avatarFrameId', target.item.id);
          } else if (target.item.kindVi === 'Danh Hiệu Phát Sáng') {
            updateActiveLoadoutSlot('titleId', target.item.id);
          }
          triggerGlobalSystemVfx(target.item.previewVfxId);
          pushToast('success', `Đã trang bị "${target.item.nameVi}"!`);
          break;
      }
    },
    [pushToast],
  );

  const isTargetEquipped = useCallback(
    (target: ShowcaseTarget): boolean => {
      switch (target.kind) {
        case 'skin':
          return loadout.heroSkinId === target.item.id;
        case 'vfx':
          return loadout[target.item.loadoutSlot] === target.item.vfxId;
        case 'arena':
          return loadout.arenaId === target.item.id;
        case 'cardback':
          return loadout.cardBackId === target.item.id;
        case 'theme':
          return loadout.themeId === target.item.id;
        case 'bgm':
          return loadout.bgmId === target.item.id;
        case 'misc':
          return (
            loadout.avatarFrameId === target.item.id || loadout.titleId === target.item.id
          );
      }
    },
    [loadout],
  );

  // Open any of the 54 3D Booster Packs directly into full-screen /rewards/open!
  const handleOpenPack3D = useCallback(
    async (pack: Phase2Pack3DItem, count: 1 | 10) => {
      const totalCost = count === 10 ? Math.trunc(pack.price * 9) : Math.trunc(pack.price);
      const balance = pack.currency === 'ATM' ? displayAtm : displayElc;
      if (balance < totalCost) {
        sound.playErrorFizzle();
        pushToast(
          'error',
          `Không đủ ${pack.currency}! Cần ${fmtInt(totalCost)} ${pack.currency} (Hiện có: ${fmtInt(balance)} ${pack.currency}).`,
        );
        return;
      }

      setBusyId(`${pack.id}:${count}`);
      adaptiveAudio.unlock();
      adaptiveAudio.playSfx('ui_click');

      const fallbackRollLocal = () => {
        const totalCards = count * 5;
        const pool = PLAYABLE_CARDS;
        const cards: PlayableCardDef[] = [];
        const dupIndices: number[] = [];
        const dupAtmByIndex: Record<number, number> = {};
        const newIndices: number[] = [];
        let totalAtmGained = 0;
        const ownedCards = new Set(localWallet.ownedCardIds);
        let nextPity = localWallet.pity;

        for (let i = 0; i < totalCards; i++) {
          nextPity += 1;
          let picked: PlayableCardDef;
          if (nextPity >= 10) {
            const highPool = pool.filter(
              (c) => c.rarity === 'ULTRA_RARE' || c.rarity === 'SECRET_RARE',
            );
            picked = highPool[Math.floor(Math.random() * highPool.length)] ?? pool[0];
            nextPity = 0;
          } else {
            picked = pool[Math.floor(Math.random() * pool.length)];
          }
          if (ownedCards.has(picked.id)) {
            dupIndices.push(i);
            const y =
              picked.rarity === 'SECRET_RARE'
                ? 40
                : picked.rarity === 'ULTRA_RARE'
                  ? 20
                  : picked.rarity === 'SUPER_RARE'
                    ? 10
                    : 3;
            dupAtmByIndex[i] = y;
            totalAtmGained += y;
          } else {
            ownedCards.add(picked.id);
            newIndices.push(i);
          }
          cards.push(picked);
        }

        updateLocalWallet((prev) => ({
          ...prev,
          elc: pack.currency === 'ELC' ? Math.max(0, Math.trunc(prev.elc - totalCost)) : prev.elc,
          atm: Math.max(
            0,
            Math.trunc((pack.currency === 'ATM' ? prev.atm - totalCost : prev.atm) + totalAtmGained),
          ),
          pity: nextPity,
          ownedCardIds: Array.from(ownedCards),
        }));

        onStartPackOpenSession?.({
          sessionId: Date.now(),
          packId: pack.id,
          packName: pack.nameVi,
          subPack: THEMATIC_BOOSTER_BOXES[0].subPacks[0],
          pullCount: count,
          costElc: totalCost,
          cards,
          duplicateIndices: dupIndices,
          duplicateAtmByIndex: dupAtmByIndex,
          newCardIndices: newIndices,
          totalAtmGained,
          isFreePull: false,
        });
      };

      if (!rustApiClient.getToken()) {
        fallbackRollLocal();
        setBusyId(null);
        return;
      }

      try {
        const res = await rustApiClient.openBoosterPack(pack.backendPackId, count);
        const revealCards: BoosterRevealCard[] = [];
        for (const p of res.packs) {
          p.cards.forEach((cid, idx) => {
            const meta = cardLookup[cid];
            const rarity = p.rarities[idx] ?? meta?.rarity ?? 'Common';
            const dupConv = res.duplicate_conversions?.find((d) => d.card_id === cid);
            revealCards.push({
              id: cid,
              name_vi: meta?.name_vi ?? cid,
              symbol_or_formula: meta?.symbol_or_formula ?? cid.slice(0, 4).toUpperCase(),
              rarity,
              atk: meta?.atk,
              hp: meta?.hp,
              electron_cost: meta?.electron_cost,
              kind: meta?.kind,
              isDuplicate: Boolean(dupConv),
              dustYield: dupConv?.shards_gained,
            });
          });
        }

        setUser(res.user);
        onUserChange?.(res.user);

        const dupIndices: number[] = [];
        const dupAtmByIndex: Record<number, number> = {};
        const newIndices: number[] = [];
        const playableCards = revealCards.map((c, idx) => {
          if (c.isDuplicate) {
            dupIndices.push(idx);
            dupAtmByIndex[idx] = Math.max(1, Math.trunc(c.dustYield ?? 2));
          } else {
            newIndices.push(idx);
          }
          return convertRevealToPlayableCard(c);
        });

        onStartPackOpenSession?.({
          sessionId: Date.now(),
          packId: pack.id,
          packName: pack.nameVi,
          subPack: THEMATIC_BOOSTER_BOXES[0].subPacks[0],
          pullCount: count,
          costElc: totalCost,
          cards: playableCards,
          duplicateIndices: dupIndices,
          duplicateAtmByIndex: dupAtmByIndex,
          newCardIndices: newIndices,
          totalAtmGained: Math.max(
            0,
            Math.trunc(res.duplicate_shards_gained ?? res.duplicate_dust_gained ?? 0),
          ),
          isFreePull: false,
        });
      } catch (err) {
        if (err instanceof RustApiError && err.isOffline) {
          fallbackRollLocal();
        } else {
          const msg = err instanceof Error ? err.message : 'Không thể mở gói bài lúc này.';
          pushToast('error', msg);
        }
      } finally {
        setBusyId(null);
      }
    },
    [cardLookup, displayAtm, displayElc, localWallet, onStartPackOpenSession, onUserChange, pushToast, updateLocalWallet],
  );

  // Generic search + rarity matcher
  const matchesFilter = useCallback(
    (name: string, extra: string, rarity: string): boolean => {
      if (rarityFilter !== 'ALL') {
        const norm = rarity === 'MythicIsotope' ? 'Mythic' : rarity;
        if (norm !== rarityFilter) return false;
      }
      const q = searchQuery.trim().toLowerCase();
      if (!q) return true;
      return name.toLowerCase().includes(q) || extra.toLowerCase().includes(q);
    },
    [rarityFilter, searchQuery],
  );

  // Filtered collections for the active tab
  const filteredList = useMemo(() => {
    switch (activeSection) {
      case 'packs':
        return PHASE2_PACKS_54.filter((i) => matchesFilter(i.nameVi, `${i.eraTagVi} ${i.descVi}`, i.rarity));
      case 'decks':
        return PHASE2_DECKS_54.filter((i) =>
          matchesFilter(i.name_vi, `${i.archetype_vi} ${i.signatureEquation} ${i.description_vi}`, i.rarity),
        );
      case 'skins':
        return PHASE2_SKINS_54.filter((i) =>
          matchesFilter(i.nameVi, `${i.heroNameVi} ${i.skinLine} ${i.descVi}`, i.rarity),
        );
      case 'vfx':
        return PHASE2_SHOP_VFX_54.filter((i) =>
          matchesFilter(i.nameVi, `${i.slotCategoryVi} ${i.inspirationTag} ${i.descVi}`, i.rarity),
        );
      case 'arenas':
        return PHASE2_ARENAS_54.filter((i) =>
          matchesFilter(i.nameVi, `${i.biomeTag} ${i.modeSupport} ${i.descVi}`, i.rarity),
        );
      case 'cardbacks':
        return PHASE2_CARDBACKS_54.filter((i) =>
          matchesFilter(i.nameVi, `${i.materialTag} ${i.descVi}`, i.rarity),
        );
      case 'audio':
        return PHASE2_BGM_54.filter((i) =>
          matchesFilter(i.name_vi, `${i.genreVi} ${i.mood_vi} ${i.subtitle_vi}`, i.rarity),
        );
      case 'themes':
        return PHASE2_THEMES_54.filter((i) =>
          matchesFilter(i.nameVi, `${i.lineTagVi} ${i.surfaceMaterial} ${i.descVi}`, i.rarity),
        );
      case 'items':
        return PHASE2_ITEMS_EMOTES_54.filter((i) =>
          matchesFilter(i.nameVi, `${i.kindVi} ${i.badgeTextVi} ${i.descVi}`, i.rarity),
        );
    }
  }, [activeSection, matchesFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredList.length / ITEMS_PER_PAGE));
  const safePage = Math.min(page, totalPages);
  const pagedItems = useMemo(
    () => filteredList.slice((safePage - 1) * ITEMS_PER_PAGE, safePage * ITEMS_PER_PAGE),
    [filteredList, safePage],
  );

  const scrollRail = (delta: number) => {
    railRef.current?.scrollBy({ left: delta, behavior: 'smooth' });
  };

  const handleSelectSection = (id: ShopSectionKey) => {
    sound.playUiClick();
    setActiveSection(id);
    setPage(1);
  };

  return (
    <div className="space-y-5">
      {/* Top-Right Unobstructed Toast Notification (highest z-index) */}
      {toast && (
        <div
          role="status"
          className={`fixed top-20 right-4 z-[95] max-w-md px-4 py-3 rounded-2xl border shadow-2xl backdrop-blur-xl text-sm font-bold flex items-center gap-2.5 animate-fadeIn ${
            toast.kind === 'error'
              ? 'bg-rose-950/95 border-rose-400/70 text-rose-100'
              : toast.kind === 'success'
                ? 'bg-emerald-950/95 border-emerald-400/70 text-emerald-100'
                : 'bg-slate-900/95 border-cyan-400/60 text-cyan-100'
          }`}
        >
          {toast.kind === 'error' ? (
            <AlertTriangle className="w-5 h-5 text-rose-300 shrink-0" />
          ) : (
            <CheckCircle2 className="w-5 h-5 text-emerald-300 shrink-0" />
          )}
          <span>{toast.text}</span>
        </div>
      )}

      {/* =====================================================================
          GLASSMORPHISM STICKY HEADER: WALLET + PITY + SEARCH + RARITY + VFX VAULT
          ===================================================================== */}
      <div className="rounded-2xl border border-slate-700/80 bg-slate-950/85 backdrop-blur-xl p-4 sm:p-5 space-y-4 shadow-xl">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-cyan-400 via-sky-500 to-fuchsia-500 p-[1.5px] shrink-0">
              <div className="w-full h-full rounded-[14px] bg-slate-950 flex items-center justify-center">
                <ShoppingBag className="w-5 h-5 text-cyan-300" />
              </div>
            </div>
            <div>
              <h2 className="text-xl font-black text-white">Cửa Hàng Thương Mại ELEMENTA</h2>
              <p className="text-xs sm:text-sm text-slate-300">
                486 Vật Phẩm Độc Bản (54/danh mục) · Xem Trước 2D/3D Trực Tiếp · Bảo Hiểm Gacha {pityCount}/10
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-2.5 px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-700 font-mono text-sm font-black tabular-nums">
              <span className="inline-flex items-center gap-1.5 text-amber-300">
                <Coins className="w-4 h-4 text-amber-400" /> {fmtInt(displayElc)} ELC
              </span>
              <span className="w-px h-4 bg-slate-700" />
              <span className="inline-flex items-center gap-1.5 text-cyan-300">
                <Atom className="w-4 h-4 text-cyan-400" /> {fmtInt(displayAtm)} ATM
              </span>
            </div>

            {onOpenVfxVault && (
              <button
                type="button"
                onClick={() => {
                  sound.playUiClick();
                  onOpenVfxVault();
                }}
                className="min-h-[42px] px-3.5 rounded-xl bg-gradient-to-r from-fuchsia-500/25 to-cyan-500/25 hover:from-fuchsia-500/35 hover:to-cyan-500/35 border border-fuchsia-400/50 text-white text-xs sm:text-sm font-extrabold inline-flex items-center gap-1.5 transition"
              >
                <Sparkles className="w-4 h-4 text-amber-300" />
                <span>Thư Viện {TOTAL_UNIQUE_VFX_COUNT}+ VFX</span>
              </button>
            )}
          </div>
        </div>

        {/* SINGLE-ROW NON-WRAPPING LIQUID PILL TAB RAIL (WITH LEFT/RIGHT CHEVRONS) */}
        <div className="relative flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => scrollRail(-260)}
            aria-label="Cuộn danh mục sang trái"
            className="hidden sm:flex w-9 h-10 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 items-center justify-center shrink-0 transition"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <div
            ref={railRef}
            className="flex-1 flex flex-nowrap items-center gap-1.5 overflow-x-auto py-1 scroll-smooth"
            style={{ scrollbarWidth: 'none' }}
          >
            {SHOP_TABS.map((tab) => {
              const active = activeSection === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => handleSelectSection(tab.id)}
                  className={`shrink-0 whitespace-nowrap min-h-[42px] px-3.5 rounded-xl text-sm font-extrabold inline-flex items-center gap-2 border transition-all ${
                    active
                      ? 'bg-gradient-to-r from-cyan-400 to-sky-400 text-slate-950 border-cyan-300 shadow-[0_0_20px_rgba(56,189,248,0.35)]'
                      : 'bg-slate-900/90 text-slate-200 border-slate-800 hover:border-slate-600 hover:text-white'
                  }`}
                >
                  {tab.icon}
                  <span>{tab.label}</span>
                  <span
                    className={`px-1.5 py-0.5 rounded-md text-[11px] font-mono font-bold ${
                      active ? 'bg-slate-950/20 text-slate-950' : 'bg-slate-800 text-cyan-300'
                    }`}
                  >
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => scrollRail(260)}
            aria-label="Cuộn danh mục sang phải"
            className="hidden sm:flex w-9 h-10 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 items-center justify-center shrink-0 transition"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        {/* Search + Rarity Filter Strip */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[210px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Tìm tên vật phẩm, nguyên tố, dòng Skin (Draconic, Teyvat, Create, Voxel...)"
              className="w-full h-10 pl-9 pr-3 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
            />
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto">
            {(
              [
                ['ALL', 'Tất Cả'],
                ['Common', 'Thường'],
                ['Rare', 'Hiếm'],
                ['Epic', 'S+ / Sử Thi'],
                ['Legendary', 'SS / Huyền Thoại'],
                ['Mythic', 'SSS / Thần Thoại'],
                ['Cosmic', 'Hữu Hạn'],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => {
                  setRarityFilter(val);
                  setPage(1);
                }}
                className={`shrink-0 h-10 px-3 rounded-xl border text-xs font-extrabold transition ${
                  rarityFilter === val
                    ? 'bg-amber-400 text-slate-950 border-amber-300'
                    : 'bg-slate-900 text-slate-300 border-slate-700 hover:border-slate-500'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Pity & Fake-Out Guarantee Banner */}
      {activeSection === 'packs' && (
        <div className="rounded-2xl border border-amber-400/35 bg-gradient-to-r from-amber-500/10 via-fuchsia-500/10 to-slate-900 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-sm text-amber-100">
            <ShieldCheck className="w-5 h-5 text-amber-300 shrink-0" />
            <span>
              <strong>Bảo Hiểm Gacha &amp; Đột Phá 3 Tầng (Fake-Out Upgrade):</strong> Mỗi 10 lượt chắc chắn ≥1 thẻ Huyền Thoại/Thần Thoại · Mở 10 gói hiển thị đủ 50 lá!
            </span>
          </div>
          {profile && onUpdateProfile && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setPackSubView('3D_PACKS')}
                className={`h-9 px-3 rounded-lg text-xs font-extrabold border transition ${
                  packSubView === '3D_PACKS'
                    ? 'bg-cyan-400 text-slate-950 border-cyan-300'
                    : 'bg-slate-900 text-slate-300 border-slate-700'
                }`}
              >
                54 Gói Bài 3D
              </button>
              <button
                type="button"
                onClick={() => setPackSubView('GDPT_CRAFT')}
                className={`h-9 px-3 rounded-lg text-xs font-extrabold border transition ${
                  packSubView === 'GDPT_CRAFT'
                    ? 'bg-amber-400 text-slate-950 border-amber-300'
                    : 'bg-slate-900 text-slate-300 border-slate-700'
                }`}
              >
                Quà Ngày &amp; Chế Tác ATM
              </button>
            </div>
          )}
        </div>
      )}

      {/* =====================================================================
          SECTION CONTENT GRIDS (PAGINATED 24 ITEMS/PAGE FOR 120FPS DOM)
          ===================================================================== */}
      {activeSection === 'packs' && packSubView === 'GDPT_CRAFT' && profile && onUpdateProfile ? (
        <BoosterShopTab
          profile={profile}
          onUpdateProfile={onUpdateProfile}
          onStartPackOpenSession={onStartPackOpenSession ?? (() => {})}
        />
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {/* 1. 54 3D BOOSTER PACKS */}
            {activeSection === 'packs' &&
              (pagedItems as Phase2Pack3DItem[]).map((pack) => (
                <Pack3DTiltCard
                  key={pack.id}
                  pack={pack}
                  busyKey={busyId}
                  onOpen={handleOpenPack3D}
                />
              ))}

            {/* 2. 54 PREBUILT 40-CARD CHEMICAL DECKS */}
            {activeSection === 'decks' &&
              (pagedItems as PrebuiltDeckCatalogItem[]).map((deck) => {
                const owned = isOwned(deck.id, deck.isFreeStarter || deck.price === 0);
                return (
                  <div
                    key={deck.id}
                    className={`rounded-2xl border border-slate-700/80 bg-gradient-to-br ${deck.gradient} p-4 flex flex-col justify-between gap-3.5 shadow-lg hover:border-cyan-400/60 transition`}
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-1.5">
                        <span className={`px-2 py-0.5 rounded-md text-[11px] font-extrabold border ${RARITY_PILL[deck.rarity]}`}>
                          {RARITY_LABEL_VI[deck.rarity]}
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-slate-950/75 text-[11px] font-bold text-slate-200">
                          40 Lá · {deck.difficulty_vi}
                        </span>
                      </div>
                      <h3 className="text-base font-black text-white line-clamp-1">{deck.name_vi}</h3>
                      <div className="text-xs font-mono font-bold text-cyan-300 bg-slate-950/65 px-2.5 py-1 rounded-lg truncate">
                        {deck.signatureEquation}
                      </div>
                      <p className="text-xs text-slate-300 line-clamp-2 min-h-[32px]">{deck.description_vi}</p>
                      <div className="flex flex-wrap gap-1">
                        {deck.keySymbols.slice(0, 5).map((s) => (
                          <span key={s} className="px-2 py-0.5 rounded bg-slate-950/80 border border-slate-700 text-xs font-bold text-amber-200">
                            {s}
                          </span>
                        ))}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          sound.playUiClick();
                          setPreviewDeck(deck);
                        }}
                        className="min-h-[40px] px-3 rounded-xl bg-slate-950/85 hover:bg-slate-800 border border-slate-700 text-slate-200 text-xs font-bold inline-flex items-center gap-1 transition"
                      >
                        <Eye className="w-3.5 h-3.5" /> 40 Lá
                      </button>
                      <button
                        type="button"
                        disabled={busyId === deck.id}
                        onClick={() => {
                          if (owned) {
                            pushToast('info', `Bộ bài "${deck.name_vi}" đã sẵn sàng trong mục Bộ Bài!`);
                            return;
                          }
                          void purchaseCatalogItem({
                            id: deck.id,
                            nameVi: deck.name_vi,
                            price: deck.price,
                            currency: deck.currency,
                          });
                        }}
                        className={`flex-1 min-h-[40px] px-3 rounded-xl text-xs font-black transition ${
                          owned
                            ? 'bg-emerald-500/20 border border-emerald-400/50 text-emerald-200'
                            : 'bg-amber-400 hover:bg-amber-300 text-slate-950'
                        }`}
                      >
                        {owned
                          ? 'Đã Sở Hữu · Sẵn Dùng'
                          : `Mua ${fmtInt(deck.price)} ${deck.currency}`}
                      </button>
                    </div>
                  </div>
                );
              })}

            {/* 3. 54 SKINS (MOBA HERO & TCG 3D CARD) */}
            {activeSection === 'skins' &&
              (pagedItems as Phase2SkinItem[]).map((skin) => {
                const owned = isOwned(skin.id, skin.price === 0);
                const equipped = loadout.heroSkinId === skin.id;
                const target: ShowcaseTarget = { kind: 'skin', item: skin };
                return (
                  <div
                    key={skin.id}
                    onClick={() => {
                      sound.playUiClick();
                      setShowcaseTarget(target);
                    }}
                    className="group cursor-pointer rounded-2xl border border-slate-700/80 bg-slate-950/90 p-4 flex flex-col justify-between gap-3 hover:border-amber-400/70 transition-all hover:-translate-y-0.5"
                  >
                    <div
                      className="h-32 rounded-xl border border-white/15 p-3 flex flex-col justify-between relative overflow-hidden"
                      style={{
                        background: `linear-gradient(135deg, #090d16 0%, ${skin.accentHex}38 60%, ${skin.secondaryHex}28 100%)`,
                      }}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className={`px-2 py-0.5 rounded-md text-[11px] font-black border ${RARITY_PILL[skin.rarity]}`}>
                          Bậc {skin.tierBadge}
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-slate-950/75 text-[11px] font-bold text-slate-200 truncate">
                          {skin.skinLine}
                        </span>
                      </div>
                      <div className="flex items-center gap-3">
                        <div
                          className="w-14 h-14 rounded-2xl bg-slate-950/80 border-2 flex items-center justify-center text-2xl font-black shrink-0"
                          style={{ borderColor: skin.accentHex, color: skin.accentHex }}
                        >
                          {skin.heroSymbol}
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-300 truncate">{skin.heroNameVi}</div>
                          <div className="text-sm font-black text-white line-clamp-2 leading-tight">{skin.nameVi}</div>
                        </div>
                      </div>
                    </div>

                    <p className="text-xs text-slate-400 line-clamp-2 min-h-[32px]">{skin.descVi}</p>

                    <div className="flex items-center justify-between gap-2 pt-1">
                      <span className={`text-sm font-black ${skin.currency === 'ATM' ? 'text-cyan-300' : 'text-amber-300'}`}>
                        {owned ? (equipped ? 'Đang Trang Bị' : 'Đã Sở Hữu') : `${fmtInt(skin.price)} ${skin.currency}`}
                      </span>
                      <span className="px-3 py-1.5 rounded-lg bg-slate-900 group-hover:bg-cyan-400 group-hover:text-slate-950 border border-slate-700 text-xs font-extrabold text-cyan-200 inline-flex items-center gap-1 transition">
                        <Eye className="w-3.5 h-3.5" /> Thử 3D
                      </span>
                    </div>
                  </div>
                );
              })}

            {/* 4. 54 STANDALONE SHOP VFX PACKS */}
            {activeSection === 'vfx' &&
              (pagedItems as Phase2ShopVfxPack[]).map((fx) => {
                const owned = isOwned(fx.id, fx.price === 0);
                const equipped = loadout[fx.loadoutSlot] === fx.vfxId;
                const target: ShowcaseTarget = { kind: 'vfx', item: fx };
                return (
                  <div
                    key={fx.id}
                    onClick={() => {
                      sound.playUiClick();
                      setShowcaseTarget(target);
                    }}
                    className="group cursor-pointer rounded-2xl border border-slate-700/80 bg-slate-950/90 p-4 flex flex-col justify-between gap-3 hover:border-fuchsia-400/70 transition-all hover:-translate-y-0.5"
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-1.5">
                        <span className={`px-2 py-0.5 rounded-md text-[11px] font-extrabold border ${RARITY_PILL[fx.rarity]}`}>
                          {fx.inspirationTag}
                        </span>
                        <span className="text-[11px] font-bold text-slate-400 truncate">{fx.slotCategoryVi}</span>
                      </div>
                      <div className="flex items-center gap-2.5">
                        <span
                          className="w-10 h-10 rounded-xl border flex items-center justify-center shrink-0"
                          style={{
                            borderColor: fx.accentHex,
                            backgroundColor: `${fx.accentHex}22`,
                            color: fx.accentHex,
                          }}
                        >
                          <Flame className="w-5 h-5" />
                        </span>
                        <h3 className="text-sm font-black text-white line-clamp-2">{fx.nameVi}</h3>
                      </div>
                      <p className="text-xs text-slate-400 line-clamp-2 min-h-[32px]">{fx.descVi}</p>
                    </div>
                    <div className="flex items-center justify-between gap-2 pt-1">
                      <span className={`text-sm font-black ${fx.currency === 'ATM' ? 'text-cyan-300' : 'text-amber-300'}`}>
                        {owned ? (equipped ? 'Đang Gắn' : 'Đã Sở Hữu') : `${fmtInt(fx.price)} ${fx.currency}`}
                      </span>
                      <span className="px-3 py-1.5 rounded-lg bg-slate-900 group-hover:bg-fuchsia-400 group-hover:text-slate-950 border border-slate-700 text-xs font-extrabold text-fuchsia-200 inline-flex items-center gap-1 transition">
                        <Zap className="w-3.5 h-3.5" /> Thử Nổ
                      </span>
                    </div>
                  </div>
                );
              })}

            {/* 5. 54 2D/3D ARENAS & PLAYMATS */}
            {activeSection === 'arenas' &&
              (pagedItems as Phase2ArenaItem[]).map((arena) => {
                const owned = isOwned(arena.id, arena.isFreeStarter || arena.price === 0);
                const equipped = loadout.arenaId === arena.id;
                const target: ShowcaseTarget = { kind: 'arena', item: arena };
                return (
                  <div
                    key={arena.id}
                    onClick={() => {
                      sound.playUiClick();
                      setShowcaseTarget(target);
                    }}
                    className="group cursor-pointer rounded-2xl border border-slate-700/80 bg-slate-950/90 p-4 flex flex-col justify-between gap-3 hover:border-cyan-400/70 transition-all hover:-translate-y-0.5"
                  >
                    <div
                      className="h-28 rounded-xl border border-white/15 p-3 flex flex-col justify-between"
                      style={{ background: arena.gradientCss }}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className={`px-2 py-0.5 rounded-md text-[11px] font-extrabold border ${RARITY_PILL[arena.rarity]}`}>
                          {arena.modeSupport}
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-slate-950/75 text-[11px] font-bold text-slate-200">
                          {arena.biomeTag}
                        </span>
                      </div>
                      <h3 className="text-sm font-black text-white drop-shadow line-clamp-1">{arena.nameVi}</h3>
                    </div>
                    <p className="text-xs text-slate-400 line-clamp-2 min-h-[32px]">{arena.descVi}</p>
                    <div className="flex items-center justify-between gap-2 pt-1">
                      <span className={`text-sm font-black ${arena.currency === 'ATM' ? 'text-cyan-300' : 'text-amber-300'}`}>
                        {owned ? (equipped ? 'Đang Trang Bị' : 'Đã Sở Hữu') : `${fmtInt(arena.price)} ${arena.currency}`}
                      </span>
                      <span className="px-3 py-1.5 rounded-lg bg-slate-900 group-hover:bg-cyan-400 group-hover:text-slate-950 border border-slate-700 text-xs font-extrabold text-cyan-200 inline-flex items-center gap-1 transition">
                        <Eye className="w-3.5 h-3.5" /> Thử Bàn
                      </span>
                    </div>
                  </div>
                );
              })}

            {/* 6. 54 3D CARD BACKS */}
            {activeSection === 'cardbacks' &&
              (pagedItems as Phase2CardBackItem[]).map((cb) => {
                const owned = isOwned(cb.id, cb.isFreeStarter || cb.price === 0);
                const equipped = loadout.cardBackId === cb.id;
                const target: ShowcaseTarget = { kind: 'cardback', item: cb };
                return (
                  <div
                    key={cb.id}
                    onClick={() => {
                      sound.playUiClick();
                      setShowcaseTarget(target);
                    }}
                    className="group cursor-pointer rounded-2xl border border-slate-700/80 bg-slate-950/90 p-4 flex flex-col justify-between gap-3 hover:border-amber-400/70 transition-all hover:-translate-y-0.5"
                  >
                    <div className="flex items-center gap-3.5">
                      <div
                        className="w-16 h-24 rounded-xl border-2 flex items-center justify-center text-2xl shrink-0 shadow-lg"
                        style={{ background: cb.gradientCss, borderColor: cb.accentHex }}
                      >
                        {cb.emblemSymbol}
                      </div>
                      <div className="min-w-0 space-y-1">
                        <span className={`inline-block px-2 py-0.5 rounded-md text-[11px] font-extrabold border ${RARITY_PILL[cb.rarity]}`}>
                          {cb.materialTag}
                        </span>
                        <h3 className="text-sm font-black text-white line-clamp-2">{cb.nameVi}</h3>
                        <p className="text-xs text-slate-400 line-clamp-2">{cb.descVi}</p>
                      </div>
                    </div>
                    <div className="flex items-center justify-between gap-2 pt-1">
                      <span className={`text-sm font-black ${cb.currency === 'ATM' ? 'text-cyan-300' : 'text-amber-300'}`}>
                        {owned ? (equipped ? 'Đang Trang Bị' : 'Đã Sở Hữu') : `${fmtInt(cb.price)} ${cb.currency}`}
                      </span>
                      <span className="px-3 py-1.5 rounded-lg bg-slate-900 group-hover:bg-amber-400 group-hover:text-slate-950 border border-slate-700 text-xs font-extrabold text-amber-200 inline-flex items-center gap-1 transition">
                        <Eye className="w-3.5 h-3.5" /> Xoay 3D
                      </span>
                    </div>
                  </div>
                );
              })}

            {/* 7. 54 PROCEDURAL WEB AUDIO BGM TRACKS */}
            {activeSection === 'audio' &&
              (pagedItems as Phase2BgmTrack[]).map((bgm) => {
                const owned = isOwned(bgm.id, bgm.isFreeStarter || bgm.priceElc === 0) || isOwned(bgm.shopItemId, false);
                const equipped = loadout.bgmId === bgm.id;
                const isAudition = playingBgmId === bgm.id;
                return (
                  <div
                    key={bgm.id}
                    className="rounded-2xl border border-slate-700/80 bg-slate-950/90 p-4 flex flex-col justify-between gap-3 hover:border-cyan-400/60 transition"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-1.5">
                        <span className={`px-2 py-0.5 rounded-md text-[11px] font-extrabold border ${RARITY_PILL[bgm.rarity]}`}>
                          {bgm.bpm} BPM
                        </span>
                        <span className="text-[11px] font-bold text-cyan-300 truncate">{bgm.genreVi}</span>
                      </div>
                      <h3 className="text-sm font-black text-white line-clamp-1">{bgm.name_vi}</h3>
                      <p className="text-xs text-slate-400 line-clamp-2 min-h-[32px]">
                        {bgm.subtitle_vi} · {bgm.mood_vi}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          sound.playUiClick();
                          adaptiveAudio.unlock();
                          if (isAudition) {
                            adaptiveAudio.stopBgm();
                            setPlayingBgmId(null);
                          } else {
                            adaptiveAudio.setLobbyTrack(bgm.id, true);
                            setPlayingBgmId(bgm.id);
                          }
                        }}
                        className={`min-h-[38px] px-3 rounded-xl border text-xs font-extrabold inline-flex items-center gap-1 transition ${
                          isAudition
                            ? 'bg-rose-500/20 border-rose-400 text-rose-200'
                            : 'bg-slate-900 border-slate-700 text-cyan-200 hover:border-cyan-400'
                        }`}
                      >
                        {isAudition ? <Square className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                        <span>{isAudition ? 'Dừng' : 'Nghe'}</span>
                      </button>
                      <button
                        type="button"
                        disabled={busyId === bgm.id}
                        onClick={() => {
                          const target: ShowcaseTarget = { kind: 'bgm', item: bgm };
                          if (owned) {
                            equipShowcaseTarget(target);
                          } else {
                            void purchaseCatalogItem({
                              id: bgm.id,
                              nameVi: bgm.name_vi,
                              price: bgm.priceElc,
                              currency: 'ELC',
                              onSuccessEquip: () => equipShowcaseTarget(target),
                            });
                          }
                        }}
                        className={`flex-1 min-h-[38px] px-3 rounded-xl text-xs font-black transition ${
                          equipped
                            ? 'bg-emerald-500/20 border border-emerald-400/50 text-emerald-200'
                            : owned
                              ? 'bg-cyan-400 text-slate-950'
                              : 'bg-amber-400 hover:bg-amber-300 text-slate-950'
                        }`}
                      >
                        {equipped ? 'Đang Phát' : owned ? 'Trang Bị' : `${fmtInt(bgm.priceElc)} ELC`}
                      </button>
                    </div>
                  </div>
                );
              })}

            {/* 8. 54 SYSTEM-WIDE UI THEMES */}
            {activeSection === 'themes' &&
              (pagedItems as Phase2UiTheme[]).map((theme) => {
                const owned = isOwned(theme.id, theme.isFreeStarter || theme.price === 0);
                const equipped = loadout.themeId === theme.id;
                const target: ShowcaseTarget = { kind: 'theme', item: theme };
                return (
                  <div
                    key={theme.id}
                    onClick={() => {
                      sound.playUiClick();
                      setShowcaseTarget(target);
                    }}
                    className="group cursor-pointer rounded-2xl border border-slate-700/80 bg-slate-950/90 p-4 flex flex-col justify-between gap-3 hover:border-fuchsia-400/70 transition-all hover:-translate-y-0.5"
                  >
                    <div
                      className="h-24 rounded-xl border border-white/15 p-3 flex flex-col justify-between"
                      style={{ background: theme.previewGradient }}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className={`px-2 py-0.5 rounded-md text-[11px] font-extrabold border ${RARITY_PILL[theme.rarity]}`}>
                          {theme.surfaceMaterial.toUpperCase()}
                        </span>
                        <div className="flex items-center gap-1">
                          <span className="w-3.5 h-3.5 rounded-full border border-white/40" style={{ backgroundColor: theme.accentPrimary }} />
                          <span className="w-3.5 h-3.5 rounded-full border border-white/40" style={{ backgroundColor: theme.accentSecondary }} />
                        </div>
                      </div>
                      <h3 className="text-sm font-black text-white line-clamp-1">{theme.nameVi}</h3>
                    </div>
                    <p className="text-xs text-slate-400 line-clamp-2 min-h-[32px]">{theme.descVi}</p>
                    <div className="flex items-center justify-between gap-2 pt-1">
                      <span className={`text-sm font-black ${theme.currency === 'ATM' ? 'text-cyan-300' : 'text-amber-300'}`}>
                        {owned ? (equipped ? 'Đang Áp Dụng' : 'Đã Sở Hữu') : `${fmtInt(theme.price)} ${theme.currency}`}
                      </span>
                      <span className="px-3 py-1.5 rounded-lg bg-slate-900 group-hover:bg-fuchsia-400 group-hover:text-slate-950 border border-slate-700 text-xs font-extrabold text-fuchsia-200 inline-flex items-center gap-1 transition">
                        <Palette className="w-3.5 h-3.5" /> Thử 5s
                      </span>
                    </div>
                  </div>
                );
              })}

            {/* 9. 54 ANIMATED EMOTES, DYNAMIC AVATAR FRAMES & GLOWING TITLES */}
            {activeSection === 'items' &&
              (pagedItems as Phase2MiscCosmeticItem[]).map((item) => {
                const owned = isOwned(item.id, item.isFreeStarter || item.price === 0);
                const equipped =
                  loadout.avatarFrameId === item.id || loadout.titleId === item.id;
                const target: ShowcaseTarget = { kind: 'misc', item };
                return (
                  <div
                    key={item.id}
                    onClick={() => {
                      sound.playUiClick();
                      setShowcaseTarget(target);
                    }}
                    className="group cursor-pointer rounded-2xl border border-slate-700/80 bg-slate-950/90 p-4 flex flex-col justify-between gap-3 hover:border-cyan-400/70 transition-all hover:-translate-y-0.5"
                  >
                    <div className="flex items-center gap-3">
                      <div
                        className={`w-14 h-14 rounded-2xl border-2 flex items-center justify-center text-2xl shrink-0 ${
                          item.animationStyle === 'pulse' ? 'animate-pulse' : ''
                        }`}
                        style={{
                          borderColor: item.accentHex,
                          backgroundColor: `${item.accentHex}1f`,
                        }}
                      >
                        {item.glyph}
                      </div>
                      <div className="min-w-0">
                        <span className={`inline-block px-2 py-0.5 rounded-md text-[11px] font-extrabold border ${RARITY_PILL[item.rarity]}`}>
                          {item.kindVi}
                        </span>
                        <h3 className="text-sm font-black text-white mt-1 line-clamp-1">{item.nameVi}</h3>
                      </div>
                    </div>
                    <p className="text-xs text-slate-400 line-clamp-2 min-h-[32px]">{item.descVi}</p>
                    <div className="flex items-center justify-between gap-2 pt-1">
                      <span className={`text-sm font-black ${item.currency === 'ATM' ? 'text-cyan-300' : 'text-amber-300'}`}>
                        {owned ? (equipped ? 'Đang Trang Bị' : 'Đã Sở Hữu') : `${fmtInt(item.price)} ${item.currency}`}
                      </span>
                      <span className="px-3 py-1.5 rounded-lg bg-slate-900 group-hover:bg-cyan-400 group-hover:text-slate-950 border border-slate-700 text-xs font-extrabold text-cyan-200 inline-flex items-center gap-1 transition">
                        <Eye className="w-3.5 h-3.5" /> Xem
                      </span>
                    </div>
                  </div>
                );
              })}
          </div>

          {/* Pagination Footer */}
          {totalPages > 1 && (
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-800 text-sm text-slate-300">
              <span>
                Hiển thị {pagedItems.length} / {filteredList.length} mục (Trang {safePage}/{totalPages})
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="min-h-[40px] px-3.5 rounded-xl bg-slate-900 border border-slate-700 disabled:opacity-40 font-bold inline-flex items-center gap-1"
                >
                  <ChevronLeft className="w-4 h-4" /> Trước
                </button>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="min-h-[40px] px-3.5 rounded-xl bg-slate-900 border border-slate-700 disabled:opacity-40 font-bold inline-flex items-center gap-1"
                >
                  Sau <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </>
      )}

      {/* Interactive 2D/3D Live Showcase Modal */}
      {showcaseTarget && (
        <LiveShowcasePreviewModal
          target={showcaseTarget}
          owned={
            showcaseTarget.kind === 'bgm'
              ? isOwned(
                  showcaseTarget.item.id,
                  showcaseTarget.item.isFreeStarter || showcaseTarget.item.priceElc === 0,
                )
              : isOwned(
                  showcaseTarget.item.id,
                  ('isFreeStarter' in showcaseTarget.item && Boolean(showcaseTarget.item.isFreeStarter)) ||
                    showcaseTarget.item.price === 0,
                )
          }
          equipped={isTargetEquipped(showcaseTarget)}
          busy={busyId === showcaseTarget.item.id}
          onClose={() => setShowcaseTarget(null)}
          onEquip={() => equipShowcaseTarget(showcaseTarget)}
          onBuy={() => {
            const nameVi =
              showcaseTarget.kind === 'bgm'
                ? showcaseTarget.item.name_vi
                : showcaseTarget.item.nameVi;
            const price =
              showcaseTarget.kind === 'bgm'
                ? showcaseTarget.item.priceElc
                : showcaseTarget.item.price;
            const currency =
              showcaseTarget.kind === 'bgm' ? 'ELC' : showcaseTarget.item.currency;
            void purchaseCatalogItem({
              id: showcaseTarget.item.id,
              nameVi,
              price,
              currency,
              onSuccessEquip: () => equipShowcaseTarget(showcaseTarget),
            });
          }}
        />
      )}

      {/* Prebuilt 40-Card Deck Inspector Modal */}
      {previewDeck && (
        <ModalPortal
          isOpen={true}
          onClose={() => setPreviewDeck(null)}
          ariaLabel={`Chi tiết bộ bài ${previewDeck.name_vi}`}
          maxWidthClass="max-w-3xl"
        >
          <div className="p-6 space-y-4 max-h-[85vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-2xl font-black text-white">{previewDeck.name_vi}</h3>
                <p className="text-sm text-cyan-300 font-mono mt-0.5">{previewDeck.signatureEquation}</p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewDeck(null)}
                aria-label="Đóng chi tiết bộ bài"
                className="w-10 h-10 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center justify-center"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-sm text-slate-200 bg-slate-950/80 border border-slate-800 rounded-xl p-3.5">
              <strong>Chiến thuật Combo:</strong> {previewDeck.comboGuide_vi}
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {(() => {
                const grouped = new Map<string, { card: PlayableCardDef; count: number }>();
                for (const card of resolvePrebuiltDeck40Cards(previewDeck)) {
                  const prev = grouped.get(card.id);
                  if (prev) prev.count += 1;
                  else grouped.set(card.id, { card, count: 1 });
                }
                return Array.from(grouped.values()).map((entry) => (
                  <div
                    key={entry.card.id}
                    className="rounded-xl border border-slate-800 bg-slate-950/75 px-3 py-2 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-black text-amber-300">
                        {entry.card.chemicalFormula || entry.card.id}
                      </div>
                      <div className="text-xs text-slate-200 truncate">{entry.card.name}</div>
                    </div>
                    <span className="px-1.5 py-0.5 rounded bg-slate-800 text-xs font-mono font-bold text-cyan-300">
                      x{entry.count}
                    </span>
                  </div>
                ));
              })()}
            </div>
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-800">
              {isOwned(previewDeck.id, previewDeck.isFreeStarter || previewDeck.price === 0) ? (
                <span className="inline-flex items-center gap-1.5 text-emerald-300 font-extrabold text-sm">
                  <Check className="w-4 h-4" /> Đã sở hữu bộ 40 lá này
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    void purchaseCatalogItem({
                      id: previewDeck.id,
                      nameVi: previewDeck.name_vi,
                      price: previewDeck.price,
                      currency: previewDeck.currency,
                    });
                  }}
                  className="min-h-[44px] px-5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-sm"
                >
                  Mua Bộ Bài ({fmtInt(previewDeck.price)} {previewDeck.currency})
                </button>
              )}
            </div>
          </div>
        </ModalPortal>
      )}
    </div>
  );
};
