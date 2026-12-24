// src/domain/controlConfig.ts
// Unified Desktop Keybindings & Mobile Drag/Resize HUD Configuration for ELEMENTA (TCG & MOBA)

export type DesktopActionKey =
  | 'moveUp'
  | 'moveDown'
  | 'moveLeft'
  | 'moveRight'
  | 'basicAttack'
  | 'skill1'
  | 'skill2'
  | 'skill3'
  | 'ultimate'
  | 'summonerD'
  | 'summonerF'
  | 'recall'
  | 'quickShop'
  | 'tcgNextPhase'
  | 'tcgChainActivate'
  | 'scoreboard'
  | 'cancel';

export type MobileHudElementId =
  | 'joystick'
  | 'basicAttack'
  | 'skill1'
  | 'skill2'
  | 'skill3'
  | 'ultimate'
  | 'quickAction'
  | 'endTurn';

export interface MobileHudElementLayout {
  id: MobileHudElementId;
  labelVi: string;
  shortLabel: string;
  xPct: number; // 5..95 (% of viewport width)
  yPct: number; // 10..92 (% of viewport height)
  scale: number; // 0.7..1.4
  opacity: number; // 0.3..1.0
}

export type DesktopKeybindings = Record<DesktopActionKey, string>;

export interface ControlConfigProfile {
  desktop: DesktopKeybindings;
  mobileHud: Record<MobileHudElementId, MobileHudElementLayout>;
  quickCast: boolean;
  autoAimAssist: boolean;
  updatedAt: number;
}

export interface DesktopActionMeta {
  key: DesktopActionKey;
  labelVi: string;
  category: 'MOBA_MOVE' | 'MOBA_COMBAT' | 'TCG_DUEL' | 'SYSTEM';
  descriptionVi: string;
}

export const DESKTOP_ACTION_META: DesktopActionMeta[] = [
  { key: 'moveUp', labelVi: 'Di chuyển Lên', category: 'MOBA_MOVE', descriptionVi: 'Di chuyển tướng lên phía trên (MOBA)' },
  { key: 'moveDown', labelVi: 'Di chuyển Xuống', category: 'MOBA_MOVE', descriptionVi: 'Di chuyển tướng xuống phía dưới (MOBA)' },
  { key: 'moveLeft', labelVi: 'Di chuyển Trái', category: 'MOBA_MOVE', descriptionVi: 'Di chuyển tướng sang trái (MOBA)' },
  { key: 'moveRight', labelVi: 'Di chuyển Phải', category: 'MOBA_MOVE', descriptionVi: 'Di chuyển tướng sang phải (MOBA)' },
  { key: 'basicAttack', labelVi: 'Đánh Thường / Tấn Công Di Chuyển', category: 'MOBA_COMBAT', descriptionVi: 'Kích hoạt đánh thường hoặc Attack-Move' },
  { key: 'skill1', labelVi: 'Kỹ năng 1 (Q)', category: 'MOBA_COMBAT', descriptionVi: 'Thi triển Kỹ năng nguyên tố 1' },
  { key: 'skill2', labelVi: 'Kỹ năng 2 (W)', category: 'MOBA_COMBAT', descriptionVi: 'Thi triển Kỹ năng nguyên tố 2' },
  { key: 'skill3', labelVi: 'Kỹ năng 3 (E)', category: 'MOBA_COMBAT', descriptionVi: 'Thi triển Kỹ năng cơ động / phòng thủ 3' },
  { key: 'ultimate', labelVi: 'Chiêu Cuối (R)', category: 'MOBA_COMBAT', descriptionVi: 'Kích hoạt Tuyệt Kỹ Phản Ứng Hóa Học' },
  { key: 'summonerD', labelVi: 'Phép Bổ Trợ 1 (D)', category: 'MOBA_COMBAT', descriptionVi: 'Tốc Biến / Tăng Tốc / Trừng Phạt' },
  { key: 'summonerF', labelVi: 'Phép Bổ Trợ 2 (F)', category: 'MOBA_COMBAT', descriptionVi: 'Hồi Phục / Kiệt Sức / Thanh Tẩy' },
  { key: 'recall', labelVi: 'Biến Về (Recall)', category: 'MOBA_COMBAT', descriptionVi: 'Quay về bệ đá cổ hồi phục máu & năng lượng' },
  { key: 'quickShop', labelVi: 'Mở Cửa Hàng Nhanh', category: 'MOBA_COMBAT', descriptionVi: 'Mở/đóng Shop trang bị hóa học trong trận' },
  { key: 'tcgNextPhase', labelVi: 'Chuyển Pha / Kết Thúc Lượt (TCG)', category: 'TCG_DUEL', descriptionVi: 'Chuyển nhanh pha tiếp theo trong trận TCG' },
  { key: 'tcgChainActivate', labelVi: 'Kích Hoạt Bẫy / Chuỗi Phản Ứng (TCG)', category: 'TCG_DUEL', descriptionVi: 'Mở bảng phản ứng hóa học hoặc chuỗi Chain' },
  { key: 'scoreboard', labelVi: 'Bảng Điểm KDA / Tổng Quan', category: 'SYSTEM', descriptionVi: 'Xem bảng thông số KDA hoặc trạng thái trận' },
  { key: 'cancel', labelVi: 'Hủy Thao Tác / Tạm Dừng', category: 'SYSTEM', descriptionVi: 'Hủy chọn mục tiêu hoặc mở menu Tạm dừng' },
];

export const DEFAULT_DESKTOP_KEYBINDINGS: DesktopKeybindings = {
  moveUp: 'ArrowUp',
  moveDown: 'ArrowDown',
  moveLeft: 'ArrowLeft',
  moveRight: 'ArrowRight',
  basicAttack: 'KeyA',
  skill1: 'KeyQ',
  skill2: 'KeyW',
  skill3: 'KeyE',
  ultimate: 'KeyR',
  summonerD: 'KeyD',
  summonerF: 'KeyF',
  recall: 'KeyB',
  quickShop: 'KeyP',
  tcgNextPhase: 'Space',
  tcgChainActivate: 'KeyC',
  scoreboard: 'Tab',
  cancel: 'Escape',
};

export const DEFAULT_MOBILE_HUD_LAYOUT: Record<MobileHudElementId, MobileHudElementLayout> = {
  joystick: { id: 'joystick', labelVi: 'Cần Di Chuyển (Joystick)', shortLabel: 'MOVE', xPct: 14, yPct: 76, scale: 1.0, opacity: 0.85 },
  basicAttack: { id: 'basicAttack', labelVi: 'Đánh Thường', shortLabel: 'ATK', xPct: 89, yPct: 82, scale: 1.1, opacity: 0.92 },
  skill1: { id: 'skill1', labelVi: 'Kỹ năng 1 (Q)', shortLabel: 'Q', xPct: 76, yPct: 85, scale: 1.0, opacity: 0.9 },
  skill2: { id: 'skill2', labelVi: 'Kỹ năng 2 (W)', shortLabel: 'W', xPct: 79, yPct: 68, scale: 1.0, opacity: 0.9 },
  skill3: { id: 'skill3', labelVi: 'Kỹ năng 3 (E)', shortLabel: 'E', xPct: 88, yPct: 58, scale: 1.0, opacity: 0.9 },
  ultimate: { id: 'ultimate', labelVi: 'Chiêu Cuối (R)', shortLabel: 'R', xPct: 91, yPct: 40, scale: 1.05, opacity: 0.95 },
  quickAction: { id: 'quickAction', labelVi: 'Thao Tác Nhanh / Biến Về', shortLabel: 'SHOP', xPct: 64, yPct: 85, scale: 0.9, opacity: 0.85 },
  endTurn: { id: 'endTurn', labelVi: 'Chuyển Pha / Kết Lượt (TCG)', shortLabel: 'PHA', xPct: 90, yPct: 70, scale: 1.0, opacity: 0.92 },
};

const CONTROL_CONFIG_STORAGE_KEY = 'elementa_control_config_v1';

type ConfigListener = (config: ControlConfigProfile) => void;
const listeners = new Set<ConfigListener>();

export function getDefaultControlConfig(): ControlConfigProfile {
  const mobileHudCopy = {} as Record<MobileHudElementId, MobileHudElementLayout>;
  for (const key of Object.keys(DEFAULT_MOBILE_HUD_LAYOUT) as MobileHudElementId[]) {
    mobileHudCopy[key] = { ...DEFAULT_MOBILE_HUD_LAYOUT[key] };
  }
  return {
    desktop: { ...DEFAULT_DESKTOP_KEYBINDINGS },
    mobileHud: mobileHudCopy,
    quickCast: false,
    autoAimAssist: true,
    updatedAt: Date.now(),
  };
}

export function loadControlConfig(): ControlConfigProfile {
  const fallback = getDefaultControlConfig();
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(CONTROL_CONFIG_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<ControlConfigProfile>;

    const mergedDesktop: DesktopKeybindings = {
      ...fallback.desktop,
      ...(parsed.desktop || {}),
    };

    const mergedMobile = { ...fallback.mobileHud };
    if (parsed.mobileHud) {
      for (const id of Object.keys(fallback.mobileHud) as MobileHudElementId[]) {
        const incoming = parsed.mobileHud[id];
        if (incoming) {
          mergedMobile[id] = {
            ...fallback.mobileHud[id],
            xPct: Math.max(5, Math.min(95, Number(incoming.xPct ?? fallback.mobileHud[id].xPct))),
            yPct: Math.max(10, Math.min(92, Number(incoming.yPct ?? fallback.mobileHud[id].yPct))),
            scale: Math.max(0.7, Math.min(1.4, Number(incoming.scale ?? fallback.mobileHud[id].scale))),
            opacity: Math.max(0.3, Math.min(1.0, Number(incoming.opacity ?? fallback.mobileHud[id].opacity))),
          };
        }
      }
    }

    return {
      desktop: mergedDesktop,
      mobileHud: mergedMobile,
      quickCast: Boolean(parsed.quickCast),
      autoAimAssist: parsed.autoAimAssist !== undefined ? Boolean(parsed.autoAimAssist) : true,
      updatedAt: Number(parsed.updatedAt) || Date.now(),
    };
  } catch {
    return fallback;
  }
}

export function saveControlConfig(config: ControlConfigProfile): ControlConfigProfile {
  const next: ControlConfigProfile = {
    ...config,
    updatedAt: Date.now(),
  };
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(CONTROL_CONFIG_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage failure
    }
  }
  for (const cb of listeners) {
    try {
      cb(next);
    } catch {
      // ignore listener errors
    }
  }
  return next;
}

export function resetControlConfig(): ControlConfigProfile {
  return saveControlConfig(getDefaultControlConfig());
}

export function subscribeControlConfig(cb: ConfigListener): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

export function formatKeyCodeLabel(code: string): string {
  if (!code) return '—';
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  switch (code) {
    case 'ArrowUp': return '↑';
    case 'ArrowDown': return '↓';
    case 'ArrowLeft': return '←';
    case 'ArrowRight': return '→';
    case 'Space': return 'SPACE';
    case 'Escape': return 'ESC';
    case 'Tab': return 'TAB';
    case 'Enter': return 'ENTER';
    default: return code.toUpperCase();
  }
}

export function matchesKeyBinding(e: KeyboardEvent, boundCode: string): boolean {
  if (!boundCode) return false;
  if (e.code === boundCode) return true;
  // Also support legacy single-char key matching (e.g. 'KeyQ' vs 'q')
  if (boundCode.startsWith('Key') && e.key.toLowerCase() === boundCode.slice(3).toLowerCase()) {
    return true;
  }
  return false;
}
