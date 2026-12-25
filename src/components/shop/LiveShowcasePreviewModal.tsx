// src/components/shop/LiveShowcasePreviewModal.tsx
// Interactive 2D/3D Live Showcase & Try-On Studio for ALL Phase 2 Shop Categories
// Supports 3D cursor tilt, live Canvas VFX detonation ("Thử Tung Chiêu / Thử Biến Về / Thử Nổ"),
// Master Duel Arena tap-ripple, BGM procedural audition, and 5-second Live UI Theme trial!

import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Coins,
  Atom,
  Flame,
  Music2,
  Palette,
  Play,
  RotateCcw,
  ShoppingCart,
  Sparkles,
  Square,
  Swords,
  X,
  Zap,
} from 'lucide-react';
import { ModalPortal } from '../ui/ModalPortal';
import { VfxCanvasStageEngine } from '../../vfx/vfxCanvasStage';
import { getUniqueVfxById, type VfxRarityTier } from '../../vfx/vfxCatalog500';
import {
  applyPhase2Theme,
  revertPhase2ThemePreview,
  type Phase2UiTheme,
} from '../../data/phase2/themesCatalog50';
import type { Phase2SkinItem } from '../../data/phase2/skinsCatalog50';
import type { Phase2ArenaItem, Phase2CardBackItem } from '../../data/phase2/arenasAndCardBacks50';
import type { Phase2BgmTrack } from '../../data/phase2/bgmCatalog50';
import type {
  Phase2MiscCosmeticItem,
  Phase2ShopVfxPack,
} from '../../data/phase2/itemsEmotesFrames50';
import { adaptiveAudio } from '../../vfx/soundManagerV4';
import { sound } from '../../audio/soundEngine';

export type ShowcaseTarget =
  | { kind: 'skin'; item: Phase2SkinItem }
  | { kind: 'vfx'; item: Phase2ShopVfxPack }
  | { kind: 'arena'; item: Phase2ArenaItem }
  | { kind: 'cardback'; item: Phase2CardBackItem }
  | { kind: 'theme'; item: Phase2UiTheme }
  | { kind: 'bgm'; item: Phase2BgmTrack }
  | { kind: 'misc'; item: Phase2MiscCosmeticItem };

export interface LiveShowcasePreviewModalProps {
  target: ShowcaseTarget | null;
  owned: boolean;
  equipped: boolean;
  busy?: boolean;
  onClose: () => void;
  onBuy: () => void;
  onEquip: () => void;
}

const RARITY_BADGE_MAP: Record<VfxRarityTier | 'MythicIsotope', string> = {
  Common: 'bg-slate-700/80 text-slate-200 border-slate-500/50',
  Rare: 'bg-sky-500/20 text-sky-200 border-sky-400/50',
  Epic: 'bg-fuchsia-500/20 text-fuchsia-200 border-fuchsia-400/50',
  Legendary: 'bg-amber-500/20 text-amber-200 border-amber-400/60',
  Mythic: 'bg-rose-500/25 text-rose-200 border-rose-400/60',
  MythicIsotope: 'bg-rose-500/25 text-rose-200 border-rose-400/60',
  Cosmic: 'bg-gradient-to-r from-amber-500/30 via-fuchsia-500/30 to-cyan-500/30 text-white border-amber-300/70',
};

function getTargetSummary(target: ShowcaseTarget): {
  title: string;
  subtitle: string;
  desc: string;
  rarity: VfxRarityTier | 'MythicIsotope';
  price: number;
  currency: 'ELC' | 'ATM';
  accent: string;
  secondary: string;
  primaryVfxId: string;
  badgeText: string;
  emblem: string;
  gradient: string;
} {
  switch (target.kind) {
    case 'skin':
      return {
        title: target.item.nameVi,
        subtitle: `${target.item.kind} · Dòng ${target.item.skinLine}`,
        desc: target.item.descVi,
        rarity: target.item.rarity,
        price: target.item.price,
        currency: target.item.currency,
        accent: target.item.accentHex,
        secondary: target.item.secondaryHex,
        primaryVfxId: target.item.skillVfxId,
        badgeText: `Bậc ${target.item.tierBadge}`,
        emblem: target.item.heroSymbol,
        gradient: `linear-gradient(135deg, #090d16 0%, ${target.item.accentHex}38 55%, ${target.item.secondaryHex}28 100%)`,
      };
    case 'vfx':
      return {
        title: target.item.nameVi,
        subtitle: `${target.item.slotCategoryVi} · Phong cách ${target.item.inspirationTag}`,
        desc: target.item.descVi,
        rarity: target.item.rarity,
        price: target.item.price,
        currency: target.item.currency,
        accent: target.item.accentHex,
        secondary: target.item.secondaryHex,
        primaryVfxId: target.item.vfxId,
        badgeText: target.item.inspirationTag,
        emblem: '✦',
        gradient: `linear-gradient(135deg, #050814 0%, ${target.item.accentHex}36 60%, ${target.item.secondaryHex}28 100%)`,
      };
    case 'arena':
      return {
        title: target.item.nameVi,
        subtitle: `Đấu Trường ${target.item.modeSupport} · ${target.item.biomeTag}`,
        desc: `${target.item.descVi} (Chạm trực tiếp vào mặt bàn để thử sóng phản hồi Master Duel!)`,
        rarity: target.item.rarity,
        price: target.item.price,
        currency: target.item.currency,
        accent: target.item.accentHex,
        secondary: target.item.secondaryHex,
        primaryVfxId: target.item.tapVfxId,
        badgeText: target.item.modeSupport,
        emblem: '🏟',
        gradient: target.item.gradientCss,
      };
    case 'cardback':
      return {
        title: target.item.nameVi,
        subtitle: `Lưng Bài 3D · Chất liệu ${target.item.materialTag}`,
        desc: target.item.descVi,
        rarity: target.item.rarity,
        price: target.item.price,
        currency: target.item.currency,
        accent: target.item.accentHex,
        secondary: target.item.secondaryHex,
        primaryVfxId: target.item.foilVfxId,
        badgeText: target.item.materialTag,
        emblem: target.item.emblemSymbol,
        gradient: target.item.gradientCss,
      };
    case 'theme':
      return {
        title: target.item.nameVi,
        subtitle: `Chủ Đề Giao Diện · ${target.item.lineTagVi} · Vật liệu ${target.item.surfaceMaterial.toUpperCase()}`,
        desc: target.item.descVi,
        rarity: target.item.rarity,
        price: target.item.price,
        currency: target.item.currency,
        accent: target.item.accentPrimary,
        secondary: target.item.accentSecondary,
        primaryVfxId: target.item.clickVfxId,
        badgeText: target.item.surfaceMaterial.toUpperCase(),
        emblem: '🎨',
        gradient: target.item.previewGradient,
      };
    case 'bgm':
      return {
        title: target.item.name_vi,
        subtitle: `${target.item.genreVi} · ${target.item.bpm} BPM · ${target.item.mood_vi}`,
        desc: target.item.subtitle_vi,
        rarity: target.item.rarity === 'MythicIsotope' ? 'Mythic' : target.item.rarity,
        price: target.item.priceElc,
        currency: 'ELC',
        accent: target.item.accentHex,
        secondary: '#38BDF8',
        primaryVfxId: 'vfx_env_audio_quantum_grid',
        badgeText: `${target.item.bpm} BPM`,
        emblem: '♫',
        gradient: `linear-gradient(135deg, #050814 0%, ${target.item.accentHex}38 60%, #1e1b4b 100%)`,
      };
    case 'misc':
      return {
        title: target.item.nameVi,
        subtitle: `${target.item.kindVi} · ${target.item.badgeTextVi}`,
        desc: target.item.descVi,
        rarity: target.item.rarity,
        price: target.item.price,
        currency: target.item.currency,
        accent: target.item.accentHex,
        secondary: target.item.secondaryHex,
        primaryVfxId: target.item.previewVfxId,
        badgeText: target.item.badgeTextVi,
        emblem: target.item.glyph,
        gradient: `linear-gradient(135deg, #090d16 0%, ${target.item.accentHex}36 60%, ${target.item.secondaryHex}24 100%)`,
      };
  }
}

export const LiveShowcasePreviewModal: React.FC<LiveShowcasePreviewModalProps> = ({
  target,
  owned,
  equipped,
  busy = false,
  onClose,
  onBuy,
  onEquip,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<VfxCanvasStageEngine | null>(null);
  const [tilt, setTilt] = useState({ rx: 0, ry: 0 });
  const [themeTrialSec, setThemeTrialSec] = useState(0);
  const [isAuditioningBgm, setIsAuditioningBgm] = useState(false);
  const prevTrackRef = useRef<string | null>(null);

  const summary = target ? getTargetSummary(target) : null;

  // Embedded 60FPS interactive VFX preview stage
  useEffect(() => {
    if (!target || !summary) return;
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

    // Fire welcome burst
    const initialSpec = getUniqueVfxById(summary.primaryVfxId);
    if (initialSpec) {
      const rect = canvas.getBoundingClientRect();
      engine.emit(initialSpec, rect.width / 2, rect.height / 2, 1.0);
    }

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
  }, [target, summary?.primaryVfxId]);

  // Cleanup theme trial & BGM audition on close
  useEffect(() => {
    if (!target) return;
    return () => {
      revertPhase2ThemePreview();
      if (prevTrackRef.current) {
        adaptiveAudio.setLobbyTrack(prevTrackRef.current, false);
        prevTrackRef.current = null;
      }
      setIsAuditioningBgm(false);
      setThemeTrialSec(0);
    };
  }, [target]);

  // 5-second Theme Preview countdown
  useEffect(() => {
    if (themeTrialSec <= 0) return;
    const t = window.setTimeout(() => {
      if (themeTrialSec <= 1) {
        revertPhase2ThemePreview();
        setThemeTrialSec(0);
      } else {
        setThemeTrialSec((s) => s - 1);
      }
    }, 1000);
    return () => window.clearTimeout(t);
  }, [themeTrialSec]);

  if (!target || !summary) return null;

  const fireVfxOnStage = (vfxId: string, clientX?: number, clientY?: number) => {
    const engine = engineRef.current;
    const canvas = canvasRef.current;
    if (!engine || !canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = clientX !== undefined ? clientX - rect.left : rect.width * 0.5;
    const y = clientY !== undefined ? clientY - rect.top : rect.height * 0.5;
    const spec = getUniqueVfxById(vfxId);
    if (spec) {
      engine.emit(spec, x, y, 1.15);
    }
  };

  const handleStageMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({ rx: -ny * 18, ry: nx * 22 });
  };

  const handleStartThemeTrial = () => {
    if (target.kind !== 'theme') return;
    sound.playUiClick();
    applyPhase2Theme(target.item, { preview: true });
    setThemeTrialSec(5);
    fireVfxOnStage(target.item.clickVfxId);
  };

  const handleToggleBgmAudition = () => {
    if (target.kind !== 'bgm') return;
    sound.playUiClick();
    if (isAuditioningBgm) {
      if (prevTrackRef.current) {
        adaptiveAudio.setLobbyTrack(prevTrackRef.current, false);
        prevTrackRef.current = null;
      }
      adaptiveAudio.stopBgm();
      setIsAuditioningBgm(false);
    } else {
      prevTrackRef.current = adaptiveAudio.getSettings().lobbyTrackId;
      adaptiveAudio.unlock();
      adaptiveAudio.setLobbyTrack(target.item.id, true);
      setIsAuditioningBgm(true);
      fireVfxOnStage('vfx_env_audio_quantum_grid');
    }
  };

  return (
    <ModalPortal
      isOpen={true}
      onClose={onClose}
      ariaLabel={`Xem trước ${summary.title}`}
      maxWidthClass="max-w-3xl"
    >
      <div className="p-5 sm:p-6 space-y-5">
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`px-2.5 py-0.5 rounded-full text-xs font-extrabold border ${
                  RARITY_BADGE_MAP[summary.rarity]
                }`}
              >
                {summary.rarity}
              </span>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-slate-800 border border-slate-700 text-slate-200">
                {summary.badgeText}
              </span>
              {equipped && (
                <span className="px-2.5 py-0.5 rounded-full text-xs font-extrabold bg-emerald-500/20 border border-emerald-400/50 text-emerald-200">
                  Đang Trang Bị
                </span>
              )}
            </div>
            <h2 className="text-2xl font-black text-white leading-tight">{summary.title}</h2>
            <p className="text-sm text-cyan-300 font-semibold">{summary.subtitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng xem trước"
            className="w-10 h-10 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center justify-center shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Interactive 3D Tilt & Canvas VFX Stage */}
        <div
          onMouseMove={handleStageMouseMove}
          onMouseLeave={() => setTilt({ rx: 0, ry: 0 })}
          onClick={(e) => {
            sound.playUiClick();
            fireVfxOnStage(summary.primaryVfxId, e.clientX, e.clientY);
          }}
          className="relative h-[270px] sm:h-[300px] w-full rounded-2xl border border-slate-700/80 overflow-hidden cursor-crosshair select-none flex items-center justify-center"
          style={{
            background: summary.gradient,
            boxShadow: `inset 0 0 60px ${summary.accent}2e`,
          }}
        >
          {/* Rotating Orbital Ring Backdrop */}
          <div
            className="pointer-events-none absolute w-56 h-56 rounded-full border border-dashed opacity-35 animate-spin"
            style={{ borderColor: summary.accent, animationDuration: '18s' }}
          />
          <div
            className="pointer-events-none absolute w-72 h-72 rounded-full border opacity-20 animate-spin"
            style={{
              borderColor: summary.secondary,
              animationDuration: '28s',
              animationDirection: 'reverse',
            }}
          />

          {/* 3D Tilt Centerpiece */}
          <div
            className="relative z-10 transition-transform duration-150 ease-out"
            style={{
              transform: `perspective(900px) rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)`,
            }}
          >
            {target.kind === 'cardback' ? (
              <div
                className="w-40 h-56 rounded-2xl border-2 flex flex-col items-center justify-center gap-3 shadow-2xl"
                style={{
                  background: target.item.gradientCss,
                  borderColor: summary.accent,
                  boxShadow: `0 20px 50px ${summary.accent}55`,
                }}
              >
                <span className="text-5xl drop-shadow">{summary.emblem}</span>
                <span className="text-xs font-extrabold uppercase tracking-widest text-white/90 px-3 text-center">
                  ELEMENTA
                </span>
              </div>
            ) : target.kind === 'theme' ? (
              <div
                className="w-72 rounded-2xl border-2 p-4 space-y-3 shadow-2xl"
                style={{
                  backgroundColor: target.item.bgSurface,
                  borderColor: target.item.accentPrimary,
                  boxShadow: `0 16px 45px ${target.item.accentPrimary}44`,
                }}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold uppercase text-white">Xem Trước Bảng Màu</span>
                  <span className="text-xs font-bold px-2 py-0.5 rounded bg-black/40 text-slate-200">
                    {target.item.surfaceMaterial}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  {[
                    target.item.bgPrimary,
                    target.item.bgSurface,
                    target.item.accentPrimary,
                    target.item.accentSecondary,
                  ].map((hex, i) => (
                    <div
                      key={i}
                      className="flex-1 h-10 rounded-lg border border-white/20"
                      style={{ backgroundColor: hex }}
                      title={hex}
                    />
                  ))}
                </div>
                <div
                  className="h-9 rounded-xl flex items-center justify-center font-extrabold text-sm text-slate-950"
                  style={{
                    background: `linear-gradient(90deg, ${target.item.accentPrimary}, ${target.item.accentSecondary})`,
                  }}
                >
                  Nút Hành Động Chính
                </div>
              </div>
            ) : (
              <div
                className="w-40 h-40 rounded-3xl border-2 flex flex-col items-center justify-center gap-1.5 backdrop-blur-md shadow-2xl"
                style={{
                  backgroundColor: 'rgba(2, 6, 23, 0.7)',
                  borderColor: summary.accent,
                  boxShadow: `0 0 42px ${summary.accent}66`,
                }}
              >
                <span
                  className="text-5xl font-black drop-shadow"
                  style={{ color: summary.accent }}
                >
                  {summary.emblem}
                </span>
                <span className="text-xs font-extrabold uppercase tracking-wider text-slate-200">
                  {summary.badgeText}
                </span>
              </div>
            )}
          </div>

          {/* Live Pooled VFX Canvas Layer */}
          <canvas
            ref={canvasRef}
            className="pointer-events-none absolute inset-0 w-full h-full z-20"
          />

          <div className="pointer-events-none absolute bottom-2.5 left-3 z-30 px-2.5 py-1 rounded-lg bg-slate-950/80 border border-slate-700/80 text-xs text-slate-300">
            Rê chuột xoay 3D · Click sân khấu để kích nổ hiệu ứng trực tiếp
          </div>
        </div>

        {/* Interactive Try-On Buttons per Category */}
        <div className="flex flex-wrap gap-2">
          {target.kind === 'skin' && (
            <>
              <button
                type="button"
                onClick={() => {
                  sound.playUiClick();
                  fireVfxOnStage(target.item.skillVfxId);
                }}
                className="min-h-[42px] px-3.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/50 text-amber-200 text-sm font-bold inline-flex items-center gap-1.5 transition"
              >
                <Swords className="w-4 h-4" /> Thử Tung Chiêu
              </button>
              <button
                type="button"
                onClick={() => {
                  sound.playUiClick();
                  fireVfxOnStage(target.item.recallVfxId);
                }}
                className="min-h-[42px] px-3.5 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/50 text-cyan-200 text-sm font-bold inline-flex items-center gap-1.5 transition"
              >
                <RotateCcw className="w-4 h-4" /> Thử Biến Về 3D
              </button>
              <button
                type="button"
                onClick={() => {
                  sound.playUiClick();
                  fireVfxOnStage(target.item.cardBorderVfxId);
                }}
                className="min-h-[42px] px-3.5 rounded-xl bg-fuchsia-500/20 hover:bg-fuchsia-500/30 border border-fuchsia-400/50 text-fuchsia-200 text-sm font-bold inline-flex items-center gap-1.5 transition"
              >
                <Sparkles className="w-4 h-4" /> Thử Viền Thẻ 3D
              </button>
            </>
          )}

          {target.kind === 'theme' && (
            <button
              type="button"
              onClick={handleStartThemeTrial}
              className="min-h-[42px] px-4 rounded-xl bg-fuchsia-500/20 hover:bg-fuchsia-500/30 border border-fuchsia-400/50 text-fuchsia-200 text-sm font-bold inline-flex items-center gap-2 transition"
            >
              <Palette className="w-4 h-4" />
              <span>
                {themeTrialSec > 0
                  ? `Đang Áp Dụng Thử UI (${themeTrialSec}s)...`
                  : 'Áp Dụng Thử Toàn Giao Diện 5 Giây'}
              </span>
            </button>
          )}

          {target.kind === 'bgm' && (
            <button
              type="button"
              onClick={handleToggleBgmAudition}
              className="min-h-[42px] px-4 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/50 text-cyan-200 text-sm font-bold inline-flex items-center gap-2 transition"
            >
              {isAuditioningBgm ? <Square className="w-4 h-4" /> : <Play className="w-4 h-4" />}
              <span>{isAuditioningBgm ? 'Dừng Nghe Thử' : 'Nghe Thử Nhạc Nền Web Audio'}</span>
            </button>
          )}

          {(target.kind === 'vfx' ||
            target.kind === 'arena' ||
            target.kind === 'cardback' ||
            target.kind === 'misc') && (
            <button
              type="button"
              onClick={() => {
                sound.playUiClick();
                fireVfxOnStage(summary.primaryVfxId);
              }}
              className="min-h-[42px] px-4 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/50 text-amber-200 text-sm font-bold inline-flex items-center gap-2 transition"
            >
              <Flame className="w-4 h-4" />
              <span>
                {target.kind === 'arena'
                  ? 'Thử Sóng Chạm Bàn Đấu'
                  : target.kind === 'vfx'
                    ? 'Kích Hoạt Thử Hiệu Ứng'
                    : 'Thử Hiệu Ứng Phát Sáng'}
              </span>
            </button>
          )}
        </div>

        {/* Description */}
        <p className="text-sm text-slate-300 leading-relaxed bg-slate-950/70 border border-slate-800 rounded-xl p-3.5">
          {summary.desc}
        </p>

        {/* Action Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-800">
          <div className="flex items-center gap-2 text-lg font-black">
            {summary.price === 0 ? (
              <span className="text-emerald-300">Miễn Phí Khởi Đầu</span>
            ) : summary.currency === 'ATM' ? (
              <span className="text-cyan-300 inline-flex items-center gap-1.5">
                <Atom className="w-5 h-5" /> {summary.price.toLocaleString('vi-VN')} ATM
              </span>
            ) : (
              <span className="text-amber-300 inline-flex items-center gap-1.5">
                <Coins className="w-5 h-5" /> {summary.price.toLocaleString('vi-VN')} ELC
              </span>
            )}
          </div>

          <div className="flex items-center gap-2.5">
            {owned ? (
              <button
                type="button"
                disabled={busy}
                onClick={onEquip}
                className="min-h-[46px] px-5 rounded-xl bg-gradient-to-r from-emerald-400 to-cyan-400 text-slate-950 text-base font-extrabold inline-flex items-center gap-2 hover:brightness-110 disabled:opacity-60 transition"
              >
                <CheckCircle2 className="w-5 h-5" />
                <span>{equipped ? 'Đang Trang Bị' : 'Trang Bị Ngay Vào Loadout'}</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={busy}
                onClick={onBuy}
                className="min-h-[46px] px-6 rounded-xl bg-gradient-to-r from-amber-400 via-orange-400 to-fuchsia-500 text-slate-950 text-base font-black inline-flex items-center gap-2 hover:brightness-110 disabled:opacity-60 transition shadow-lg"
              >
                <ShoppingCart className="w-5 h-5" />
                <span>{busy ? 'Đang Xử Lý...' : 'Mua & Mở Khóa Ngay'}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </ModalPortal>
  );
};
