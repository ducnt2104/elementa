// ELEMENTA Unified Commercial Shop & 105-Item Paginated Customization Hub
// 7 Sections: Gói Bài | Bộ Bài Dựng Sẵn | Skin Tướng & Lá Bài | Tùy Chỉnh Giao Diện (105 mục)
// | Bàn Đấu & Lưng Bài | Gói Nhạc Nền | Vật Phẩm & Biểu Cảm
// Integrates with rustApiClient (authoritative server purchases & pack pulls) with clean local fallback.

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Atom,
  BookOpen,
  Check,
  CheckCircle2,
  Coins,
  Crown,
  Disc3,
  Eye,
  Flame,
  Gift,
  Layers,
  Music2,
  Package,
  Palette,
  Play,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Square,
  Swords,
  X,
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
import type { BoosterRevealCard } from '../../vfx/BoosterTearModal';
import { TcgBoard3D, type BoosterElementTheme } from '../../vfx/ThreeSceneViews';
import { VfxCard3D } from '../../vfx/VfxCard3D';
import { triggerFx } from '../../vfx/particleShaderEngine';
import {
  adaptiveAudio,
  LOBBY_BGM_TRACKS,
  type LobbyBgmTrackDef,
} from '../../vfx/soundManagerV4';
import {
  applyCustomization,
  getActiveCustomizations,
  getCustomizationsByCategory,
  revertCustomizationPreview,
  UI_CUSTOMIZATION_COUNT,
  type CustomizationCategory,
  type UiCustomizationItem,
} from '../../vfx/themeRegistry';
import { CustomizationBrowserPanel } from '../shop/CustomizationBrowserPanel';
import { ModalPortal } from '../ui/ModalPortal';
import {
  PREBUILT_DECKS_18,
  resolvePrebuiltDeck40Cards,
  type PrebuiltDeckCatalogItem,
} from '../../data/prebuiltDecksCatalog';
import { PLAYABLE_CARDS } from '../../data/playableCardsData';
import type { CardRarity as PlayableCardRarity, PlayableCardDef } from '../../domain/cardGameTypes';
import type { GachaPackOpenSession } from '../../domain/gachaChoreography';
import { THEMATIC_BOOSTER_BOXES } from '../shop/BoosterShopTab';

export type ShopSectionKey =
  | 'packs'
  | 'decks'
  | 'skins'
  | 'customizations'
  | 'boards'
  | 'audio'
  | 'items';

export interface CosmeticShopV4TabProps {
  user?: PublicUser | null;
  onUserChange?: (user: PublicUser) => void;
  onRequireAuth?: () => void;
  onStartPackOpenSession?: (session: GachaPackOpenSession) => void;
  initialSection?: ShopSectionKey;
}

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
  elementTheme: BoosterElementTheme;
  rarity: CardRarity;
  currency: 'ELC' | 'ATM';
  price: number;
  gradient: string;
  rates: BoosterDropRates;
  badge_vi: string;
}

interface HeroSkinOffer {
  id: string;
  heroSymbol: string;
  heroName_vi: string;
  skinName_vi: string;
  kind: 'MOBA Hero Skin' | 'Card Alternate Art';
  fxPreviewId: string;
  accentColor: string;
  rarity: CardRarity;
  currency: 'ELC' | 'ATM';
  price: number;
  description_vi: string;
}

interface MiscShopOffer {
  id: string;
  name_vi: string;
  kind_vi: string;
  badge_vi: string;
  description_vi: string;
  rarity: CardRarity;
  currency: 'ELC' | 'ATM';
  price: number;
  accentColor: string;
}

interface LocalShopState {
  elc: number;
  atm: number;
  dust: number;
  pity: number;
  ownedIds: string[];
  ownedCardIds: string[];
}

const LOCAL_SHOP_STATE_KEY = 'elementa_local_shop_wallet_v1';
const LOCAL_OWNED_KEY = 'elementa_local_owned_items';

const DEFAULT_LOCAL_STATE: LocalShopState = {
  elc: 3200,
  atm: 450,
  dust: 240,
  pity: 0,
  ownedIds: [
    'deck_tan_thu_can_bang',
    'theme_default',
    'theme_cyberpunk_lab',
    'frame_default',
    'board_default',
    'cardback_default',
    'hud_default',
    'cursor_default',
    'lobby_default',
    'audio_default',
    'bgm_quantum_symphony',
  ],
  ownedCardIds: ['H', 'He', 'Li', 'C', 'N', 'O', 'Na', 'Cl', 'Fe', 'Cu'],
};

function loadLocalShopState(): LocalShopState {
  if (typeof window === 'undefined' || typeof window.localStorage === 'undefined') {
    return { ...DEFAULT_LOCAL_STATE };
  }
  try {
    const raw = window.localStorage.getItem(LOCAL_SHOP_STATE_KEY);
    if (!raw) return { ...DEFAULT_LOCAL_STATE };
    const parsed = JSON.parse(raw) as Partial<LocalShopState>;
    return {
      elc: typeof parsed.elc === 'number' ? parsed.elc : DEFAULT_LOCAL_STATE.elc,
      atm: typeof parsed.atm === 'number' ? parsed.atm : DEFAULT_LOCAL_STATE.atm,
      dust: typeof parsed.dust === 'number' ? parsed.dust : DEFAULT_LOCAL_STATE.dust,
      pity: typeof parsed.pity === 'number' ? parsed.pity : 0,
      ownedIds: Array.isArray(parsed.ownedIds)
        ? Array.from(new Set([...DEFAULT_LOCAL_STATE.ownedIds, ...parsed.ownedIds]))
        : [...DEFAULT_LOCAL_STATE.ownedIds],
      ownedCardIds: Array.isArray(parsed.ownedCardIds)
        ? parsed.ownedCardIds
        : [...DEFAULT_LOCAL_STATE.ownedCardIds],
    };
  } catch {
    return { ...DEFAULT_LOCAL_STATE };
  }
}

function saveLocalShopState(state: LocalShopState): void {
  if (typeof window === 'undefined' || typeof window.localStorage === 'undefined') return;
  try {
    window.localStorage.setItem(LOCAL_SHOP_STATE_KEY, JSON.stringify(state));
    window.localStorage.setItem(LOCAL_OWNED_KEY, JSON.stringify(state.ownedIds));
  } catch {
    // ignore storage limits
  }
}

const RARITY_STYLES: Record<CardRarity, { label: string; badge: string; border: string }> = {
  Common: { label: 'Thường', badge: 'bg-slate-700/90 text-slate-200', border: 'border-slate-700/80' },
  Rare: { label: 'Hiếm', badge: 'bg-sky-500/20 text-sky-300 border border-sky-400/40', border: 'border-sky-500/35' },
  Epic: { label: 'Sử Thi', badge: 'bg-fuchsia-500/20 text-fuchsia-300 border border-fuchsia-400/40', border: 'border-fuchsia-500/35' },
  Legendary: { label: 'Huyền Thoại', badge: 'bg-amber-500/20 text-amber-300 border border-amber-400/45', border: 'border-amber-400/45' },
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

const DEFAULT_SPECIAL_RATES: BoosterDropRates = {
  common_bps: 4600,
  rare_bps: 3400,
  epic_bps: 1450,
  legendary_bps: 470,
  mythic_bps: 80,
};

const DEFAULT_MYTHIC_RATES: BoosterDropRates = {
  common_bps: 2800,
  rare_bps: 4000,
  epic_bps: 2100,
  legendary_bps: 920,
  mythic_bps: 180,
};

const HERO_SKIN_OFFERS: readonly HeroSkinOffer[] = [
  {
    id: 'skin_na_supernova',
    heroSymbol: 'Na',
    heroName_vi: 'Natri Chiến Thần',
    skinName_vi: 'Natri Siêu Tân Tinh',
    kind: 'MOBA Hero Skin',
    fxPreviewId: 'skin_na_supernova_ultimate_burst',
    accentColor: '#F97316',
    rarity: 'Legendary',
    currency: 'ATM',
    price: 360,
    description_vi: 'Thay toàn bộ vệt lửa, kỹ năng & vụ nổ hạ gục bằng hiệu ứng siêu tân tinh.',
  },
  {
    id: 'skin_au_emperor',
    heroSymbol: 'Au',
    heroName_vi: 'Vàng Hoàng Kim',
    skinName_vi: 'Hoàng Đế Giả Kim Au-79',
    kind: 'MOBA Hero Skin',
    fxPreviewId: 'skin_au_emperor_ultimate_burst',
    accentColor: '#FBBF24',
    rarity: 'MythicIsotope',
    currency: 'ATM',
    price: 540,
    description_vi: 'Giáp vàng nguyên khối, vòng biến về trận pháp giả kim & mưa bụi vàng.',
  },
  {
    id: 'skin_u235_cherenkov',
    heroSymbol: 'U',
    heroName_vi: 'Uranium-235',
    skinName_vi: 'Lõi Bức Xạ Cherenkov',
    kind: 'MOBA Hero Skin',
    fxPreviewId: 'skin_u235_cherenkov_ultimate_burst',
    accentColor: '#00D2FF',
    rarity: 'MythicIsotope',
    currency: 'ATM',
    price: 580,
    description_vi: 'Chiêu cuối phân hạch xanh Cherenkov kèm quang sai toàn màn hình.',
  },
  {
    id: 'skin_cl_phantom',
    heroSymbol: 'Cl',
    heroName_vi: 'Clo Sát Thủ',
    skinName_vi: 'Bóng Ma Khí Clo',
    kind: 'MOBA Hero Skin',
    fxPreviewId: 'skin_cl_phantom_skill3_impact',
    accentColor: '#22C55E',
    rarity: 'Epic',
    currency: 'ELC',
    price: 1350,
    description_vi: 'Màn sương Halogen phát quang xanh lục cùng hiệu ứng tàng hình ăn mòn.',
  },
  {
    id: 'skin_fe_valkyrie',
    heroSymbol: 'Fe',
    heroName_vi: 'Sắt Hộ Vệ',
    skinName_vi: 'Thiết Giáp Valkyrie Fe-26',
    kind: 'MOBA Hero Skin',
    fxPreviewId: 'skin_fe_valkyrie_shield_override',
    accentColor: '#38BDF8',
    rarity: 'Epic',
    currency: 'ELC',
    price: 1280,
    description_vi: 'Khiên từ trường lục giác xanh lam và vết chém thép phát sáng.',
  },
  {
    id: 'skin_c_diamond',
    heroSymbol: 'C',
    heroName_vi: 'Carbon Kiến Tạo',
    skinName_vi: 'Kim Cương Lượng Tử C-6',
    kind: 'Card Alternate Art',
    fxPreviewId: 'skin_c_diamond_card_summon',
    accentColor: '#BAE6FD',
    rarity: 'MythicIsotope',
    currency: 'ATM',
    price: 490,
    description_vi: 'Ngoại trang lá bài Foil 3D Kim Cương với vòng triệu hồi lăng kính.',
  },
  {
    id: 'skin_he_celestial',
    heroSymbol: 'He',
    heroName_vi: 'Heli Bất Hoại',
    skinName_vi: 'Heli Thiên Hà Bất Diệt',
    kind: 'Card Alternate Art',
    fxPreviewId: 'skin_he_celestial_card_summon',
    accentColor: '#A855F7',
    rarity: 'Legendary',
    currency: 'ATM',
    price: 340,
    description_vi: 'Lá bài khí hiếm phát hào quang tinh vân & vòng bảo hộ phản sát thương.',
  },
  {
    id: 'skin_cu_tesla',
    heroSymbol: 'Cu',
    heroName_vi: 'Đồng Dẫn Điện',
    skinName_vi: 'Đồng Hồ Quang Tesla',
    kind: 'MOBA Hero Skin',
    fxPreviewId: 'skin_cu_tesla_skill2_impact',
    accentColor: '#22D3EE',
    rarity: 'Epic',
    currency: 'ELC',
    price: 1400,
    description_vi: 'Đòn đánh thường phóng chuỗi hồ quang điện hóa nhảy giữa các mục tiêu.',
  },
];

const MISC_ITEMS_EMOTES: readonly MiscShopOffer[] = [
  {
    id: 'emote_chemistry_pack',
    name_vi: 'Bộ Biểu Cảm Phản Ứng Vui',
    kind_vi: 'Biểu Cảm Trận Đấu',
    badge_vi: '6 Emote',
    description_vi: 'Natri Bốc Hỏa, Khí Hiếm Bình Tĩnh, Cân Bằng Phương Trình, GG Hóa Học!',
    rarity: 'Rare',
    currency: 'ELC',
    price: 450,
    accentColor: '#FBBF24',
  },
  {
    id: 'emote_moba_tactician',
    name_vi: 'Bộ Biểu Cảm Chiến Thuật MOBA',
    kind_vi: 'Biểu Cảm Trận Đấu',
    badge_vi: '6 Emote',
    description_vi: 'Kêu gọi giao tranh, cảnh báo bẫy axit, ăn mừng phá nhà chính.',
    rarity: 'Epic',
    currency: 'ELC',
    price: 780,
    accentColor: '#38BDF8',
  },
  {
    id: 'title_grand_alchemist',
    name_vi: 'Danh Hiệu: Đại Sư Giả Kim',
    kind_vi: 'Danh Hiệu Hồ Sơ',
    badge_vi: 'Huyền Thoại',
    description_vi: 'Hiển thị danh hiệu ánh kim trên bảng xếp hạng và màn hình tải trận.',
    rarity: 'Legendary',
    currency: 'ATM',
    price: 220,
    accentColor: '#F59E0B',
  },
  {
    id: 'title_periodic_sage',
    name_vi: 'Danh Hiệu: Hiền Triết 118 Nguyên Tố',
    kind_vi: 'Danh Hiệu Hồ Sơ',
    badge_vi: 'Sử Thi',
    description_vi: 'Khẳng định đẳng cấp chinh phục trọn vẹn bảng tuần hoàn hóa học.',
    rarity: 'Epic',
    currency: 'ELC',
    price: 900,
    accentColor: '#A855F7',
  },
  {
    id: 'item_shard_cache_500',
    name_vi: 'Rương Quy Đổi 50 ATM',
    kind_vi: 'Quy Đổi Tinh Thể',
    badge_vi: '+50 ATM',
    description_vi: 'Quy đổi trực tiếp 500 ELC thành 50 ATM cao cấp (đúng tỷ giá chuẩn 1 ATM = 10 ELC) để chế tạo thẻ hoặc mua ngoại trang.',
    rarity: 'Rare',
    currency: 'ELC',
    price: 500,
    accentColor: '#22D3EE',
  },
  {
    id: 'banner_quantum_champion',
    name_vi: 'Biểu Ngữ: Quán Quân Lượng Tử',
    kind_vi: 'Biểu Ngữ Hồ Sơ',
    badge_vi: 'Động',
    description_vi: 'Biểu ngữ nền hồ sơ hiệu ứng ánh sáng chuyển động xanh – vàng.',
    rarity: 'Epic',
    currency: 'ELC',
    price: 850,
    accentColor: '#22D3EE',
  },
];

const FALLBACK_PACK_POOL: readonly BoosterRevealCard[] = [
  { id: 'card_na', name_vi: 'Natri Hoạt Động', symbol_or_formula: 'Na', rarity: 'Common', atk: 1400, hp: 1100, electron_cost: 2, kind: 'Kim Loại Kiềm' },
  { id: 'card_cl', name_vi: 'Khí Clo Độc Hại', symbol_or_formula: 'Cl₂', rarity: 'Common', atk: 1350, hp: 1200, electron_cost: 2, kind: 'Halogen' },
  { id: 'card_fe', name_vi: 'Thiết Giáp Sắt', symbol_or_formula: 'Fe', rarity: 'Common', atk: 1500, hp: 1700, electron_cost: 3, kind: 'Chuyển Tiếp' },
  { id: 'card_h2o', name_vi: 'Dung Môi Nước', symbol_or_formula: 'H₂O', rarity: 'Common', atk: 900, hp: 1600, electron_cost: 1, kind: 'Phép Phản Ứng' },
  { id: 'card_hcl', name_vi: 'Axit Clohiđric', symbol_or_formula: 'HCl', rarity: 'Rare', atk: 1850, hp: 1400, electron_cost: 3, kind: 'Axit Mạnh' },
  { id: 'card_cu', name_vi: 'Đồng Dẫn Điện', symbol_or_formula: 'Cu', rarity: 'Rare', atk: 1750, hp: 1800, electron_cost: 3, kind: 'Chuyển Tiếp' },
  { id: 'card_f', name_vi: 'Flo Cực Âm Điện', symbol_or_formula: 'F₂', rarity: 'Epic', atk: 2400, hp: 1650, electron_cost: 4, kind: 'Halogen' },
  { id: 'card_h2so4', name_vi: 'Axit Sunfuric Đặc', symbol_or_formula: 'H₂SO₄', rarity: 'Epic', atk: 2550, hp: 1900, electron_cost: 5, kind: 'Axit Ăn Mòn' },
  { id: 'card_pt', name_vi: 'Bạch Kim Xúc Tác', symbol_or_formula: 'Pt', rarity: 'Epic', atk: 2200, hp: 2500, electron_cost: 5, kind: 'Xúc Tác Quý' },
  { id: 'card_au', name_vi: 'Hoàng Kim Bất Hoại', symbol_or_formula: 'Au', rarity: 'Legendary', atk: 3000, hp: 2800, electron_cost: 6, kind: 'Kim Loại Quý' },
  { id: 'card_u235', name_vi: 'Uranium-235 Phân Hạch', symbol_or_formula: '²³⁵U', rarity: 'Legendary', atk: 3300, hp: 2400, electron_cost: 7, kind: 'Phóng Xạ' },
  { id: 'card_og118', name_vi: 'Oganesson Điểm Kỳ Dị', symbol_or_formula: 'Og', rarity: 'MythicIsotope', atk: 3800, hp: 3400, electron_cost: 8, kind: 'Đồng Vị Thần Thoại' },
];

function fmtNum(n: number): string {
  return new Intl.NumberFormat('vi-VN').format(n);
}

function bpsToPct(bps: number): string {
  const pct = bps / 100;
  return Number.isInteger(pct) ? `${pct}%` : `${pct.toFixed(1)}%`;
}

function mapCategoryToCosmeticSlot(category: CustomizationCategory): CosmeticSlot | null {
  switch (category) {
    case 'theme':
      return 'theme';
    case 'avatar_frame':
      return 'avatar_frame';
    case 'tcg_board':
      return 'playmat';
    case 'card_back':
      return 'card_back';
    default:
      return null;
  }
}

function mapV4RarityToPlayable(rarity: CardRarity): PlayableCardRarity {
  switch (rarity) {
    case 'MythicIsotope':
      return 'SECRET_RARE';
    case 'Legendary':
      return 'ULTRA_RARE';
    case 'Epic':
      return 'SUPER_RARE';
    case 'Rare':
      return 'RARE';
    default:
      return 'COMMON';
  }
}

function convertRevealToPlayableCard(card: BoosterRevealCard): PlayableCardDef {
  const sym = (card.symbol_or_formula || '').trim().toLowerCase();
  const matched =
    PLAYABLE_CARDS.find((c) => c.id === card.id) ||
    PLAYABLE_CARDS.find((c) => (c.chemicalFormula || '').toLowerCase() === sym) ||
    PLAYABLE_CARDS.find((c) => c.name.toLowerCase().includes((card.name_vi || '').toLowerCase()));
  if (matched) {
    return {
      ...matched,
      rarity: mapV4RarityToPlayable(card.rarity),
    };
  }
  return {
    id: card.id,
    name: card.name_vi || card.symbol_or_formula || card.id,
    name_en: card.symbol_or_formula || card.id,
    chemicalFormula: card.symbol_or_formula || card.id.toUpperCase(),
    cardType:
      card.kind === 'Trap'
        ? 'TRAP'
        : card.kind === 'Spell'
          ? 'REACTION_SPELL'
          : 'ELEMENT_MONSTER',
    rarity: mapV4RarityToPlayable(card.rarity),
    attribute: 'PYRO',
    manaCost: Math.max(1, Math.min(8, card.electron_cost ?? 3)),
    atk: card.atk ?? 1400,
    def: card.hp ?? 1200,
    level: Math.max(1, Math.min(8, card.electron_cost ?? 3)),
    effectCode: 'CUSTOM_PACK_PULL',
    effectText: 'Thẻ nguyên tố tinh luyện từ Gói Bài ELEMENTA.',
    scientificLore: 'Thẻ bài chuẩn IUPAC mở từ Cửa Hàng Nguyên Tố ELEMENTA.',
  };
}

export const CosmeticShopV4Tab: React.FC<CosmeticShopV4TabProps> = ({
  user: controlledUser,
  onUserChange,
  onRequireAuth,
  onStartPackOpenSession,
  initialSection = 'packs',
}) => {
  const [user, setUser] = useState<PublicUser | null>(
    controlledUser ?? rustApiClient.getCachedUser(),
  );
  const [localWallet, setLocalWallet] = useState<LocalShopState>(() => loadLocalShopState());
  const [activeSection, setActiveSection] = useState<ShopSectionKey>(initialSection);
  const [shopData, setShopData] = useState<ShopCatalogResponse | null>(null);
  const [cardLookup, setCardLookup] = useState<Record<string, CoreTcgCard>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [equippedMap, setEquippedMap] = useState<Record<CustomizationCategory, string>>(() =>
    getActiveCustomizations(),
  );
  const [previewTrackId, setPreviewTrackId] = useState<string | null>(null);
  const [activeLobbyTrackId, setActiveLobbyTrackId] = useState<string>(
    () => adaptiveAudio.getSettings().lobbyTrackId,
  );
  const [boardStageTheme, setBoardStageTheme] = useState<string>('quantum_grid');
  const [boardPulseKey, setBoardPulseKey] = useState<number>(0);
  const [previewDeck, setPreviewDeck] = useState<PrebuiltDeckCatalogItem | null>(null);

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

  // Keep local mirror wallet synchronized with live authenticated MongoDB wallet (integer precision)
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
    const unsubAudio = adaptiveAudio.subscribeSettings((s) =>
      setActiveLobbyTrackId(s.lobbyTrackId),
    );
    return () => {
      unsubUser();
      unsubAudio();
      revertCustomizationPreview();
    };
  }, []);

  useEffect(() => {
    let alive = true;
    void Promise.all([
      rustApiClient.getShop().catch(() => null),
      rustApiClient.getCards().catch(() => null),
    ]).then(([shopRes, cardsRes]) => {
      if (!alive) return;
      if (shopRes) setShopData(shopRes);
      if (cardsRes?.cards) {
        const map: Record<string, CoreTcgCard> = {};
        for (const c of cardsRes.cards) map[c.id] = c;
        setCardLookup(map);
      }
    });
    return () => {
      alive = false;
    };
  }, []);

  const ownedSet = useMemo(() => {
    const set = new Set<string>(localWallet.ownedIds);
    for (const id of user?.owned_items ?? []) set.add(id);
    return set;
  }, [user, localWallet.ownedIds]);

  const shopItemById = useMemo(() => {
    const map: Record<string, ShopCatalogItem> = {};
    for (const item of shopData?.items ?? []) map[item.id] = item;
    return map;
  }, [shopData]);

  const displayElc = user ? user.elc : localWallet.elc;
  const displayAtm = user ? user.atm : localWallet.atm;
  const displayDust = user ? user.atom_dust : localWallet.dust;
  const pityCount = user ? user.pity_counter : localWallet.pity;

  const updateLocalWallet = useCallback((updater: (prev: LocalShopState) => LocalShopState) => {
    setLocalWallet((prev) => {
      const next = updater(prev);
      saveLocalShopState(next);
      return next;
    });
  }, []);

  // 6 Elemental Booster Packs
  const boosterPacks: BoosterDisplayCard[] = useMemo(() => {
    const stdRates = shopData?.standard_drop_rates ?? DEFAULT_STANDARD_RATES;
    const qRates = shopData?.quantum_drop_rates ?? DEFAULT_MYTHIC_RATES;
    const pBasic = shopItemById['pack_periodic_standard'];
    const pMetal = shopItemById['pack_alkali_fusion'];
    const pMythic = shopItemById['pack_quantum_premium'];

    return [
      {
        displayId: 'pack_basic',
        backendPackId: pBasic?.id ?? 'pack_periodic_standard',
        name_vi: 'Gói Cơ Bản 118 Nguyên Tố',
        tag_vi: '5 Lá · Toàn Bảng Tuần Hoàn · ≥1 Hiếm',
        elementTheme: 'quantum',
        rarity: 'Common',
        currency: 'ELC',
        price: pBasic?.price ?? 100,
        gradient: 'from-slate-800 via-sky-950 to-slate-950',
        rates: stdRates,
        badge_vi: 'Phổ Thông',
      },
      {
        displayId: 'pack_alkali',
        backendPackId: pMetal?.id ?? 'pack_alkali_fusion',
        name_vi: 'Gói Kim Loại Kiềm & Nhiệt Nhôm',
        tag_vi: 'Nhóm IA · Tỏa Nhiệt · Hợp Kim',
        elementTheme: 'alkali',
        rarity: 'Rare',
        currency: 'ELC',
        price: pMetal?.price ?? 150,
        gradient: 'from-amber-950 via-orange-950 to-slate-950',
        rates: DEFAULT_SPECIAL_RATES,
        badge_vi: 'Hệ Kiềm',
      },
      {
        displayId: 'pack_halogen',
        backendPackId: 'pack_nonmetal_reactions',
        name_vi: 'Gói Halogen & Phi Kim Oxi Hóa',
        tag_vi: 'F · Cl · Br · I · Bẫy Khống Chế',
        elementTheme: 'halogen',
        rarity: 'Epic',
        currency: 'ELC',
        price: 150,
        gradient: 'from-emerald-950 via-teal-950 to-slate-950',
        rates: DEFAULT_SPECIAL_RATES,
        badge_vi: 'Hệ Halogen',
      },
      {
        displayId: 'pack_transition',
        backendPackId: pMetal?.id ?? 'pack_alkali_fusion',
        name_vi: 'Gói Kim Loại Chuyển Tiếp',
        tag_vi: 'Fe · Cu · Au · Pt · Giáp Thụ Động',
        elementTheme: 'transition',
        rarity: 'Rare',
        currency: 'ELC',
        price: 160,
        gradient: 'from-blue-950 via-slate-900 to-slate-950',
        rates: DEFAULT_SPECIAL_RATES,
        badge_vi: 'Khối d',
      },
      {
        displayId: 'pack_organic_acid',
        backendPackId: 'pack_nonmetal_reactions',
        name_vi: 'Gói Axit–Bazơ & Hữu Cơ',
        tag_vi: 'Phản Ứng Chuỗi · Cân Bằng pH',
        elementTheme: 'organic',
        rarity: 'Epic',
        currency: 'ELC',
        price: 180,
        gradient: 'from-violet-950 via-fuchsia-950 to-slate-950',
        rates: DEFAULT_SPECIAL_RATES,
        badge_vi: 'Combo Hóa',
      },
      {
        displayId: 'pack_radioactive_mythic',
        backendPackId: pMythic?.id ?? 'pack_quantum_premium',
        name_vi: 'Gói Phóng Xạ Thần Thoại',
        tag_vi: 'Actini · Đồng Vị · x2.5 Huyền Thoại',
        elementTheme: 'radioactive',
        rarity: 'MythicIsotope',
        currency: 'ATM',
        price: pMythic?.price ?? 180,
        gradient: 'from-rose-950 via-amber-950 to-slate-950',
        rates: qRates,
        badge_vi: 'Tỷ Lệ Cao',
      },
    ];
  }, [shopData, shopItemById]);

  const rollLocalPackFallback = useCallback(
    (pack: BoosterDisplayCard, count: number) => {
      const totalCost = count === 10 ? Math.round(pack.price * 9) : pack.price * count;
      const balance = pack.currency === 'ATM' ? localWallet.atm : localWallet.elc;
      if (balance < totalCost) {
        pushToast('error', `Không đủ ${pack.currency}! Cần ${fmtNum(totalCost)} ${pack.currency}.`);
        return;
      }

      const poolCards = Object.values(cardLookup);
      let nextPity = localWallet.pity;
      let pityHit = false;
      let dustGained = 0;
      const revealed: BoosterRevealCard[] = [];
      const ownedCards = new Set(localWallet.ownedCardIds);
      const totalCards = count * 5;

      for (let i = 0; i < totalCards; i++) {
        nextPity += 1;
        let rarity: CardRarity = 'Common';
        if (nextPity >= 10) {
          rarity = Math.random() < 0.25 ? 'MythicIsotope' : 'Legendary';
          nextPity = 0;
          pityHit = true;
        } else {
          const r = Math.random() * 10000;
          if (r < pack.rates.mythic_bps) rarity = 'MythicIsotope';
          else if (r < pack.rates.mythic_bps + pack.rates.legendary_bps) rarity = 'Legendary';
          else if (r < pack.rates.mythic_bps + pack.rates.legendary_bps + pack.rates.epic_bps) rarity = 'Epic';
          else if (r < pack.rates.mythic_bps + pack.rates.legendary_bps + pack.rates.epic_bps + pack.rates.rare_bps) rarity = 'Rare';
          else rarity = 'Common';
        }

        const matchedFallback = FALLBACK_PACK_POOL.filter((c) => c.rarity === rarity);
        const matchedCore = poolCards.filter((c) => c.rarity === rarity);
        let picked: BoosterRevealCard;
        if (matchedCore.length > 0) {
          const c = matchedCore[Math.floor(Math.random() * matchedCore.length)];
          picked = {
            id: c.id,
            name_vi: c.name_vi,
            symbol_or_formula: c.symbol_or_formula,
            rarity,
            atk: c.atk,
            hp: c.hp,
            electron_cost: c.electron_cost,
            kind: c.kind,
          };
        } else {
          const c =
            matchedFallback[Math.floor(Math.random() * matchedFallback.length)] ??
            FALLBACK_PACK_POOL[Math.floor(Math.random() * FALLBACK_PACK_POOL.length)];
          picked = { ...c, rarity };
        }

        const isDup = ownedCards.has(picked.id) || ownedCards.has(picked.symbol_or_formula);
        const yieldMap: Record<CardRarity, number> = {
          Common: 2,
          Rare: 4,
          Epic: 10,
          Legendary: 25,
          MythicIsotope: 60,
        };
        if (isDup) {
          picked.isDuplicate = true;
          picked.dustYield = yieldMap[rarity];
          dustGained += yieldMap[rarity];
        } else {
          ownedCards.add(picked.id);
        }
        revealed.push(picked);
      }

      updateLocalWallet((prev) => ({
        ...prev,
        elc: pack.currency === 'ELC' ? Math.max(0, Math.trunc(prev.elc - totalCost)) : prev.elc,
        atm: Math.max(
          0,
          Math.trunc((pack.currency === 'ATM' ? prev.atm - totalCost : prev.atm) + dustGained),
        ),
        pity: nextPity,
        ownedCardIds: Array.from(ownedCards),
      }));

      const fallbackSubPack = THEMATIC_BOOSTER_BOXES[0].subPacks[0];
      const dupIndices: number[] = [];
      const dupAtm: Record<number, number> = {};
      const playableCards = revealed.map((c, idx) => {
        if (c.isDuplicate) {
          dupIndices.push(idx);
          dupAtm[idx] = Math.max(1, Math.trunc(c.dustYield ?? 2));
        }
        return convertRevealToPlayableCard(c);
      });

      if (onStartPackOpenSession) {
        onStartPackOpenSession({
          sessionId: Date.now(),
          packId: pack.displayId,
          packName: pack.name_vi,
          subPack: fallbackSubPack,
          pullCount: count === 10 ? 10 : 1,
          costElc: Math.max(0, Math.trunc(totalCost)),
          cards: playableCards,
          duplicateIndices: dupIndices,
          duplicateAtmByIndex: dupAtm,
          totalAtmGained: Math.max(0, Math.trunc(dustGained)),
          isFreePull: false,
        });
      } else {
        pushToast('success', `Đã mở ${revealed.length} lá từ ${pack.name_vi}!`);
      }
    },
    [cardLookup, localWallet, onStartPackOpenSession, pushToast, updateLocalWallet],
  );

  const handleOpenPack = async (pack: BoosterDisplayCard, count: 1 | 10 = 1) => {
    setBusyId(`${pack.displayId}:${count}`);
    adaptiveAudio.unlock();
    adaptiveAudio.playSfx('ui_click');

    if (!rustApiClient.getToken()) {
      rollLocalPackFallback(pack, count);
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

      const fallbackSubPack = THEMATIC_BOOSTER_BOXES[0].subPacks[0];
      const dupIndices: number[] = [];
      const dupAtm: Record<number, number> = {};
      const playableCards = revealCards.map((c, idx) => {
        if (c.isDuplicate) {
          dupIndices.push(idx);
          dupAtm[idx] = Math.max(1, Math.trunc(c.dustYield ?? 2));
        }
        return convertRevealToPlayableCard(c);
      });
      const totalCost = count === 10 ? Math.trunc(pack.price * 9) : Math.trunc(pack.price * count);

      if (onStartPackOpenSession) {
        onStartPackOpenSession({
          sessionId: Date.now(),
          packId: pack.displayId,
          packName: pack.name_vi,
          subPack: fallbackSubPack,
          pullCount: count,
          costElc: totalCost,
          cards: playableCards,
          duplicateIndices: dupIndices,
          duplicateAtmByIndex: dupAtm,
          totalAtmGained: Math.max(
            0,
            Math.trunc(res.duplicate_shards_gained ?? res.duplicate_dust_gained ?? 0),
          ),
          isFreePull: false,
        });
      } else {
        pushToast('success', `Đã mở ${revealCards.length} lá từ ${pack.name_vi}!`);
      }
    } catch (err) {
      if (err instanceof RustApiError && err.isOffline) {
        rollLocalPackFallback(pack, count);
      } else if (err instanceof RustApiError) {
        pushToast('error', err.message);
      } else {
        rollLocalPackFallback(pack, count);
      }
    } finally {
      setBusyId(null);
    }
  };

  // Single Source of Truth integer purchase handler:
  // ALWAYS sends authenticated purchases to MongoDB/Rust atomic endpoint first (including all 18 decks & skins!),
  // strictly using integer arithmetic (`Math.trunc`) with zero formatted-string parsing bugs.
  const handlePurchaseGeneric = async (opts: {
    id: string;
    serverItemId?: string;
    name_vi: string;
    currency: 'ELC' | 'ATM';
    price: number;
    bonusDust?: number;
  }) => {
    setBusyId(`buy:${opts.id}`);
    adaptiveAudio.playSfx('ui_click');

    const intPrice = Math.max(0, Math.trunc(Number(opts.price) || 0));
    const intBonusAtm = Math.max(0, Math.trunc(Number(opts.bonusDust) || 0));
    const serverKey = opts.serverItemId ?? opts.id;

    const tryLocalBuy = () => {
      const authoritativeBal =
        opts.currency === 'ATM'
          ? Math.max(0, Math.trunc(Number(user ? user.atm : localWallet.atm) || 0))
          : Math.max(0, Math.trunc(Number(user ? user.elc : localWallet.elc) || 0));
      if (authoritativeBal < intPrice) {
        pushToast(
          'error',
          `Không đủ ${opts.currency}! Hiện có ${fmtNum(authoritativeBal)}, cần ${fmtNum(intPrice)} ${opts.currency}.`,
        );
        return;
      }
      updateLocalWallet((prev) => ({
        ...prev,
        elc: opts.currency === 'ELC' ? Math.max(0, authoritativeBal - intPrice) : prev.elc,
        atm:
          opts.currency === 'ATM'
            ? Math.max(0, authoritativeBal - intPrice) + intBonusAtm
            : prev.atm + intBonusAtm,
        ownedIds: Array.from(
          new Set([...prev.ownedIds, opts.id, ...(opts.serverItemId ? [opts.serverItemId] : [])]),
        ),
      }));
      adaptiveAudio.playSfx('coin_drop');
      pushToast('success', `Đã mở khóa: ${opts.name_vi}!`);
    };

    if (rustApiClient.getToken()) {
      try {
        const res = await rustApiClient.buyShopItem(serverKey, 1, undefined, {
          price: intPrice,
          currency: opts.currency,
          name_vi: opts.name_vi,
          bonus_atm: intBonusAtm > 0 ? intBonusAtm : undefined,
        });
        setUser(res.user);
        onUserChange?.(res.user);
        updateLocalWallet((prev) => ({
          ...prev,
          elc: Math.max(0, Math.trunc(res.user.elc)),
          atm: Math.max(0, Math.trunc(res.user.atm)),
          ownedIds: Array.from(
            new Set([...prev.ownedIds, opts.id, serverKey, ...(res.user.owned_items ?? [])]),
          ),
        }));
        adaptiveAudio.playSfx('coin_drop');
        pushToast('success', `Đã mua thành công: ${opts.name_vi}!`);
      } catch (err) {
        if (err instanceof RustApiError && !err.isOffline) {
          pushToast('error', err.message);
        } else {
          tryLocalBuy();
        }
      }
    } else {
      tryLocalBuy();
    }

    setBusyId(null);
  };

  const handleEquipCustomization = async (item: UiCustomizationItem) => {
    setBusyId(`equip:${item.id}`);
    adaptiveAudio.playSfx('ui_click');

    const owned =
      item.isFreeStarter ||
      isDefaultFreeCosmetic(item.shopItemId) ||
      ownedSet.has(item.id) ||
      ownedSet.has(item.shopItemId);

    if (!owned) {
      pushToast('error', 'Hãy mở khóa vật phẩm trước khi trang bị!');
      setBusyId(null);
      return;
    }

    const slot = mapCategoryToCosmeticSlot(item.category);
    if (rustApiClient.getToken() && slot && (shopItemById[item.shopItemId] || isDefaultFreeCosmetic(item.shopItemId))) {
      try {
        const res = await rustApiClient.equipItem(slot, item.shopItemId);
        setUser(res.user);
        onUserChange?.(res.user);
      } catch {
        // Still apply local customization cleanly if item is from expanded client set
      }
    }

    applyCustomization(item, { preview: false });
    setEquippedMap(getActiveCustomizations());
    adaptiveAudio.playSfx('card_place');
    pushToast('success', `Đã trang bị: ${item.name_vi}`);
    setBusyId(null);
  };

  const handleTogglePreviewBgm = (track: LobbyBgmTrackDef) => {
    adaptiveAudio.unlock();
    if (previewTrackId === track.id) {
      adaptiveAudio.stopBgm();
      setPreviewTrackId(null);
      return;
    }
    adaptiveAudio.setLobbyTrack(track.id, false);
    adaptiveAudio.setContext('lobby', true);
    setPreviewTrackId(track.id);
    pushToast('info', `Đang phát thử: ${track.name_vi}`);
  };

  const handleEquipBgmTrack = (track: LobbyBgmTrackDef) => {
    adaptiveAudio.unlock();
    adaptiveAudio.setLobbyTrack(track.id, true);
    setActiveLobbyTrackId(track.id);
    setPreviewTrackId(track.id);
    adaptiveAudio.playSfx('card_place');
    pushToast('success', `Đã đặt nhạc sảnh chính: ${track.name_vi}`);
  };

  const boardItems = useMemo(() => getCustomizationsByCategory('tcg_board'), []);
  const cardBackItems = useMemo(() => getCustomizationsByCategory('card_back'), []);

  const sections: Array<{ key: ShopSectionKey; label: string; badge?: string; icon: React.ReactNode }> = [
    { key: 'packs', label: 'Gói Bài', badge: '3D', icon: <Package className="h-4 w-4 shrink-0" /> },
    { key: 'decks', label: 'Bộ Bài Dựng Sẵn', badge: `${PREBUILT_DECKS_18.length}`, icon: <BookOpen className="h-4 w-4 shrink-0" /> },
    { key: 'skins', label: 'Skin Tướng & Lá Bài', icon: <Swords className="h-4 w-4 shrink-0" /> },
    {
      key: 'customizations',
      label: 'Tùy Chỉnh Giao Diện',
      badge: `${UI_CUSTOMIZATION_COUNT}`,
      icon: <Palette className="h-4 w-4 shrink-0" />,
    },
    { key: 'boards', label: 'Bàn Đấu & Lưng Bài', icon: <Layers className="h-4 w-4 shrink-0" /> },
    { key: 'audio', label: 'Gói Nhạc Nền', icon: <Music2 className="h-4 w-4 shrink-0" /> },
    { key: 'items', label: 'Vật Phẩm & Biểu Cảm', icon: <Gift className="h-4 w-4 shrink-0" /> },
  ];

  const pityPct = Math.min(100, Math.round((pityCount / 10) * 100));

  return (
    <section className="w-full max-w-7xl mx-auto px-3 sm:px-5 py-4 space-y-4 overflow-x-hidden">
      {/* Toast Notification (Top-Right, Highest Z-Index, Never Covered) */}
      {toast && (
        <div
          role="status"
          className={`fixed top-20 right-4 left-4 sm:left-auto sm:max-w-sm z-[90] flex items-center gap-2.5 rounded-2xl border px-4 py-3 text-sm font-bold shadow-2xl backdrop-blur-md ${
            toast.kind === 'error'
              ? 'border-rose-400/60 bg-rose-950/95 text-rose-100'
              : toast.kind === 'success'
                ? 'border-emerald-400/60 bg-emerald-950/95 text-emerald-100'
                : 'border-cyan-400/60 bg-slate-900/95 text-cyan-100'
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
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-slate-900/85 p-4">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-cyan-500/20 to-amber-500/20 border border-cyan-400/35 text-cyan-300">
            <ShoppingBag className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-lg sm:text-xl font-extrabold tracking-tight text-white">
                Cửa Hàng ELEMENTA
              </h1>
              {shopData?.x2_reward_event && (
                <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/50 bg-amber-400/15 px-2.5 py-0.5 text-[10px] font-black uppercase text-amber-300">
                  <Flame className="h-3 w-3" />
                  x2 Sự Kiện
                </span>
              )}
            </div>
            <p className="text-xs text-slate-400">
              Gói Bài Toàn Màn Hình · {PREBUILT_DECKS_18.length} Bộ Bài Dựng Sẵn · Skin &amp; FX · {UI_CUSTOMIZATION_COUNT} Mục Tùy Chỉnh Giao Diện
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 font-mono text-xs font-extrabold tabular-nums">
          <div
            title="ELC — Tiền phổ thông kiếm mỗi trận (1×)"
            className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-amber-200"
          >
            <Coins className="h-4 w-4 text-amber-300 shrink-0" />
            <span>{fmtNum(displayElc)}</span>
            <span className="text-[11px] text-amber-400">ELC</span>
          </div>
          <div
            title="ATM — Tinh thể cao cấp (1 ATM ≈ 10 ELC)"
            className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-500/35 bg-cyan-500/10 px-3 py-2 text-cyan-200"
          >
            <Atom className="h-4 w-4 text-cyan-300 shrink-0" />
            <span>{fmtNum(displayAtm)}</span>
            <span className="text-[11px] text-cyan-400">ATM</span>
          </div>
          {!user && onRequireAuth && (
            <button
              type="button"
              onClick={onRequireAuth}
              className="rounded-xl border border-cyan-400/40 bg-cyan-500/15 px-3 py-2 text-[11px] font-bold text-cyan-200 hover:bg-cyan-500/25 transition"
            >
              Đăng Nhập
            </button>
          )}
        </div>
      </div>

      {/* Unified 7-Section Navigation Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-slate-800 bg-slate-950/70 p-2">
        {sections.map((sec) => {
          const active = activeSection === sec.key;
          return (
            <button
              key={sec.key}
              type="button"
              onClick={() => {
                adaptiveAudio.playSfx('ui_click');
                setActiveSection(sec.key);
              }}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-extrabold transition ${
                active
                  ? 'bg-gradient-to-r from-cyan-400 to-sky-400 text-slate-950 shadow'
                  : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
              }`}
            >
              {sec.icon}
              <span>{sec.label}</span>
              {sec.badge && (
                <span
                  className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] font-black ${
                    active ? 'bg-slate-950/20 text-slate-950' : 'bg-slate-800 text-cyan-300'
                  }`}
                >
                  {sec.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* ==================================================================== */}
      {/* SECTION 1: GÓI BÀI (BOOSTER PACKS THEO HỆ + 3D OPENING)              */}
      {/* ==================================================================== */}
      {activeSection === 'packs' && (
        <div className="space-y-4">
          {/* Transparent Pity Banner */}
          <div className="rounded-2xl border border-amber-500/35 bg-gradient-to-r from-slate-900 via-amber-950/25 to-slate-900 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <ShieldCheck className="h-6 w-6 text-amber-400 shrink-0" />
              <div>
                <div className="text-sm font-extrabold text-white">
                  Hệ Thống Bảo Hiểm Minh Bạch & Đột Phá Nâng Hạng (Fake-out Upgrade)
                </div>
                <div className="text-xs text-slate-300">
                  Mỗi 10 lần mở chắc chắn nhận ≥1 thẻ <strong className="text-amber-300">Huyền Thoại / Thần Thoại</strong>. Thẻ trùng tự động quy đổi thành tinh thể <strong className="text-cyan-300">ATM</strong>.
                </div>
              </div>
            </div>
            <div className="min-w-[180px] space-y-1">
              <div className="flex items-center justify-between text-xs font-mono font-bold">
                <span className="text-slate-300">Pity Counter</span>
                <span className="text-amber-300">{pityCount}/10</span>
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-800">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-cyan-400 via-amber-400 to-rose-400 transition-all"
                  style={{ width: `${pityPct}%` }}
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {boosterPacks.map((pack) => {
              const rStyle = RARITY_STYLES[pack.rarity];
              return (
                <div
                  key={pack.displayId}
                  className={`flex flex-col justify-between rounded-2xl border ${rStyle.border} bg-gradient-to-b ${pack.gradient} p-4 shadow-xl`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-3">
                      <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-black ${rStyle.badge}`}>
                        {pack.badge_vi}
                      </span>
                      <span className="rounded-lg bg-slate-950/75 px-2 py-0.5 font-mono text-[11px] font-black text-amber-300">
                        {fmtNum(pack.price)} {pack.currency} / gói
                      </span>
                    </div>

                    <h3 className="text-base font-extrabold text-white">{pack.name_vi}</h3>
                    <p className="mt-1 text-xs text-slate-300">{pack.tag_vi}</p>

                    {/* Drop Rate Breakdown */}
                    <div className="mt-3 grid grid-cols-5 gap-1 rounded-xl bg-slate-950/70 p-2 text-center font-mono text-[10px] border border-white/10">
                      <div>
                        <div className="text-slate-400">C</div>
                        <div className="font-bold text-slate-200">{bpsToPct(pack.rates.common_bps)}</div>
                      </div>
                      <div>
                        <div className="text-sky-400">R</div>
                        <div className="font-bold text-sky-200">{bpsToPct(pack.rates.rare_bps)}</div>
                      </div>
                      <div>
                        <div className="text-fuchsia-400">E</div>
                        <div className="font-bold text-fuchsia-200">{bpsToPct(pack.rates.epic_bps)}</div>
                      </div>
                      <div>
                        <div className="text-amber-400">L</div>
                        <div className="font-bold text-amber-200">{bpsToPct(pack.rates.legendary_bps)}</div>
                      </div>
                      <div>
                        <div className="text-rose-400">M</div>
                        <div className="font-bold text-rose-200">{bpsToPct(pack.rates.mythic_bps)}</div>
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={busyId !== null}
                      onClick={() => void handleOpenPack(pack, 1)}
                      className="rounded-xl bg-gradient-to-r from-cyan-400 to-sky-400 px-3 py-2.5 text-xs font-black text-slate-950 hover:brightness-110 disabled:opacity-50 transition"
                    >
                      Mở x1 ({fmtNum(pack.price)})
                    </button>
                    <button
                      type="button"
                      disabled={busyId !== null}
                      onClick={() => void handleOpenPack(pack, 10)}
                      className="rounded-xl bg-gradient-to-r from-amber-400 to-orange-400 px-3 py-2.5 text-xs font-black text-slate-950 hover:brightness-110 disabled:opacity-50 transition"
                    >
                      Mở x10 (-10%)
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* SECTION 2: BỘ BÀI DỰNG SẴN (18 ARCHETYPE DECKS + 40-CARD PREVIEW)    */}
      {/* ==================================================================== */}
      {activeSection === 'decks' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {PREBUILT_DECKS_18.map((deck) => {
            const owned = Boolean(deck.isFreeStarter) || ownedSet.has(deck.id);
            const rStyle = RARITY_STYLES[deck.rarity];
            return (
              <div
                key={deck.id}
                className={`flex flex-col justify-between rounded-2xl border ${rStyle.border} bg-gradient-to-br ${deck.gradient} p-4 shadow-lg`}
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className={`rounded-full px-2.5 py-0.5 text-xs font-black ${rStyle.badge}`}>
                      {deck.archetype_vi}
                    </span>
                    <span className="rounded bg-slate-950/80 px-2 py-0.5 text-xs font-bold text-slate-300">
                      {deck.cardCount} lá · {deck.difficulty_vi}
                    </span>
                  </div>
                  <h3 className="text-base font-extrabold text-white">{deck.name_vi}</h3>
                  <div className="rounded-lg border border-cyan-400/25 bg-slate-950/65 px-2.5 py-1.5 font-mono text-xs text-cyan-200">
                    {deck.signatureEquation}
                  </div>
                  <p className="text-sm text-slate-300 leading-relaxed">{deck.description_vi}</p>
                  <div className="flex flex-wrap gap-1.5 pt-0.5">
                    {deck.keySymbols.map((sym) => (
                      <span
                        key={sym}
                        className="rounded-md border border-cyan-400/35 bg-slate-950/75 px-2 py-0.5 font-mono text-xs font-black text-cyan-200"
                      >
                        {sym}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="mt-4 pt-3 border-t border-white/10 space-y-2">
                  <button
                    type="button"
                    onClick={() => {
                      adaptiveAudio.playSfx('ui_click');
                      setPreviewDeck(deck);
                    }}
                    className="w-full min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-cyan-400/40 bg-slate-950/70 hover:bg-cyan-500/15 px-3 py-1.5 text-xs font-bold text-cyan-200 transition"
                  >
                    <Eye className="h-4 w-4" />
                    <span>Xem 40 lá &amp; Combo chủ đạo</span>
                  </button>

                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-sm font-black text-amber-300">
                      {owned ? 'Đã Sở Hữu' : `${fmtNum(deck.price)} ${deck.currency}`}
                    </span>
                    {owned ? (
                      <span className="inline-flex items-center gap-1 rounded-xl bg-emerald-500/20 border border-emerald-400/45 px-3 py-2 text-xs font-black text-emerald-300">
                        <Check className="h-4 w-4" />
                        Sẵn Sàng Dùng
                      </span>
                    ) : (
                      <button
                        type="button"
                        disabled={busyId === `buy:${deck.id}`}
                        onClick={() =>
                          void handlePurchaseGeneric({
                            id: deck.id,
                            name_vi: `Bộ Bài ${deck.name_vi}`,
                            currency: deck.currency,
                            price: deck.price,
                          })
                        }
                        className="min-h-[40px] rounded-xl bg-amber-400 px-3.5 py-2 text-xs font-black text-slate-950 hover:brightness-110 disabled:opacity-60 transition"
                      >
                        {busyId === `buy:${deck.id}` ? 'Đang mua...' : 'Mở Khóa Bộ Bài'}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ==================================================================== */}
      {/* SECTION 3: SKIN TƯỚNG & LÁ BÀI (WITH LIVE SIGNATURE FX PREVIEW)      */}
      {/* ==================================================================== */}
      {activeSection === 'skins' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {HERO_SKIN_OFFERS.map((skin) => {
            const owned = ownedSet.has(skin.id);
            const rStyle = RARITY_STYLES[skin.rarity];
            return (
              <div
                key={skin.id}
                className={`flex flex-col justify-between rounded-2xl border ${rStyle.border} bg-slate-900/90 p-4`}
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className={`rounded-full px-2 py-0.5 text-[10px] font-black ${rStyle.badge}`}>
                      {rStyle.label}
                    </span>
                    <span className="text-[10px] font-bold text-slate-400">{skin.kind}</span>
                  </div>

                  <div
                    className="flex h-28 items-center justify-center rounded-xl border border-white/10"
                    style={{
                      background: `radial-gradient(circle at 50% 45%, ${skin.accentColor}44, #090d16 74%)`,
                    }}
                  >
                    <div className="text-center">
                      <div
                        className="font-mono text-3xl font-black drop-shadow"
                        style={{ color: skin.accentColor }}
                      >
                        {skin.heroSymbol}
                      </div>
                      <div className="text-[10px] font-bold text-slate-300 mt-0.5">
                        {skin.heroName_vi}
                      </div>
                    </div>
                  </div>

                  <div>
                    <h3 className="text-sm font-extrabold text-white">{skin.skinName_vi}</h3>
                    <p className="mt-1 text-[11px] text-slate-400 leading-relaxed">
                      {skin.description_vi}
                    </p>
                  </div>
                </div>

                <div className="mt-3 space-y-2">
                  <button
                    type="button"
                    onClick={(e) => {
                      triggerFx(skin.fxPreviewId, {
                        x: e.clientX,
                        y: e.clientY,
                        inPixels: true,
                        intensity: 1.2,
                      });
                    }}
                    className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-cyan-400/45 bg-cyan-500/10 py-1.5 text-[11px] font-bold text-cyan-200 hover:bg-cyan-500/20 transition"
                  >
                    <Zap className="h-3.5 w-3.5" />
                    <span>Xem Thử Hiệu Ứng FX</span>
                  </button>

                  {owned ? (
                    <div className="rounded-xl bg-emerald-500/20 border border-emerald-400/40 py-2 text-center text-xs font-black text-emerald-300">
                      Đã Sở Hữu
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={busyId === `buy:${skin.id}`}
                      onClick={() =>
                        void handlePurchaseGeneric({
                          id: skin.id,
                          name_vi: skin.skinName_vi,
                          currency: skin.currency,
                          price: skin.price,
                        })
                      }
                      className="w-full rounded-xl bg-gradient-to-r from-amber-400 to-orange-400 py-2 text-xs font-black text-slate-950 hover:brightness-110 transition"
                    >
                      Mở Khóa · {fmtNum(skin.price)} {skin.currency}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ==================================================================== */}
      {/* SECTION 4: TÙY CHỈNH GIAO DIỆN (105 MỤC + LIVE PREVIEW + PAGINATION) */}
      {/* ==================================================================== */}
      {activeSection === 'customizations' && (
        <CustomizationBrowserPanel
          ownedSet={ownedSet}
          equippedMap={equippedMap}
          busyId={busyId}
          playerInitials={(user?.display_name ?? 'Na').slice(0, 2).toUpperCase()}
          onBuyItem={(item) =>
            void handlePurchaseGeneric({
              id: item.id,
              serverItemId: item.shopItemId,
              name_vi: item.name_vi,
              currency: item.currency,
              price: item.price,
            })
          }
          onEquipItem={(item) => void handleEquipCustomization(item)}
          onToast={pushToast}
        />
      )}

      {/* ==================================================================== */}
      {/* SECTION 5: BÀN ĐẤU 3D & LƯNG BÀI HOLOGRAM                            */}
      {/* ==================================================================== */}
      {activeSection === 'boards' && (
        <div className="space-y-5">
          {/* Interactive 3D Arena Stage Showcase */}
          <div className="relative h-60 w-full rounded-2xl border border-cyan-500/35 bg-slate-950 overflow-hidden">
            <TcgBoard3D
              themeId={boardStageTheme}
              summonPulseKey={boardPulseKey}
              summonColor="#38BDF8"
            />
            <div className="relative z-10 flex h-full flex-col justify-between p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="rounded-full bg-cyan-500/20 border border-cyan-400/40 px-2.5 py-0.5 text-[10px] font-black text-cyan-200">
                    XEM TRƯỚC SÂN ĐẤU 3D WEBGL2
                  </span>
                  <h2 className="mt-1 text-base font-extrabold text-white">
                    Bàn Đấu Hologram & Lưng Bài 3D
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    adaptiveAudio.playSfx('chain_link');
                    setBoardPulseKey((k) => k + 1);
                  }}
                  className="rounded-xl bg-cyan-400 px-3.5 py-2 text-xs font-black text-slate-950 hover:brightness-110 transition"
                >
                  Kích Hoạt Vòng Triệu Hồi
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {boardItems.slice(0, 6).map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => {
                      adaptiveAudio.playSfx('ui_click');
                      setBoardStageTheme(b.visualStyle.boardThemeId ?? b.id);
                      setBoardPulseKey((k) => k + 1);
                    }}
                    className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold backdrop-blur-sm ${
                      boardStageTheme === (b.visualStyle.boardThemeId ?? b.id)
                        ? 'border-cyan-400 bg-cyan-500/25 text-white'
                        : 'border-white/15 bg-slate-950/75 text-slate-300 hover:text-white'
                    }`}
                  >
                    {b.name_vi}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            {cardBackItems.slice(0, 10).map((cb) => {
              const owned = cb.isFreeStarter || ownedSet.has(cb.id) || ownedSet.has(cb.shopItemId);
              const equipped =
                equippedMap.card_back === cb.id || equippedMap.card_back === cb.shopItemId;
              return (
                <div
                  key={cb.id}
                  className="rounded-2xl border border-slate-800 bg-slate-900/90 p-3 flex flex-col justify-between gap-2.5"
                >
                  <VfxCard3D rarity={cb.rarity} className="aspect-[2/3] w-full">
                    <div
                      className="flex h-full w-full flex-col items-center justify-center p-2 text-center"
                      style={{ background: cb.previewGradient }}
                    >
                      <Atom className="h-9 w-9 mb-1" style={{ color: cb.accentColor }} />
                      <div className="text-[11px] font-black text-white leading-tight">
                        {cb.name_vi}
                      </div>
                      <span className="mt-1 font-mono text-[9px] text-slate-300">{cb.badge_vi}</span>
                    </div>
                  </VfxCard3D>
                  {owned ? (
                    <button
                      type="button"
                      disabled={equipped}
                      onClick={() => void handleEquipCustomization(cb)}
                      className={`w-full rounded-xl py-1.5 text-[11px] font-black ${
                        equipped
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40'
                          : 'bg-cyan-400 text-slate-950'
                      }`}
                    >
                      {equipped ? 'Đang Dùng' : 'Trang Bị'}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() =>
                        void handlePurchaseGeneric({
                          id: cb.id,
                          serverItemId: cb.shopItemId,
                          name_vi: cb.name_vi,
                          currency: cb.currency,
                          price: cb.price,
                        })
                      }
                      className="w-full rounded-xl bg-amber-400 py-1.5 text-[11px] font-black text-slate-950"
                    >
                      {fmtNum(cb.price)} {cb.currency}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* SECTION 6: GÓI NHẠC NỀN (LIVE PREVIEW & LOBBY TRACK EQUIP)           */}
      {/* ==================================================================== */}
      {activeSection === 'audio' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {LOBBY_BGM_TRACKS.map((track) => {
            const owned =
              track.isFreeStarter ||
              ownedSet.has(track.id) ||
              ownedSet.has(track.shopItemId);
            const equipped = activeLobbyTrackId === track.id;
            const previewing = previewTrackId === track.id;
            const rStyle = RARITY_STYLES[track.rarity];

            return (
              <div
                key={track.id}
                className={`rounded-2xl border ${rStyle.border} bg-slate-900/90 p-4 flex flex-col justify-between gap-3`}
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className={`rounded-full px-2 py-0.5 text-[10px] font-black ${rStyle.badge}`}>
                      {rStyle.label}
                    </span>
                    <span className="font-mono text-[11px] font-bold text-slate-400">
                      {track.bpm} BPM
                    </span>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-fuchsia-500/15 border border-fuchsia-400/35 text-fuchsia-300">
                      <Disc3 className={`h-6 w-6 ${previewing ? 'animate-spin' : ''}`} />
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-sm font-extrabold text-white truncate">{track.name_vi}</h3>
                      <p className="text-[11px] text-slate-400 truncate">{track.subtitle_vi}</p>
                    </div>
                  </div>
                  <div className="text-xs text-slate-300">Sắc thái: {track.mood_vi}</div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => handleTogglePreviewBgm(track)}
                    className={`inline-flex items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-bold transition ${
                      previewing
                        ? 'border-rose-400/60 bg-rose-500/15 text-rose-200'
                        : 'border-cyan-400/45 bg-cyan-500/10 text-cyan-200 hover:bg-cyan-500/20'
                    }`}
                  >
                    {previewing ? (
                      <>
                        <Square className="h-3.5 w-3.5 fill-current" />
                        <span>Dừng</span>
                      </>
                    ) : (
                      <>
                        <Play className="h-3.5 w-3.5 fill-current" />
                        <span>Nghe Thử</span>
                      </>
                    )}
                  </button>

                  {owned ? (
                    <button
                      type="button"
                      disabled={equipped}
                      onClick={() => handleEquipBgmTrack(track)}
                      className={`rounded-xl py-2 text-xs font-black ${
                        equipped
                          ? 'bg-emerald-500/20 border border-emerald-400/40 text-emerald-300'
                          : 'bg-cyan-400 text-slate-950 hover:brightness-110'
                      }`}
                    >
                      {equipped ? 'Nhạc Sảnh' : 'Đặt Nhạc Sảnh'}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() =>
                        void handlePurchaseGeneric({
                          id: track.id,
                          serverItemId: track.shopItemId,
                          name_vi: `Bản Nhạc ${track.name_vi}`,
                          currency: 'ELC',
                          price: track.priceElc,
                        })
                      }
                      className="rounded-xl bg-amber-400 py-2 text-xs font-black text-slate-950 hover:brightness-110"
                    >
                      {fmtNum(track.priceElc)} ELC
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ==================================================================== */}
      {/* SECTION 7: VẬT PHẨM & BIỂU CẢM                                       */}
      {/* ==================================================================== */}
      {activeSection === 'items' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {MISC_ITEMS_EMOTES.map((it) => {
            const isConsumable = it.id === 'item_shard_cache_500';
            const owned = !isConsumable && ownedSet.has(it.id);
            const rStyle = RARITY_STYLES[it.rarity];
            return (
              <div
                key={it.id}
                className={`rounded-2xl border ${rStyle.border} bg-slate-900/90 p-4 flex flex-col justify-between gap-3`}
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className={`rounded-full px-2 py-0.5 text-[10px] font-black ${rStyle.badge}`}>
                      {it.kind_vi}
                    </span>
                    <span
                      className="rounded-md bg-slate-950 px-2 py-0.5 font-mono text-[10px] font-bold"
                      style={{ color: it.accentColor }}
                    >
                      {it.badge_vi}
                    </span>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <Crown className="h-5 w-5 shrink-0" style={{ color: it.accentColor }} />
                    <h3 className="text-sm font-extrabold text-white">{it.name_vi}</h3>
                  </div>
                  <p className="text-xs text-slate-400 leading-relaxed">{it.description_vi}</p>
                </div>

                {owned ? (
                  <div className="rounded-xl bg-emerald-500/20 border border-emerald-400/40 py-2 text-center text-xs font-black text-emerald-300">
                    Đã Sở Hữu
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={busyId === `buy:${it.id}`}
                    onClick={() =>
                      void handlePurchaseGeneric({
                        id: it.id,
                        name_vi: it.name_vi,
                        currency: it.currency,
                        price: it.price,
                        bonusDust: isConsumable ? 50 : 0,
                      })
                    }
                    className="w-full rounded-xl bg-gradient-to-r from-amber-400 to-orange-400 py-2 text-xs font-black text-slate-950 hover:brightness-110 transition"
                  >
                    Mua · {fmtNum(it.price)} {it.currency}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* 40-Card Prebuilt Deck Preview Modal */}
      {previewDeck && (
        <ModalPortal
          isOpen={true}
          onClose={() => setPreviewDeck(null)}
          ariaLabel="Xem 40 lá bộ bài mẫu"
          maxWidthClass="max-w-3xl"
        >
          {(() => {
            const cards40 = resolvePrebuiltDeck40Cards(previewDeck);
            const grouped = new Map<string, { card: (typeof cards40)[number]; count: number }>();
            for (const c of cards40) {
              const ex = grouped.get(c.id);
              if (ex) ex.count += 1;
              else grouped.set(c.id, { card: c, count: 1 });
            }
            const owned = Boolean(previewDeck.isFreeStarter) || ownedSet.has(previewDeck.id);
            return (
              <div className="rounded-2xl border border-slate-700 bg-slate-900 text-slate-100 p-5 sm:p-6 space-y-4 max-h-[86vh] flex flex-col">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <span className="text-xs font-black uppercase tracking-wider text-cyan-300">
                      {previewDeck.archetype_vi} · {cards40.length} lá chuẩn
                    </span>
                    <h2 className="text-xl sm:text-2xl font-black text-white mt-0.5">
                      {previewDeck.name_vi}
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPreviewDeck(null)}
                    className="min-w-[40px] min-h-[40px] rounded-xl border border-slate-700 bg-slate-950 hover:bg-slate-800 text-slate-300 flex items-center justify-center"
                    aria-label="Đóng xem bộ bài"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>

                <div className="rounded-xl border border-cyan-500/35 bg-slate-950/90 p-3.5 space-y-1.5">
                  <div className="font-mono text-sm font-black text-amber-300">
                    {previewDeck.signatureEquation}
                  </div>
                  <p className="text-sm text-slate-300 leading-relaxed">
                    <strong className="text-cyan-300">Combo chủ đạo:</strong> {previewDeck.comboGuide_vi}
                  </p>
                </div>

                <div className="flex-1 overflow-y-auto pr-1 grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {Array.from(grouped.values()).map(({ card, count }) => (
                    <div
                      key={card.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950/80 px-3 py-2"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-black text-cyan-300 bg-cyan-500/15 border border-cyan-400/35 rounded px-1.5 py-0.5">
                            {card.chemicalFormula || card.id}
                          </span>
                          <span className="text-sm font-bold text-white truncate">{card.name}</span>
                        </div>
                        <div className="text-xs text-slate-400 mt-0.5">
                          {card.cardType}
                          {card.atk != null ? ` · ATK ${card.atk} / DEF ${card.def ?? 0}` : ''}
                        </div>
                      </div>
                      <span className="font-mono text-sm font-black text-amber-300 shrink-0">
                        x{count}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="pt-3 border-t border-slate-800 flex flex-wrap items-center justify-between gap-3">
                  <span className="font-mono text-base font-black text-amber-300">
                    {owned ? 'Đã Sở Hữu' : `${fmtNum(previewDeck.price)} ${previewDeck.currency}`}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setPreviewDeck(null)}
                      className="min-h-[44px] px-4 rounded-xl border border-slate-700 bg-slate-800 hover:bg-slate-700 text-sm font-bold text-slate-200"
                    >
                      Đóng
                    </button>
                    {!owned && (
                      <button
                        type="button"
                        disabled={busyId === `buy:${previewDeck.id}`}
                        onClick={() => {
                          const target = previewDeck;
                          void handlePurchaseGeneric({
                            id: target.id,
                            name_vi: `Bộ Bài ${target.name_vi}`,
                            currency: target.currency,
                            price: target.price,
                          });
                        }}
                        className="min-h-[44px] px-5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-sm font-black transition"
                      >
                        Mở Khóa Ngay ({fmtNum(previewDeck.price)} {previewDeck.currency})
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })()}
        </ModalPortal>
      )}
    </section>
  );
};

export default CosmeticShopV4Tab;
