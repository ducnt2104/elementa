import React, { useEffect, useState } from 'react';
import {
  Activity,
  BatteryCharging,
  CheckCircle2,
  Link2,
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
  getStoredVfxQuality,
  setStoredVfxQuality,
  VfxQualityTier,
} from '../../vfx/livingVfxEngine';
import {
  AudioSettingsV4,
  BgmTrack,
  soundManagerV4,
} from '../../vfx/soundManagerV4';
import { RustApiError } from '../../services/rustApiClient';

export interface AudioVfxSettingsPanelProps {
  compact?: boolean;
}

const AUTO_FPS_KEY = 'elementa_v4_vfx_auto_fps';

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
    window.dispatchEvent(
      new CustomEvent('elementa:vfx-settings-changed', {
        detail: { quality: getStoredVfxQuality(), autoFpsGuard: enabled },
      }),
    );
  } catch {
    // ignore storage restrictions
  }
}

const QUALITY_OPTIONS: Array<{
  tier: VfxQualityTier;
  label: string;
  badge: string;
  desc: string;
}> = [
  { tier: 'HIGH', label: 'Cao', badge: '100% Hạt', desc: 'Hào quang đầy đủ 60–120 FPS' },
  { tier: 'BALANCED', label: 'Cân Bằng', badge: '65% Hạt', desc: 'Mượt đa số thiết bị di động' },
  { tier: 'BATTERY_SAVER', label: 'Tiết Kiệm Pin', badge: '35% Hạt', desc: 'Tắt ánh sáng nặng, mát máy' },
];

const BGM_TRACK_OPTIONS: Array<{ track: BgmTrack; label: string }> = [
  { track: 'lobby', label: 'Sảnh' },
  { track: 'deck', label: 'Bộ Bài' },
  { track: 'duel', label: 'Đấu Bài' },
  { track: 'moba', label: 'MOBA' },
  { track: 'clutch', label: 'Kịch Tính' },
  { track: 'victory', label: 'Chiến Thắng' },
];

export const AudioVfxSettingsPanel: React.FC<AudioVfxSettingsPanelProps> = ({
  compact = false,
}) => {
  const [audioSettings, setAudioSettings] = useState<AudioSettingsV4>(() =>
    soundManagerV4.getSettings(),
  );
  const [activeTrack, setActiveTrack] = useState<BgmTrack | null>(() =>
    soundManagerV4.getCurrentBgm(),
  );
  const [customPlaying, setCustomPlaying] = useState<boolean>(() =>
    soundManagerV4.isCustomAudioPlaying(),
  );
  const [vfxQuality, setVfxQuality] = useState<VfxQualityTier>(() => getStoredVfxQuality());
  const [autoFpsGuard, setAutoFpsGuard] = useState<boolean>(() => loadAutoFpsEnabled());

  const [customUrl, setCustomUrl] = useState<string>(
    () => soundManagerV4.getSettings().customAudioUrl ?? '',
  );
  const [customStatus, setCustomStatus] = useState<{
    kind: 'idle' | 'ok' | 'error';
    message: string;
  }>({ kind: 'idle', message: '' });
  const [loadingCustom, setLoadingCustom] = useState<boolean>(false);

  useEffect(() => {
    return soundManagerV4.subscribeSettings((snap) => {
      setAudioSettings(snap);
      setCustomPlaying(soundManagerV4.isCustomAudioPlaying());
    });
  }, []);

  const handleSelectQuality = (tier: VfxQualityTier) => {
    soundManagerV4.playSfx('ui_click');
    setVfxQuality(tier);
    setStoredVfxQuality(tier);
    try {
      window.dispatchEvent(
        new CustomEvent('elementa:vfx-settings-changed', {
          detail: { quality: tier, autoFpsGuard },
        }),
      );
    } catch {
      // ignore
    }
  };

  const handleToggleAutoFps = () => {
    soundManagerV4.playSfx('ui_click');
    const next = !autoFpsGuard;
    setAutoFpsGuard(next);
    saveAutoFpsEnabled(next);
  };

  const handlePlayTrack = (track: BgmTrack) => {
    soundManagerV4.unlock();
    soundManagerV4.stopCustomAudio();
    setCustomPlaying(false);
    soundManagerV4.playBgm(track);
    setActiveTrack(track);
    soundManagerV4.playSfx('ui_click');
  };

  const handleStopBgm = () => {
    soundManagerV4.stopBgm();
    soundManagerV4.stopCustomAudio();
    setActiveTrack(null);
    setCustomPlaying(false);
    soundManagerV4.playSfx('ui_click');
  };

  const handlePlayCustomUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = customUrl.trim();
    if (!trimmed) {
      setCustomStatus({ kind: 'error', message: 'Dán liên kết HTTPS (.mp3 / .ogg / .wav).' });
      return;
    }
    if (!/^https:\/\//i.test(trimmed)) {
      setCustomStatus({ kind: 'error', message: 'Chỉ hỗ trợ liên kết HTTPS an toàn.' });
      return;
    }

    setLoadingCustom(true);
    setCustomStatus({ kind: 'idle', message: '' });
    try {
      soundManagerV4.unlock();
      const ok = await soundManagerV4.playCustomAudioUrl(trimmed);
      if (ok) {
        setActiveTrack(null);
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
            : 'Liên kết nhạc không hợp lệ hoặc bị chặn bởi trình duyệt.',
      });
    } finally {
      setLoadingCustom(false);
    }
  };

  const cardPad = compact ? 'p-3 space-y-3' : 'p-4 sm:p-5 space-y-4';

  return (
    <div className={`w-full space-y-4 ${compact ? 'text-xs' : ''}`}>
      {/* 1. VFX Quality Tier & <40 FPS Guard */}
      <section className={`rounded-2xl border border-navy-light/80 bg-navy-dark/95 ${cardPad}`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-black text-ivory flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-cyan-ion" />
            <span>Chất Lượng Hiệu Ứng (VFX)</span>
          </h3>
          <span className="px-2 py-0.5 rounded bg-cyan-ion/15 border border-cyan-ion/40 font-mono text-[11px] font-bold text-cyan-ion">
            {QUALITY_OPTIONS.find((q) => q.tier === vfxQuality)?.label}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          {QUALITY_OPTIONS.map((opt) => {
            const active = vfxQuality === opt.tier;
            return (
              <button
                key={opt.tier}
                type="button"
                onClick={() => handleSelectQuality(opt.tier)}
                className={`min-h-[56px] rounded-xl border p-2.5 text-left transition-colors ${
                  active
                    ? 'border-cyan-ion bg-cyan-ion/15 ring-1 ring-cyan-ion'
                    : 'border-navy-light bg-obsidian/80 hover:border-cyan-ion/40'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-black text-ivory flex items-center gap-1">
                    {opt.tier === 'BATTERY_SAVER' ? (
                      <BatteryCharging className="w-3.5 h-3.5 text-lime-mineral" />
                    ) : (
                      <Zap className="w-3.5 h-3.5 text-cyan-ion" />
                    )}
                    {opt.label}
                  </span>
                  <span className="font-mono text-[10px] font-bold text-cyan-ion">{opt.badge}</span>
                </div>
                {!compact && <div className="text-[11px] text-ivory-muted mt-1">{opt.desc}</div>}
              </button>
            );
          })}
        </div>

        {/* Auto <40 FPS Watchdog Toggle */}
        <div className="rounded-xl border border-navy-light bg-obsidian/80 px-3 py-2.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <Activity className="w-4 h-4 text-lime-mineral shrink-0" />
            <div className="min-w-0">
              <div className="text-xs font-bold text-ivory truncate">Tự Giảm Khi &lt;40 FPS</div>
              <div className="text-[10px] text-ivory-muted truncate">
                Bảo vệ mượt mà trên điện thoại cấu hình thấp
              </div>
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={autoFpsGuard}
            onClick={handleToggleAutoFps}
            className={`w-12 h-7 rounded-full p-1 transition-colors shrink-0 ${
              autoFpsGuard ? 'bg-lime-mineral' : 'bg-navy-light'
            }`}
          >
            <span
              className={`block w-5 h-5 rounded-full bg-obsidian transition-transform ${
                autoFpsGuard ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>
      </section>

      {/* 2. Independent Volume Sliders */}
      <section className={`rounded-2xl border border-navy-light/80 bg-navy-dark/95 ${cardPad}`}>
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-black text-ivory flex items-center gap-2">
            <Sliders className="w-4 h-4 text-amber-300" />
            <span>Âm Lượng Độc Lập</span>
          </h3>

          <button
            type="button"
            onClick={() => {
              soundManagerV4.setMuted(!audioSettings.muted);
              if (audioSettings.muted) soundManagerV4.playSfx('ui_click');
            }}
            className={`min-h-[36px] px-3 py-1 rounded-lg border text-xs font-bold flex items-center gap-1.5 ${
              audioSettings.muted
                ? 'border-coral-reaction/60 bg-coral-reaction/15 text-coral-reaction'
                : 'border-navy-light bg-obsidian/80 text-ivory hover:border-cyan-ion/50'
            }`}
          >
            {audioSettings.muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
            <span>{audioSettings.muted ? 'Đang Tắt Tiếng' : 'Bật Âm'}</span>
          </button>
        </div>

        <div className="space-y-3">
          {[
            {
              id: 'bgm-vol',
              label: 'Nhạc Nền (BGM)',
              val: audioSettings.bgmVolume,
              onChange: (v: number) => soundManagerV4.setBgmVolume(v),
            },
            {
              id: 'sfx-vol',
              label: 'Hiệu Ứng (SFX)',
              val: audioSettings.sfxVolume,
              onChange: (v: number) => soundManagerV4.setSfxVolume(v),
              testSfx: true,
            },
            {
              id: 'voice-vol',
              label: 'Thông Báo (Voice)',
              val: audioSettings.voiceVolume,
              onChange: (v: number) => soundManagerV4.setVoiceVolume(v),
            },
          ].map((row) => (
            <div key={row.id} className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <label htmlFor={row.id} className="font-bold text-ivory">
                  {row.label}
                </label>
                <div className="flex items-center gap-2">
                  {row.testSfx && (
                    <button
                      type="button"
                      onClick={() => {
                        soundManagerV4.unlock();
                        soundManagerV4.playSfx('reaction_explosion');
                      }}
                      className="px-2 py-0.5 rounded bg-navy border border-navy-light text-[10px] font-bold text-cyan-ion hover:border-cyan-ion"
                    >
                      Thử SFX
                    </button>
                  )}
                  <span className="font-mono font-bold text-cyan-ion tabular-nums w-10 text-right">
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
                className="w-full accent-cyan-ion h-2 bg-obsidian rounded-lg cursor-pointer"
              />
            </div>
          ))}
        </div>
      </section>

      {/* 3. Adaptive BGM Selector + Custom HTTPS Audio Proxy */}
      <section className={`rounded-2xl border border-navy-light/80 bg-navy-dark/95 ${cardPad}`}>
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-black text-ivory flex items-center gap-2">
            <Music className="w-4 h-4 text-purple-300" />
            <span>Nhạc Nền Thích Ứng</span>
          </h3>
          {(activeTrack || customPlaying) && (
            <button
              type="button"
              onClick={handleStopBgm}
              className="min-h-[32px] px-2.5 py-1 rounded-lg border border-coral-reaction/50 bg-coral-reaction/15 text-coral-reaction text-[11px] font-bold flex items-center gap-1"
            >
              <Square className="w-3 h-3 fill-current" />
              <span>Dừng</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
          {BGM_TRACK_OPTIONS.map((item) => {
            const active = activeTrack === item.track && !customPlaying;
            return (
              <button
                key={item.track}
                type="button"
                onClick={() => handlePlayTrack(item.track)}
                className={`min-h-[40px] px-2 py-1.5 rounded-lg border text-xs font-bold transition-colors truncate ${
                  active
                    ? 'bg-cyan-ion text-obsidian border-cyan-ion font-black'
                    : 'bg-obsidian/80 border-navy-light text-ivory-muted hover:text-ivory'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        {/* Custom HTTPS Audio Link (SSRF-Safe Proxy) */}
        <form onSubmit={handlePlayCustomUrl} className="pt-2 border-t border-navy-light/60 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="custom-audio-url" className="text-xs font-extrabold text-ivory flex items-center gap-1.5">
              <Link2 className="w-3.5 h-3.5 text-cyan-ion" />
              <span>Link Nhạc Cá Nhân (HTTPS)</span>
            </label>
            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-lime-mineral">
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
              className="flex-1 min-h-[42px] px-3 py-2 rounded-xl bg-obsidian border border-navy-light focus:border-cyan-ion focus:outline-none text-xs text-ivory placeholder:text-ivory-muted/60 min-w-0"
            />
            <button
              type="submit"
              disabled={loadingCustom}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-cyan-ion text-obsidian font-black text-xs flex items-center justify-center gap-1.5 hover:brightness-105 disabled:opacity-50 shrink-0"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>{loadingCustom ? 'Đang tải...' : 'Phát Nhạc'}</span>
            </button>
          </div>

          {customStatus.kind !== 'idle' && (
            <div
              className={`rounded-lg px-2.5 py-1.5 text-[11px] font-semibold flex items-center gap-1.5 ${
                customStatus.kind === 'ok'
                  ? 'bg-lime-mineral/15 border border-lime-mineral/40 text-lime-mineral'
                  : 'bg-coral-reaction/15 border border-coral-reaction/40 text-coral-reaction'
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
