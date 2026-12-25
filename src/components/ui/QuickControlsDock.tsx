// src/components/ui/QuickControlsDock.tsx
// Always-Accessible Floating Quick Controls Dock + Instant Shortcut Visual Feedback Pill
// Provides 1-click Zoom (- / % / + / Reset), Undo/Redo, Command Palette (Ctrl+K), and Shortcuts (?)
// with clear Tooltips displaying shortcut keys and live feedback animations.

import React, { useEffect, useState } from 'react';
import {
  dispatchUxAction,
  formatShortcut,
  subscribeUxFeedback,
  subscribeUxHistoryState,
  subscribeUxZoomState,
  UxFeedbackPayload,
  UxHistoryState,
  UxZoomState,
} from '../../domain/shortcutsManager';
import { sound } from '../../audio/soundEngine';
import {
  Keyboard,
  Redo2,
  RotateCcw,
  Search,
  Sparkles,
  Undo2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';

export interface QuickControlsDockProps {
  /** Hide floating zoom dock inside MOBA (MOBA renders its own dedicated Camera/Zoom bar) */
  hideDockButtons?: boolean;
  isSpacePanReady?: boolean;
}

export const QuickControlsDock: React.FC<QuickControlsDockProps> = ({
  hideDockButtons = false,
  isSpacePanReady = false,
}) => {
  const [zoomState, setZoomState] = useState<UxZoomState>({
    scale: 1,
    contextLabel: 'Giao diện',
    canReset: false,
  });
  const [historyState, setHistoryState] = useState<UxHistoryState>({
    canUndo: false,
    canRedo: false,
  });
  const [feedback, setFeedback] = useState<UxFeedbackPayload | null>(null);

  useEffect(() => {
    const unsubZoom = subscribeUxZoomState(setZoomState);
    const unsubHistory = subscribeUxHistoryState(setHistoryState);
    let timerId: number | null = null;

    const unsubFeedback = subscribeUxFeedback((payload) => {
      setFeedback(payload);
      if (timerId !== null) window.clearTimeout(timerId);
      timerId = window.setTimeout(() => {
        setFeedback((curr) => (curr?.id === payload.id ? null : curr));
      }, 1800);
    });

    return () => {
      unsubZoom();
      unsubHistory();
      unsubFeedback();
      if (timerId !== null) window.clearTimeout(timerId);
    };
  }, []);

  const zoomPct = Math.round(zoomState.scale * 100);
  const showHistoryControls = historyState.canUndo || historyState.canRedo || Boolean(historyState.contextLabel);

  return (
    <>
      {/* =====================================================================
          INSTANT VISUAL FEEDBACK TOAST PILL (Confirms shortcuts, zoom, pan, edits)
          ===================================================================== */}
      {(feedback || isSpacePanReady) && (
        <div
          role="status"
          aria-live="polite"
          data-testid="ux-feedback-toast"
          className="fixed bottom-24 lg:bottom-20 left-1/2 -translate-x-1/2 z-[65] pointer-events-none animate-slideDown"
        >
          <div
            className={`px-4 py-2 rounded-2xl border backdrop-blur-md shadow-2xl flex items-center gap-2.5 text-sm font-bold ${
              isSpacePanReady && !feedback
                ? 'bg-cyan-950/95 border-cyan-400 text-cyan-100'
                : feedback?.tone === 'amber'
                  ? 'bg-amber-950/95 border-amber-400 text-amber-100'
                  : feedback?.tone === 'emerald'
                    ? 'bg-emerald-950/95 border-emerald-400 text-emerald-100'
                    : feedback?.tone === 'rose'
                      ? 'bg-rose-950/95 border-rose-400 text-rose-100'
                      : 'bg-slate-900/95 border-cyan-400/70 text-cyan-100'
            }`}
          >
            <Sparkles className="w-4 h-4 shrink-0 text-cyan-300" />
            <span>
              {feedback
                ? feedback.label
                : 'Chế độ Kéo Khung Nhìn (Pan) — Giữ Space + Kéo chuột trái'}
            </span>
            {feedback?.shortcut && (
              <kbd className="px-2 py-0.5 rounded-md bg-slate-950/90 border border-slate-600 font-mono text-xs text-cyan-200">
                {feedback.shortcut}
              </kbd>
            )}
          </div>
        </div>
      )}

      {/* =====================================================================
          ALWAYS-ACCESSIBLE QUICK CONTROLS DOCK (Zoom, Reset, Undo/Redo, Search, ?)
          ===================================================================== */}
      {!hideDockButtons && (
        <aside
          aria-label="Thanh điều khiển nhanh"
          data-testid="quick-controls-dock"
          className="hidden sm:flex fixed bottom-20 lg:bottom-4 right-4 z-40 items-center gap-1.5 p-1.5 rounded-2xl bg-slate-950/92 backdrop-blur-md border border-slate-700/90 shadow-2xl shadow-black/50"
        >
          {/* Undo / Redo (Shown cleanly when in editable Deck Builder) */}
          {showHistoryControls && (
            <>
              <button
                type="button"
                disabled={!historyState.canUndo}
                onClick={() => {
                  sound.playUiClick();
                  dispatchUxAction('UNDO', 'toolbar');
                }}
                data-ux-tip={`Hoàn tác (${formatShortcut('Mod + Z')})`}
                title={`Hoàn tác (${formatShortcut('Mod + Z')})`}
                aria-label="Hoàn tác"
                className="min-w-[38px] min-h-[38px] rounded-xl border border-slate-700 bg-slate-900 hover:bg-slate-800 hover:border-amber-400/60 disabled:opacity-35 text-amber-200 flex items-center justify-center transition"
              >
                <Undo2 className="w-4 h-4" />
              </button>
              <button
                type="button"
                disabled={!historyState.canRedo}
                onClick={() => {
                  sound.playUiClick();
                  dispatchUxAction('REDO', 'toolbar');
                }}
                data-ux-tip={`Làm lại (${formatShortcut('Mod + Shift + Z')})`}
                title={`Làm lại (${formatShortcut('Mod + Shift + Z')})`}
                aria-label="Làm lại"
                className="min-w-[38px] min-h-[38px] rounded-xl border border-slate-700 bg-slate-900 hover:bg-slate-800 hover:border-amber-400/60 disabled:opacity-35 text-amber-200 flex items-center justify-center transition"
              >
                <Redo2 className="w-4 h-4" />
              </button>
              <span className="w-px h-5 bg-slate-700 mx-0.5" aria-hidden="true" />
            </>
          )}

          {/* Zoom Controls */}
          <button
            type="button"
            onClick={() => {
              sound.playUiClick();
              dispatchUxAction('ZOOM_OUT', 'toolbar');
            }}
            data-ux-tip={`Thu nhỏ (${formatShortcut('Mod + -')})`}
            title={`Thu nhỏ (${formatShortcut('Mod + -')})`}
            aria-label="Thu nhỏ"
            className="min-w-[38px] min-h-[38px] rounded-xl border border-slate-700 bg-slate-900 hover:bg-slate-800 hover:border-cyan-400/60 text-slate-200 hover:text-white flex items-center justify-center transition"
          >
            <ZoomOut className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => {
              sound.playUiClick();
              dispatchUxAction('ZOOM_RESET', 'toolbar');
            }}
            data-ux-tip={`Đặt lại 100% (${formatShortcut('Mod + 0')})`}
            title={`Đặt lại góc nhìn 100% (${formatShortcut('Mod + 0')})`}
            aria-label={`Tỷ lệ hiện tại ${zoomPct}%, bấm để đặt lại 100%`}
            className={`min-h-[38px] px-2.5 rounded-xl border font-mono text-xs font-extrabold inline-flex items-center gap-1 transition ${
              zoomPct !== 100 || zoomState.canReset
                ? 'border-cyan-400/60 bg-cyan-500/15 text-cyan-200 hover:bg-cyan-500/25'
                : 'border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800'
            }`}
          >
            <span>{zoomPct}%</span>
            {(zoomPct !== 100 || zoomState.canReset) && <RotateCcw className="w-3.5 h-3.5" />}
          </button>

          <button
            type="button"
            onClick={() => {
              sound.playUiClick();
              dispatchUxAction('ZOOM_IN', 'toolbar');
            }}
            data-ux-tip={`Phóng to (${formatShortcut('Mod + +')})`}
            title={`Phóng to (${formatShortcut('Mod + +')})`}
            aria-label="Phóng to"
            className="min-w-[38px] min-h-[38px] rounded-xl border border-slate-700 bg-slate-900 hover:bg-slate-800 hover:border-cyan-400/60 text-slate-200 hover:text-white flex items-center justify-center transition"
          >
            <ZoomIn className="w-4 h-4" />
          </button>

          <span className="w-px h-5 bg-slate-700 mx-0.5" aria-hidden="true" />

          {/* Quick Search / Command Palette */}
          <button
            type="button"
            onClick={() => {
              sound.playUiClick();
              dispatchUxAction('OPEN_SEARCH', 'toolbar');
            }}
            data-ux-tip={`Tìm nhanh (${formatShortcut('Mod + K')} hoặc /)`}
            title={`Tìm nhanh & Lệnh (${formatShortcut('Mod + K')} hoặc /)`}
            aria-label="Mở tìm kiếm nhanh"
            className="min-h-[38px] px-2.5 rounded-xl border border-slate-700 bg-slate-900 hover:bg-slate-800 hover:border-cyan-400/60 text-slate-200 hover:text-cyan-200 inline-flex items-center gap-1.5 text-xs font-bold transition"
          >
            <Search className="w-4 h-4" />
            <kbd className="hidden xl:inline font-mono text-[11px] text-slate-400">
              {formatShortcut('Mod+K')}
            </kbd>
          </button>

          {/* Shortcuts Cheat Sheet */}
          <button
            type="button"
            onClick={() => {
              sound.playUiClick();
              dispatchUxAction('OPEN_SHORTCUTS', 'toolbar');
            }}
            data-ux-tip="Bảng Phím Tắt (?)"
            title="Bảng Tra Cứu Phím Tắt (?)"
            aria-label="Mở bảng phím tắt"
            className="min-w-[38px] min-h-[38px] rounded-xl border border-slate-700 bg-slate-900 hover:bg-slate-800 hover:border-amber-400/60 text-amber-200 flex items-center justify-center transition"
          >
            <Keyboard className="w-4 h-4" />
          </button>
        </aside>
      )}
    </>
  );
};
