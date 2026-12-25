// src/components/vfx/GraphicsControlModal.tsx
// 4-Tier Graphics & VFX Control Center + Adaptive FPS Scaling Monitor (Phase 2 — Part 4.1)

import React, { useEffect, useState } from 'react';
import { Activity, CheckCircle2, Cpu, Gauge, ShieldCheck, Sparkles, X, Zap } from 'lucide-react';
import { ModalPortal } from '../ui/ModalPortal';
import {
  getGraphicsTelemetry,
  PHASE2_GRAPHICS_PROFILES,
  setAdaptiveFpsScalingEnabled,
  setAudioReactiveToggle,
  setPhase2GraphicsPreset,
  subscribeGraphicsTelemetry,
  type LiveGraphicsTelemetry,
  type Phase2GraphicsPreset,
} from '../../vfx/graphicsControl';
import { triggerGlobalSystemVfx } from './GlobalSystemVfxLayer';
import { sound } from '../../audio/soundEngine';

export interface GraphicsControlModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenVfxVault?: () => void;
}

const PRESET_ORDER: readonly Phase2GraphicsPreset[] = ['SAVER', 'BALANCED', 'HIGH', 'ULTRA'];

const PRESET_ACCENTS: Record<Phase2GraphicsPreset, string> = {
  SAVER: 'from-emerald-500/20 to-slate-900 border-emerald-400/50',
  BALANCED: 'from-sky-500/20 to-slate-900 border-sky-400/50',
  HIGH: 'from-violet-500/20 to-slate-900 border-violet-400/50',
  ULTRA: 'from-amber-500/25 via-fuchsia-500/20 to-slate-900 border-amber-400/60',
};

export const GraphicsControlModal: React.FC<GraphicsControlModalProps> = ({
  isOpen,
  onClose,
  onOpenVfxVault,
}) => {
  const [telemetry, setTelemetry] = useState<LiveGraphicsTelemetry>(() => getGraphicsTelemetry());

  useEffect(() => {
    if (!isOpen) return;
    return subscribeGraphicsTelemetry((t) => setTelemetry(t));
  }, [isOpen]);

  return (
    <ModalPortal
      isOpen={isOpen}
      onClose={onClose}
      ariaLabel="Trung Tâm Kiểm Soát Đồ Họa & Hiệu Năng"
      maxWidthClass="max-w-3xl"
    >
      <div className="p-6 space-y-6">
        {/* Header */}
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-cyan-500/15 border border-cyan-400/40 text-cyan-300 text-xs font-extrabold uppercase tracking-wider">
              <Gauge className="w-4 h-4" /> Trung Tâm Đồ Họa &amp; 530+ VFX
            </div>
            <h2 className="text-2xl font-black text-white">Kiểm Soát Đồ Họa &amp; Hiệu Năng</h2>
            <p className="text-sm text-slate-300">
              Chọn 4 mức chất lượng từ Tiết Kiệm 30 FPS đến Siêu Cấp ULTRA 120 FPS. Tự động giảm hạt khi rớt dưới 40 FPS trong 3 giây.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng cài đặt đồ họa"
            className="w-10 h-10 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center justify-center shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Live Telemetry Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="rounded-xl border border-slate-700 bg-slate-950/80 p-3">
            <div className="text-xs text-slate-400 font-semibold">FPS Thời Gian Thực</div>
            <div
              className={`text-2xl font-black mt-0.5 ${
                telemetry.fps >= 55
                  ? 'text-emerald-400'
                  : telemetry.fps >= 40
                    ? 'text-amber-300'
                    : 'text-rose-400'
              }`}
            >
              {telemetry.fps} FPS
            </div>
          </div>
          <div className="rounded-xl border border-slate-700 bg-slate-950/80 p-3">
            <div className="text-xs text-slate-400 font-semibold">Ngân Sách Hạt</div>
            <div className="text-2xl font-black text-cyan-300 mt-0.5">
              {telemetry.profile.maxParticles}
            </div>
          </div>
          <div className="rounded-xl border border-slate-700 bg-slate-950/80 p-3">
            <div className="text-xs text-slate-400 font-semibold">Mật Độ Hiệu Quả</div>
            <div className="text-2xl font-black text-fuchsia-300 mt-0.5">
              {Math.round(telemetry.effectiveParticleScale * 100)}%
            </div>
          </div>
          <div className="rounded-xl border border-slate-700 bg-slate-950/80 p-3">
            <div className="text-xs text-slate-400 font-semibold">Adaptive FPS</div>
            <div className="text-sm font-extrabold mt-1.5 text-slate-200">
              {telemetry.adaptiveStepDownActive
                ? 'Đã tự hạ mật độ'
                : telemetry.autoScaleEnabled
                  ? 'Ổn định tối ưu'
                  : 'Đang tắt'}
            </div>
          </div>
        </div>

        {/* 4 Preset Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {PRESET_ORDER.map((key) => {
            const p = PHASE2_GRAPHICS_PROFILES[key];
            const active = telemetry.preset === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => {
                  sound.playUiClick();
                  setPhase2GraphicsPreset(key);
                  if (key !== 'SAVER') {
                    triggerGlobalSystemVfx('vfx_cur_celestial_wish_chime', undefined, undefined, 0.9);
                  }
                }}
                className={`text-left rounded-2xl border p-4 transition-all bg-gradient-to-br ${
                  active
                    ? `${PRESET_ACCENTS[key]} ring-2 ring-cyan-400/70 shadow-lg`
                    : 'from-slate-900 to-slate-950 border-slate-800 hover:border-slate-600'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-base font-extrabold text-white">{p.labelVi}</span>
                  {active && <CheckCircle2 className="w-5 h-5 text-cyan-300 shrink-0" />}
                </div>
                <p className="text-sm text-slate-300 mt-1.5 leading-snug">{p.descVi}</p>
                <div className="flex flex-wrap gap-1.5 mt-3">
                  <span className="px-2 py-0.5 rounded-md bg-slate-950/70 border border-slate-700 text-xs font-bold text-slate-300">
                    Mục tiêu {p.targetFps} FPS
                  </span>
                  <span className="px-2 py-0.5 rounded-md bg-slate-950/70 border border-slate-700 text-xs font-bold text-slate-300">
                    {p.enable3DShowcase ? '3D & Parallax' : '2D Nhẹ'}
                  </span>
                  {p.enableBloom && (
                    <span className="px-2 py-0.5 rounded-md bg-amber-500/20 border border-amber-400/40 text-xs font-bold text-amber-200">
                      Bloom + Shader
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>

        {/* Fine Toggles */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => {
              sound.playUiClick();
              setAdaptiveFpsScalingEnabled(!telemetry.autoScaleEnabled);
            }}
            className="flex items-center justify-between gap-3 rounded-xl border border-slate-700 bg-slate-950/80 px-4 py-3 text-left hover:border-slate-500 transition"
          >
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="w-5 h-5 text-emerald-400 shrink-0" />
              <div>
                <div className="text-sm font-bold text-white">Adaptive FPS Watchdog</div>
                <div className="text-xs text-slate-400">Tự giảm hạt nếu &lt;40 FPS trong 3s</div>
              </div>
            </div>
            <span
              className={`px-2.5 py-1 rounded-lg text-xs font-extrabold ${
                telemetry.autoScaleEnabled
                  ? 'bg-emerald-500/20 text-emerald-300'
                  : 'bg-slate-800 text-slate-400'
              }`}
            >
              {telemetry.autoScaleEnabled ? 'BẬT' : 'TẮT'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              sound.playUiClick();
              setAudioReactiveToggle(!telemetry.audioReactiveEnabled);
            }}
            className="flex items-center justify-between gap-3 rounded-xl border border-slate-700 bg-slate-950/80 px-4 py-3 text-left hover:border-slate-500 transition"
          >
            <div className="flex items-center gap-2.5">
              <Activity className="w-5 h-5 text-fuchsia-400 shrink-0" />
              <div>
                <div className="text-sm font-bold text-white">Sóng Nhạc Audio-Reactive</div>
                <div className="text-xs text-slate-400">Viền giao diện đập nhịp theo BGM</div>
              </div>
            </div>
            <span
              className={`px-2.5 py-1 rounded-lg text-xs font-extrabold ${
                telemetry.audioReactiveEnabled
                  ? 'bg-fuchsia-500/20 text-fuchsia-300'
                  : 'bg-slate-800 text-slate-400'
              }`}
            >
              {telemetry.audioReactiveEnabled ? 'BẬT' : 'TẮT'}
            </span>
          </button>
        </div>

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-800">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <Cpu className="w-4 h-4 text-cyan-400" />
            <span>Tự động tạm dừng Canvas khi ẩn tab trình duyệt</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                sound.playUiClick();
                triggerGlobalSystemVfx('vfx_rx_supernova_chain_x3', undefined, undefined, 1.1);
              }}
              className="min-h-[44px] px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-amber-300 font-bold text-sm inline-flex items-center gap-1.5 transition"
            >
              <Zap className="w-4 h-4" />
              <span>Thử Nổ VFX</span>
            </button>
            {onOpenVfxVault && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenVfxVault();
                }}
                className="min-h-[44px] px-4 rounded-xl bg-gradient-to-r from-fuchsia-500 to-cyan-500 text-slate-950 font-extrabold text-sm inline-flex items-center gap-1.5 hover:brightness-110 transition"
              >
                <Sparkles className="w-4 h-4" />
                <span>Mở Kho 530+ VFX</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </ModalPortal>
  );
};
