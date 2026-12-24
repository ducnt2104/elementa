// ELEMENTA v4.5 Deck Builder & Atom Dust Crafting Workshop
// Supports Yu-Gi-Oh! Standard (40–60 Main + 0–15 Extra) & Speed Duel (20–30 Main + 0–15 Extra),
// <5ms WASM fuzzy search, 4 1-Click Preset Decks, Craft/Disenchant Atom Dust, & IndexedDB auto-save.

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Search,
  Sparkles,
  Hammer,
  Flame,
  Radiation,
  Shield,
  Snowflake,
  Layers,
  Save,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  Plus,
  Minus,
  Zap,
  X,
  FolderOpen,
} from 'lucide-react';
import rustApiClient, {
  RustApiError,
  type PublicUser,
  type SavedDeck,
} from '../../services/rustApiClient';
import wasmBridge, {
  type CardKind,
  type CardRarity,
  type CorePresetDeck,
  type CoreTcgCard,
  type ElementFamily,
} from '../../services/wasmBridge';
import {
  loadDeckDraft,
  saveDeckDraft,
  type DeckFormatMode,
} from '../../storage/deckDraftIdb';
import { VfxCard3D } from '../../vfx/VfxCard3D';
import { soundManagerV4 } from '../../vfx/soundManagerV4';

export interface DeckCraftV4TabProps {
  onNavigate?: (tab: string) => void;
  onDeckSaved?: (deck: {
    id: string;
    name: string;
    format: DeckFormatMode;
    mainCardIds: string[];
    extraCardIds: string[];
  }) => void;
}

type KindFilter = 'ALL' | 'ELEMENT' | 'SPELL' | 'FIELD_TRAP' | 'EXTRA';

interface DustEconomyRate {
  craft: number;
  disenchant: number;
  label_vi: string;
  pillClass: string;
}

const DUST_RATES: Record<CardRarity, DustEconomyRate> = {
  Common: {
    craft: 40,
    disenchant: 10,
    label_vi: 'Thường',
    pillClass: 'bg-slate-700 text-slate-200',
  },
  Rare: {
    craft: 100,
    disenchant: 25,
    label_vi: 'Hiếm',
    pillClass: 'bg-sky-500/25 text-sky-300 border border-sky-400/50',
  },
  Epic: {
    craft: 400,
    disenchant: 100,
    label_vi: 'Sử Thi',
    pillClass: 'bg-fuchsia-500/25 text-fuchsia-300 border border-fuchsia-400/50',
  },
  Legendary: {
    craft: 1600,
    disenchant: 400,
    label_vi: 'Huyền Thoại',
    pillClass: 'bg-amber-500/25 text-amber-300 border border-amber-400/60',
  },
  MythicIsotope: {
    craft: 3200,
    disenchant: 800,
    label_vi: 'Thần Thoại',
    pillClass: 'bg-rose-500/25 text-rose-300 border border-rose-400/60',
  },
};

const FAMILY_OPTIONS: ReadonlyArray<{ value: ElementFamily | 'ALL'; label: string }> = [
  { value: 'ALL', label: 'Mọi Nhóm' },
  { value: 'AlkaliMetal', label: 'Kiềm IA' },
  { value: 'AlkalineEarth', label: 'Kiềm Thổ IIA' },
  { value: 'TransitionMetal', label: 'Chuyển Tiếp' },
  { value: 'PostTransition', label: 'Sau C.Tiếp' },
  { value: 'Metalloid', label: 'Á Kim' },
  { value: 'Nonmetal', label: 'Phi Kim' },
  { value: 'Halogen', label: 'Halogen' },
  { value: 'NobleGas', label: 'Khí Hiếm' },
  { value: 'Lanthanide', label: 'Lantan' },
  { value: 'Actinide', label: 'Actini' },
];

const RARITY_OPTIONS: ReadonlyArray<{ value: CardRarity | 'ALL'; label: string }> = [
  { value: 'ALL', label: 'Mọi Hạng' },
  { value: 'Common', label: 'Thường' },
  { value: 'Rare', label: 'Hiếm' },
  { value: 'Epic', label: 'Sử Thi' },
  { value: 'Legendary', label: 'Huyền Thoại' },
  { value: 'MythicIsotope', label: 'Thần Thoại' },
];

const KIND_TABS: ReadonlyArray<{ value: KindFilter; label: string }> = [
  { value: 'ALL', label: 'Tất Cả' },
  { value: 'ELEMENT', label: 'Nguyên Tố' },
  { value: 'SPELL', label: 'Phép & Hợp Chất' },
  { value: 'FIELD_TRAP', label: 'Sân & Bẫy' },
  { value: 'EXTRA', label: 'Extra Deck' },
];

const FORMAT_RULES: Record<
  DeckFormatMode,
  { label: string; minMain: number; maxMain: number; maxExtra: number; maxCopies: number }
> = {
  standard: {
    label: 'Chuẩn 40–60',
    minMain: 40,
    maxMain: 60,
    maxExtra: 15,
    maxCopies: 3,
  },
  speed_duel: {
    label: 'Tốc Chiến 20–30',
    minMain: 20,
    maxMain: 30,
    maxExtra: 15,
    maxCopies: 3,
  },
};

const PRESET_UI_META: Record<
  string,
  { title: string; accent: string; Icon: React.ComponentType<{ className?: string }> }
> = {
  deck_alkali_water_burst: {
    title: 'Bùng Nổ Kiềm–Nước',
    accent: 'border-amber-400/60 bg-amber-500/10 text-amber-200 hover:bg-amber-500/20',
    Icon: Flame,
  },
  deck_nuclear_radioactive: {
    title: 'Phóng Xạ Hạt Nhân',
    accent: 'border-lime-400/60 bg-lime-500/10 text-lime-200 hover:bg-lime-500/20',
    Icon: Radiation,
  },
  deck_transition_fortress: {
    title: 'Pháo Đài Kim Loại',
    accent: 'border-sky-400/60 bg-sky-500/10 text-sky-200 hover:bg-sky-500/20',
    Icon: Shield,
  },
  deck_noble_gas_control: {
    title: 'Khí Hiếm Kiểm Soát',
    accent: 'border-violet-400/60 bg-violet-500/10 text-violet-200 hover:bg-violet-500/20',
    Icon: Snowflake,
  },
};

const ACTIVE_DRAFT_ID = 'active_draft';

function atomicNumberToPeriod(z: number | null | undefined): number | null {
  if (!z || z < 1 || z > 118) return null;
  if (z <= 2) return 1;
  if (z <= 10) return 2;
  if (z <= 18) return 3;
  if (z <= 36) return 4;
  if (z <= 54) return 5;
  if (z <= 86) return 6;
  return 7;
}

function stripVietnameseDiacritics(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase();
}

function isExtraDeckCard(card: CoreTcgCard): boolean {
  return card.kind === 'FusionBoss';
}

function getKindBadgeVi(kind: CardKind): string {
  switch (kind) {
    case 'ElementUnit':
      return 'Nguyên Tố';
    case 'SpellCompound':
      return 'Phép';
    case 'FieldEnvironment':
      return 'Sân';
    case 'TrapCounter':
      return 'Bẫy';
    case 'FusionBoss':
      return 'Extra';
  }
}

export const DeckCraftV4Tab: React.FC<DeckCraftV4TabProps> = ({ onDeckSaved }) => {
  const [cards, setCards] = useState<CoreTcgCard[]>([]);
  const [presets, setPresets] = useState<CorePresetDeck[]>([]);
  const [savedDecks, setSavedDecks] = useState<SavedDeck[]>([]);
  const [user, setUser] = useState<PublicUser | null>(() => rustApiClient.getCachedUser());
  const [loading, setLoading] = useState(true);

  // Offline/local editable inventory shadow (synced automatically when `user` updates)
  const [localDust, setLocalDust] = useState<number>(user?.atom_dust ?? 400);
  const [localOwnedCards, setLocalOwnedCards] = useState<Record<string, number>>(
    user?.owned_cards ?? {},
  );

  // Active Deck Builder State
  const [deckId, setDeckId] = useState<string | undefined>(undefined);
  const [deckName, setDeckName] = useState('Bộ Bài Nguyên Tố #1');
  const [format, setFormat] = useState<DeckFormatMode>('standard');
  const [mainCardIds, setMainCardIds] = useState<string[]>([]);
  const [extraCardIds, setExtraCardIds] = useState<string[]>([]);
  const [draftStatus, setDraftStatus] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [mobileView, setMobileView] = useState<'catalog' | 'deck'>('catalog');

  // Filter State
  const [searchQuery, setSearchQuery] = useState('');
  const [wasmMatchIds, setWasmMatchIds] = useState<Set<string> | null>(null);
  const [kindFilter, setKindFilter] = useState<KindFilter>('ALL');
  const [familyFilter, setFamilyFilter] = useState<ElementFamily | 'ALL'>('ALL');
  const [periodFilter, setPeriodFilter] = useState<number | 'ALL'>('ALL');
  const [rarityFilter, setRarityFilter] = useState<CardRarity | 'ALL'>('ALL');

  // Inspect / Craft Modal + Toast
  const [selectedCard, setSelectedCard] = useState<CoreTcgCard | null>(null);
  const [busyAction, setBusyAction] = useState(false);
  const [toast, setToast] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const hydratedDraftRef = useRef(false);

  const showToast = useCallback((kind: 'ok' | 'err', text: string) => {
    setToast({ kind, text });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2600);
    return () => clearTimeout(t);
  }, [toast]);

  // Subscribe to rustApiClient user state
  useEffect(() => {
    const unsub = rustApiClient.subscribeUser((u) => {
      setUser(u);
      if (u) {
        setLocalDust(u.atom_dust);
        setLocalOwnedCards({ ...u.owned_cards });
      }
    });
    return unsub;
  }, []);

  // Load cards, presets, saved decks & IndexedDB draft
  useEffect(() => {
    let alive = true;
    (async () => {
      setLoading(true);
      try {
        const [cardsRes, presetsRes, draft] = await Promise.all([
          rustApiClient.getCards(),
          rustApiClient.getPresetDecks(),
          loadDeckDraft(ACTIVE_DRAFT_ID),
        ]);
        if (!alive) return;

        setCards(cardsRes.cards);
        setPresets(presetsRes.presets);

        // Fetch server decks & profile if logged in
        if (rustApiClient.getToken()) {
          try {
            const [meRes, decksRes] = await Promise.all([
              rustApiClient.me(),
              rustApiClient.getDecks(),
            ]);
            if (alive) {
              setUser(meRes.user);
              setLocalDust(meRes.user.atom_dust);
              setLocalOwnedCards({ ...meRes.user.owned_cards });
              setSavedDecks(decksRes.decks);
            }
          } catch {
            // Keep offline/guest state gracefully
          }
        } else if (Object.keys(localOwnedCards).length === 0 && presetsRes.presets[0]) {
          // Seed offline guest inventory with starter preset copies so builder works immediately
          const starterOwned: Record<string, number> = {};
          for (const cid of presetsRes.presets[0].card_ids) {
            starterOwned[cid] = (starterOwned[cid] ?? 0) + 1;
          }
          setLocalOwnedCards(starterOwned);
        }

        if (draft) {
          setDeckName(draft.name);
          setFormat(draft.format);
          setMainCardIds(draft.mainCardIds);
          setExtraCardIds(draft.extraCardIds);
          setDraftStatus('saved');
        } else if (presetsRes.presets[0]) {
          const cardMap = new Map(cardsRes.cards.map((c) => [c.id, c]));
          const main: string[] = [];
          const extra: string[] = [];
          for (const cid of presetsRes.presets[0].card_ids) {
            const c = cardMap.get(cid);
            if (c && isExtraDeckCard(c)) extra.push(cid);
            else main.push(cid);
          }
          setDeckName(presetsRes.presets[0].name_vi);
          setFormat('speed_duel');
          setMainCardIds(main);
          setExtraCardIds(extra);
        }
      } catch {
        // Ignore unexpected fetch failure
      } finally {
        if (alive) {
          hydratedDraftRef.current = true;
          setLoading(false);
        }
      }
    })();

    return () => {
      alive = false;
    };
  }, []);

  // Auto-save deck draft to IndexedDB (300ms debounce)
  useEffect(() => {
    if (!hydratedDraftRef.current) return;
    setDraftStatus('saving');
    const timer = setTimeout(() => {
      void saveDeckDraft({
        id: ACTIVE_DRAFT_ID,
        name: deckName,
        format,
        mainCardIds,
        extraCardIds,
        updatedAt: Date.now(),
      }).then(() => setDraftStatus('saved'));
    }, 300);
    return () => clearTimeout(timer);
  }, [deckName, format, mainCardIds, extraCardIds]);

  // <5ms WASM fuzzy search integration
  useEffect(() => {
    const q = searchQuery.trim();
    if (!q) {
      setWasmMatchIds(null);
      return;
    }
    let alive = true;
    void wasmBridge
      .fuzzySearch(q, 100)
      .then((hits) => {
        if (!alive) return;
        const ids = new Set<string>();
        for (const h of hits) {
          if (h.domain === 'Card') ids.add(h.id);
        }
        setWasmMatchIds(ids);
      })
      .catch(() => {
        if (alive) setWasmMatchIds(null);
      });
    return () => {
      alive = false;
    };
  }, [searchQuery]);

  const cardById = useMemo(() => {
    const m = new Map<string, CoreTcgCard>();
    for (const c of cards) m.set(c.id, c);
    return m;
  }, [cards]);

  const deckCopyCounts = useMemo(() => {
    const map: Record<string, number> = {};
    for (const id of mainCardIds) map[id] = (map[id] ?? 0) + 1;
    for (const id of extraCardIds) map[id] = (map[id] ?? 0) + 1;
    return map;
  }, [mainCardIds, extraCardIds]);

  const ownedCards = user ? user.owned_cards : localOwnedCards;
  const atomDust = user ? user.atom_dust : localDust;

  const extraDuplicateCount = useMemo(() => {
    let total = 0;
    for (const count of Object.values(ownedCards)) {
      if (count > 3) total += count - 3;
    }
    return total;
  }, [ownedCards]);

  // Filtered catalog list
  const filteredCards = useMemo(() => {
    const qNorm = stripVietnameseDiacritics(searchQuery.trim());
    return cards.filter((card) => {
      if (kindFilter === 'ELEMENT' && card.kind !== 'ElementUnit') return false;
      if (kindFilter === 'SPELL' && card.kind !== 'SpellCompound') return false;
      if (
        kindFilter === 'FIELD_TRAP' &&
        card.kind !== 'FieldEnvironment' &&
        card.kind !== 'TrapCounter'
      ) {
        return false;
      }
      if (kindFilter === 'EXTRA' && !isExtraDeckCard(card)) return false;

      if (familyFilter !== 'ALL' && card.family !== familyFilter) return false;
      if (rarityFilter !== 'ALL' && card.rarity !== rarityFilter) return false;
      if (periodFilter !== 'ALL') {
        const p = atomicNumberToPeriod(card.atomic_number);
        if (p !== periodFilter) return false;
      }

      if (qNorm) {
        const wasmHit = wasmMatchIds?.has(card.id) ?? false;
        const textHit =
          stripVietnameseDiacritics(card.name_vi).includes(qNorm) ||
          stripVietnameseDiacritics(card.name_en).includes(qNorm) ||
          stripVietnameseDiacritics(card.symbol_or_formula).includes(qNorm) ||
          card.chemical_tag.toLowerCase().includes(qNorm);
        if (!wasmHit && !textHit) return false;
      }
      return true;
    });
  }, [cards, kindFilter, familyFilter, rarityFilter, periodFilter, searchQuery, wasmMatchIds]);

  // Deck Validation
  const rules = FORMAT_RULES[format];
  const validation = useMemo(() => {
    const mainCount = mainCardIds.length;
    const extraCount = extraCardIds.length;
    const overCopy = Object.entries(deckCopyCounts).find(([, n]) => n > rules.maxCopies);

    if (overCopy) {
      return { valid: false, label: `Tối đa ${rules.maxCopies} bản/lá` };
    }
    if (mainCount < rules.minMain) {
      return { valid: false, label: `Thiếu ${rules.minMain - mainCount} lá Main` };
    }
    if (mainCount > rules.maxMain) {
      return { valid: false, label: `Dư ${mainCount - rules.maxMain} lá Main` };
    }
    if (extraCount > rules.maxExtra) {
      return { valid: false, label: `Extra tối đa ${rules.maxExtra}` };
    }
    return { valid: true, label: 'Bộ Bài Hợp Lệ' };
  }, [mainCardIds.length, extraCardIds.length, deckCopyCounts, rules]);

  const addCardToDeck = useCallback(
    (card: CoreTcgCard) => {
      const inDeck = deckCopyCounts[card.id] ?? 0;
      if (inDeck >= rules.maxCopies) {
        showToast('err', `Tối đa ${rules.maxCopies} bản "${card.symbol_or_formula}"`);
        return;
      }
      if (isExtraDeckCard(card)) {
        if (extraCardIds.length >= rules.maxExtra) {
          showToast('err', `Extra Deck đầy (${rules.maxExtra}/${rules.maxExtra})`);
          return;
        }
        setExtraCardIds((prev) => [...prev, card.id]);
      } else {
        if (mainCardIds.length >= rules.maxMain) {
          showToast('err', `Main Deck đầy (${rules.maxMain}/${rules.maxMain})`);
          return;
        }
        setMainCardIds((prev) => [...prev, card.id]);
      }
      soundManagerV4.playSfx('card_place', 0.7);
    },
    [deckCopyCounts, extraCardIds.length, mainCardIds.length, rules, showToast],
  );

  const removeCardFromDeck = useCallback((cardId: string, fromExtra: boolean) => {
    const setter = fromExtra ? setExtraCardIds : setMainCardIds;
    setter((prev) => {
      const idx = prev.lastIndexOf(cardId);
      if (idx === -1) return prev;
      const copy = [...prev];
      copy.splice(idx, 1);
      return copy;
    });
    soundManagerV4.playSfx('ui_click', 0.65);
  }, []);

  const loadPresetDeck = useCallback(
    (preset: CorePresetDeck) => {
      const main: string[] = [];
      const extra: string[] = [];
      for (const cid of preset.card_ids) {
        const card = cardById.get(cid);
        if (card && isExtraDeckCard(card)) extra.push(cid);
        else main.push(cid);
      }
      setDeckId(undefined);
      setDeckName(preset.name_vi);
      setFormat(main.length >= 40 ? 'standard' : 'speed_duel');
      setMainCardIds(main);
      setExtraCardIds(extra);
      soundManagerV4.playSfx('card_draw');
      showToast('ok', `Đã nạp "${preset.name_vi}"`);
    },
    [cardById, showToast],
  );

  const loadSavedDeck = useCallback(
    (deck: SavedDeck) => {
      const main: string[] = [];
      const extra: string[] = [];
      for (const cid of deck.card_ids) {
        const card = cardById.get(cid);
        if (card && isExtraDeckCard(card)) extra.push(cid);
        else main.push(cid);
      }
      setDeckId(deck.id);
      setDeckName(deck.name);
      setFormat(main.length >= 40 ? 'standard' : 'speed_duel');
      setMainCardIds(main);
      setExtraCardIds(extra);
      soundManagerV4.playSfx('card_draw');
    },
    [cardById],
  );

  const handleSaveDeck = useCallback(async () => {
    const trimmedName = deckName.trim() || 'Bộ Bài Mới';
    setBusyAction(true);
    try {
      await saveDeckDraft({
        id: ACTIVE_DRAFT_ID,
        name: trimmedName,
        format,
        mainCardIds,
        extraCardIds,
        updatedAt: Date.now(),
      });

      const combinedIds = [...mainCardIds, ...extraCardIds];
      let savedId = deckId ?? `local_${Date.now()}`;

      if (rustApiClient.getToken()) {
        try {
          const res = await rustApiClient.saveDeck(trimmedName, combinedIds, deckId);
          setSavedDecks(res.decks);
          setDeckId(res.deck.id);
          savedId = res.deck.id;
          showToast('ok', 'Đã lưu & đồng bộ Server!');
        } catch (err) {
          const msg =
            err instanceof RustApiError && err.code === 'INVALID_DECK_SIZE'
              ? 'Đã lưu nháp IDB (Server yêu cầu 30 lá chuẩn v4.0)'
              : err instanceof RustApiError
                ? `Lưu nháp IDB (${err.message})`
                : 'Đã lưu nháp cục bộ (IDB)';
          showToast('ok', msg);
        }
      } else {
        showToast('ok', 'Đã lưu nháp cục bộ (IDB)');
      }

      soundManagerV4.playSfx('coin_drop', 0.8);
      onDeckSaved?.({
        id: savedId,
        name: trimmedName,
        format,
        mainCardIds,
        extraCardIds,
      });
    } finally {
      setBusyAction(false);
    }
  }, [deckId, deckName, format, mainCardIds, extraCardIds, onDeckSaved, showToast]);

  const handleCraftCard = useCallback(
    async (card: CoreTcgCard) => {
      const rate = DUST_RATES[card.rarity];
      if (atomDust < rate.craft) {
        showToast('err', `Cần ${rate.craft} Bụi Nguyên Tử`);
        return;
      }
      setBusyAction(true);
      try {
        if (rustApiClient.getToken()) {
          await rustApiClient.craftCard(card.id);
        } else {
          setLocalDust((d) => Math.max(0, d - rate.craft));
          setLocalOwnedCards((prev) => ({ ...prev, [card.id]: (prev[card.id] ?? 0) + 1 }));
        }
        soundManagerV4.playSfx('rank_up', 0.75);
        showToast('ok', `Chế tác +1 ${card.symbol_or_formula}`);
      } catch (err) {
        showToast('err', err instanceof Error ? err.message : 'Chế tác thất bại');
      } finally {
        setBusyAction(false);
      }
    },
    [atomDust, showToast],
  );

  const handleDisenchantCard = useCallback(
    async (card: CoreTcgCard, qty = 1) => {
      const owned = ownedCards[card.id] ?? 0;
      if (owned < qty) {
        showToast('err', 'Không đủ bản sao để phá tách');
        return;
      }
      const rate = DUST_RATES[card.rarity];
      setBusyAction(true);
      try {
        if (rustApiClient.getToken()) {
          await rustApiClient.disenchantCard(card.id, qty);
        } else {
          setLocalDust((d) => d + rate.disenchant * qty);
          setLocalOwnedCards((prev) => {
            const next = { ...prev };
            const rem = (next[card.id] ?? 0) - qty;
            if (rem <= 0) delete next[card.id];
            else next[card.id] = rem;
            return next;
          });
        }
        soundManagerV4.playSfx('coin_drop');
        showToast('ok', `Phá tách +${rate.disenchant * qty} Bụi`);
      } catch (err) {
        showToast('err', err instanceof Error ? err.message : 'Phá tách thất bại');
      } finally {
        setBusyAction(false);
      }
    },
    [ownedCards, showToast],
  );

  const handleBulkDisenchantDuplicates = useCallback(async () => {
    const extras = Object.entries(ownedCards).filter(([, count]) => count > 3);
    if (extras.length === 0) {
      showToast('err', 'Không có thẻ dư (>3 bản)');
      return;
    }
    setBusyAction(true);
    let totalDust = 0;
    try {
      for (const [cid, count] of extras) {
        const qty = count - 3;
        const card = cardById.get(cid);
        if (!card) continue;
        if (rustApiClient.getToken()) {
          const res = await rustApiClient.disenchantCard(cid, qty);
          totalDust += res.dust_gained;
        } else {
          const gain = DUST_RATES[card.rarity].disenchant * qty;
          totalDust += gain;
          setLocalDust((d) => d + gain);
          setLocalOwnedCards((prev) => ({ ...prev, [cid]: 3 }));
        }
      }
      soundManagerV4.playSfx('coin_drop');
      showToast('ok', `Tách trùng +${totalDust} Bụi!`);
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Tách trùng thất bại');
    } finally {
      setBusyAction(false);
    }
  }, [ownedCards, cardById, showToast]);

  // Grouped deck lists for sidebar
  const groupedMain = useMemo(() => {
    const counts = new Map<string, number>();
    for (const id of mainCardIds) counts.set(id, (counts.get(id) ?? 0) + 1);
    return Array.from(counts.entries())
      .map(([id, qty]) => ({ card: cardById.get(id), id, qty }))
      .sort((a, b) => (a.card?.electron_cost ?? 0) - (b.card?.electron_cost ?? 0));
  }, [mainCardIds, cardById]);

  const groupedExtra = useMemo(() => {
    const counts = new Map<string, number>();
    for (const id of extraCardIds) counts.set(id, (counts.get(id) ?? 0) + 1);
    return Array.from(counts.entries()).map(([id, qty]) => ({
      card: cardById.get(id),
      id,
      qty,
    }));
  }, [extraCardIds, cardById]);

  return (
    <div className="w-full max-w-7xl mx-auto px-2.5 sm:px-4 py-3 sm:py-5 overflow-x-hidden">
      {/* Top Bar: Title + Atom Dust + Bulk Disenchant + Mobile View Switch */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-slate-800 bg-slate-900/90 px-3.5 py-3 mb-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-cyan-500/15 border border-cyan-400/40 text-cyan-300">
            <Layers className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h1 className="truncate text-base sm:text-lg font-black text-white">
              Bộ Bài & Chế Tác
            </h1>
            <div className="flex items-center gap-2 text-[11px] font-semibold text-slate-400">
              <span>{cards.length} Thẻ</span>
              <span>•</span>
              <span className={draftStatus === 'saved' ? 'text-emerald-400' : 'text-amber-300'}>
                {draftStatus === 'saving' ? 'Đang lưu nháp...' : 'Nháp IDB ✓'}
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Atom Dust Balance */}
          <div className="inline-flex items-center gap-1.5 rounded-xl border border-fuchsia-400/40 bg-fuchsia-500/15 px-3 py-1.5">
            <Sparkles className="h-4 w-4 text-fuchsia-300" />
            <span className="font-mono text-sm font-black text-fuchsia-200">
              {atomDust.toLocaleString()}
            </span>
            <span className="text-[11px] font-bold text-fuchsia-300/80">Bụi</span>
          </div>

          {/* 1-Click Bulk Disenchant Duplicates */}
          <button
            type="button"
            disabled={busyAction || extraDuplicateCount === 0}
            onClick={() => void handleBulkDisenchantDuplicates()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/50 bg-amber-500/15 px-3 py-1.5 text-xs font-extrabold text-amber-200 hover:bg-amber-500/25 disabled:opacity-40 transition"
          >
            <Hammer className="h-3.5 w-3.5" />
            Tách Trùng ({extraDuplicateCount})
          </button>
        </div>
      </div>

      {/* 4 Preset Decks 1-Click Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 mb-3">
        {presets.slice(0, 4).map((preset) => {
          const meta = PRESET_UI_META[preset.id] ?? {
            title: preset.name_vi,
            accent: 'border-cyan-400/50 bg-cyan-500/10 text-cyan-200 hover:bg-cyan-500/20',
            Icon: Sparkles,
          };
          const Icon = meta.Icon;
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => loadPresetDeck(preset)}
              className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-left transition active:scale-95 ${meta.accent}`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <div className="min-w-0">
                <div className="truncate text-xs font-black">{meta.title}</div>
                <div className="text-[10px] opacity-80 font-mono">
                  {preset.card_ids.length} lá • 1-Click
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Mobile Tab Switcher (Catalog vs Active Deck) */}
      <div className="grid grid-cols-2 gap-2 mb-3 lg:hidden">
        <button
          type="button"
          onClick={() => setMobileView('catalog')}
          className={`rounded-xl py-2 text-xs font-black transition ${
            mobileView === 'catalog'
              ? 'bg-cyan-500 text-slate-950'
              : 'bg-slate-900 border border-slate-800 text-slate-300'
          }`}
        >
          Kho Thẻ ({filteredCards.length})
        </button>
        <button
          type="button"
          onClick={() => setMobileView('deck')}
          className={`rounded-xl py-2 text-xs font-black transition ${
            mobileView === 'deck'
              ? 'bg-amber-400 text-slate-950'
              : 'bg-slate-900 border border-slate-800 text-slate-300'
          }`}
        >
          Bộ Bài ({mainCardIds.length} + {extraCardIds.length})
        </button>
      </div>

      {/* Toast Feedback */}
      {toast && (
        <div
          className={`mb-3 flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-bold ${
            toast.kind === 'ok'
              ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-200'
              : 'border-rose-400/50 bg-rose-500/15 text-rose-200'
          }`}
        >
          {toast.kind === 'ok' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <AlertTriangle className="h-4 w-4 shrink-0" />
          )}
          <span>{toast.text}</span>
        </div>
      )}

      {/* Main Split Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-start">
        {/* LEFT: CATALOG & FILTERS (8 cols on desktop) */}
        <section
          className={`lg:col-span-8 space-y-3 ${
            mobileView === 'deck' ? 'hidden lg:block' : 'block'
          }`}
        >
          {/* Search + Kind Tabs + Dropdown Filters */}
          <div className="rounded-2xl border border-slate-800 bg-slate-900/85 p-3 space-y-2.5">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm Na, H2O, Nhiệt Nhôm, Kết Tủa..."
                className="w-full rounded-xl border border-slate-700 bg-slate-950 py-2 pl-9 pr-9 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Xóa tìm kiếm"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            {/* Kind Filter Pills */}
            <div className="flex flex-wrap gap-1.5">
              {KIND_TABS.map((tab) => (
                <button
                  key={tab.value}
                  type="button"
                  onClick={() => setKindFilter(tab.value)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-extrabold transition ${
                    kindFilter === tab.value
                      ? 'bg-cyan-500 text-slate-950'
                      : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Family / Period / Rarity Selects */}
            <div className="grid grid-cols-3 gap-2">
              <select
                aria-label="Nhóm nguyên tố"
                value={familyFilter}
                onChange={(e) => setFamilyFilter(e.target.value as ElementFamily | 'ALL')}
                className="rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 text-xs font-semibold text-slate-200 focus:border-cyan-400 focus:outline-none"
              >
                {FAMILY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>

              <select
                aria-label="Chu kỳ"
                value={periodFilter}
                onChange={(e) =>
                  setPeriodFilter(e.target.value === 'ALL' ? 'ALL' : Number(e.target.value))
                }
                className="rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 text-xs font-semibold text-slate-200 focus:border-cyan-400 focus:outline-none"
              >
                <option value="ALL">Mọi Chu Kỳ</option>
                {[1, 2, 3, 4, 5, 6, 7].map((p) => (
                  <option key={p} value={p}>
                    Chu kỳ {p}
                  </option>
                ))}
              </select>

              <select
                aria-label="Độ hiếm"
                value={rarityFilter}
                onChange={(e) => setRarityFilter(e.target.value as CardRarity | 'ALL')}
                className="rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 text-xs font-semibold text-slate-200 focus:border-cyan-400 focus:outline-none"
              >
                {RARITY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Card Catalog Grid */}
          {loading ? (
            <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-8 text-center text-sm font-bold text-slate-400">
              Đang nạp kho thẻ...
            </div>
          ) : filteredCards.length === 0 ? (
            <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-8 text-center text-sm font-bold text-slate-400">
              Không tìm thấy thẻ phù hợp
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5 max-h-[68vh] overflow-y-auto pr-1">
              {filteredCards.map((card) => {
                const owned = ownedCards[card.id] ?? 0;
                const inDeck = deckCopyCounts[card.id] ?? 0;
                const rate = DUST_RATES[card.rarity];

                return (
                  <VfxCard3D
                    key={card.id}
                    rarity={card.rarity}
                    selected={inDeck > 0}
                    onClick={() => setSelectedCard(card)}
                    className="flex flex-col justify-between p-2.5 min-h-[168px]"
                  >
                    {/* Header: Kind + Cost */}
                    <div className="flex items-center justify-between gap-1">
                      <span className={`rounded px-1.5 py-0.5 text-[10px] font-extrabold ${rate.pillClass}`}>
                        {getKindBadgeVi(card.kind)}
                      </span>
                      <span className="inline-flex items-center gap-0.5 rounded bg-cyan-500/20 px-1.5 py-0.5 font-mono text-[10px] font-bold text-cyan-300">
                        <Zap className="h-2.5 w-2.5" />
                        {card.electron_cost}
                      </span>
                    </div>

                    {/* Center Symbol & Name */}
                    <div className="my-2 text-center">
                      <div className="font-mono text-xl font-black text-white leading-none">
                        {card.symbol_or_formula}
                      </div>
                      <div className="mt-1 line-clamp-1 text-[11px] font-bold text-slate-200">
                        {card.name_vi}
                      </div>
                      <div className="mt-0.5 flex items-center justify-center gap-2 font-mono text-[10px] font-bold">
                        <span className="text-rose-400">ATK {card.atk}</span>
                        <span className="text-emerald-400">HP {card.hp}</span>
                      </div>
                    </div>

                    {/* Bottom Owned + Quick Add */}
                    <div className="flex items-center justify-between gap-1 border-t border-slate-800/80 pt-1.5">
                      <span
                        className={`font-mono text-[10px] font-bold ${
                          owned > 0 ? 'text-emerald-300' : 'text-slate-500'
                        }`}
                      >
                        Kho ×{owned}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          addCardToDeck(card);
                        }}
                        className="inline-flex items-center gap-0.5 rounded-lg bg-cyan-500/20 border border-cyan-400/50 px-2 py-0.5 text-[10px] font-black text-cyan-200 hover:bg-cyan-500 hover:text-slate-950 transition"
                      >
                        <Plus className="h-3 w-3" />
                        {inDeck > 0 ? `${inDeck}/3` : 'Thêm'}
                      </button>
                    </div>
                  </VfxCard3D>
                );
              })}
            </div>
          )}
        </section>

        {/* RIGHT: ACTIVE DECK SIDEBAR (4 cols on desktop) */}
        <aside
          className={`lg:col-span-4 rounded-2xl border border-slate-800 bg-slate-900/90 p-3 space-y-3 ${
            mobileView === 'catalog' ? 'hidden lg:block' : 'block'
          }`}
        >
          {/* Format Mode Toggle */}
          <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-950 p-1">
            {(['standard', 'speed_duel'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setFormat(mode)}
                className={`rounded-lg py-1.5 text-xs font-black transition ${
                  format === mode
                    ? 'bg-cyan-500 text-slate-950'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {FORMAT_RULES[mode].label}
              </button>
            ))}
          </div>

          {/* Deck Name + Saved Picker */}
          <div className="space-y-2">
            <input
              type="text"
              maxLength={48}
              value={deckName}
              onChange={(e) => setDeckName(e.target.value)}
              placeholder="Tên bộ bài..."
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm font-bold text-white focus:border-cyan-400 focus:outline-none"
            />

            {savedDecks.length > 0 && (
              <div className="flex items-center gap-1.5">
                <FolderOpen className="h-4 w-4 text-slate-400 shrink-0" />
                <select
                  aria-label="Bộ bài đã lưu"
                  value={deckId ?? ''}
                  onChange={(e) => {
                    const found = savedDecks.find((d) => d.id === e.target.value);
                    if (found) loadSavedDeck(found);
                  }}
                  className="w-full rounded-lg border border-slate-800 bg-slate-950 px-2 py-1 text-xs font-semibold text-slate-300"
                >
                  <option value="">Chọn bộ đã lưu...</option>
                  {savedDecks.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name} ({d.card_ids.length} lá)
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {/* Live Validation Badges */}
          <div className="flex flex-wrap items-center justify-between gap-1.5 rounded-xl bg-slate-950/90 border border-slate-800 px-3 py-2">
            <div className="flex items-center gap-2 font-mono text-xs font-black">
              <span className="text-cyan-300">
                Main {mainCardIds.length}/{rules.minMain}–{rules.maxMain}
              </span>
              <span className="text-fuchsia-300">
                Extra {extraCardIds.length}/{rules.maxExtra}
              </span>
            </div>
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-black ${
                validation.valid
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/50'
                  : 'bg-amber-500/20 text-amber-300 border border-amber-400/50'
              }`}
            >
              {validation.valid ? (
                <CheckCircle2 className="h-3 w-3" />
              ) : (
                <AlertTriangle className="h-3 w-3" />
              )}
              {validation.label}
            </span>
          </div>

          {/* Main Deck List */}
          <div>
            <div className="mb-1.5 flex items-center justify-between text-[11px] font-black uppercase tracking-wider text-slate-400">
              <span>Main Deck ({mainCardIds.length})</span>
              <span>Tối đa 3/lá</span>
            </div>
            <div className="max-h-56 overflow-y-auto space-y-1 pr-1">
              {groupedMain.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-800 py-5 text-center text-xs text-slate-500">
                  Chạm +Thêm để xếp bài
                </div>
              ) : (
                groupedMain.map(({ id, card, qty }) => (
                  <div
                    key={id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-950/80 px-2.5 py-1.5"
                  >
                    <button
                      type="button"
                      onClick={() => card && setSelectedCard(card)}
                      className="flex items-center gap-2 min-w-0 text-left"
                    >
                      <span className="w-7 text-center rounded bg-cyan-500/20 font-mono text-[11px] font-black text-cyan-300">
                        {card?.electron_cost ?? 1}e
                      </span>
                      <span className="font-mono text-xs font-black text-white shrink-0">
                        {card?.symbol_or_formula ?? id}
                      </span>
                      <span className="truncate text-xs text-slate-300">
                        {card?.name_vi ?? id}
                      </span>
                    </button>
                    <div className="flex items-center gap-1 shrink-0">
                      <span className="font-mono text-xs font-black text-amber-300">×{qty}</span>
                      <button
                        type="button"
                        aria-label="Giảm 1 lá"
                        onClick={() => removeCardFromDeck(id, false)}
                        className="rounded bg-slate-800 p-1 text-slate-300 hover:bg-rose-500 hover:text-white transition"
                      >
                        <Minus className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Extra Deck List (Fusion / Synchro / Xyz) */}
          <div>
            <div className="mb-1.5 flex items-center justify-between text-[11px] font-black uppercase tracking-wider text-fuchsia-300">
              <span>Extra Deck ({extraCardIds.length}/{rules.maxExtra})</span>
              <span>Fusion • Synchro • Xyz</span>
            </div>
            <div className="max-h-32 overflow-y-auto space-y-1 pr-1">
              {groupedExtra.length === 0 ? (
                <div className="rounded-xl border border-dashed border-fuchsia-900/60 py-3 text-center text-[11px] text-slate-500">
                  Chọn thẻ Extra Deck (Hợp Chất Boss)
                </div>
              ) : (
                groupedExtra.map(({ id, card, qty }) => (
                  <div
                    key={id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-fuchsia-500/30 bg-fuchsia-950/20 px-2.5 py-1.5"
                  >
                    <button
                      type="button"
                      onClick={() => card && setSelectedCard(card)}
                      className="flex items-center gap-2 min-w-0 text-left"
                    >
                      <span className="font-mono text-xs font-black text-fuchsia-200 shrink-0">
                        {card?.symbol_or_formula ?? id}
                      </span>
                      <span className="truncate text-xs text-slate-200">
                        {card?.name_vi ?? id}
                      </span>
                    </button>
                    <div className="flex items-center gap-1 shrink-0">
                      <span className="font-mono text-xs font-black text-fuchsia-300">×{qty}</span>
                      <button
                        type="button"
                        aria-label="Bỏ khỏi Extra Deck"
                        onClick={() => removeCardFromDeck(id, true)}
                        className="rounded bg-slate-800 p-1 text-slate-300 hover:bg-rose-500 hover:text-white transition"
                      >
                        <Minus className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Save & Clear Actions */}
          <div className="grid grid-cols-3 gap-2 pt-1">
            <button
              type="button"
              disabled={busyAction}
              onClick={() => void handleSaveDeck()}
              className="col-span-2 inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-cyan-500 to-sky-400 px-4 py-2.5 text-xs font-black uppercase text-slate-950 shadow hover:brightness-110 disabled:opacity-50 transition"
            >
              <Save className="h-4 w-4" />
              Lưu Bộ Bài
            </button>
            <button
              type="button"
              onClick={() => {
                setMainCardIds([]);
                setExtraCardIds([]);
                soundManagerV4.playSfx('ui_click');
              }}
              className="inline-flex items-center justify-center gap-1 rounded-xl border border-slate-700 bg-slate-800 px-3 py-2.5 text-xs font-bold text-slate-300 hover:bg-rose-500/20 hover:text-rose-200 transition"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Xóa
            </button>
          </div>
        </aside>
      </div>

      {/* Card Detail & Craft / Disenchant Modal */}
      {selectedCard && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 backdrop-blur-sm p-3"
          role="dialog"
          aria-modal="true"
          onClick={() => setSelectedCard(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-slate-700 bg-slate-900 p-4 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <span className={`rounded-full px-2.5 py-0.5 text-xs font-black ${DUST_RATES[selectedCard.rarity].pillClass}`}>
                {DUST_RATES[selectedCard.rarity].label_vi} • {getKindBadgeVi(selectedCard.kind)}
              </span>
              <button
                type="button"
                aria-label="Đóng"
                onClick={() => setSelectedCard(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex items-center gap-4">
              <VfxCard3D rarity={selectedCard.rarity} className="w-32 shrink-0 aspect-[2/3] p-3">
                <div className="flex h-full flex-col justify-between text-center">
                  <div className="flex justify-between font-mono text-[11px] font-black text-cyan-300">
                    <span>{selectedCard.atomic_number ? `Z=${selectedCard.atomic_number}` : 'CHEM'}</span>
                    <span>{selectedCard.electron_cost}e</span>
                  </div>
                  <div className="font-mono text-3xl font-black text-white">
                    {selectedCard.symbol_or_formula}
                  </div>
                  <div className="flex justify-between font-mono text-[11px] font-black">
                    <span className="text-rose-400">{selectedCard.atk}</span>
                    <span className="text-emerald-400">{selectedCard.hp}</span>
                  </div>
                </div>
              </VfxCard3D>

              <div className="min-w-0 flex-1 space-y-2">
                <h3 className="text-base font-black text-white leading-tight">
                  {selectedCard.name_vi}
                </h3>
                <div className="flex flex-wrap gap-1.5 font-mono text-[11px] font-bold">
                  <span className="rounded bg-slate-800 px-2 py-0.5 text-emerald-300">
                    Sở hữu ×{ownedCards[selectedCard.id] ?? 0}
                  </span>
                  <span className="rounded bg-slate-800 px-2 py-0.5 text-cyan-300">
                    Trong bộ {deckCopyCounts[selectedCard.id] ?? 0}/3
                  </span>
                  {selectedCard.fusion_materials.length > 0 && (
                    <span className="rounded bg-fuchsia-500/20 px-2 py-0.5 text-fuchsia-200">
                      {selectedCard.fusion_materials.join(' + ')}
                    </span>
                  )}
                </div>
                {selectedCard.passive_vi && (
                  <p className="text-xs text-slate-300 line-clamp-3 leading-snug">
                    {selectedCard.passive_vi}
                  </p>
                )}
              </div>
            </div>

            {/* Action Buttons: Add + Craft + Disenchant */}
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => addCardToDeck(selectedCard)}
                className="inline-flex items-center justify-center gap-1 rounded-xl bg-cyan-500 py-2 text-xs font-black text-slate-950 hover:bg-cyan-400 transition"
              >
                <Plus className="h-3.5 w-3.5" />
                Xếp Bộ
              </button>

              <button
                type="button"
                disabled={busyAction || atomDust < DUST_RATES[selectedCard.rarity].craft}
                onClick={() => void handleCraftCard(selectedCard)}
                className="inline-flex flex-col items-center justify-center rounded-xl border border-fuchsia-400/60 bg-fuchsia-500/20 py-1.5 text-[11px] font-black text-fuchsia-200 hover:bg-fuchsia-500/30 disabled:opacity-40 transition"
              >
                <span>Chế Tác</span>
                <span className="font-mono text-[10px]">
                  -{DUST_RATES[selectedCard.rarity].craft} Bụi
                </span>
              </button>

              <button
                type="button"
                disabled={busyAction || (ownedCards[selectedCard.id] ?? 0) <= 0}
                onClick={() => void handleDisenchantCard(selectedCard, 1)}
                className="inline-flex flex-col items-center justify-center rounded-xl border border-amber-400/60 bg-amber-500/20 py-1.5 text-[11px] font-black text-amber-200 hover:bg-amber-500/30 disabled:opacity-40 transition"
              >
                <span>Phá Tách</span>
                <span className="font-mono text-[10px]">
                  +{DUST_RATES[selectedCard.rarity].disenchant} Bụi
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default DeckCraftV4Tab;
