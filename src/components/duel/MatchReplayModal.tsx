// src/components/duel/MatchReplayModal.tsx
// Lightweight Interactive Match Replay Viewer for ELEMENTA (TCG & MOBA)

import React, { useEffect, useMemo, useState } from 'react';
import {
  MatchReplayRecord,
  MatchReplayService,
} from '../../domain/matchReplay';
import { sound } from '../../audio/soundEngine';
import {
  Film,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Trash2,
  Download,
  X,
  Trophy,
  Flame,
  Swords,
  FlaskConical,
  Clock,
  Check,
} from 'lucide-react';

export interface MatchReplayModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialReplayId?: string;
}

export const MatchReplayModal: React.FC<MatchReplayModalProps> = ({
  isOpen,
  onClose,
  initialReplayId,
}) => {
  const [replays, setReplays] = useState<MatchReplayRecord[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(initialReplayId || null);
  const [stepIdx, setStepIdx] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [speed, setSpeed] = useState<1 | 2 | 4>(1);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const loaded = MatchReplayService.listReplays();
    setReplays(loaded);
    if (initialReplayId && loaded.some((r) => r.id === initialReplayId)) {
      setSelectedId(initialReplayId);
    } else if (loaded.length > 0) {
      setSelectedId(loaded[0].id);
    } else {
      setSelectedId(null);
    }
    setStepIdx(0);
    setIsPlaying(false);
  }, [isOpen, initialReplayId]);

  const activeReplay = useMemo(
    () => replays.find((r) => r.id === selectedId) || null,
    [replays, selectedId],
  );

  // Playback loop
  useEffect(() => {
    if (!isPlaying || !activeReplay || activeReplay.events.length === 0) return;

    const intervalMs = Math.max(250, Math.round(1100 / speed));
    const timer = window.setInterval(() => {
      setStepIdx((prev) => {
        if (prev >= activeReplay.events.length - 1) {
          setIsPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, intervalMs);

    return () => window.clearInterval(timer);
  }, [isPlaying, activeReplay, speed]);

  if (!isOpen) return null;

  const currentEvent =
    activeReplay && activeReplay.events.length > 0
      ? activeReplay.events[Math.min(stepIdx, activeReplay.events.length - 1)]
      : null;

  const handleDelete = (id: string) => {
    sound.playUiClick();
    const updated = MatchReplayService.deleteReplay(id);
    setReplays(updated);
    if (selectedId === id) {
      setSelectedId(updated[0]?.id || null);
      setStepIdx(0);
      setIsPlaying(false);
    }
  };

  const handleExport = (record: MatchReplayRecord) => {
    sound.playUiClick();
    const json = MatchReplayService.exportReplayJson(record);
    try {
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${record.id}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      navigator.clipboard?.writeText(json).catch(() => {});
    }
    setCopiedId(record.id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const maxVital = activeReplay?.mode === 'TCG' ? 8000 : 3500;
  const playerVital = currentEvent?.playerVital ?? maxVital;
  const opponentVital = currentEvent?.opponentVital ?? maxVital;

  return (
    <div className="fixed inset-0 z-[120] bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-2 sm:p-4 animate-fadeIn">
      <div className="w-full max-w-5xl max-h-[90vh] rounded-2xl bg-[#0B0F19] border border-cyan-500/40 shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-800 bg-slate-900/90 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-amber-500 to-rose-600 flex items-center justify-center text-white shadow-lg">
              <Film className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-extrabold text-white">
                Trung Tâm Xem Lại Trận Đấu (Match Replay)
              </h2>
              <p className="text-xs text-slate-400">
                Phát lại từng lượt đánh TCG &amp; khoảnh khắc phản ứng hóa học MOBA
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-2 rounded-xl bg-slate-800 hover:bg-rose-500/20 text-slate-300 hover:text-rose-300 transition-colors"
            aria-label="Đóng"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Main Content */}
        <div className="flex-1 overflow-hidden grid grid-cols-1 md:grid-cols-12">
          {/* Left Replay List */}
          <div className="md:col-span-4 border-b md:border-b-0 md:border-r border-slate-800 overflow-y-auto p-3 space-y-2 bg-slate-950/60 max-h-[220px] md:max-h-none">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 px-1">
              Lịch Sử Ghi Hình ({replays.length})
            </div>

            {replays.length === 0 ? (
              <div className="p-6 text-center rounded-xl border border-dashed border-slate-800 text-xs text-slate-400 space-y-2">
                <Film className="w-7 h-7 mx-auto text-slate-600" />
                <p>Chưa có bản ghi trận đấu nào.</p>
                <p className="text-[11px] text-slate-500">
                  Hoàn thành một trận ELEMENTA TCG hoặc MOBA để tự động lưu Replay.
                </p>
              </div>
            ) : (
              replays.map((r) => {
                const isSelected = r.id === selectedId;
                return (
                  <div
                    key={r.id}
                    onClick={() => {
                      sound.playUiClick();
                      setSelectedId(r.id);
                      setStepIdx(0);
                      setIsPlaying(false);
                    }}
                    className={`p-3 rounded-xl border cursor-pointer transition-all ${
                      isSelected
                        ? 'bg-cyan-500/15 border-cyan-400/60 shadow-md'
                        : 'bg-slate-900/70 border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-[10px] font-black px-2 py-0.5 rounded uppercase ${
                          r.mode === 'TCG'
                            ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                            : 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/30'
                        }`}
                      >
                        {r.mode}
                      </span>
                      <span
                        className={`text-[10px] font-black uppercase ${
                          r.outcome === 'VICTORY'
                            ? 'text-emerald-400'
                            : r.outcome === 'DEFEAT'
                              ? 'text-rose-400'
                              : 'text-slate-300'
                        }`}
                      >
                        {r.outcome === 'VICTORY'
                          ? 'CHIẾN THẮNG'
                          : r.outcome === 'DEFEAT'
                            ? 'THẤT BẠI'
                            : 'HÒA'}
                      </span>
                    </div>

                    <div className="text-xs font-bold text-white mt-1.5 truncate">
                      {r.playerName} vs {r.opponentName}
                    </div>
                    <div className="text-[11px] text-slate-400 flex items-center justify-between mt-1">
                      <span className="truncate">{r.modeDetail}</span>
                      <span className="font-mono text-[10px] shrink-0">
                        {r.events.length} sự kiện
                      </span>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Right Replay Stage */}
          <div className="md:col-span-8 flex flex-col overflow-hidden p-4 space-y-4">
            {!activeReplay ? (
              <div className="flex-1 flex flex-col items-center justify-center text-slate-500 text-sm">
                <Trophy className="w-10 h-10 mb-2 opacity-40" />
                Chọn một trận đấu ở danh sách bên trái để phát lại.
              </div>
            ) : (
              <>
                {/* Match Summary Header */}
                <div className="p-3.5 rounded-xl bg-slate-900/80 border border-slate-800 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-black text-white flex items-center gap-2">
                      {activeReplay.mode === 'TCG' ? (
                        <Swords className="w-4 h-4 text-amber-400" />
                      ) : (
                        <Flame className="w-4 h-4 text-cyan-400" />
                      )}
                      {activeReplay.playerName} vs {activeReplay.opponentName}
                    </div>
                    <div className="text-[11px] text-slate-400 flex flex-wrap items-center gap-3 mt-1 font-mono">
                      <span className="flex items-center gap-1">
                        <Clock className="w-3 h-3" /> {activeReplay.summary.turnsOrMinutes}
                      </span>
                      <span className="flex items-center gap-1 text-emerald-300">
                        <FlaskConical className="w-3 h-3" /> {activeReplay.summary.reactionsCount} phản ứng
                      </span>
                      <span>
                        {new Date(activeReplay.createdAt).toLocaleString('vi-VN')}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => handleExport(activeReplay)}
                      className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-bold text-cyan-300 flex items-center gap-1"
                    >
                      {copiedId === activeReplay.id ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                          Đã xuất
                        </>
                      ) : (
                        <>
                          <Download className="w-3.5 h-3.5" />
                          JSON
                        </>
                      )}
                    </button>
                    <button
                      onClick={() => handleDelete(activeReplay.id)}
                      className="p-1.5 rounded-lg bg-slate-800 hover:bg-rose-500/20 text-slate-400 hover:text-rose-300"
                      title="Xóa bản ghi"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Live Vitals Bar at Current Frame */}
                <div className="grid grid-cols-2 gap-3">
                  <div className="p-3 rounded-xl bg-cyan-950/30 border border-cyan-500/30">
                    <div className="flex justify-between text-xs font-bold mb-1">
                      <span className="text-cyan-300 truncate">{activeReplay.playerName}</span>
                      <span className="font-mono text-white">
                        {playerVital.toLocaleString()} {activeReplay.mode === 'TCG' ? 'LP' : 'HP'}
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-900 overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-cyan-400 to-emerald-400 transition-all duration-300"
                        style={{ width: `${Math.max(0, Math.min(100, (playerVital / maxVital) * 100))}%` }}
                      />
                    </div>
                  </div>

                  <div className="p-3 rounded-xl bg-rose-950/30 border border-rose-500/30">
                    <div className="flex justify-between text-xs font-bold mb-1">
                      <span className="text-rose-300 truncate">{activeReplay.opponentName}</span>
                      <span className="font-mono text-white">
                        {opponentVital.toLocaleString()} {activeReplay.mode === 'TCG' ? 'LP' : 'HP'}
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-900 overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-rose-500 to-amber-500 transition-all duration-300"
                        style={{ width: `${Math.max(0, Math.min(100, (opponentVital / maxVital) * 100))}%` }}
                      />
                    </div>
                  </div>
                </div>

                {/* Spotlight Current Event */}
                {currentEvent && (
                  <div className="p-4 rounded-xl bg-gradient-to-br from-slate-900 via-[#101828] to-slate-900 border border-amber-500/40 space-y-2">
                    <div className="flex items-center justify-between text-[11px] font-mono">
                      <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 font-bold">
                        {currentEvent.timeOrTurn} • #{currentEvent.seq}/{activeReplay.events.length}
                      </span>
                      <span className="text-slate-400 uppercase">{currentEvent.actionType}</span>
                    </div>
                    <div className="text-sm font-black text-white">{currentEvent.titleVi}</div>
                    {currentEvent.detailVi && (
                      <p className="text-xs text-slate-300">{currentEvent.detailVi}</p>
                    )}
                    {currentEvent.equation && (
                      <div className="px-3 py-1.5 rounded-lg bg-emerald-950/60 border border-emerald-500/40 font-mono text-xs font-bold text-emerald-300">
                        ⚗️ {currentEvent.equation}
                      </div>
                    )}
                  </div>
                )}

                {/* Event Timeline List */}
                <div className="flex-1 overflow-y-auto space-y-1.5 pr-1 max-h-[210px]">
                  {activeReplay.events.map((ev, idx) => (
                    <button
                      key={ev.seq}
                      onClick={() => {
                        setIsPlaying(false);
                        setStepIdx(idx);
                      }}
                      className={`w-full text-left px-3 py-2 rounded-lg text-xs flex items-center justify-between gap-2 transition-all ${
                        idx === stepIdx
                          ? 'bg-cyan-500/20 border border-cyan-400/60 text-white font-bold'
                          : 'bg-slate-900/60 border border-transparent hover:bg-slate-800/70 text-slate-300'
                      }`}
                    >
                      <span className="truncate">
                        <span className="font-mono text-cyan-400 mr-2">[{ev.timeOrTurn}]</span>
                        {ev.titleVi}
                      </span>
                      {ev.equation && (
                        <span className="text-[10px] font-mono text-emerald-300 shrink-0 hidden sm:inline">
                          {ev.equation}
                        </span>
                      )}
                    </button>
                  ))}
                </div>

                {/* Transport Controls */}
                <div className="pt-2 border-t border-slate-800 space-y-2">
                  <input
                    type="range"
                    min={0}
                    max={Math.max(0, activeReplay.events.length - 1)}
                    value={stepIdx}
                    onChange={(e) => {
                      setIsPlaying(false);
                      setStepIdx(Number(e.target.value));
                    }}
                    className="w-full accent-cyan-400"
                  />
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => {
                          setIsPlaying(false);
                          setStepIdx((p) => Math.max(0, p - 1));
                        }}
                        className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200"
                        title="Bước trước"
                      >
                        <SkipBack className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => {
                          if (stepIdx >= activeReplay.events.length - 1) setStepIdx(0);
                          setIsPlaying((p) => !p);
                        }}
                        className="px-4 py-2 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-black text-xs flex items-center gap-1.5"
                      >
                        {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                        {isPlaying ? 'Tạm Dừng' : 'Phát Lại'}
                      </button>
                      <button
                        onClick={() => {
                          setIsPlaying(false);
                          setStepIdx((p) =>
                            Math.min(Math.max(0, activeReplay.events.length - 1), p + 1),
                          );
                        }}
                        className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200"
                        title="Bước tiếp"
                      >
                        <SkipForward className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="flex items-center gap-1">
                      {([1, 2, 4] as const).map((s) => (
                        <button
                          key={s}
                          onClick={() => setSpeed(s)}
                          className={`px-2.5 py-1 rounded-lg font-mono text-xs font-bold ${
                            speed === s
                              ? 'bg-amber-500 text-slate-950'
                              : 'bg-slate-800 text-slate-400 hover:text-white'
                          }`}
                        >
                          {s}x
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
