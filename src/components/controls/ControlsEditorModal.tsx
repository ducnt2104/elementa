// src/components/controls/ControlsEditorModal.tsx
// Interactive Desktop Keybindings & Mobile Touch/Drag HUD Layout Editor for ELEMENTA

import React, { useEffect, useRef, useState } from 'react';
import {
  ControlConfigProfile,
  DESKTOP_ACTION_META,
  DesktopActionKey,
  MobileHudElementId,
  MobileHudElementLayout,
  formatKeyCodeLabel,
  getDefaultControlConfig,
  loadControlConfig,
  resetControlConfig,
  saveControlConfig,
} from '../../domain/controlConfig';
import { sound } from '../../audio/soundEngine';
import {
  Keyboard,
  Smartphone,
  RotateCcw,
  Save,
  X,
  Check,
  Move,
  Sliders,
  Sparkles,
  Crosshair,
  Shield,
} from 'lucide-react';

export interface ControlsEditorModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialTab?: 'DESKTOP' | 'MOBILE_HUD';
}

const ELEMENT_COLOR_MAP: Record<MobileHudElementId, string> = {
  joystick: 'border-cyan-400 bg-cyan-500/20 text-cyan-200',
  basicAttack: 'border-rose-400 bg-rose-500/25 text-rose-100',
  skill1: 'border-amber-400 bg-amber-500/25 text-amber-100',
  skill2: 'border-emerald-400 bg-emerald-500/25 text-emerald-100',
  skill3: 'border-sky-400 bg-sky-500/25 text-sky-100',
  ultimate: 'border-fuchsia-400 bg-fuchsia-500/30 text-fuchsia-100',
  quickAction: 'border-indigo-400 bg-indigo-500/25 text-indigo-100',
  endTurn: 'border-teal-400 bg-teal-500/25 text-teal-100',
};

export const ControlsEditorModal: React.FC<ControlsEditorModalProps> = ({
  isOpen,
  onClose,
  initialTab = 'DESKTOP',
}) => {
  const [activeTab, setActiveTab] = useState<'DESKTOP' | 'MOBILE_HUD'>(initialTab);
  const [draft, setDraft] = useState<ControlConfigProfile>(() => loadControlConfig());
  const [listeningAction, setListeningAction] = useState<DesktopActionKey | null>(null);
  const [selectedHudId, setSelectedHudId] = useState<MobileHudElementId>('joystick');
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const canvasRef = useRef<HTMLDivElement | null>(null);
  const draggingIdRef = useRef<MobileHudElementId | null>(null);

  useEffect(() => {
    if (isOpen) {
      setDraft(loadControlConfig());
      setActiveTab(initialTab);
      setListeningAction(null);
      setSavedNotice(null);
    }
  }, [isOpen, initialTab]);

  // Capture Desktop Key Rebinding
  useEffect(() => {
    if (!isOpen || !listeningAction) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();

      if (e.code === 'Escape' && listeningAction !== 'cancel') {
        setListeningAction(null);
        return;
      }

      sound.playUiClick();
      setDraft((prev) => {
        const nextDesktop = { ...prev.desktop };
        // Swap key if another action already uses this key to prevent silent conflicts
        const conflictKey = (Object.keys(nextDesktop) as DesktopActionKey[]).find(
          (k) => k !== listeningAction && nextDesktop[k] === e.code,
        );
        if (conflictKey) {
          nextDesktop[conflictKey] = nextDesktop[listeningAction];
        }
        nextDesktop[listeningAction] = e.code;
        return { ...prev, desktop: nextDesktop };
      });
      setListeningAction(null);
    };

    window.addEventListener('keydown', handleKeyDown, { capture: true });
    return () => window.removeEventListener('keydown', handleKeyDown, { capture: true });
  }, [isOpen, listeningAction]);

  if (!isOpen) return null;

  const selectedElement: MobileHudElementLayout = draft.mobileHud[selectedHudId];

  const updateHudElement = (id: MobileHudElementId, patch: Partial<MobileHudElementLayout>) => {
    setDraft((prev) => ({
      ...prev,
      mobileHud: {
        ...prev.mobileHud,
        [id]: {
          ...prev.mobileHud[id],
          ...patch,
        },
      },
    }));
  };

  const handlePointerMoveOnCanvas = (clientX: number, clientY: number) => {
    const id = draggingIdRef.current;
    const box = canvasRef.current?.getBoundingClientRect();
    if (!id || !box || box.width <= 0 || box.height <= 0) return;

    const rawX = ((clientX - box.left) / box.width) * 100;
    const rawY = ((clientY - box.top) / box.height) * 100;
    const clampedX = Math.round(Math.max(6, Math.min(94, rawX)) * 10) / 10;
    const clampedY = Math.round(Math.max(12, Math.min(90, rawY)) * 10) / 10;

    updateHudElement(id, { xPct: clampedX, yPct: clampedY });
  };

  const handleSave = () => {
    sound.playUiClick();
    saveControlConfig(draft);
    setSavedNotice('Đã lưu cấu hình điều khiển thành công!');
    setTimeout(() => setSavedNotice(null), 2600);
  };

  const handleReset = () => {
    sound.playUiClick();
    const fresh = resetControlConfig();
    setDraft(fresh);
    setSavedNotice('Đã khôi phục bố cục & phím tắt mặc định.');
    setTimeout(() => setSavedNotice(null), 2600);
  };

  const handlePresetWasd = () => {
    sound.playUiClick();
    setDraft((prev) => ({
      ...prev,
      desktop: {
        ...prev.desktop,
        moveUp: 'KeyW',
        moveDown: 'KeyS',
        moveLeft: 'KeyA',
        moveRight: 'KeyD',
        skill1: 'Digit1',
        skill2: 'Digit2',
        skill3: 'Digit3',
        ultimate: 'Digit4',
        basicAttack: 'Space',
      },
    }));
    setSavedNotice('Đã áp dụng bộ phím WASD + 1/2/3/4 (nhấn Lưu để áp dụng).');
  };

  const handlePresetMobaClassic = () => {
    sound.playUiClick();
    setDraft((prev) => ({
      ...prev,
      desktop: { ...getDefaultControlConfig().desktop },
    }));
    setSavedNotice('Đã áp dụng bộ phím MOBA Chuẩn Q/W/E/R + Mũi tên.');
  };

  const categories: Array<{ id: 'MOBA_MOVE' | 'MOBA_COMBAT' | 'TCG_DUEL' | 'SYSTEM'; title: string }> = [
    { id: 'MOBA_MOVE', title: 'Di Chuyển MOBA' },
    { id: 'MOBA_COMBAT', title: 'Chiến Đấu & Kỹ Năng MOBA' },
    { id: 'TCG_DUEL', title: 'Điều Khiển Nhanh TCG' },
    { id: 'SYSTEM', title: 'Hệ Thống' },
  ];

  return (
    <div className="fixed inset-0 z-[120] bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-2 sm:p-4 animate-fadeIn">
      <div className="w-full max-w-5xl max-h-[92vh] rounded-2xl bg-[#0B0F19] border border-cyan-500/40 shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-800 bg-gradient-to-r from-slate-900 via-[#0F172A] to-slate-900 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-cyan-500 to-indigo-600 flex items-center justify-center text-white shadow-lg">
              <Sliders className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-extrabold text-white tracking-wide">
                Tùy Chỉnh Điều Khiển &amp; Mobile HUD
              </h2>
              <p className="text-xs text-slate-400">
                Gán phím tắt PC (TCG &amp; MOBA) và kéo thả bố cục nút cảm ứng cho di động
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                sound.playUiClick();
                setActiveTab('DESKTOP');
              }}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all ${
                activeTab === 'DESKTOP'
                  ? 'bg-cyan-500 text-slate-950 shadow-lg shadow-cyan-500/25'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              <Keyboard className="w-4 h-4" />
              Phím Tắt Desktop
            </button>
            <button
              onClick={() => {
                sound.playUiClick();
                setActiveTab('MOBILE_HUD');
              }}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all ${
                activeTab === 'MOBILE_HUD'
                  ? 'bg-cyan-500 text-slate-950 shadow-lg shadow-cyan-500/25'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              <Smartphone className="w-4 h-4" />
              Bố Cục Mobile HUD
            </button>
            <button
              onClick={onClose}
              className="p-2 rounded-xl bg-slate-800 hover:bg-rose-500/20 text-slate-300 hover:text-rose-300 transition-colors"
              aria-label="Đóng"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-5">
          {savedNotice && (
            <div className="px-4 py-2.5 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-xs font-semibold flex items-center gap-2">
              <Check className="w-4 h-4 shrink-0" />
              <span>{savedNotice}</span>
            </div>
          )}

          {activeTab === 'DESKTOP' ? (
            <div className="space-y-5">
              {/* Quick Presets & Combat Assists */}
              <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-slate-900/80 border border-slate-800">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-bold text-slate-400 uppercase tracking-wider mr-1">
                    Cấu Hình Mẫu:
                  </span>
                  <button
                    onClick={handlePresetMobaClassic}
                    className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-cyan-500/20 border border-slate-700 hover:border-cyan-500/50 text-xs font-bold text-cyan-200 transition-all"
                  >
                    Chuẩn MOBA (Q/W/E/R)
                  </button>
                  <button
                    onClick={handlePresetWasd}
                    className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-indigo-500/20 border border-slate-700 hover:border-indigo-500/50 text-xs font-bold text-indigo-200 transition-all"
                  >
                    Di Chuyển WASD + 1/2/3/4
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-4 text-xs">
                  <label className="flex items-center gap-2 cursor-pointer text-slate-200 font-semibold">
                    <input
                      type="checkbox"
                      checked={draft.quickCast}
                      onChange={(e) => setDraft((p) => ({ ...p, quickCast: e.target.checked }))}
                      className="rounded border-slate-600 bg-slate-800 text-cyan-500 focus:ring-cyan-500"
                    />
                    <Crosshair className="w-3.5 h-3.5 text-cyan-400" />
                    Tung Chiêu Nhanh (Quick Cast)
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer text-slate-200 font-semibold">
                    <input
                      type="checkbox"
                      checked={draft.autoAimAssist}
                      onChange={(e) => setDraft((p) => ({ ...p, autoAimAssist: e.target.checked }))}
                      className="rounded border-slate-600 bg-slate-800 text-cyan-500 focus:ring-cyan-500"
                    />
                    <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                    Hỗ Trợ Ngắm Mục Tiêu
                  </label>
                </div>
              </div>

              {/* Keybindings by Category */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {categories.map((cat) => {
                  const items = DESKTOP_ACTION_META.filter((m) => m.category === cat.id);
                  return (
                    <div
                      key={cat.id}
                      className="rounded-xl bg-slate-900/70 border border-slate-800 p-4 space-y-2.5"
                    >
                      <h3 className="text-xs font-black uppercase tracking-wider text-cyan-300 flex items-center gap-1.5">
                        <Shield className="w-3.5 h-3.5" />
                        {cat.title}
                      </h3>
                      <div className="space-y-2">
                        {items.map((item) => {
                          const isListening = listeningAction === item.key;
                          const boundCode = draft.desktop[item.key];
                          return (
                            <div
                              key={item.key}
                              className="flex items-center justify-between gap-3 px-3 py-2 rounded-lg bg-slate-950/70 border border-slate-800/80"
                            >
                              <div className="min-w-0">
                                <div className="text-xs font-bold text-slate-100 truncate">
                                  {item.labelVi}
                                </div>
                                <div className="text-[11px] text-slate-400 truncate">
                                  {item.descriptionVi}
                                </div>
                              </div>
                              <button
                                onClick={() => {
                                  sound.playUiClick();
                                  setListeningAction(isListening ? null : item.key);
                                }}
                                className={`shrink-0 min-w-[78px] px-3 py-1.5 rounded-lg font-mono text-xs font-black border transition-all ${
                                  isListening
                                    ? 'bg-amber-500 text-slate-950 border-amber-300 animate-pulse'
                                    : 'bg-slate-800 hover:bg-slate-700 text-cyan-300 border-cyan-500/30'
                                }`}
                              >
                                {isListening ? 'Nhấn phím...' : formatKeyCodeLabel(boundCode)}
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Interactive Mobile Drag & Resize Canvas */}
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300">
                <div className="flex items-center gap-2">
                  <Move className="w-4 h-4 text-cyan-400" />
                  <span>
                    Kéo thả trực tiếp các nút trên màn hình mô phỏng bên dưới để đặt lại vị trí, sau đó tinh chỉnh kích thước &amp; độ mờ.
                  </span>
                </div>
                <span className="font-mono text-[11px] text-cyan-300">
                  Đang chọn: {selectedElement.labelVi} ({selectedElement.xPct}%, {selectedElement.yPct}%)
                </span>
              </div>

              <div
                ref={canvasRef}
                onPointerMove={(e) => handlePointerMoveOnCanvas(e.clientX, e.clientY)}
                onPointerUp={() => {
                  draggingIdRef.current = null;
                }}
                onPointerLeave={() => {
                  draggingIdRef.current = null;
                }}
                className="relative w-full aspect-[16/9] min-h-[260px] max-h-[420px] rounded-2xl border-2 border-cyan-500/40 bg-[radial-gradient(ellipse_at_center,_rgba(14,165,233,0.14),_rgba(11,15,25,0.98))] overflow-hidden select-none touch-none shadow-inner"
              >
                {/* Simulated battlefield grid */}
                <div
                  className="absolute inset-0 opacity-20 pointer-events-none"
                  style={{
                    backgroundImage:
                      'linear-gradient(to right, rgba(56,189,248,0.25) 1px, transparent 1px), linear-gradient(to bottom, rgba(56,189,248,0.25) 1px, transparent 1px)',
                    backgroundSize: '36px 36px',
                  }}
                />

                {/* Top simulated status strip */}
                <div className="absolute top-3 left-1/2 -translate-x-1/2 px-4 py-1 rounded-full bg-slate-900/80 border border-slate-700 text-[11px] font-mono text-slate-300 pointer-events-none">
                  Màn Hình Mô Phỏng Ngang (Landscape Battle HUD)
                </div>

                {(Object.keys(draft.mobileHud) as MobileHudElementId[]).map((id) => {
                  const el = draft.mobileHud[id];
                  const isSelected = selectedHudId === id;
                  const basePx = id === 'joystick' ? 88 : id === 'basicAttack' ? 62 : 48;
                  const sizePx = Math.round(basePx * el.scale);

                  return (
                    <div
                      key={id}
                      role="button"
                      tabIndex={0}
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
                        draggingIdRef.current = id;
                        setSelectedHudId(id);
                      }}
                      onPointerUp={(e) => {
                        e.stopPropagation();
                        draggingIdRef.current = null;
                      }}
                      onClick={() => setSelectedHudId(id)}
                      style={{
                        left: `${el.xPct}%`,
                        top: `${el.yPct}%`,
                        width: `${sizePx}px`,
                        height: `${sizePx}px`,
                        opacity: el.opacity,
                      }}
                      className={`absolute -translate-x-1/2 -translate-y-1/2 rounded-full border-2 flex flex-col items-center justify-center cursor-grab active:cursor-grabbing transition-shadow ${
                        ELEMENT_COLOR_MAP[id]
                      } ${isSelected ? 'ring-2 ring-white shadow-lg shadow-cyan-400/40 z-20' : 'z-10'}`}
                    >
                      <span className="font-mono font-black text-[11px] leading-none">
                        {el.shortLabel}
                      </span>
                      <span className="text-[9px] opacity-80 mt-0.5">
                        {Math.round(el.scale * 100)}%
                      </span>
                    </div>
                  );
                })}
              </div>

              {/* Selected Control Sliders & Selector Strip */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 p-4 rounded-xl bg-slate-900/80 border border-slate-800">
                <div className="space-y-2">
                  <div className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                    Chọn Nút Cảm Ứng
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {(Object.keys(draft.mobileHud) as MobileHudElementId[]).map((id) => (
                      <button
                        key={id}
                        onClick={() => setSelectedHudId(id)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-all ${
                          selectedHudId === id
                            ? 'bg-cyan-500 text-slate-950 border-cyan-300'
                            : 'bg-slate-800 text-slate-300 border-slate-700 hover:bg-slate-700'
                        }`}
                      >
                        {draft.mobileHud[id].shortLabel}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-slate-200">Kích Thước Nút</span>
                    <span className="font-mono font-bold text-cyan-300">
                      {Math.round(selectedElement.scale * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={70}
                    max={140}
                    step={5}
                    value={Math.round(selectedElement.scale * 100)}
                    onChange={(e) =>
                      updateHudElement(selectedHudId, { scale: Number(e.target.value) / 100 })
                    }
                    className="w-full accent-cyan-400"
                  />
                  <div className="flex justify-between text-[10px] text-slate-500 font-mono">
                    <span>70%</span>
                    <span>100%</span>
                    <span>140%</span>
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-slate-200">Độ Mờ (Opacity)</span>
                    <span className="font-mono font-bold text-amber-300">
                      {Math.round(selectedElement.opacity * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={30}
                    max={100}
                    step={5}
                    value={Math.round(selectedElement.opacity * 100)}
                    onChange={(e) =>
                      updateHudElement(selectedHudId, { opacity: Number(e.target.value) / 100 })
                    }
                    className="w-full accent-amber-400"
                  />
                  <div className="flex justify-between text-[10px] text-slate-500 font-mono">
                    <span>30%</span>
                    <span>65%</span>
                    <span>100%</span>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="px-5 py-3.5 border-t border-slate-800 bg-slate-900/90 flex flex-wrap items-center justify-between gap-3">
          <button
            onClick={handleReset}
            className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white border border-slate-700 text-xs font-bold flex items-center gap-1.5 transition-all"
          >
            <RotateCcw className="w-4 h-4" />
            Khôi Phục Mặc Định
          </button>

          <div className="flex items-center gap-2">
            <button
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold transition-all"
            >
              Đóng
            </button>
            <button
              onClick={handleSave}
              className="px-5 py-2 rounded-xl bg-gradient-to-r from-cyan-500 to-indigo-600 hover:from-cyan-400 hover:to-indigo-500 text-white font-black text-xs uppercase tracking-wider flex items-center gap-1.5 shadow-lg shadow-cyan-500/25 transition-all"
            >
              <Save className="w-4 h-4" />
              Lưu Cấu Hình
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
