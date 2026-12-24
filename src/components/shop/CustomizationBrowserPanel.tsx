// Paginated UI Customization Browser (105 Items across 7 Categories) with Live Preview Panel
// Features: Category Tabs, Search input, Ownership/Rarity Filters, Live Preview Panel,
// and Numbered Pagination (< 1 2 3 ... N >) showing 12–16 compact items per page.

import React, { useEffect, useMemo, useState } from 'react';
import {
  Atom,
  Check,
  ChevronLeft,
  ChevronRight,
  Coins,
  Eye,
  Filter,
  Lock,
  RotateCcw,
  Search,
  Sparkles,
  Zap,
} from 'lucide-react';
import type { CardRarity } from '../../services/wasmBridge';
import {
  applyCustomization,
  CUSTOMIZATION_CATEGORIES,
  getActiveCustomizations,
  revertCustomizationPreview,
  UI_CUSTOMIZATIONS,
  type CustomizationCategory,
  type UiCustomizationItem,
} from '../../vfx/themeRegistry';
import { LivingAvatarFrame } from '../../vfx/LivingAvatarFrame';
import { VfxCard3D } from '../../vfx/VfxCard3D';
import { TcgBoard3D } from '../../vfx/ThreeSceneViews';
import { triggerFx } from '../../vfx/particleShaderEngine';
import { adaptiveAudio } from '../../vfx/soundManagerV4';

export interface CustomizationBrowserPanelProps {
  ownedSet: ReadonlySet<string>;
  equippedMap: Record<CustomizationCategory, string>;
  busyId: string | null;
  playerInitials?: string;
  onBuyItem: (item: UiCustomizationItem) => void;
  onEquipItem: (item: UiCustomizationItem) => void;
  onToast?: (kind: 'success' | 'error' | 'info', text: string) => void;
}

const RARITY_BADGE: Record<CardRarity, { label: string; cls: string }> = {
  Common: { label: 'Thường', cls: 'bg-slate-700 text-slate-200' },
  Rare: { label: 'Hiếm', cls: 'bg-sky-500/20 text-sky-300 border border-sky-400/40' },
  Epic: { label: 'Sử Thi', cls: 'bg-fuchsia-500/20 text-fuchsia-300 border border-fuchsia-400/40' },
  Legendary: { label: 'Huyền Thoại', cls: 'bg-amber-500/20 text-amber-300 border border-amber-400/45' },
  MythicIsotope: {
    label: 'Thần Thoại',
    cls: 'bg-gradient-to-r from-rose-500/30 to-cyan-400/30 text-rose-200 border border-rose-400/50',
  },
};

function fmtNum(n: number): string {
  return new Intl.NumberFormat('vi-VN').format(n);
}

/** Build numbered pagination list with ellipsis e.g. [1, 2, 3, '...', 9]. */
function buildPageNumbers(current: number, total: number): Array<number | 'ellipsis'> {
  if (total <= 7) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }
  const pages: Array<number | 'ellipsis'> = [1];
  const left = Math.max(2, current - 1);
  const right = Math.min(total - 1, current + 1);

  if (left > 2) pages.push('ellipsis');
  for (let p = left; p <= right; p++) pages.push(p);
  if (right < total - 1) pages.push('ellipsis');
  pages.push(total);
  return pages;
}

export const CustomizationBrowserPanel: React.FC<CustomizationBrowserPanelProps> = ({
  ownedSet,
  equippedMap,
  busyId,
  playerInitials = 'Na',
  onBuyItem,
  onEquipItem,
  onToast,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<CustomizationCategory | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [ownershipFilter, setOwnershipFilter] = useState<'all' | 'owned' | 'unowned'>('all');
  const [rarityFilter, setRarityFilter] = useState<CardRarity | 'all'>('all');
  const [pageSize, setPageSize] = useState<12 | 16>(12);
  const [page, setPage] = useState(1);

  const [selectedItem, setSelectedItem] = useState<UiCustomizationItem>(UI_CUSTOMIZATIONS[0]);
  const [appPreviewId, setAppPreviewId] = useState<string | null>(null);
  const [summonPulseKey, setSummonPulseKey] = useState(0);

  const isOwned = (item: UiCustomizationItem): boolean =>
    item.isFreeStarter || ownedSet.has(item.id) || ownedSet.has(item.shopItemId);

  const isEquipped = (item: UiCustomizationItem): boolean => {
    const active = equippedMap[item.category] ?? getActiveCustomizations()[item.category];
    return active === item.id || active === item.shopItemId;
  };

  // Category item counts
  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = { all: UI_CUSTOMIZATIONS.length };
    for (const c of CUSTOMIZATION_CATEGORIES) counts[c.id] = 0;
    for (const item of UI_CUSTOMIZATIONS) counts[item.category] = (counts[item.category] ?? 0) + 1;
    return counts;
  }, []);

  // Filtered list
  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return UI_CUSTOMIZATIONS.filter((item) => {
      if (selectedCategory !== 'all' && item.category !== selectedCategory) return false;
      if (rarityFilter !== 'all' && item.rarity !== rarityFilter) return false;
      if (ownershipFilter === 'owned' && !isOwned(item)) return false;
      if (ownershipFilter === 'unowned' && isOwned(item)) return false;
      if (q) {
        const hay = `${item.name_vi} ${item.badge_vi} ${item.description_vi} ${item.id}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [selectedCategory, searchQuery, ownershipFilter, rarityFilter, ownedSet]);

  const totalPages = Math.max(1, Math.ceil(filteredItems.length / pageSize));
  const safePage = Math.min(page, totalPages);

  useEffect(() => {
    setPage(1);
  }, [selectedCategory, searchQuery, ownershipFilter, rarityFilter, pageSize]);

  // Auto-revert temporary full-app preview on unmount
  useEffect(() => {
    return () => {
      revertCustomizationPreview();
    };
  }, []);

  const pageItems = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredItems.slice(start, start + pageSize);
  }, [filteredItems, safePage, pageSize]);

  const pageNumbers = useMemo(
    () => buildPageNumbers(safePage, totalPages),
    [safePage, totalPages],
  );

  const handleToggleAppPreview = (item: UiCustomizationItem) => {
    adaptiveAudio.playSfx('ui_click');
    if (appPreviewId === item.id) {
      revertCustomizationPreview();
      setAppPreviewId(null);
      onToast?.('info', 'Đã khôi phục giao diện đang trang bị.');
      return;
    }
    applyCustomization(item, { preview: true });
    setAppPreviewId(item.id);
    onToast?.('info', `Đang xem trước trực tiếp: ${item.name_vi} (chưa lưu)`);
  };

  const handleRevertPreview = () => {
    adaptiveAudio.playSfx('ui_click');
    revertCustomizationPreview();
    setAppPreviewId(null);
  };

  const selectedOwned = isOwned(selectedItem);
  const selectedEquipped = isEquipped(selectedItem);
  const selectedRarity = RARITY_BADGE[selectedItem.rarity];

  return (
    <div className="space-y-4">
      {/* Live App Preview Active Banner */}
      {appPreviewId && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-cyan-400/50 bg-cyan-500/15 px-4 py-2.5 text-xs">
          <div className="flex items-center gap-2 font-bold text-cyan-100">
            <Eye className="h-4 w-4 text-cyan-300 shrink-0" />
            <span>
              Đang áp dụng thử lên giao diện (chưa lưu):{' '}
              <strong className="text-white">
                {UI_CUSTOMIZATIONS.find((x) => x.id === appPreviewId)?.name_vi}
              </strong>
            </span>
          </div>
          <button
            type="button"
            onClick={handleRevertPreview}
            className="inline-flex items-center gap-1 rounded-lg border border-cyan-300/40 bg-slate-900/90 px-3 py-1 font-bold text-cyan-200 hover:bg-slate-800 transition"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Khôi Phục</span>
          </button>
        </div>
      )}

      {/* Category Pills Row (7 Categories + All) */}
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => {
            adaptiveAudio.playSfx('ui_click');
            setSelectedCategory('all');
          }}
          className={`rounded-xl border px-3 py-2 text-xs font-extrabold transition ${
            selectedCategory === 'all'
              ? 'border-cyan-400 bg-cyan-400 text-slate-950'
              : 'border-slate-700/80 bg-slate-900/80 text-slate-300 hover:border-slate-500 hover:text-white'
          }`}
        >
          Tất Cả ({categoryCounts.all})
        </button>
        {CUSTOMIZATION_CATEGORIES.map((cat) => {
          const active = selectedCategory === cat.id;
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => {
                adaptiveAudio.playSfx('ui_click');
                setSelectedCategory(cat.id);
              }}
              className={`rounded-xl border px-3 py-2 text-xs font-bold transition ${
                active
                  ? 'border-cyan-400 bg-cyan-500/20 text-white ring-1 ring-cyan-400'
                  : 'border-slate-800 bg-slate-900/75 text-slate-300 hover:border-slate-600 hover:text-white'
              }`}
            >
              <span>{cat.short_vi}</span>
              <span className="ml-1.5 font-mono text-[10px] opacity-80">
                {categoryCounts[cat.id]}
              </span>
            </button>
          );
        })}
      </div>

      {/* Search + Ownership + Rarity + Page Size Controls */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 rounded-2xl border border-slate-800 bg-slate-900/80 p-3">
        <div className="md:col-span-5 relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Tìm giao diện, khung avatar, bàn đấu, lưng bài..."
            className="w-full rounded-xl border border-slate-700 bg-slate-950 pl-9 pr-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
          />
        </div>

        <div className="md:col-span-3 flex items-center gap-1.5">
          <Filter className="h-3.5 w-3.5 text-slate-400 shrink-0" />
          <select
            aria-label="Lọc theo sở hữu"
            value={ownershipFilter}
            onChange={(e) => setOwnershipFilter(e.target.value as 'all' | 'owned' | 'unowned')}
            className="w-full rounded-xl border border-slate-700 bg-slate-950 px-2.5 py-2 text-xs font-bold text-slate-200 focus:border-cyan-400 focus:outline-none"
          >
            <option value="all">Sở hữu: Tất cả</option>
            <option value="owned">Đã sở hữu</option>
            <option value="unowned">Chưa sở hữu</option>
          </select>
        </div>

        <div className="md:col-span-2">
          <select
            aria-label="Lọc theo độ hiếm"
            value={rarityFilter}
            onChange={(e) => setRarityFilter(e.target.value as CardRarity | 'all')}
            className="w-full rounded-xl border border-slate-700 bg-slate-950 px-2.5 py-2 text-xs font-bold text-slate-200 focus:border-cyan-400 focus:outline-none"
          >
            <option value="all">Độ hiếm: Tất cả</option>
            <option value="Common">Thường</option>
            <option value="Rare">Hiếm</option>
            <option value="Epic">Sử Thi</option>
            <option value="Legendary">Huyền Thoại</option>
            <option value="MythicIsotope">Thần Thoại</option>
          </select>
        </div>

        <div className="md:col-span-2 flex items-center justify-end gap-1.5">
          <span className="text-[11px] font-semibold text-slate-400">Hiển thị:</span>
          {([12, 16] as const).map((sz) => (
            <button
              key={sz}
              type="button"
              onClick={() => setPageSize(sz)}
              className={`rounded-lg px-2.5 py-1.5 font-mono text-xs font-bold border ${
                pageSize === sz
                  ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                  : 'border-slate-700 bg-slate-950 text-slate-400 hover:text-white'
              }`}
            >
              {sz}
            </button>
          ))}
        </div>
      </div>

      {/* Main Split: Live Preview Panel + Compact Paginated Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* LIVE PREVIEW PANEL (4 cols on desktop) */}
        <aside className="lg:col-span-4 rounded-2xl border border-slate-700/80 bg-slate-900/95 p-4 space-y-3.5 lg:sticky lg:top-20">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-cyan-400">
                <Eye className="h-3.5 w-3.5" />
                <span>Xem Trước Trực Tiếp</span>
              </div>
              <h3 className="mt-0.5 text-base font-extrabold text-white truncate">
                {selectedItem.name_vi}
              </h3>
            </div>
            <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-extrabold ${selectedRarity.cls}`}>
              {selectedRarity.label}
            </span>
          </div>

          {/* Dynamic Category Live Visual Renderer */}
          <div
            className="relative h-52 w-full rounded-xl overflow-hidden border"
            style={{
              background: selectedItem.previewGradient,
              borderColor: `${selectedItem.accentColor}66`,
              boxShadow: `0 0 28px ${selectedItem.accentColor}26`,
            }}
          >
            {/* 1. Theme Live Preview */}
            {selectedItem.category === 'theme' && (
              <div
                className="flex h-full w-full flex-col justify-between p-3.5"
                style={{
                  backgroundColor: selectedItem.cssVars['--bg-primary'],
                  backgroundImage: selectedItem.visualStyle.pattern,
                }}
              >
                <div
                  className="flex items-center justify-between rounded-lg px-2.5 py-1.5 border"
                  style={{
                    backgroundColor: selectedItem.cssVars['--bg-surface'],
                    borderColor: selectedItem.cssVars['--border-glow'],
                  }}
                >
                  <span
                    className="text-xs font-black tracking-wide"
                    style={{ color: selectedItem.accentColor }}
                  >
                    ELEMENTA
                  </span>
                  <div className="flex gap-1">
                    <span className="h-2 w-2 rounded-full" style={{ background: selectedItem.accentColor }} />
                    <span className="h-2 w-2 rounded-full" style={{ background: selectedItem.secondaryColor }} />
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {['TCG 8000 LP', 'MOBA 5v5', '118 Nguyên Tố'].map((lbl) => (
                    <div
                      key={lbl}
                      className="rounded-lg p-2 text-center text-[10px] font-bold text-white border"
                      style={{
                        backgroundColor: selectedItem.cssVars['--bg-surface'],
                        borderColor: `${selectedItem.accentColor}44`,
                      }}
                    >
                      {lbl}
                    </div>
                  ))}
                </div>
                <div className="flex items-center justify-between text-[10px] font-mono text-slate-300">
                  <span>{selectedItem.badge_vi}</span>
                  <span style={{ color: selectedItem.accentColor }}>LIVE CSS VARS</span>
                </div>
              </div>
            )}

            {/* 2. Avatar Frame Live Preview */}
            {selectedItem.category === 'avatar_frame' && (
              <div className="flex h-full w-full flex-col items-center justify-center gap-2 p-3">
                {selectedItem.visualStyle.frameKind ? (
                  <LivingAvatarFrame
                    frameId={selectedItem.visualStyle.frameKind}
                    size={96}
                    avatarText={playerInitials}
                    badge="Lv.25"
                  />
                ) : (
                  <div
                    className="relative flex h-24 w-24 items-center justify-center rounded-full p-1 animate-spin"
                    style={{
                      background: selectedItem.visualStyle.pattern,
                      animationDuration: '7s',
                    }}
                  >
                    <div className="flex h-full w-full items-center justify-center rounded-full bg-slate-950 font-mono text-xl font-black text-white">
                      {playerInitials}
                    </div>
                  </div>
                )}
                <span className="rounded-full bg-slate-950/80 px-2.5 py-0.5 text-[10px] font-bold text-slate-200 border border-slate-700">
                  {selectedItem.badge_vi}
                </span>
              </div>
            )}

            {/* 3. TCG Board 3D Live Preview */}
            {selectedItem.category === 'tcg_board' && (
              <div className="relative h-full w-full bg-slate-950">
                <TcgBoard3D
                  themeId={selectedItem.visualStyle.boardThemeId ?? selectedItem.id}
                  summonPulseKey={summonPulseKey}
                  summonColor={selectedItem.accentColor}
                />
                <button
                  type="button"
                  onClick={() => {
                    adaptiveAudio.playSfx('chain_link');
                    setSummonPulseKey((k) => k + 1);
                  }}
                  className="absolute bottom-2.5 right-2.5 rounded-lg border border-cyan-400/60 bg-slate-950/85 px-2.5 py-1 text-[10px] font-black text-cyan-200 hover:bg-cyan-500/20 transition"
                >
                  Thử Vòng Triệu Hồi 3D
                </button>
              </div>
            )}

            {/* 4. Card Back 3D Tilt Preview */}
            {selectedItem.category === 'card_back' && (
              <div className="flex h-full w-full items-center justify-center p-3">
                <VfxCard3D rarity={selectedItem.rarity} className="h-44 w-32">
                  <div
                    className="flex h-full w-full flex-col items-center justify-center p-3 text-center"
                    style={{ backgroundImage: selectedItem.visualStyle.pattern }}
                  >
                    <Atom className="h-10 w-10 mb-1.5" style={{ color: selectedItem.accentColor }} />
                    <div className="text-[11px] font-black tracking-widest text-white">ELEMENTA</div>
                    <div className="mt-0.5 text-[9px] font-mono text-slate-300">
                      {selectedItem.badge_vi}
                    </div>
                  </div>
                </VfxCard3D>
              </div>
            )}

            {/* 5. Battle HUD Live Preview */}
            {selectedItem.category === 'battle_hud' && (
              <div className="flex h-full w-full flex-col justify-center gap-3 p-4 bg-slate-950/60">
                <div
                  className="rounded-xl border p-2.5 space-y-1.5"
                  style={{
                    backgroundColor: selectedItem.cssVars['--hud-bg'],
                    borderColor: selectedItem.cssVars['--hud-border'],
                  }}
                >
                  <div className="flex items-center justify-between text-[11px] font-mono font-black text-white">
                    <span>NGƯỜI CHƠI · LP</span>
                    <span style={{ color: selectedItem.accentColor }}>6,400 / 8,000</span>
                  </div>
                  <div className="h-3 w-full overflow-hidden rounded-full bg-slate-900">
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: '80%',
                        background: selectedItem.cssVars['--hud-hp-fill'],
                      }}
                    />
                  </div>
                </div>
                <div className="flex items-center justify-between gap-1 text-[10px] font-bold">
                  {['Rút', 'Chính 1', 'Chiến Đấu', 'Kết Thúc'].map((ph, idx) => (
                    <span
                      key={ph}
                      className="flex-1 rounded-md py-1 text-center border"
                      style={{
                        borderColor: idx === 2 ? selectedItem.accentColor : 'rgba(148,163,184,0.25)',
                        backgroundColor: idx === 2 ? `${selectedItem.accentColor}33` : 'rgba(15,23,42,0.7)',
                        color: idx === 2 ? '#fff' : '#94a3b8',
                      }}
                    >
                      {ph}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* 6. Cursor FX Interactive Click Pad */}
            {selectedItem.category === 'cursor_fx' && (
              <button
                type="button"
                onClick={(e) => {
                  const fxId = selectedItem.visualStyle.fxId ?? 'fx_ui_click_quantum';
                  triggerFx(fxId, {
                    x: e.clientX,
                    y: e.clientY,
                    inPixels: true,
                    intensity: 1.25,
                    colorOverride: selectedItem.accentColor,
                  });
                }}
                className="flex h-full w-full flex-col items-center justify-center gap-2 p-4 text-center cursor-crosshair hover:brightness-110 transition"
              >
                <div
                  className="flex h-14 w-14 items-center justify-center rounded-full border-2 shadow-xl"
                  style={{
                    borderColor: selectedItem.accentColor,
                    background: selectedItem.visualStyle.pattern,
                  }}
                >
                  <Zap className="h-6 w-6 text-white" />
                </div>
                <span className="text-xs font-extrabold text-white">
                  Nhấn Bất Kỳ Đâu Ở Đây Để Thử FX Con Trỏ
                </span>
                <span className="font-mono text-[10px] text-slate-300">
                  {selectedItem.visualStyle.fxId}
                </span>
              </button>
            )}

            {/* 7. Lobby Backdrop Live Preview */}
            {selectedItem.category === 'lobby_bg' && (
              <div
                className="relative flex h-full w-full flex-col justify-between p-4"
                style={{
                  backgroundColor: selectedItem.cssVars['--lobby-bg-primary'],
                  backgroundImage: selectedItem.visualStyle.pattern,
                }}
              >
                <div className="inline-flex w-fit items-center gap-1.5 rounded-full border border-white/20 bg-slate-950/65 px-2.5 py-1 text-[10px] font-bold text-white">
                  <Sparkles className="h-3 w-3" style={{ color: selectedItem.accentColor }} />
                  <span>{selectedItem.badge_vi}</span>
                </div>
                <div className="space-y-1">
                  <div className="text-lg font-black tracking-tight text-white">
                    SẢNH CHÍNH ELEMENTA
                  </div>
                  <div className="text-[11px] text-slate-300">
                    TCG 8000 LP · MOBA 3v3 / 5v5 · 118 Nguyên Tố
                  </div>
                </div>
              </div>
            )}
          </div>

          <p className="text-xs text-slate-300 leading-relaxed">{selectedItem.description_vi}</p>

          {/* Preview Actions: Try Live on Full App + Buy / Equip */}
          <div className="flex flex-col gap-2 pt-1">
            <button
              type="button"
              onClick={() => handleToggleAppPreview(selectedItem)}
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-cyan-400/50 bg-cyan-500/15 px-3 py-2 text-xs font-extrabold text-cyan-200 hover:bg-cyan-500/25 transition"
            >
              <Eye className="h-4 w-4" />
              <span>
                {appPreviewId === selectedItem.id ? 'Tắt Xem Trước Toàn App' : 'Thử Lên Toàn Ứng Dụng'}
              </span>
            </button>

            {selectedOwned ? (
              <button
                type="button"
                disabled={selectedEquipped || busyId === `equip:${selectedItem.id}`}
                onClick={() => onEquipItem(selectedItem)}
                className={`w-full inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-black transition ${
                  selectedEquipped
                    ? 'bg-emerald-500/20 border border-emerald-400/50 text-emerald-300 cursor-default'
                    : 'bg-gradient-to-r from-cyan-400 to-sky-400 text-slate-950 hover:brightness-110'
                }`}
              >
                <Check className="h-4 w-4" />
                <span>{selectedEquipped ? 'Đang Trang Bị' : 'Trang Bị Ngay'}</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={busyId === `buy:${selectedItem.id}`}
                onClick={() => onBuyItem(selectedItem)}
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-400 to-orange-400 px-4 py-2.5 text-xs font-black text-slate-950 hover:brightness-110 disabled:opacity-50 transition"
              >
                {selectedItem.currency === 'ATM' ? (
                  <Atom className="h-4 w-4" />
                ) : (
                  <Coins className="h-4 w-4" />
                )}
                <span>
                  {busyId === `buy:${selectedItem.id}`
                    ? 'Đang Xử Lý...'
                    : `Mở Khóa · ${fmtNum(selectedItem.price)} ${selectedItem.currency}`}
                </span>
              </button>
            )}
          </div>
        </aside>

        {/* COMPACT PAGINATED CUSTOMIZATION GRID (8 cols on desktop) */}
        <div className="lg:col-span-8 space-y-3.5">
          <div className="flex items-center justify-between text-xs text-slate-400 px-1">
            <span>
              Tìm thấy <strong className="text-white">{filteredItems.length}</strong> mục tùy chỉnh
              {selectedCategory !== 'all' &&
                ` · ${CUSTOMIZATION_CATEGORIES.find((c) => c.id === selectedCategory)?.label_vi}`}
            </span>
            <span className="font-mono">
              Trang {safePage}/{totalPages}
            </span>
          </div>

          {pageItems.length === 0 ? (
            <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-10 text-center space-y-2">
              <p className="text-sm font-bold text-slate-300">
                Không tìm thấy mục tùy chỉnh phù hợp bộ lọc.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setOwnershipFilter('all');
                  setRarityFilter('all');
                  setSelectedCategory('all');
                }}
                className="rounded-lg border border-cyan-400/50 bg-cyan-500/15 px-3 py-1.5 text-xs font-bold text-cyan-200"
              >
                Xóa Bộ Lọc
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-2.5">
              {pageItems.map((item) => {
                const owned = isOwned(item);
                const equipped = isEquipped(item);
                const selected = selectedItem.id === item.id;
                const rBadge = RARITY_BADGE[item.rarity];
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      adaptiveAudio.playSfx('ui_click', 0.7);
                      setSelectedItem(item);
                    }}
                    className={`group flex flex-col rounded-xl border p-2 text-left transition ${
                      selected
                        ? 'border-cyan-400 bg-slate-800/95 ring-1 ring-cyan-400 shadow-[0_0_20px_rgba(56,189,248,0.22)]'
                        : 'border-slate-800 bg-slate-900/85 hover:border-slate-600'
                    }`}
                  >
                    {/* Compact Visual Swatch */}
                    <div
                      className="relative h-20 w-full rounded-lg overflow-hidden border border-white/10 mb-2"
                      style={{ background: item.previewGradient }}
                    >
                      <div
                        className="absolute inset-0 opacity-75"
                        style={{ backgroundImage: item.visualStyle.pattern }}
                      />
                      <span
                        className={`absolute top-1.5 left-1.5 rounded px-1.5 py-0.5 text-[9px] font-black ${rBadge.cls}`}
                      >
                        {rBadge.label}
                      </span>
                      {equipped ? (
                        <span className="absolute top-1.5 right-1.5 rounded bg-emerald-500 px-1.5 py-0.5 text-[9px] font-black text-slate-950">
                          Đang Dùng
                        </span>
                      ) : owned ? (
                        <span className="absolute top-1.5 right-1.5 rounded bg-slate-950/80 border border-emerald-400/50 px-1.5 py-0.5 text-[9px] font-bold text-emerald-300">
                          Sở Hữu
                        </span>
                      ) : (
                        <span className="absolute top-1.5 right-1.5 rounded bg-slate-950/80 p-1 text-slate-300">
                          <Lock className="h-2.5 w-2.5" />
                        </span>
                      )}
                      <span
                        className="absolute bottom-1 left-1.5 rounded bg-slate-950/75 px-1.5 py-0.5 font-mono text-[9px] font-bold"
                        style={{ color: item.accentColor }}
                      >
                        {item.badge_vi}
                      </span>
                    </div>

                    <div className="text-xs font-extrabold text-white line-clamp-1">
                      {item.name_vi}
                    </div>
                    <div className="mt-1 flex items-center justify-between text-[10px]">
                      <span className="text-slate-400 truncate">
                        {CUSTOMIZATION_CATEGORIES.find((c) => c.id === item.category)?.short_vi}
                      </span>
                      <span
                        className={`font-mono font-extrabold ${
                          owned
                            ? 'text-emerald-400'
                            : item.currency === 'ATM'
                              ? 'text-cyan-300'
                              : 'text-amber-300'
                        }`}
                      >
                        {owned
                          ? 'Đã mở'
                          : item.price === 0
                            ? 'Miễn phí'
                            : `${fmtNum(item.price)} ${item.currency}`}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {/* NUMBERED PAGINATION BAR (< 1 2 3 ... N >) */}
          {totalPages > 1 && (
            <nav
              aria-label="Phân trang tùy chỉnh giao diện"
              className="flex flex-wrap items-center justify-center gap-1.5 pt-2"
            >
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => {
                  adaptiveAudio.playSfx('ui_click', 0.6);
                  setPage((p) => Math.max(1, p - 1));
                }}
                aria-label="Trang trước"
                className="inline-flex h-9 min-w-[36px] items-center justify-center rounded-xl border border-slate-700 bg-slate-900 px-2.5 text-xs font-bold text-slate-200 hover:border-cyan-400 disabled:opacity-40 transition"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>

              {pageNumbers.map((token, idx) =>
                token === 'ellipsis' ? (
                  <span
                    key={`el-${idx}`}
                    className="px-2 text-xs font-bold text-slate-500 select-none"
                  >
                    …
                  </span>
                ) : (
                  <button
                    key={token}
                    type="button"
                    onClick={() => {
                      adaptiveAudio.playSfx('ui_click', 0.6);
                      setPage(token);
                    }}
                    aria-current={token === safePage ? 'page' : undefined}
                    className={`h-9 min-w-[36px] rounded-xl border px-2.5 font-mono text-xs font-black transition ${
                      token === safePage
                        ? 'border-cyan-400 bg-cyan-400 text-slate-950 shadow-[0_0_12px_rgba(56,189,248,0.45)]'
                        : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-cyan-500/60 hover:text-white'
                    }`}
                  >
                    {token}
                  </button>
                ),
              )}

              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => {
                  adaptiveAudio.playSfx('ui_click', 0.6);
                  setPage((p) => Math.min(totalPages, p + 1));
                }}
                aria-label="Trang sau"
                className="inline-flex h-9 min-w-[36px] items-center justify-center rounded-xl border border-slate-700 bg-slate-900 px-2.5 text-xs font-bold text-slate-200 hover:border-cyan-400 disabled:opacity-40 transition"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </nav>
          )}
        </div>
      </div>
    </div>
  );
};

export default CustomizationBrowserPanel;
