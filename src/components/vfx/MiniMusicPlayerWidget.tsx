// src/components/vfx/MiniMusicPlayerWidget.tsx
// Collapsible Floating 54-Track Procedural BGM Player + Adaptive Battle & Audio-Reactive Controls
// Docked unobtrusively at bottom-left on desktop (never overlaps bottom-right dock or top-right toasts).

import React, { useEffect, useState } from 'react';
import {
  Activity,
  ChevronDown,
  ChevronUp,
  Gauge,
  Music2,
  Pause,
  Play,
  Repeat,
  SkipBack,
  SkipForward,
  Sparkles,
  Swords,
} from 'lucide-react';
import { adaptiveAudio } from '../../vfx/soundManagerV4';
import { PHASE2_BGM_54, type Phase2BgmTrack } from '../../data/phase2/bgmCatalog50';
import {
  getGraphicsTelemetry,
  setAudioReactiveToggle,
  subscribeGraphicsTelemetry,
  type LiveGraphicsTelemetry,
} from '../../vfx/graphicsControl';

export interface MiniMusicPlayerWidgetProps {
  hidden?: boolean;
  onOpenGraphics: () => void;
  onOpenVfxVault: () => void;
}

export const MiniMusicPlayerWidget: React.FC<MiniMusicPlayerWidgetProps> = ({
  hidden = false,
  onOpenGraphics,
  onOpenVfxVault,
}) => {
  const [expanded, setExpanded] = useState(false);
  const [isPlaying, setIsPlaying] = useState(() => adaptiveAudio.isBgmPlaying());
  const [track, setTrack] = useState<Phase2BgmTrack>(() => {
    const curr = adaptiveAudio.getLobbyTrack();
    return PHASE2_BGM_54.find((t) => t.id === curr.id) ?? PHASE2_BGM_54[0];
  });
  const [loopEnabled, setLoopEnabled] = useState(() => adaptiveAudio.isBgmLoopEnabled());
  const [adaptiveBattle, setAdaptiveBattle] = useState(() =>
    adaptiveAudio.isAdaptiveBattleEnabled(),
  );
  const [telemetry, setTelemetry] = useState<LiveGraphicsTelemetry>(() => getGraphicsTelemetry());

  useEffect(() => {
    const unsubSettings = adaptiveAudio.subscribeSettings((s) => {
      const found = PHASE2_BGM_54.find((t) => t.id === s.lobbyTrackId) ?? PHASE2_BGM_54[0];
      setTrack(found);
      setIsPlaying(adaptiveAudio.isBgmPlaying());
      setLoopEnabled(adaptiveAudio.isBgmLoopEnabled());
      setAdaptiveBattle(adaptiveAudio.isAdaptiveBattleEnabled());
    });
    const unsubCtx = adaptiveAudio.subscribeContext(() => {
      setIsPlaying(adaptiveAudio.isBgmPlaying());
    });
    const unsubTel = subscribeGraphicsTelemetry((t) => setTelemetry(t));
    return () => {
      unsubSettings();
      unsubCtx();
      unsubTel();
    };
  }, []);

  if (hidden) return null;

  const trackIndex = Math.max(
    0,
    PHASE2_BGM_54.findIndex((t) => t.id === track.id),
  );

  return (
    <div className="fixed left-3 bottom-20 lg:bottom-4 z-40 max-w-[330px] select-none">
      {!expanded ? (
        <div className="flex items-center gap-1.5 rounded-2xl border border-slate-700/80 bg-slate-950/90 backdrop-blur-xl px-2.5 py-1.5 shadow-2xl">
          <button
            type="button"
            onClick={() => {
              const playing = adaptiveAudio.toggleBgmPlayPause();
              setIsPlaying(playing);
            }}
            title={isPlaying ? 'Tạm dừng nhạc nền' : 'Phát nhạc nền'}
            className="w-9 h-9 rounded-xl bg-gradient-to-br from-cyan-400 to-indigo-500 text-slate-950 flex items-center justify-center hover:brightness-110 transition shrink-0"
          >
            {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
          </button>

          <button
            type="button"
            onClick={() => setExpanded(true)}
            className="min-w-0 max-w-[155px] text-left px-1 py-0.5 hover:opacity-90 transition"
            title="Mở trình phát 54 bản nhạc nền BGM"
          >
            <div className="text-xs font-extrabold text-white truncate flex items-center gap-1.5">
              <Music2 className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
              <span className="truncate">{track.name_vi}</span>
            </div>
            <div className="text-[11px] text-slate-400 truncate">
              {trackIndex + 1}/54 · {track.bpm} BPM · {telemetry.fps} FPS
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              const next = adaptiveAudio.nextBgmTrack();
              setTrack(next);
              setIsPlaying(true);
            }}
            title="Chuyển bài tiếp theo"
            className="w-8 h-8 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-white flex items-center justify-center transition"
          >
            <SkipForward className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setExpanded(true)}
            title="Mở rộng trình phát & Đồ họa"
            className="w-8 h-8 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-white flex items-center justify-center transition"
          >
            <ChevronUp className="w-4 h-4" />
          </button>
        </div>
      ) : (
        <div className="w-[318px] rounded-2xl border border-slate-700/90 bg-slate-950/95 backdrop-blur-xl p-4 shadow-[0_18px_50px_rgba(0,0,0,0.65)] space-y-3">
          {/* Header */}
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-xs font-bold text-cyan-300">
                <Music2 className="w-3.5 h-3.5" />
                <span>BGM Studio ({trackIndex + 1}/54)</span>
                <span className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 text-[11px]">
                  {track.bpm} BPM
                </span>
              </div>
              <div className="text-base font-extrabold text-white truncate mt-0.5">
                {track.name_vi}
              </div>
              <div className="text-xs text-slate-400 truncate">
                {track.genreVi} · {track.mood_vi}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setExpanded(false)}
              title="Thu gọn trình phát"
              className="w-8 h-8 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-300 flex items-center justify-center shrink-0"
            >
              <ChevronDown className="w-4 h-4" />
            </button>
          </div>

          {/* Transport Controls */}
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                const prev = adaptiveAudio.prevBgmTrack();
                setTrack(prev);
                setIsPlaying(true);
              }}
              title="Bài trước"
              className="flex-1 min-h-[40px] rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 flex items-center justify-center transition"
            >
              <SkipBack className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                const playing = adaptiveAudio.toggleBgmPlayPause();
                setIsPlaying(playing);
              }}
              className="flex-[1.5] min-h-[40px] rounded-xl bg-gradient-to-r from-cyan-400 to-indigo-500 text-slate-950 font-extrabold text-sm flex items-center justify-center gap-1.5 hover:brightness-110 transition"
            >
              {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
              <span>{isPlaying ? 'Tạm Dừng' : 'Phát Nhạc'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                const next = adaptiveAudio.nextBgmTrack();
                setTrack(next);
                setIsPlaying(true);
              }}
              title="Bài tiếp theo"
              className="flex-1 min-h-[40px] rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 flex items-center justify-center transition"
            >
              <SkipForward className="w-4 h-4" />
            </button>
          </div>

          {/* Mode Toggles */}
          <div className="grid grid-cols-3 gap-1.5">
            <button
              type="button"
              onClick={() => {
                const next = !loopEnabled;
                adaptiveAudio.setBgmLoopEnabled(next);
                setLoopEnabled(next);
              }}
              className={`min-h-[38px] px-2 rounded-xl border text-xs font-bold flex items-center justify-center gap-1 transition ${
                loopEnabled
                  ? 'bg-cyan-500/20 border-cyan-400/60 text-cyan-200'
                  : 'bg-slate-900 border-slate-700 text-slate-400'
              }`}
            >
              <Repeat className="w-3.5 h-3.5" />
              <span>Lặp Bài</span>
            </button>

            <button
              type="button"
              onClick={() => {
                const next = !adaptiveBattle;
                adaptiveAudio.setAdaptiveBattleEnabled(next);
                setAdaptiveBattle(next);
              }}
              className={`min-h-[38px] px-2 rounded-xl border text-xs font-bold flex items-center justify-center gap-1 transition ${
                adaptiveBattle
                  ? 'bg-amber-500/20 border-amber-400/60 text-amber-200'
                  : 'bg-slate-900 border-slate-700 text-slate-400'
              }`}
              title="Tự tăng tiết tấu khi sắp thắng hoặc nổ chuỗi"
            >
              <Swords className="w-3.5 h-3.5" />
              <span>Thích Ứng</span>
            </button>

            <button
              type="button"
              onClick={() => setAudioReactiveToggle(!telemetry.audioReactiveEnabled)}
              className={`min-h-[38px] px-2 rounded-xl border text-xs font-bold flex items-center justify-center gap-1 transition ${
                telemetry.audioReactiveEnabled
                  ? 'bg-fuchsia-500/20 border-fuchsia-400/60 text-fuchsia-200'
                  : 'bg-slate-900 border-slate-700 text-slate-400'
              }`}
              title="Bật/tắt sóng nhạc phát sáng ở viền giao diện"
            >
              <Activity className="w-3.5 h-3.5" />
              <span>Sóng Viền</span>
            </button>
          </div>

          {/* Quick Jump to Graphics & 530+ VFX Vault */}
          <div className="pt-2 border-t border-slate-800 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                setExpanded(false);
                onOpenGraphics();
              }}
              className="min-h-[40px] px-3 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 text-xs font-bold flex items-center justify-center gap-1.5 transition"
            >
              <Gauge className="w-4 h-4 text-emerald-400" />
              <span>{telemetry.profile.shortVi} · {telemetry.fps} FPS</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setExpanded(false);
                onOpenVfxVault();
              }}
              className="min-h-[40px] px-3 rounded-xl bg-fuchsia-500/15 hover:bg-fuchsia-500/25 border border-fuchsia-400/50 text-fuchsia-200 text-xs font-bold flex items-center justify-center gap-1.5 transition"
            >
              <Sparkles className="w-4 h-4" />
              <span>Kho 530+ VFX</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
