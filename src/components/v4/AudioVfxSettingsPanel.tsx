// ELEMENTA Full Audio Mixer, Lobby BGM Track Picker & 3-Tier 3D/VFX Graphics Settings Panel

import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  BatteryCharging,
  Bell,
  CheckCircle2,
  Cpu,
  Disc3,
  Link2,
  Lock,
  Music,
  Play,
  ShieldCheck,
  Sliders,
  Sparkles,
  Square,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import {
  adaptiveAudio,
  LOBBY_BGM_TRACKS,
  type AdaptiveAudioContext,
  type AudioSettingsV4,
} from '../../vfx/soundManagerV4';
import {
  detectRecommendedQuality,
  getGraphicsQuality,
  GRAPHICS_QUALITY_PROFILES,
  setGraphicsQuality,
  subscribeGraphicsQuality,
  type GraphicsQuality,
} from '../../vfx/threeSceneEngine';
import { RustApiError, rustApiClient } from '../../services/rustApiClient';
import { FX_COUNT } from '../../vfx/fxRegistry';

export interface AudioVfxSettingsPanelProps {
  compact?: boolean;
  /** Optional list of owned shop item IDs to determine unlockable Lobby BGM tracks. */
  ownedItems?: readonly string[];
}

const AUTO_FPS_KEY = 'elementa_v4_vfx_auto_fps';
const LOCAL_SHOP_OWNED_KEY = 'elementa_local_owned_items';

function loadAutoFpsEnabled(): boolean {
  try {
    if (typeof window === 'undefined') return true;
    const raw = window.localStorage.getItem(AUTO_FPS_KEY);
    return raw === null ? true : raw === '1';
  } catch {
    return true;
  }
}

function saveAutoFpsEnabled(enabled: boolean): void {
  try {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(AUTO_FPS_KEY, enabled ? '1' : '0');
  } catch {
    // ignore storage restrictions
  }
}

function readLocalOwnedItems(): string[] {
  try {
    if (typeof window === 'undefined') return [];
    const raw = window.localStorage.getItem(LOCAL_SHOP_OWNED_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

const CONTEXT_TEST_OPTIONS: Array<{ ctx: AdaptiveAudioContext; label: string }> = [
  { ctx: 'lobby', label: 'Sảnh Chính' },
  { ctx: 'academy', label: 'Học Viện' },
  { ctx: 'shop', label: 'Cửa Hàng' },
  { ctx: 'gacha', label: 'Mở Gói' },
  { ctx: 'tcg_normal', label: 'TCG Thường' },
  { ctx: 'tcg_climax', label: 'TCG Cao Trào' },
  { ctx: 'moba_normal', label: 'MOBA Thường' },
  { ctx: 'moba_climax', label: 'MOBA Cao Trào' },
  { ctx: 'victory', label: 'Chiến Thắng' },
  { ctx: 'defeat', label: 'Thất Bại' },
];

export const AudioVfxSettingsPanel: React.FC<AudioVfxSettingsPanelProps> = ({
  compact = false,
  ownedItems,
}) => {
  const [audioSettings, setAudioSettings] = useState<AudioSettingsV4>(() =>
    adaptiveAudio.getSettings(),
  );
  const [activeContext, setActiveContext] = useState<AdaptiveAudioContext | null>(() =>
    adaptiveAudio.getCurrentContext(),
  );
  const [customPlaying, setCustomPlaying] = useState<boolean>(() =>
    adaptiveAudio.isCustomAudioPlaying(),
  );
  const [graphicsQuality, setLocalGraphicsQuality] = useState<GraphicsQuality>(() =>
    getGraphicsQuality(),
  );
  const [recommendedQuality] = useState<GraphicsQuality>(() => detectRecommendedQuality());
  const [autoFpsGuard, setAutoFpsGuard] = useState<boolean>(() => loadAutoFpsEnabled());

  const [customUrl, setCustomUrl] = useState<string>(
    () => adaptiveAudio.getSettings().customAudioUrl ?? '',
  );
  const [customStatus, setCustomStatus] = useState<{
    kind: 'idle' | 'ok' | 'error';
    message: string;
  }>({ kind: 'idle', message: '' });
  const [loadingCustom, setLoadingCustom] = useState<boolean>(false);

  const ownedSet = useMemo(() => {
    const serverOwned = ownedItems ?? rustApiClient.getCachedUser()?.owned_items ?? [];
    const localOwned = readLocalOwnedItems();
    return new Set<string>([...serverOwned, ...localOwned]);
  }, [ownedItems]);

  useEffect(() => {
    const unsubAudio = adaptiveAudio.subscribeSettings((snap) => {
      setAudioSettings(snap);
      setCustomPlaying(adaptiveAudio.isCustomAudioPlaying());
    });
    const unsubCtx = adaptiveAudio.subscribeContext(setActiveContext);
    const unsubQuality = subscribeGraphicsQuality(setLocalGraphicsQuality);
    return () => {
      unsubAudio();
      unsubCtx();
      unsubQuality();
    };
  }, []);

  const handleSelectQuality = (tier: GraphicsQuality) => {
    adaptiveAudio.playSfx('ui_click');
    setGraphicsQuality(tier, true);
    setLocalGraphicsQuality(tier);
  };

  const handleApplyRecommended = () => {
    adaptiveAudio.playSfx('ui_click');
    const rec = detectRecommendedQuality();
    setGraphicsQuality(rec, true);
    setLocalGraphicsQuality(rec);
  };

  const handleToggleAutoFps = () => {
    adaptiveAudio.playSfx('ui_click');
    const next = !autoFpsGuard;
    setAutoFpsGuard(next);
    saveAutoFpsEnabled(next);
  };

  const handleSelectLobbyTrack = (trackId: string, unlocked: boolean) => {
    adaptiveAudio.unlock();
    if (!unlocked) {
      adaptiveAudio.playUiAlert('warning');
      return;
    }
    adaptiveAudio.playSfx('ui_click');
    adaptiveAudio.setLobbyTrack(trackId, true);
  };

  const handlePlayContext = (ctx: AdaptiveAudioContext) => {
    adaptiveAudio.unlock();
    adaptiveAudio.stopCustomAudio();
    setCustomPlaying(false);
    adaptiveAudio.setContext(ctx, true);
    adaptiveAudio.playSfx('ui_click');
  };

  const handleStopBgm = () => {
    adaptiveAudio.stopBgm();
    adaptiveAudio.stopCustomAudio();
    setCustomPlaying(false);
    adaptiveAudio.playSfx('ui_click');
  };

  const handlePlayCustomUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = customUrl.trim();
    if (!trimmed) {
      setCustomStatus({ kind: 'error', message: 'Nhập liên kết HTTPS (.mp3 / .ogg / .wav).' });
      return;
    }
    if (!/^https:\/\//i.test(trimmed)) {
      setCustomStatus({ kind: 'error', message: 'Chỉ hỗ trợ liên kết HTTPS an toàn.' });
      return;
    }

    setLoadingCustom(true);
    setCustomStatus({ kind: 'idle', message: '' });
    try {
      adaptiveAudio.unlock();
      const ok = await adaptiveAudio.playCustomAudioUrl(trimmed);
      if (ok) {
        setCustomPlaying(true);
        setCustomStatus({ kind: 'ok', message: 'Đang phát nhạc cá nhân qua Proxy an toàn.' });
      } else {
        setCustomPlaying(false);
        setCustomStatus({
          kind: 'error',
          message: 'Không phát được nguồn âm thanh này (kiểm tra link trực tiếp).',
        });
      }
    } catch (err) {
      setCustomPlaying(false);
      setCustomStatus({
        kind: 'error',
        message:
          err instanceof RustApiError
            ? err.message
            : 'Liên kết nhạc không hợp lệ hoặc bị trình duyệt chặn.',
      });
    } finally {
      setLoadingCustom(false);
    }
  };

  const cardPad = compact ? 'p-3 space-y-3' : 'p-4 sm:p-5 space-y-4';
  const qualityOrder: GraphicsQuality[] = ['low', 'medium', 'high'];

  return (
    <div className={`w-full space-y-4 ${compact ? 'text-xs' : ''}`}>
      {/* 1. 3-Tier 3D & FX Graphics Quality Selector */}
      <section className={`rounded-2xl border border-slate-700/80 bg-slate-900/95 ${cardPad}`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-black text-white flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-cyan-400" />
            <span>Chất Lượng Đồ Họa 3D & Hiệu Ứng</span>
          </h3>
          <div className="flex items-center gap-2">
            <span className="px-2 py-0.5 rounded bg-slate-800 border border-slate-700 font-mono text-[10px] font-bold text-slate-300">
              {FX_COUNT.toLocaleString('vi-VN')} FX
            </span>
            <button
              type="button"
              onClick={handleApplyRecommended}
              className="inline-flex items-center gap-1 rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-2 py-1 text-[10px] font-bold text-cyan-300 hover:bg-cyan-500/20 transition"
            >
              <Cpu className="w-3 h-3" />
              <span>Gợi ý: {GRAPHICS_QUALITY_PROFILES[recommendedQuality].label_vi}</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          {qualityOrder.map((tier) => {
            const prof = GRAPHICS_QUALITY_PROFILES[tier];
            const active = graphicsQuality === tier;
            return (
              <button
                key={tier}
                type="button"
                onClick={() => handleSelectQuality(tier)}
                className={`min-h-[58px] rounded-xl border p-2.5 text-left transition-colors ${
                  active
                    ? 'border-cyan-400 bg-cyan-500/15 ring-1 ring-cyan-400'
                    : 'border-slate-700/80 bg-slate-950/80 hover:border-cyan-500/40'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-black text-white flex items-center gap-1.5">
                    {tier === 'low' ? (
                      <BatteryCharging className="w-3.5 h-3.5 text-emerald-400" />
                    ) : (
                      <Zap className="w-3.5 h-3.5 text-cyan-400" />
                    )}
                    {prof.label_vi}
                  </span>
                  <span className="font-mono text-[10px] font-bold text-cyan-300">
                    {prof.maxParticles} hạt
                  </span>
                </div>
                {!compact && <div className="text-[11px] text-slate-400 mt-1">{prof.desc_vi}</div>}
              </button>
            );
          })}
        </div>

        {/* Auto <40 FPS Watchdog Toggle */}
        <div className="rounded-xl border border-slate-800 bg-slate-950/80 px-3 py-2.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <Activity className="w-4 h-4 text-emerald-400 shrink-0" />
            <div className="min-w-0">
              <div className="text-xs font-bold text-white truncate">
                Tự Giảm Đồ Họa Khi &lt;40 FPS
              </div>
              <div className="text-[10px] text-slate-400 truncate">
                Giữ ổn định 60 FPS trên thiết bị di động tầm trung
              </div>
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={autoFpsGuard}
            onClick={handleToggleAutoFps}
            className={`w-12 h-7 rounded-full p-1 transition-colors shrink-0 ${
              autoFpsGuard ? 'bg-emerald-400' : 'bg-slate-700'
            }`}
          >
            <span
              className={`block w-5 h-5 rounded-full bg-slate-950 transition-transform ${
                autoFpsGuard ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>
      </section>

      {/* 2. Full 4-Channel Audio Mixer (Master, BGM, SFX, UI Alerts) */}
      <section className={`rounded-2xl border border-slate-700/80 bg-slate-900/95 ${cardPad}`}>
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-black text-white flex items-center gap-2">
            <Sliders className="w-4 h-4 text-amber-300" />
            <span>Bộ Trộn Âm Thanh (Audio Mixer)</span>
          </h3>

          <button
            type="button"
            onClick={() => {
              adaptiveAudio.setMuted(!audioSettings.muted);
              if (audioSettings.muted) adaptiveAudio.playSfx('ui_click');
            }}
            className={`min-h-[36px] px-3 py-1 rounded-lg border text-xs font-bold flex items-center gap-1.5 ${
              audioSettings.muted
                ? 'border-rose-500/60 bg-rose-500/15 text-rose-300'
                : 'border-slate-700 bg-slate-950/80 text-white hover:border-cyan-400/50'
            }`}
          >
            {audioSettings.muted ? (
              <VolumeX className="w-3.5 h-3.5" />
            ) : (
              <Volume2 className="w-3.5 h-3.5" />
            )}
            <span>{audioSettings.muted ? 'Đang Tắt Tiếng' : 'Đang Bật Âm'}</span>
          </button>
        </div>

        <div className="space-y-3">
          {[
            {
              id: 'master-vol',
              label: 'Âm Lượng Tổng (Master)',
              val: audioSettings.masterVolume,
              onChange: (v: number) => adaptiveAudio.setMasterVolume(v),
              action: null,
            },
            {
              id: 'bgm-vol',
              label: 'Nhạc Nền (BGM)',
              val: audioSettings.bgmVolume,
              onChange: (v: number) => adaptiveAudio.setBgmVolume(v),
              action: null,
            },
            {
              id: 'sfx-vol',
              label: 'Hiệu Ứng Chiến Đấu (SFX)',
              val: audioSettings.sfxVolume,
              onChange: (v: number) => adaptiveAudio.setSfxVolume(v),
              action: {
                label: 'Thử SFX',
                onClick: () => {
                  adaptiveAudio.unlock();
                  adaptiveAudio.playSfx('reaction_explosion');
                },
              },
            },
            {
              id: 'ui-alert-vol',
              label: 'Thông Báo Giao Diện (UI Alerts)',
              val: audioSettings.uiAlertVolume,
              onChange: (v: number) => adaptiveAudio.setUiAlertVolume(v),
              action: {
                label: 'Thử Thông Báo',
                onClick: () => {
                  adaptiveAudio.unlock();
                  adaptiveAudio.playUiAlert('success');
                },
              },
            },
          ].map((row) => (
            <div key={row.id} className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <label htmlFor={row.id} className="font-bold text-slate-100 flex items-center gap-1.5">
                  {row.id === 'ui-alert-vol' && <Bell className="w-3.5 h-3.5 text-cyan-400" />}
                  {row.label}
                </label>
                <div className="flex items-center gap-2">
                  {row.action && (
                    <button
                      type="button"
                      onClick={row.action.onClick}
                      className="px-2 py-0.5 rounded bg-slate-800 border border-slate-700 text-[10px] font-bold text-cyan-300 hover:border-cyan-400"
                    >
                      {row.action.label}
                    </button>
                  )}
                  <span className="font-mono font-bold text-cyan-300 tabular-nums w-10 text-right">
                    {Math.round(row.val * 100)}%
                  </span>
                </div>
              </div>
              <input
                id={row.id}
                type="range"
                min={0}
                max={100}
                value={Math.round(row.val * 100)}
                onChange={(e) => row.onChange(Number(e.target.value) / 100)}
                className="w-full accent-cyan-400 h-2 bg-slate-950 rounded-lg cursor-pointer"
              />
            </div>
          ))}
        </div>
      </section>

      {/* 3. Unlockable Lobby BGM Track Picker */}
      <section className={`rounded-2xl border border-slate-700/80 bg-slate-900/95 ${cardPad}`}>
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-black text-white flex items-center gap-2">
            <Disc3 className="w-4 h-4 text-fuchsia-400" />
            <span>Nhạc Nền Sảnh (Có Thể Mở Khóa)</span>
          </h3>
          {(activeContext || customPlaying) && (
            <button
              type="button"
              onClick={handleStopBgm}
              className="min-h-[30px] px-2.5 py-1 rounded-lg border border-rose-500/50 bg-rose-500/15 text-rose-300 text-[11px] font-bold flex items-center gap-1"
            >
              <Square className="w-3 h-3 fill-current" />
              <span>Dừng Nhạc</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {LOBBY_BGM_TRACKS.map((track) => {
            const unlocked =
              track.isFreeStarter ||
              ownedSet.has(track.id) ||
              ownedSet.has(track.shopItemId);
            const selected = audioSettings.lobbyTrackId === track.id;
            return (
              <button
                key={track.id}
                type="button"
                onClick={() => handleSelectLobbyTrack(track.id, unlocked)}
                className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left transition ${
                  selected
                    ? 'border-cyan-400 bg-cyan-500/15'
                    : unlocked
                      ? 'border-slate-700/80 bg-slate-950/80 hover:border-cyan-500/40'
                      : 'border-slate-800 bg-slate-950/50 opacity-75'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-xs font-extrabold text-white truncate">
                    {!unlocked && <Lock className="w-3 h-3 text-amber-400 shrink-0" />}
                    <span className="truncate">{track.name_vi}</span>
                  </div>
                  <div className="text-[10px] text-slate-400 truncate">
                    {track.mood_vi} · {track.bpm} BPM
                  </div>
                </div>
                <span
                  className={`shrink-0 rounded-md px-2 py-0.5 text-[10px] font-black ${
                    selected
                      ? 'bg-cyan-400 text-slate-950'
                      : unlocked
                        ? 'bg-slate-800 text-cyan-300'
                        : 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                  }`}
                >
                  {selected ? 'Đang Chọn' : unlocked ? 'Phát' : `${track.priceElc} ELC`}
                </span>
              </button>
            );
          })}
        </div>

        {/* Adaptive Context BGM Preview Bar */}
        <div className="pt-2 border-t border-slate-800 space-y-2">
          <div className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
            <Music className="w-3.5 h-3.5 text-purple-300" />
            <span>Nghe Thử Nhạc Chuyển Cảnh Tự Động</span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
            {CONTEXT_TEST_OPTIONS.map((item) => {
              const active = activeContext === item.ctx && !customPlaying;
              return (
                <button
                  key={item.ctx}
                  type="button"
                  onClick={() => handlePlayContext(item.ctx)}
                  className={`min-h-[36px] px-2 py-1.5 rounded-lg border text-[11px] font-bold transition-colors truncate ${
                    active
                      ? 'bg-cyan-400 text-slate-950 border-cyan-400 font-black'
                      : 'bg-slate-950/80 border-slate-700/80 text-slate-300 hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Custom HTTPS Audio Link (SSRF-Safe Proxy) */}
        <form onSubmit={handlePlayCustomUrl} className="pt-2 border-t border-slate-800 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="custom-audio-url"
              className="text-xs font-extrabold text-white flex items-center gap-1.5"
            >
              <Link2 className="w-3.5 h-3.5 text-cyan-400" />
              <span>Link Nhạc Cá Nhân (HTTPS)</span>
            </label>
            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-400">
              <ShieldCheck className="w-3.5 h-3.5" />
              Proxy An Toàn
            </span>
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <input
              id="custom-audio-url"
              type="url"
              value={customUrl}
              onChange={(e) => setCustomUrl(e.target.value)}
              placeholder="https://example.com/track.mp3"
              className="flex-1 min-h-[40px] px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 focus:border-cyan-400 focus:outline-none text-xs text-white placeholder:text-slate-500 min-w-0"
            />
            <button
              type="submit"
              disabled={loadingCustom}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-cyan-400 text-slate-950 font-black text-xs flex items-center justify-center gap-1.5 hover:brightness-105 disabled:opacity-50 shrink-0"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>{loadingCustom ? 'Đang tải...' : 'Phát Nhạc'}</span>
            </button>
          </div>

          {customStatus.kind !== 'idle' && (
            <div
              className={`rounded-lg px-2.5 py-1.5 text-[11px] font-semibold flex items-center gap-1.5 ${
                customStatus.kind === 'ok'
                  ? 'bg-emerald-500/15 border border-emerald-400/40 text-emerald-300'
                  : 'bg-rose-500/15 border border-rose-400/40 text-rose-300'
              }`}
            >
              {customStatus.kind === 'ok' && <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />}
              <span>{customStatus.message}</span>
            </div>
          )}
        </form>
      </section>
    </div>
  );
};

export default AudioVfxSettingsPanel;
