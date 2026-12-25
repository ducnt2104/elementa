// src/components/ui/ShortcutsCheatSheetModal.tsx
// Quick Keyboard Shortcuts & Mouse/Trackpad Cheat Sheet Modal (`?`)

import React from 'react';
import { ModalPortal } from './ModalPortal';
import { getShortcutCatalog } from '../../domain/shortcutsManager';
import { sound } from '../../audio/soundEngine';
import { HelpCircle, Keyboard, Mouse, X } from 'lucide-react';

export interface ShortcutsCheatSheetModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenOnboarding?: () => void;
}

const ACCENT_STYLES = {
  cyan: 'border-cyan-500/40 bg-cyan-500/10 text-cyan-200',
  emerald: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200',
  amber: 'border-amber-500/40 bg-amber-500/10 text-amber-200',
  violet: 'border-violet-500/40 bg-violet-500/10 text-violet-200',
};

export const ShortcutsCheatSheetModal: React.FC<ShortcutsCheatSheetModalProps> = ({
  isOpen,
  onClose,
  onOpenOnboarding,
}) => {
  const groups = getShortcutCatalog();

  return (
    <ModalPortal
      isOpen={isOpen}
      onClose={onClose}
      ariaLabel="Bảng tra cứu nhanh phím tắt và thao tác chuột"
      maxWidthClass="max-w-4xl"
      zIndexClass="z-[75]"
    >
      <div data-testid="shortcuts-cheat-sheet" className="flex flex-col max-h-[86vh]">
        {/* Header */}
        <div className="px-5 sm:px-6 py-4 border-b border-slate-800 bg-slate-950/75 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-cyan-500/20 border border-cyan-400/45 text-cyan-300 flex items-center justify-center shrink-0">
              <Keyboard className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-xl sm:text-2xl font-extrabold text-white">
                Phím Tắt &amp; Điều Khiển Nhanh
              </h2>
              <p className="text-sm text-slate-300">
                Hỗ trợ đầy đủ chuột, trackpad (pinch-to-zoom, 2 ngón) và phím tắt chuẩn không xung đột khi nhập liệu.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              sound.playUiClick();
              onClose();
            }}
            aria-label="Đóng bảng phím tắt"
            title="Đóng (Esc)"
            className="min-w-[44px] min-h-[44px] rounded-xl border border-slate-700 bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center justify-center transition shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Grouped Grid */}
        <div className="overflow-y-auto p-5 sm:p-6 grid grid-cols-1 lg:grid-cols-2 gap-4">
          {groups.map((group) => (
            <section
              key={group.id}
              className="rounded-2xl border border-slate-800 bg-slate-950/75 p-4 space-y-3"
            >
              <div
                className={`inline-flex items-center gap-2 px-3 py-1 rounded-lg border text-sm font-extrabold ${ACCENT_STYLES[group.accent]}`}
              >
                {group.id === 'mouse' ? (
                  <Mouse className="w-4 h-4 shrink-0" />
                ) : (
                  <Keyboard className="w-4 h-4 shrink-0" />
                )}
                <span>{group.title}</span>
              </div>

              <div className="divide-y divide-slate-800/80">
                {group.items.map((item, i) => (
                  <div
                    key={`${group.id}-${i}`}
                    className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <span className="text-sm text-slate-200 leading-snug pr-2">
                      {item.description}
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      {item.keys.map((k) => (
                        <kbd
                          key={k}
                          className="px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-600 font-mono text-xs font-bold text-cyan-200 whitespace-nowrap shadow-sm"
                        >
                          {k}
                        </kbd>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>

        {/* Footer Actions */}
        <div className="px-5 sm:px-6 py-3.5 border-t border-slate-800 bg-slate-950/80 flex flex-wrap items-center justify-between gap-3">
          {onOpenOnboarding ? (
            <button
              type="button"
              onClick={() => {
                sound.playUiClick();
                onClose();
                onOpenOnboarding();
              }}
              className="min-h-[44px] px-4 rounded-xl border border-cyan-500/40 bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-200 text-sm font-bold inline-flex items-center gap-2 transition"
            >
              <HelpCircle className="w-4 h-4" />
              <span>Xem Lại Hướng Dẫn Tân Thủ (3 Bước)</span>
            </button>
          ) : (
            <span />
          )}

          <button
            type="button"
            onClick={() => {
              sound.playUiClick();
              onClose();
            }}
            className="min-h-[44px] px-6 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-slate-950 text-base font-extrabold transition"
          >
            Đã Hiểu (Esc)
          </button>
        </div>
      </div>
    </ModalPortal>
  );
};
