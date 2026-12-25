// src/components/ui/QuickControlsDock.tsx
// Non-Obstructive Collapsible Quick Controls Pill + Top-Right Shortcut Visual Feedback Toast
// Starts collapsed at bottom-left so it NEVER covers bottom-right purchase buttons, pagination, or cards.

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
  SlidersHorizontal,
  Sparkles,
  Undo2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';

export interface QuickControlsDockProps {
  /** Hide floating dock inside MOBA or full-screen Gacha route */
  hideDockButtons?: boolean;
  isSpacePanReady?: boolean;
}

export const QuickControlsDock: React.FC<QuickControlsDockProps> = ({
  hideDockButtons = false,
  isSpacePanReady = false,
}) => {
  const [expanded, setExpanded] = useState<boolean>(false);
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
  const showHistoryControls =
    historyState.canUndo || historyState.canRedo || Boolean(historyState.contextLabel);

  return (
    <>
      {/* =====================================================================
          TOP-RIGHT INSTANT VISUAL FEEDBACK TOAST (Highest Z-Index, Zero Overlap)
          ===================================================================== */}
      {(feedback || isSpacePanReady) && (
        <div
          role="status"
          aria-live="polite"
          data-testid="ux-feedback-toast"
          className="fixed top-20 right-4 z-[95] pointer-events-none animate-slideDown max-w-sm"
        >
          <div
            className={`px-4 py-2.5 rounded-2xl border backdrop-blur-md shadow-2xl flex items-center gap-2.5 text-sm font-bold ${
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
            <span className="truncate">
              {feedback
                ? feedback.label
                : 'Chế độ Kéo Khung Nhìn (Pan) — Giữ Space + Kéo chuột trái'}
            </span>
            {feedback?.shortcut && (
              <kbd className="px-2 py-0.5 rounded-md bg-slate-950/90 border border-slate-600 font-mono text-xs text-cyan-200 shrink-0">
                {feedback.shortcut}
              </kbd>
            )}
          </div>
        </div>
      )}

      {/* =====================================================================
          COLLAPSIBLE NON-OBSTRUCTIVE CONTROLS PILL (Bottom-Left, Collapsed by Default)
          ===================================================================== */}
      {!hideDockButtons && (
        <aside
          aria-label="Thanh điều khiển nhanh"
          data-testid="quick-controls-dock"
          className="hidden sm:flex fixed bottom-20 lg:bottom-4 left-4 z-30 items-center gap-1.5"
        >
          {!expanded ? (
            <button
              type="button"
              onClick={() => {
                sound.playUiClick();
                setExpanded(true);
              }}
              data-ux-tip="Mở công cụ Zoom / Phím tắt"
              title="Mở nhanh công cụ Zoom, Undo/Redo & Phím tắt"
              aria-label="Mở công cụ điều khiển nhanh"
              className="h-10 px-3 rounded-full bg-slate-950/90 hover:bg-slate-900 backdrop-blur-md border border-slate-700/90 hover:border-cyan-400/60 text-slate-200 hover:text-cyan-200 shadow-lg inline-flex items-center gap-1.5 text-xs font-mono font-bold transition"
            >
              <SlidersHorizontal className="w-4 h-4 text-cyan-300" />
              <span>{zoomPct}%</span>
            </button>
          ) : (
            <div className="flex items-center gap-1.5 p-1.5 rounded-2xl bg-slate-950/95 backdrop-blur-md border border-slate-700/90 shadow-2xl shadow-black/60 animate-fadeIn">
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
                    className="min-w-[36px] min-h-[36px] rounded-xl border border-slate-700 bg-slate-900 hover:bg-slate-800 hover:border-amber-400/60 disabled:opacity-35 text-amber-200 flex items-center justify-center transition"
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
                    className="min-w-[36px] min-h-[36px] rounded-xl border border-slate-700 bg-slate-900 hover:bg-slate-800 hover:border-amber-400/60 disabled:opacity-35 text-amber-200 flex items-center justify-center transition"
                  >
                    <Redo2 className="w-4 h-4" />
                  </button>
                  <span className="w-px h-5 bg-slate-700 mx-0.5" aria-hidden="true" />
                </>
              )}

              <button
                type="button"
                onClick={() => {
                  sound.playUiClick();
                  dispatchUxAction('ZOOM_OUT', 'toolbar');
                }}
                data-ux-tip={`Thu nhỏ (${formatShortcut('Mod + -')})`}
                title={`Thu nhỏ (${formatShortcut('Mod + -')})`}
                aria-label="Thu nhỏ"
                className="min-w-[36px] min-h-[36px] rounded-xl border border-slate-700 bg-slate-900 hover:bg-slate-800 hover:border-cyan-400/60 text-slate-200 hover:text-white flex items-center justify-center transition"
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
                className={`min-h-[36px] px-2.5 rounded-xl border font-mono text-xs font-extrabold inline-flex items-center gap-1 transition ${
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
                className="min-w-[36px] min-h-[36px] rounded-xl border border-slate-700 bg-slate-900 hover:bg-slate-800 hover:border-cyan-400/60 text-slate-200 hover:text-white flex items-center justify-center transition"
              >
                <ZoomIn className="w-4 h-4" />
              </button>

              <span className="w-px h-5 bg-slate-700 mx-0.5" aria-hidden="true" />

              <button
                type="button"
                onClick={() => {
                  sound.playUiClick();
                  dispatchUxAction('OPEN_SEARCH', 'toolbar');
                }}
                data-ux-tip={`Tìm nhanh (${formatShortcut('Mod + K')})`}
                title={`Tìm nhanh & Lệnh (${formatShortcut('Mod + K')} hoặc /)`}
                aria-label="Mở tìm kiếm nhanh"
                className="min-h-[36px] px-2.5 rounded-xl border border-slate-700 bg-slate-900 hover:bg-slate-800 hover:border-cyan-400/60 text-slate-200 hover:text-cyan-200 inline-flex items-center gap-1 text-xs font-bold transition"
              >
                <Search className="w-4 h-4" />
                <kbd className="font-mono text-[11px] text-slate-400">{formatShortcut('Mod+K')}</kbd>
              </button>

              <button
                type="button"
                onClick={() => {
                  sound.playUiClick();
                  dispatchUxAction('OPEN_SHORTCUTS', 'toolbar');
                }}
                data-ux-tip="Bảng Phím Tắt (?)"
                title="Bảng Tra Cứu Phím Tắt (?)"
                aria-label="Mở bảng phím tắt"
                className="min-w-[36px] min-h-[36px] rounded-xl border border-slate-700 bg-slate-900 hover:bg-slate-800 hover:border-amber-400/60 text-amber-200 flex items-center justify-center transition"
              >
                <Keyboard className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => {
                  sound.playUiClick();
                  setExpanded(false);
                }}
                title="Thu gọn thanh công cụ"
                aria-label="Thu gọn thanh công cụ"
                className="min-w-[32px] min-h-[36px] rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-400 hover:text-white flex items-center justify-center transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}
        </aside>
      )}
    </>
  );
};
