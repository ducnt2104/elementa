// src/components/vfx/VfxVaultModal.tsx
// 530+ Unique VFX Vault & 1-Click Combo Loadout Preset Studio (Phase 2 — Parts 2, 4.3 & 4.4)
// Allows players to browse all 10 mandatory VFX groups (530+ unique effects), fire any effect
// live on a 60-120FPS Canvas testing stage, equip into Combo Loadout slots, and switch/save Presets!

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Flame,
  Layers,
  Save,
  Search,
  Sparkles,
  X,
  Zap,
} from 'lucide-react';
import { ModalPortal } from '../ui/ModalPortal';
import { VfxCanvasStageEngine } from '../../vfx/vfxCanvasStage';
import {
  ALL_UNIQUE_VFX_500,
  getVfxGroupCounts,
  TOTAL_UNIQUE_VFX_COUNT,
  VFX_GROUPS_10,
  type UniqueVfxSpec,
  type VfxGroupId,
  type VfxInspirationTag,
  type VfxRarityTier,
} from '../../vfx/vfxCatalog500';
import {
  applyComboPreset,
  BUILTIN_COMBO_PRESETS,
  getActiveComboLoadout,
  loadSavedCustomPresets,
  saveCustomComboPreset,
  subscribeComboLoadout,
  updateActiveLoadoutSlot,
  type ComboLoadout,
} from '../../vfx/loadoutPresets';
import { applyPhase2Theme } from '../../data/phase2/themesCatalog50';
import { adaptiveAudio } from '../../vfx/soundManagerV4';
import { sound } from '../../audio/soundEngine';

export interface VfxVaultModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const PAGE_SIZE = 24;

function groupToLoadoutSlot(group: VfxGroupId): keyof ComboLoadout {
  switch (group) {
    case 'cursor_click':
      return 'clickFxId';
    case 'world_shader_ambient':
      return 'backdropFxId';
    case 'hero_aura_recall':
      return 'recallFxId';
    case 'kill_victory_banner':
      return 'killBannerFxId';
    default:
      return 'explosionFxId';
  }
}

export const VfxVaultModal: React.FC<VfxVaultModalProps> = ({ isOpen, onClose }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<VfxCanvasStageEngine | null>(null);

  const [activeGroup, setActiveGroup] = useState<VfxGroupId | 'ALL'>('ALL');
  const [search, setSearch] = useState('');
  const [rarityFilter, setRarityFilter] = useState<VfxRarityTier | 'ALL'>('ALL');
  const [inspirationFilter, setInspirationFilter] = useState<VfxInspirationTag | 'ALL'>('ALL');
  const [page, setPage] = useState(1);
  const [selectedVfx, setSelectedVfx] = useState<UniqueVfxSpec>(ALL_UNIQUE_VFX_500[0]);
  const [loadout, setLoadout] = useState<ComboLoadout>(() => getActiveComboLoadout());
  const [customPresets, setCustomPresets] = useState<ComboLoadout[]>(() =>
    loadSavedCustomPresets(),
  );
  const [presetNameInput, setPresetNameInput] = useState('');
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);

  const groupCounts = useMemo(() => getVfxGroupCounts(), []);

  useEffect(() => {
    if (!isOpen) return;
    return subscribeComboLoadout((l) => setLoadout(l));
  }, [isOpen]);

  // Embedded 60-120FPS sandbox canvas
  useEffect(() => {
    if (!isOpen) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const engine = new VfxCanvasStageEngine();
    engineRef.current = engine;

    const syncSize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(rect.width * dpr));
      canvas.height = Math.max(1, Math.floor(rect.height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    syncSize();
    window.addEventListener('resize', syncSize);

    let rafId = 0;
    let last = performance.now();
    const loop = (now: number) => {
      rafId = requestAnimationFrame(loop);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const rect = canvas.getBoundingClientRect();
      ctx.clearRect(0, 0, rect.width, rect.height);
      if (engine.getActiveParticleCount() > 0) {
        engine.updateAndDraw(ctx, dt);
      }
    };
    rafId = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', syncSize);
      engine.clear();
      engineRef.current = null;
    };
  }, [isOpen]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return ALL_UNIQUE_VFX_500.filter((v) => {
      if (activeGroup !== 'ALL' && v.group !== activeGroup) return false;
      if (rarityFilter !== 'ALL' && v.rarity !== rarityFilter) return false;
      if (inspirationFilter !== 'ALL' && v.inspiration !== inspirationFilter) return false;
      if (q && !v.nameVi.toLowerCase().includes(q) && !v.descVi.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [activeGroup, rarityFilter, inspirationFilter, search]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageItems = useMemo(
    () => filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE),
    [filtered, safePage],
  );

  const fireVfx = (spec: UniqueVfxSpec, clientX?: number, clientY?: number) => {
    setSelectedVfx(spec);
    const engine = engineRef.current;
    const canvas = canvasRef.current;
    if (!engine || !canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = clientX !== undefined ? clientX - rect.left : rect.width * 0.5;
    const y = clientY !== undefined ? clientY - rect.top : rect.height * 0.5;
    engine.emit(spec, x, y, 1.15);
  };

  const showNotice = (msg: string) => {
    setFeedbackMsg(msg);
    window.setTimeout(() => setFeedbackMsg((c) => (c === msg ? null : c)), 2600);
  };

  const handleEquipSelected = () => {
    sound.playUiClick();
    const slot = groupToLoadoutSlot(selectedVfx.group);
    updateActiveLoadoutSlot(slot, selectedVfx.id);
    if (selectedVfx.group === 'cursor_click') {
      updateActiveLoadoutSlot('cursorFxId', selectedVfx.id);
    }
    fireVfx(selectedVfx);
    showNotice(`Đã gắn "${selectedVfx.nameVi}" vào Combo Loadout!`);
  };

  const handleApplyPreset = (preset: ComboLoadout) => {
    sound.playUiClick();
    applyComboPreset(preset);
    applyPhase2Theme(preset.themeId);
    adaptiveAudio.setLobbyTrack(preset.bgmId, false);
    const burst = ALL_UNIQUE_VFX_500.find((v) => v.id === preset.explosionFxId) ?? selectedVfx;
    fireVfx(burst);
    showNotice(`Đã kích hoạt bộ Loadout "${preset.nameVi}"!`);
  };

  const handleSaveCustomPreset = () => {
    sound.playUiClick();
    const updated = saveCustomComboPreset(presetNameInput);
    setCustomPresets(updated);
    setPresetNameInput('');
    showNotice('Đã lưu bộ Combo Loadout tùy chỉnh!');
  };

  return (
    <ModalPortal
      isOpen={isOpen}
      onClose={onClose}
      ariaLabel="Thư Viện 530+ Hiệu Ứng VFX & Combo Loadout"
      maxWidthClass="max-w-6xl"
    >
      <div className="p-4 sm:p-6 space-y-4 max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-fuchsia-500/15 border border-fuchsia-400/40 text-fuchsia-200 text-xs font-extrabold uppercase tracking-wider">
              <Sparkles className="w-4 h-4" /> VFX Vault · {TOTAL_UNIQUE_VFX_COUNT} Hiệu Ứng Độc Bản
            </div>
            <h2 className="text-2xl font-black text-white mt-1">
              Thư Viện Hiệu Ứng Toàn Hệ Thống &amp; Combo Loadout
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng Thư Viện VFX"
            className="w-10 h-10 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center justify-center"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 1-Click Combo Loadout Presets Bar */}
        <div className="rounded-2xl border border-slate-700/80 bg-slate-950/80 p-3.5 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-extrabold text-cyan-300">
              <Layers className="w-4 h-4" />
              <span>Bộ Trang Bị Nhanh 1-Click (Combo Loadout Presets)</span>
            </div>
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                value={presetNameInput}
                onChange={(e) => setPresetNameInput(e.target.value)}
                placeholder="Tên Preset mới..."
                className="h-9 px-3 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
              />
              <button
                type="button"
                onClick={handleSaveCustomPreset}
                className="h-9 px-3 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/50 text-cyan-200 text-xs font-bold inline-flex items-center gap-1"
              >
                <Save className="w-3.5 h-3.5" /> Lưu Loadout
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {[...BUILTIN_COMBO_PRESETS, ...customPresets].map((preset) => {
              const isActive = loadout.id === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handleApplyPreset(preset)}
                  className={`shrink-0 px-3.5 py-2 rounded-xl border text-xs font-extrabold inline-flex items-center gap-2 transition ${
                    isActive
                      ? 'bg-white text-slate-950 border-white shadow'
                      : 'bg-slate-900 text-slate-200 border-slate-700 hover:border-slate-500'
                  }`}
                >
                  <span
                    className="w-2.5 h-2.5 rounded-full"
                    style={{ backgroundColor: preset.accentHex }}
                  />
                  <span>{preset.nameVi}</span>
                  {isActive && <Check className="w-3.5 h-3.5" />}
                </button>
              );
            })}
          </div>
        </div>

        {/* Live Testing Stage + Selected VFX Inspector */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-7 relative h-[220px] sm:h-[250px] rounded-2xl border border-slate-700 bg-gradient-to-br from-slate-950 via-slate-900 to-indigo-950/60 overflow-hidden cursor-crosshair">
            <canvas
              ref={canvasRef}
              onClick={(e) => {
                sound.playUiClick();
                fireVfx(selectedVfx, e.clientX, e.clientY);
              }}
              className="w-full h-full block"
            />
            <div className="pointer-events-none absolute top-2.5 left-3 flex flex-wrap items-center gap-1.5">
              <span className="px-2.5 py-1 rounded-lg bg-slate-950/85 border border-slate-700 text-xs font-extrabold text-white">
                {selectedVfx.nameVi}
              </span>
              <span className="px-2 py-1 rounded-lg bg-fuchsia-500/20 border border-fuchsia-400/50 text-xs font-bold text-fuchsia-200">
                {selectedVfx.inspiration}
              </span>
              <span className="px-2 py-1 rounded-lg bg-slate-950/85 border border-slate-700 text-xs font-mono text-cyan-300">
                {selectedVfx.geometry} · {selectedVfx.trajectory}
              </span>
            </div>
            <div className="pointer-events-none absolute bottom-2.5 left-3 px-2.5 py-1 rounded-lg bg-slate-950/80 text-xs text-slate-300">
              Click bất kỳ điểm nào trên sân khấu để kích nổ liên hoàn!
            </div>
          </div>

          <div className="lg:col-span-5 rounded-2xl border border-slate-700 bg-slate-950/85 p-4 flex flex-col justify-between gap-3">
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold uppercase tracking-wider text-amber-300">
                  {selectedVfx.rarity} · {selectedVfx.particleCount} hạt · {selectedVfx.durationMs}ms
                </span>
                <div className="flex items-center gap-1">
                  {[selectedVfx.primaryHex, selectedVfx.secondaryHex, selectedVfx.accentHex].map(
                    (c, idx) => (
                      <span
                        key={idx}
                        className="w-4 h-4 rounded-full border border-white/30"
                        style={{ backgroundColor: c }}
                      />
                    ),
                  )}
                </div>
              </div>
              <h3 className="text-lg font-black text-white">{selectedVfx.nameVi}</h3>
              <p className="text-sm text-slate-300 leading-relaxed">{selectedVfx.descVi}</p>
              {selectedVfx.equationBadge && (
                <div className="inline-block px-2.5 py-1 rounded-lg bg-cyan-500/15 border border-cyan-400/40 font-mono text-xs font-bold text-cyan-200">
                  {selectedVfx.equationBadge}
                </div>
              )}
            </div>

            {feedbackMsg && (
              <div className="px-3 py-1.5 rounded-lg bg-emerald-500/20 border border-emerald-400/50 text-emerald-200 text-xs font-bold">
                {feedbackMsg}
              </div>
            )}

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  sound.playUiClick();
                  fireVfx(selectedVfx);
                }}
                className="min-h-[42px] px-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold text-sm inline-flex items-center justify-center gap-1.5 transition"
              >
                <Flame className="w-4 h-4" /> Kích Hoạt Thử
              </button>
              <button
                type="button"
                onClick={handleEquipSelected}
                className="min-h-[42px] px-3 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/60 text-cyan-200 font-extrabold text-sm inline-flex items-center justify-center gap-1.5 transition"
              >
                <Zap className="w-4 h-4" /> Trang Bị Loadout
              </button>
            </div>
          </div>
        </div>

        {/* 10 Mandatory Group Pills (Single-row horizontal scroll) */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => {
              setActiveGroup('ALL');
              setPage(1);
            }}
            className={`shrink-0 px-3 py-1.5 rounded-xl border text-xs font-extrabold transition ${
              activeGroup === 'ALL'
                ? 'bg-cyan-400 text-slate-950 border-cyan-300'
                : 'bg-slate-900 text-slate-300 border-slate-700 hover:border-slate-500'
            }`}
          >
            Tất Cả ({TOTAL_UNIQUE_VFX_COUNT})
          </button>
          {VFX_GROUPS_10.map((g) => (
            <button
              key={g.id}
              type="button"
              onClick={() => {
                setActiveGroup(g.id);
                setPage(1);
              }}
              className={`shrink-0 px-3 py-1.5 rounded-xl border text-xs font-bold transition ${
                activeGroup === g.id
                  ? 'bg-fuchsia-400 text-slate-950 border-fuchsia-300'
                  : 'bg-slate-900 text-slate-300 border-slate-700 hover:border-slate-500'
              }`}
            >
              {g.shortVi} ({groupCounts[g.id]})
            </button>
          ))}
        </div>

        {/* Search + Rarity + Inspiration Filters */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Tìm tên hiệu ứng (VD: Draconic, Genshin, Nhiệt Nhôm, Voxel...)"
              className="w-full h-10 pl-9 pr-3 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
            />
          </div>

          <select
            value={rarityFilter}
            onChange={(e) => {
              setRarityFilter(e.target.value as VfxRarityTier | 'ALL');
              setPage(1);
            }}
            aria-label="Lọc theo bậc hiếm"
            className="h-10 px-3 rounded-xl bg-slate-950 border border-slate-700 text-sm text-slate-200 font-semibold"
          >
            <option value="ALL">Mọi Bậc Hiếm</option>
            <option value="Common">Common</option>
            <option value="Rare">Rare</option>
            <option value="Epic">Epic</option>
            <option value="Legendary">Legendary</option>
            <option value="Mythic">Mythic</option>
            <option value="Cosmic">Cosmic</option>
          </select>

          <select
            value={inspirationFilter}
            onChange={(e) => {
              setInspirationFilter(e.target.value as VfxInspirationTag | 'ALL');
              setPage(1);
            }}
            aria-label="Lọc theo phong cách"
            className="h-10 px-3 rounded-xl bg-slate-950 border border-slate-700 text-sm text-slate-200 font-semibold"
          >
            <option value="ALL">Mọi Phong Cách</option>
            <option value="Genshin">Genshin Impact</option>
            <option value="Liên Quân">Liên Quân Mobile</option>
            <option value="Bang Bang">Bang Bang</option>
            <option value="Minecraft">Minecraft Mod</option>
            <option value="Elementa">Elementa Lab</option>
          </select>
        </div>

        {/* Paginated VFX Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5">
          {pageItems.map((spec) => {
            const isSel = selectedVfx.id === spec.id;
            return (
              <button
                key={spec.id}
                type="button"
                onClick={() => {
                  sound.playUiClick();
                  fireVfx(spec);
                }}
                className={`text-left rounded-xl border p-3 transition-all ${
                  isSel
                    ? 'bg-slate-900 border-cyan-400 ring-1 ring-cyan-400/70'
                    : 'bg-slate-950/75 border-slate-800 hover:border-slate-600'
                }`}
              >
                <div className="flex items-center justify-between gap-1.5">
                  <span
                    className="w-3 h-3 rounded-full shrink-0"
                    style={{
                      backgroundColor: spec.primaryHex,
                      boxShadow: `0 0 10px ${spec.primaryHex}`,
                    }}
                  />
                  <span className="text-[11px] font-bold text-slate-400 truncate flex-1">
                    {spec.inspiration} · {spec.rarity}
                  </span>
                </div>
                <div className="text-sm font-extrabold text-white mt-1 line-clamp-1">
                  {spec.nameVi}
                </div>
                <div className="text-xs text-slate-400 mt-0.5 line-clamp-1">{spec.descVi}</div>
              </button>
            );
          })}
        </div>

        {/* Pagination */}
        <div className="flex items-center justify-between pt-2 border-t border-slate-800 text-sm text-slate-300">
          <span>
            Hiển thị {pageItems.length} / {filtered.length} hiệu ứng (Trang {safePage}/{totalPages})
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="h-9 px-3 rounded-lg bg-slate-900 border border-slate-700 disabled:opacity-40 inline-flex items-center gap-1 font-bold"
            >
              <ChevronLeft className="w-4 h-4" /> Trước
            </button>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="h-9 px-3 rounded-lg bg-slate-900 border border-slate-700 disabled:opacity-40 inline-flex items-center gap-1 font-bold"
            >
              Sau <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </ModalPortal>
  );
};
