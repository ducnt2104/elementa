// src/components/ui/CommandPaletteModal.tsx
// Quick Search & Command Palette (Ctrl/Cmd + K or `/`)
// Instant fuzzy search across all 5 core routes, TCG/MOBA launch actions, 118 elements, and UX controls.

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ModalPortal } from './ModalPortal';
import { ALL_ELEMENTS } from '../../data/elementsData';
import { CoreRouteTab } from '../Navbar';
import { formatShortcut } from '../../domain/shortcutsManager';
import { sound } from '../../audio/soundEngine';
import {
  Atom,
  BookOpen,
  Flame,
  HelpCircle,
  Keyboard,
  Layers,
  RotateCcw,
  Search,
  ShieldAlert,
  ShoppingBag,
  Swords,
  Volume2,
  VolumeX,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';

export interface CommandPaletteAction {
  id: string;
  group: 'Điều hướng' | 'Vào Trận Nhanh' | 'Điều khiển' | 'Nguyên tố (118)';
  label: string;
  subtitle: string;
  keywords: string;
  shortcut?: string;
  icon: React.ReactNode;
  run: () => void;
}

export interface CommandPaletteModalProps {
  isOpen: boolean;
  onClose: () => void;
  isAdmin: boolean;
  isMuted: boolean;
  onNavigateTab: (tab: CoreRouteTab) => void;
  onQuickLaunchTcg: (subMode: 'NORMAL' | 'TOWER' | 'RANKED') => void;
  onQuickLaunchMoba: (subMode: 'QUICK_3MIN' | 'TACTICAL') => void;
  onInspectElementZ: (z: number) => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onZoomReset: () => void;
  onToggleMute: () => void;
  onOpenShortcuts: () => void;
  onOpenOnboarding: () => void;
}

export const CommandPaletteModal: React.FC<CommandPaletteModalProps> = ({
  isOpen,
  onClose,
  isAdmin,
  isMuted,
  onNavigateTab,
  onQuickLaunchTcg,
  onQuickLaunchMoba,
  onInspectElementZ,
  onZoomIn,
  onZoomOut,
  onZoomReset,
  onToggleMute,
  onOpenShortcuts,
  onOpenOnboarding,
}) => {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setSelectedIndex(0);
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [isOpen]);

  const baseActions = useMemo<CommandPaletteAction[]>(() => {
    const items: CommandPaletteAction[] = [
      // Navigation
      {
        id: 'nav-play',
        group: 'Điều hướng',
        label: 'Sảnh Chiến Đấu',
        subtitle: 'Mở trang chủ /play — Chọn Đấu Bài TCG hoặc Đấu Trường MOBA',
        keywords: 'play sanh chien dau trang chu home lobby',
        icon: <Swords className="w-5 h-5 text-cyan-300" />,
        run: () => onNavigateTab('PLAY'),
      },
      {
        id: 'nav-deck',
        group: 'Điều hướng',
        label: 'Bộ Bài & Tướng',
        subtitle: 'Mở /deck — Chỉnh sửa Bộ Bài TCG & Tướng MOBA',
        keywords: 'deck bo bai tuong ky nang hero card builder',
        icon: <Layers className="w-5 h-5 text-amber-300" />,
        run: () => onNavigateTab('DECK'),
      },
      {
        id: 'nav-rewards',
        group: 'Điều hướng',
        label: 'Cửa Hàng & Nhiệm Vụ',
        subtitle: 'Mở /rewards — Nhiệm Vụ, Phúc Lợi, Cửa Hàng & Sự Kiện',
        keywords: 'rewards cua hang nhiem vu shop su kien phuc loi elc atm',
        icon: <ShoppingBag className="w-5 h-5 text-emerald-300" />,
        run: () => onNavigateTab('REWARDS'),
      },
      {
        id: 'nav-codex',
        group: 'Điều hướng',
        label: 'Cẩm Nang Hóa Học',
        subtitle: 'Mở /codex — Bảng Tuần Hoàn 118 Nguyên Tố, Phản Ứng & Tài Liệu',
        keywords: 'codex cam nang bang tuan hoan 118 nguyen to phan ung hoa hoc',
        icon: <BookOpen className="w-5 h-5 text-sky-300" />,
        run: () => onNavigateTab('CODEX'),
      },
      // Quick Launch
      {
        id: 'launch-tcg-normal',
        group: 'Vào Trận Nhanh',
        label: 'Đấu Bài TCG — Đấu Thường',
        subtitle: 'Vào ngay trận TCG 4000 LP với hệ thống phản ứng hóa học tự sáng',
        keywords: 'tcg dau bai thuong choi ngay match',
        icon: <Swords className="w-5 h-5 text-amber-300" />,
        run: () => onQuickLaunchTcg('NORMAL'),
      },
      {
        id: 'launch-tcg-tower',
        group: 'Vào Trận Nhanh',
        label: 'Đấu Bài TCG — Leo Tháp 15 Tầng',
        subtitle: 'Chinh phục Boss nguyên tố theo từng tầng',
        keywords: 'tcg leo thap 15 tang boss tower',
        icon: <Swords className="w-5 h-5 text-orange-300" />,
        run: () => onQuickLaunchTcg('TOWER'),
      },
      {
        id: 'launch-moba-quick',
        group: 'Vào Trận Nhanh',
        label: 'Đấu Trường MOBA — Thực Chiến 3 Phút',
        subtitle: 'Vào ngay đấu trường hành động 60fps nhịp độ nhanh',
        keywords: 'moba 3p thuc chien nhanh dau truong 3v3',
        icon: <Flame className="w-5 h-5 text-cyan-300" />,
        run: () => onQuickLaunchMoba('QUICK_3MIN'),
      },
      {
        id: 'launch-moba-tactical',
        group: 'Vào Trận Nhanh',
        label: 'Đấu Trường MOBA — Chiến Thuật 5v5',
        subtitle: 'Bản đồ Thung Lũng Liên Kết đầy đủ 3 đường & trụ bảo vệ',
        keywords: 'moba 5v5 chien thuat tactical arena',
        icon: <Flame className="w-5 h-5 text-violet-300" />,
        run: () => onQuickLaunchMoba('TACTICAL'),
      },
      // Controls
      {
        id: 'ctrl-zoom-in',
        group: 'Điều khiển',
        label: 'Phóng To Khung Nhìn',
        subtitle: 'Tăng tỷ lệ hiển thị giao diện / bảng tuần hoàn / bản đồ',
        keywords: 'zoom in phong to',
        shortcut: formatShortcut('Mod + +'),
        icon: <ZoomIn className="w-5 h-5 text-cyan-300" />,
        run: onZoomIn,
      },
      {
        id: 'ctrl-zoom-out',
        group: 'Điều khiển',
        label: 'Thu Nhỏ Khung Nhìn',
        subtitle: 'Giảm tỷ lệ hiển thị để quan sát rộng hơn',
        keywords: 'zoom out thu nho',
        shortcut: formatShortcut('Mod + -'),
        icon: <ZoomOut className="w-5 h-5 text-cyan-300" />,
        run: onZoomOut,
      },
      {
        id: 'ctrl-zoom-reset',
        group: 'Điều khiển',
        label: 'Đặt Lại Góc Nhìn (100%)',
        subtitle: 'Khôi phục tỷ lệ thu phóng về mặc định 100%',
        keywords: 'reset zoom 100 fit view dat lai',
        shortcut: formatShortcut('Mod + 0'),
        icon: <RotateCcw className="w-5 h-5 text-emerald-300" />,
        run: onZoomReset,
      },
      {
        id: 'ctrl-shortcuts',
        group: 'Điều khiển',
        label: 'Bảng Tra Cứu Phím Tắt & Chuột',
        subtitle: 'Xem toàn bộ phím tắt bàn phím, chuột & trackpad',
        keywords: 'shortcuts phim tat hotkeys help tro giup',
        shortcut: '?',
        icon: <Keyboard className="w-5 h-5 text-amber-300" />,
        run: onOpenShortcuts,
      },
      {
        id: 'ctrl-onboarding',
        group: 'Điều khiển',
        label: 'Xem Lại Hướng Dẫn Tân Thủ (3 Bước)',
        subtitle: 'Mở nhanh tóm tắt 3 bước làm chủ ELEMENTA',
        keywords: 'tutorial huong dan tan thu onboarding',
        icon: <HelpCircle className="w-5 h-5 text-sky-300" />,
        run: onOpenOnboarding,
      },
      {
        id: 'ctrl-mute',
        group: 'Điều khiển',
        label: isMuted ? 'Bật Âm Thanh' : 'Tắt Âm Thanh',
        subtitle: 'Bật hoặc tắt nhạc nền và hiệu ứng âm thanh',
        keywords: 'audio sound am thanh mute unmute tat bat',
        icon: isMuted ? (
          <Volume2 className="w-5 h-5 text-emerald-300" />
        ) : (
          <VolumeX className="w-5 h-5 text-rose-300" />
        ),
        run: onToggleMute,
      },
    ];

    if (isAdmin) {
      items.splice(4, 0, {
        id: 'nav-admin',
        group: 'Điều hướng',
        label: 'Quản Trị Hệ Thống',
        subtitle: 'Mở /admin — Công cụ quản trị & đồng bộ dữ liệu',
        keywords: 'admin quan tri he thong broadcast',
        icon: <ShieldAlert className="w-5 h-5 text-amber-400" />,
        run: () => onNavigateTab('ADMIN'),
      });
    }

    return items;
  }, [
    isAdmin,
    isMuted,
    onNavigateTab,
    onQuickLaunchTcg,
    onQuickLaunchMoba,
    onZoomIn,
    onZoomOut,
    onZoomReset,
    onToggleMute,
    onOpenShortcuts,
    onOpenOnboarding,
  ]);

  const results = useMemo<CommandPaletteAction[]>(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      return baseActions;
    }

    const matchedBase = baseActions.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.subtitle.toLowerCase().includes(q) ||
        item.keywords.toLowerCase().includes(q),
    );

    const matchedElements: CommandPaletteAction[] = ALL_ELEMENTS.filter(
      (el) =>
        el.symbol.toLowerCase() === q ||
        el.symbol.toLowerCase().includes(q) ||
        el.name_vi.toLowerCase().includes(q) ||
        el.name_iupac.toLowerCase().includes(q) ||
        String(el.z) === q,
    )
      .slice(0, 10)
      .map((el) => ({
        id: `el-${el.z}`,
        group: 'Nguyên tố (118)',
        label: `${el.symbol} — ${el.name_vi} (Z = ${el.z})`,
        subtitle: `${el.name_iupac} · Khối lượng ${el.atomic_weight} · Mở trong Bảng Tuần Hoàn`,
        keywords: `${el.symbol} ${el.name_vi} ${el.name_iupac} ${el.z}`,
        icon: (
          <span className="w-7 h-7 rounded-lg bg-cyan-500/20 border border-cyan-400/50 text-cyan-200 font-mono font-black text-sm flex items-center justify-center shrink-0">
            {el.symbol}
          </span>
        ),
        run: () => onInspectElementZ(el.z),
      }));

    return [...matchedBase, ...matchedElements];
  }, [query, baseActions, onInspectElementZ]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  // Keep active row scrolled into view
  useEffect(() => {
    const container = listRef.current;
    if (!container) return;
    const activeEl = container.querySelector<HTMLElement>(`[data-palette-idx="${selectedIndex}"]`);
    if (activeEl) {
      activeEl.scrollIntoView({ block: 'nearest' });
    }
  }, [selectedIndex]);

  const executeItem = (item: CommandPaletteAction) => {
    sound.playUiClick();
    onClose();
    item.run();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((prev) => (results.length === 0 ? 0 : (prev + 1) % results.length));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((prev) =>
        results.length === 0 ? 0 : (prev - 1 + results.length) % results.length,
      );
    } else if (e.key === 'Enter' && results[selectedIndex]) {
      e.preventDefault();
      executeItem(results[selectedIndex]);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    }
  };

  return (
    <ModalPortal
      isOpen={isOpen}
      onClose={onClose}
      ariaLabel="Tìm kiếm nhanh và bảng lệnh"
      maxWidthClass="max-w-2xl"
      zIndexClass="z-[75]"
    >
      <div data-testid="command-palette-modal" className="flex flex-col max-h-[82vh]">
        {/* Search Input Header */}
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-slate-700 bg-slate-950/70">
          <Search className="w-5 h-5 text-cyan-300 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Tìm phân khu, chế độ chơi, lệnh hoặc 118 nguyên tố (vd: Na, Sắt, 26, MOBA, Zoom)..."
            className="flex-1 bg-transparent text-base text-white placeholder-slate-400 focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng tìm kiếm nhanh"
            title="Đóng (Esc)"
            className="min-w-[36px] min-h-[36px] rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center justify-center transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Results List */}
        <div ref={listRef} className="overflow-y-auto p-3 space-y-1.5 flex-1">
          {results.length === 0 ? (
            <div className="py-12 text-center space-y-2">
              <Atom className="w-9 h-9 text-slate-500 mx-auto" />
              <div className="text-base font-bold text-slate-200">
                Không tìm thấy kết quả cho &ldquo;{query}&rdquo;
              </div>
              <p className="text-sm text-slate-400">
                Thử gõ ký hiệu hóa học (Na, Cl, Fe, Au), tên chế độ (TCG, MOBA) hoặc lệnh (Zoom, Phím tắt).
              </p>
            </div>
          ) : (
            results.map((item, idx) => {
              const active = idx === selectedIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  data-palette-idx={idx}
                  onMouseEnter={() => setSelectedIndex(idx)}
                  onClick={() => executeItem(item)}
                  className={`w-full min-h-[54px] px-3.5 py-2.5 rounded-xl border text-left flex items-center justify-between gap-3 transition ${
                    active
                      ? 'bg-cyan-500/20 border-cyan-400 text-white shadow-md'
                      : 'bg-slate-900/60 border-transparent hover:border-slate-700 text-slate-200'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-slate-950 border border-slate-700 flex items-center justify-center shrink-0">
                      {item.icon}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-base font-bold truncate">{item.label}</span>
                        <span className="px-2 py-0.5 rounded-md bg-slate-800 text-slate-300 text-xs font-semibold shrink-0">
                          {item.group}
                        </span>
                      </div>
                      <div className="text-sm text-slate-400 truncate">{item.subtitle}</div>
                    </div>
                  </div>
                  {item.shortcut && (
                    <kbd className="px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-600 font-mono text-xs font-bold text-cyan-200 shrink-0">
                      {item.shortcut}
                    </kbd>
                  )}
                </button>
              );
            })
          )}
        </div>

        {/* Footer Hint */}
        <div className="px-4 py-2.5 border-t border-slate-800 bg-slate-950/80 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
          <div className="flex items-center gap-3">
            <span>
              <kbd className="px-1.5 py-0.5 rounded bg-slate-800 border border-slate-700 text-slate-200 font-mono">
                ↑↓
              </kbd>{' '}
              Chọn
            </span>
            <span>
              <kbd className="px-1.5 py-0.5 rounded bg-slate-800 border border-slate-700 text-slate-200 font-mono">
                Enter
              </kbd>{' '}
              Thực thi
            </span>
            <span>
              <kbd className="px-1.5 py-0.5 rounded bg-slate-800 border border-slate-700 text-slate-200 font-mono">
                Esc
              </kbd>{' '}
              Đóng
            </span>
          </div>
          <span className="text-cyan-300 font-mono font-semibold">
            {results.length} lệnh &amp; nguyên tố sẵn sàng
          </span>
        </div>
      </div>
    </ModalPortal>
  );
};
