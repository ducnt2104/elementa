// src/domain/shortcutsManager.ts
// Centralized Keyboard Shortcuts Manager, Platform Key Formatter & Typed UX Event Bus
// Prevents conflicts when typing inside inputs/textareas/contenteditable and provides
// a single source of truth for both runtime listeners and the Shortcuts Cheat Sheet modal.

export type UxShortcutAction =
  | 'UNDO'
  | 'REDO'
  | 'COPY'
  | 'PASTE'
  | 'DUPLICATE'
  | 'DELETE'
  | 'ESCAPE'
  | 'ZOOM_IN'
  | 'ZOOM_OUT'
  | 'ZOOM_RESET'
  | 'OPEN_SEARCH'
  | 'OPEN_SHORTCUTS'
  | 'ARROW_UP'
  | 'ARROW_DOWN'
  | 'ARROW_LEFT'
  | 'ARROW_RIGHT';

export interface UxActionPayload {
  action: UxShortcutAction;
  source: 'keyboard' | 'toolbar' | 'palette' | 'wheel';
  handled?: boolean;
}

export interface UxFeedbackPayload {
  id: number;
  label: string;
  shortcut?: string;
  tone?: 'cyan' | 'amber' | 'emerald' | 'rose';
}

export interface UxZoomState {
  scale: number;
  contextLabel: string;
  canReset: boolean;
}

export interface UxHistoryState {
  canUndo: boolean;
  canRedo: boolean;
  contextLabel?: string;
}

export interface ShortcutDocItem {
  keys: string[];
  description: string;
}

export interface ShortcutDocGroup {
  id: string;
  title: string;
  accent: 'cyan' | 'amber' | 'emerald' | 'violet';
  items: ShortcutDocItem[];
}

export interface KeyboardEventLike {
  key: string;
  code?: string;
  ctrlKey?: boolean;
  metaKey?: boolean;
  shiftKey?: boolean;
  altKey?: boolean;
  target?: unknown;
}

export function isMacPlatform(): boolean {
  if (typeof navigator === 'undefined') return false;
  const nav = navigator as Navigator & { userAgentData?: { platform?: string } };
  const platform = nav.userAgentData?.platform || navigator.platform || navigator.userAgent || '';
  return /mac|iphone|ipad|ipod/i.test(platform);
}

export function getModKeyLabel(): 'Cmd' | 'Ctrl' {
  return isMacPlatform() ? 'Cmd' : 'Ctrl';
}

export function formatShortcut(combo: string): string {
  const mod = getModKeyLabel();
  return combo.replace(/Mod/g, mod);
}

/**
 * Checks whether the event target is an editable text field so single-key
 * shortcuts never interfere with typing.
 */
export function isEditableTarget(target: unknown): boolean {
  if (!target || typeof target !== 'object') return false;
  const el = target as {
    tagName?: string;
    isContentEditable?: boolean;
    getAttribute?: (name: string) => string | null;
    closest?: (selector: string) => unknown;
  };
  const tag = (el.tagName || '').toUpperCase();
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (el.isContentEditable) return true;
  if (typeof el.getAttribute === 'function') {
    const ce = el.getAttribute('contenteditable');
    if (ce !== null && ce !== 'false') return true;
  }
  if (typeof el.closest === 'function') {
    if (el.closest('input, textarea, select, [contenteditable="true"], [contenteditable=""]')) {
      return true;
    }
  }
  return false;
}

function hasNativeTextSelection(): boolean {
  if (typeof window === 'undefined' || typeof window.getSelection !== 'function') return false;
  const sel = window.getSelection();
  return Boolean(sel && sel.toString().trim().length > 0);
}

/**
 * Pure classifier mapping a KeyboardEvent into a canonical UxShortcutAction.
 * Returns null when the event should be left untouched (e.g., typing inside inputs).
 */
export function classifyShortcutEvent(
  event: KeyboardEventLike,
  options?: { allowCopyWithSelection?: boolean },
): UxShortcutAction | null {
  const key = event.key || '';
  const lower = key.toLowerCase();
  const code = event.code || '';
  const mod = Boolean(event.ctrlKey || event.metaKey);
  const shift = Boolean(event.shiftKey);
  const alt = Boolean(event.altKey);
  const editable = isEditableTarget(event.target);

  // Escape always works (closes modals/panels or clears active focus)
  if (key === 'Escape') {
    return 'ESCAPE';
  }

  // Command Palette: Ctrl/Cmd + K works even if an input is focused
  if (mod && !alt && lower === 'k') {
    return 'OPEN_SEARCH';
  }

  // Zoom controls: Ctrl/Cmd + +, -, 0 work globally
  if (mod && !alt) {
    if (key === '+' || key === '=' || code === 'Equal' || code === 'NumpadAdd') {
      return 'ZOOM_IN';
    }
    if (key === '-' || key === '_' || code === 'Minus' || code === 'NumpadSubtract') {
      return 'ZOOM_OUT';
    }
    if (key === '0' || code === 'Digit0' || code === 'Numpad0') {
      return 'ZOOM_RESET';
    }
  }

  // Never hijack typing inside inputs, textareas, selects, or contenteditable
  if (editable) {
    return null;
  }

  // Modifier editing shortcuts
  if (mod && !alt) {
    if (lower === 'z') {
      return shift ? 'REDO' : 'UNDO';
    }
    if (lower === 'y' && !shift) {
      return 'REDO';
    }
    if (lower === 'd' && !shift) {
      return 'DUPLICATE';
    }
    if (lower === 'c' && !shift) {
      if (!options?.allowCopyWithSelection && hasNativeTextSelection()) {
        return null;
      }
      return 'COPY';
    }
    if (lower === 'v' && !shift) {
      return 'PASTE';
    }
  }

  // Non-modifier global shortcuts (blocked when alt/ctrl/meta held)
  if (!mod && !alt) {
    if (key === '?' || (shift && key === '/')) {
      return 'OPEN_SHORTCUTS';
    }
    if (key === '/' && !shift) {
      return 'OPEN_SEARCH';
    }
    if (key === 'Delete' || key === 'Backspace') {
      return 'DELETE';
    }
    if (key === 'ArrowUp') return 'ARROW_UP';
    if (key === 'ArrowDown') return 'ARROW_DOWN';
    if (key === 'ArrowLeft') return 'ARROW_LEFT';
    if (key === 'ArrowRight') return 'ARROW_RIGHT';
  }

  return null;
}

export function getShortcutCatalog(): ShortcutDocGroup[] {
  const mod = getModKeyLabel();
  return [
    {
      id: 'mouse',
      title: 'Chuột & Trackpad (Mượt 60fps)',
      accent: 'cyan',
      items: [
        { keys: ['Lăn chuột', '2 ngón'], description: 'Cuộn trang tự nhiên; trên bản đồ MOBA: phóng to / thu nhỏ mượt theo con trỏ' },
        { keys: [`${mod} + Lăn chuột`, 'Pinch'], description: 'Phóng to / thu nhỏ (Zoom) mượt theo đúng vị trí con trỏ chuột' },
        { keys: ['Shift + Lăn chuột'], description: 'Cuộn ngang (Bảng Tuần Hoàn, bài trên tay TCG, danh sách ngang) hoặc lia ngang bản đồ MOBA' },
        { keys: ['Kéo chuột giữa'], description: 'Pan — Kéo thả tự do khung nhìn / bản đồ MOBA / Bảng Tuần Hoàn' },
        { keys: ['Giữ Space + Kéo chuột trái'], description: 'Pan — Kéo thả khung nhìn không cần chuột giữa (hỗ trợ laptop trackpad)' },
      ],
    },
    {
      id: 'navigation',
      title: 'Điều Hướng, Tìm Kiếm & Khung Nhìn',
      accent: 'emerald',
      items: [
        { keys: [`${mod} + K`, '/'], description: 'Mở nhanh Thanh Tìm Kiếm & Lệnh (Command Palette: 5 phân khu, 118 nguyên tố, vào trận nhanh)' },
        { keys: ['?'], description: 'Mở / Đóng Bảng Tra Cứu Nhanh Phím Tắt này' },
        { keys: [`${mod} + +`], description: 'Phóng to khung nhìn / bản đồ MOBA / Bảng Tuần Hoàn' },
        { keys: [`${mod} + -`], description: 'Thu nhỏ khung nhìn / bản đồ MOBA / Bảng Tuần Hoàn' },
        { keys: [`${mod} + 0`], description: 'Đặt lại tỷ lệ 100% & Khóa lại Camera vào Tướng (MOBA)' },
        { keys: ['Esc'], description: 'Bỏ chọn hiện tại hoặc đóng cửa sổ / bảng điều khiển đang mở' },
        { keys: ['←', '→', '↑', '↓'], description: 'Di chuyển chọn thẻ bài, chuyển nguyên tố (Z-1/Z+1), hoặc điều hướng danh sách' },
      ],
    },
    {
      id: 'deck',
      title: 'Chỉnh Sửa Bộ Bài (Bộ Bài & Tướng)',
      accent: 'amber',
      items: [
        { keys: [`${mod} + Z`], description: 'Hoàn tác (Undo) thao tác thêm / xóa / nạp bộ bài vừa thực hiện' },
        { keys: [`${mod} + Shift + Z`, `${mod} + Y`], description: 'Làm lại (Redo) thao tác vừa hoàn tác' },
        { keys: [`${mod} + C`], description: 'Sao chép (Copy) lá bài đang được chọn' },
        { keys: [`${mod} + V`], description: 'Dán (Paste) thêm 1 bản sao lá bài vừa copy vào bộ bài' },
        { keys: [`${mod} + D`], description: 'Nhân bản nhanh (Duplicate) lá bài đang chọn vào bộ bài' },
        { keys: ['Delete', 'Backspace'], description: 'Xóa lá bài đang chọn khỏi Main / Extra / Side Deck' },
      ],
    },
    {
      id: 'combat',
      title: 'Chiến Đấu TCG & Đấu Trường MOBA',
      accent: 'violet',
      items: [
        { keys: ['Q', 'W', 'E', 'R'], description: 'MOBA: Tung 3 Kỹ năng chính & Phản Ứng Đặc Biệt [R] | TCG: [R] kích hoạt phản ứng sẵn sàng' },
        { keys: ['Space'], description: 'MOBA: Bấm nhanh để Đánh thường (Giữ + Kéo chuột trái để Pan bản đồ) | TCG: Kết thúc lượt' },
        { keys: ['Enter'], description: 'TCG: Triệu hồi thẻ đang chọn trên tay hoặc tấn công mục tiêu' },
        { keys: ['C'], description: 'MOBA: Khóa lại camera về vị trí Tướng ngay lập tức' },
      ],
    },
  ];
}

// =============================================================================
// Lightweight Leak-Free Typed Event Bus
// =============================================================================
type ActionListener = (payload: UxActionPayload) => void;
type FeedbackListener = (payload: UxFeedbackPayload) => void;
type ZoomListener = (state: UxZoomState) => void;
type HistoryListener = (state: UxHistoryState) => void;

const actionListeners = new Set<ActionListener>();
const feedbackListeners = new Set<FeedbackListener>();
const zoomListeners = new Set<ZoomListener>();
const historyListeners = new Set<HistoryListener>();

let feedbackSeq = 1;
let currentZoomState: UxZoomState = {
  scale: 1,
  contextLabel: 'Giao diện',
  canReset: false,
};
let currentHistoryState: UxHistoryState = {
  canUndo: false,
  canRedo: false,
};

export function subscribeUxAction(listener: ActionListener): () => void {
  actionListeners.add(listener);
  return () => {
    actionListeners.delete(listener);
  };
}

/**
 * Dispatches a UX action to active subscribers (reverse order so most specific/mounted child runs first).
 * Returns true if any subscriber marked `payload.handled = true`.
 */
export function dispatchUxAction(
  action: UxShortcutAction,
  source: UxActionPayload['source'] = 'keyboard',
): boolean {
  const payload: UxActionPayload = { action, source, handled: false };
  const list = Array.from(actionListeners).reverse();
  for (const fn of list) {
    fn(payload);
    if (payload.handled) break;
  }
  return Boolean(payload.handled);
}

export function emitUxFeedback(
  label: string,
  shortcut?: string,
  tone: UxFeedbackPayload['tone'] = 'cyan',
): void {
  const payload: UxFeedbackPayload = {
    id: ++feedbackSeq,
    label,
    shortcut: shortcut ? formatShortcut(shortcut) : undefined,
    tone,
  };
  for (const fn of feedbackListeners) {
    fn(payload);
  }
}

export function subscribeUxFeedback(listener: FeedbackListener): () => void {
  feedbackListeners.add(listener);
  return () => {
    feedbackListeners.delete(listener);
  };
}

export function publishUxZoomState(next: UxZoomState): void {
  currentZoomState = next;
  for (const fn of zoomListeners) {
    fn(next);
  }
}

export function getUxZoomState(): UxZoomState {
  return currentZoomState;
}

export function subscribeUxZoomState(listener: ZoomListener): () => void {
  zoomListeners.add(listener);
  listener(currentZoomState);
  return () => {
    zoomListeners.delete(listener);
  };
}

export function publishUxHistoryState(next: UxHistoryState): void {
  currentHistoryState = next;
  for (const fn of historyListeners) {
    fn(next);
  }
}

export function getUxHistoryState(): UxHistoryState {
  return currentHistoryState;
}

export function subscribeUxHistoryState(listener: HistoryListener): () => void {
  historyListeners.add(listener);
  listener(currentHistoryState);
  return () => {
    historyListeners.delete(listener);
  };
}
