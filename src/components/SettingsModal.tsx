// src/components/SettingsModal.tsx
import React, { useState } from 'react';
import { UserSettings, GameStorage, GraphicsQuality } from '../storage/localStore';
import { PlayerProfile } from '../domain/types';
import { sound } from '../audio/soundEngine';
import { DeckManagementService } from '../domain/deckManagement';
import { RankedSystem } from '../domain/rankedSystem';
import { ModalPortal } from './ui/ModalPortal';
import {
  Settings,
  Volume2,
  VolumeX,
  Download,
  Upload,
  Trash2,
  X,
  CheckCircle2,
  Sliders,
  Gamepad2
} from 'lucide-react';

interface SettingsModalProps {
  settings: UserSettings;
  profile: PlayerProfile;
  onUpdateSettings: (newSettings: UserSettings) => void;
  onUpdateProfile: (newProfile: PlayerProfile) => void;
  onOpenControlsEditor?: () => void;
  onOpenAudioVfx?: () => void;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  settings,
  profile,
  onUpdateSettings,
  onUpdateProfile,
  onOpenControlsEditor,
  onOpenAudioVfx,
  onClose
}) => {
  const [volume, setVolume] = useState(settings.volume);
  const [isMuted, setIsMuted] = useState(settings.isMuted);
  const [reducedMotion, setReducedMotion] = useState(settings.reducedMotion);
  const [graphicsQuality, setGraphicsQuality] = useState<GraphicsQuality>(settings.graphicsQuality || 'BALANCED');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const handleVolumeChange = (newVol: number) => {
    setVolume(newVol);
    sound.setVolume(newVol);
    const updated = { ...settings, volume: newVol };
    onUpdateSettings(updated);
  };

  const handleMuteToggle = () => {
    const nextMute = !isMuted;
    setIsMuted(nextMute);
    sound.setMute(nextMute);
    const updated = { ...settings, isMuted: nextMute };
    onUpdateSettings(updated);
  };

  const handleExportData = () => {
    sound.playUiClick();
    const exportBundle = GameStorage.exportSaveBundle();
    const blob = new Blob([JSON.stringify(exportBundle, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `elementa_backup_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setStatusMsg('Đã xuất file tiến trình thành công!');
    setTimeout(() => setStatusMsg(null), 3000);
  };

  const handleImportData = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const text = evt.target?.result as string;
        const result = GameStorage.importSaveBundle(text);
        if (result.success) {
          const freshProfile = GameStorage.loadProfile();
          const freshSettings = GameStorage.loadSettings();
          onUpdateProfile(freshProfile);
          onUpdateSettings(freshSettings);
          setVolume(freshSettings.volume);
          setIsMuted(freshSettings.isMuted);
          setReducedMotion(freshSettings.reducedMotion);
          setGraphicsQuality(freshSettings.graphicsQuality || 'BALANCED');
          sound.playVictory();
          setStatusMsg('Nhập dữ liệu thành công!');
        } else {
          sound.playErrorFizzle();
          setStatusMsg(`Lỗi: ${result.error || 'Dữ liệu không hợp lệ!'}`);
        }
        setTimeout(() => setStatusMsg(null), 3500);
      } catch (err: any) {
        sound.playErrorFizzle();
        setStatusMsg('Lỗi: File dữ liệu không hợp lệ!');
        setTimeout(() => setStatusMsg(null), 3000);
      }
    };
    reader.readAsText(file);
  };

  const handleResetData = () => {
    if (window.confirm('Cảnh báo: Toàn bộ tiến trình chơi và bộ bài sẽ đặt lại về mặc định. Bạn chắc chắn không?')) {
      GameStorage.resetAll();
      window.location.reload();
    }
  };

  return (
    <ModalPortal
      isOpen={true}
      onClose={onClose}
      ariaLabel="Cài đặt hệ thống"
      maxWidthClass="max-w-lg"
    >
      <div className="relative w-full p-6 space-y-5 text-slate-100">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 pb-4">
          <div className="flex items-center gap-2.5">
            <Settings className="w-6 h-6 text-cyan-300" />
            <h3 className="text-xl font-extrabold text-white">Cài Đặt Hệ Thống</h3>
          </div>
          <button
            type="button"
            onClick={() => {
              sound.playUiClick();
              onClose();
            }}
            aria-label="Đóng cài đặt"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {statusMsg && (
          <div className="p-3.5 rounded-xl bg-cyan-500/15 border border-cyan-400/40 text-cyan-200 text-sm font-semibold flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5 shrink-0" />
            <span>{statusMsg}</span>
          </div>
        )}

        {/* Audio Settings */}
        <div className="p-4 rounded-xl bg-obsidian border border-navy-light/60 space-y-3">
          <h4 className="font-serif text-xs font-bold uppercase tracking-wider text-copper flex items-center gap-2">
            <Sliders className="w-4 h-4 text-copper" />
            <span>Âm Lượng & Hiệu Ứng Âm Thanh</span>
          </h4>

          <div className="flex items-center justify-between text-xs">
            <div className="flex items-center gap-2">
              <button
                onClick={handleMuteToggle}
                className="p-2 rounded-lg bg-navy hover:bg-navy-light text-cyan-ion transition-colors"
              >
                {isMuted ? <VolumeX className="w-4 h-4 text-coral-reaction" /> : <Volume2 className="w-4 h-4" />}
              </button>
              <span className="text-ivory font-mono">{isMuted ? 'Đang Tắt Tiếng' : `Âm Lượng: ${Math.round(volume * 100)}%`}</span>
            </div>

            <input
              type="range"
              min="0"
              max="1"
              step="0.05"
              value={volume}
              disabled={isMuted}
              onChange={(e) => handleVolumeChange(parseFloat(e.target.value))}
              className="w-32 accent-cyan-ion"
            />
          </div>
        </div>

        {/* Accessibility Settings */}
        <div className="p-4 rounded-xl bg-obsidian border border-navy-light/60 space-y-3">
          <h4 className="font-serif text-xs font-bold uppercase tracking-wider text-lime-mineral">
            Hiển Thị &amp; Chuyển Động
          </h4>

          <div className="flex items-center justify-between text-xs">
            <div>
              <span className="text-ivory font-semibold block">Giảm Chuyển Động</span>
              <span className="text-[10px] text-ivory-muted">Tắt rung lắc khi giao tranh</span>
            </div>
            <input
              type="checkbox"
              checked={reducedMotion}
              onChange={(e) => {
                const next = e.target.checked;
                setReducedMotion(next);
                onUpdateSettings({ ...settings, reducedMotion: next });
              }}
              className="w-4 h-4 accent-cyan-ion cursor-pointer"
            />
          </div>
        </div>

        {/* Graphics & Rendering Performance Profile */}
        <div className="p-4 rounded-xl bg-obsidian border border-navy-light/60 space-y-3">
          <h4 className="font-serif text-xs font-bold uppercase tracking-wider text-cyan-ion flex items-center justify-between">
            <span>Đồ Họa &amp; Hiệu Ứng</span>
            <span className="font-mono text-[10px] text-ivory-muted font-normal">VFX</span>
          </h4>

          <div className="grid grid-cols-3 gap-2">
            {(['PERFORMANCE', 'BALANCED', 'ULTRA'] as const).map((q) => {
              const isSel = graphicsQuality === q;
              const labels = {
                PERFORMANCE: { name: 'Tiết Kiệm', desc: 'Nhẹ máy' },
                BALANCED: { name: 'Cân Bằng', desc: 'Mặc định' },
                ULTRA: { name: 'Tối Đa', desc: 'Đầy đủ hiệu ứng' }
              }[q];

              return (
                <button
                  key={q}
                  type="button"
                  onClick={() => {
                    setGraphicsQuality(q);
                    onUpdateSettings({ ...settings, graphicsQuality: q });
                    sound.playUiClick();
                  }}
                  className={`p-2.5 rounded-xl border text-left transition-all ${
                    isSel
                      ? 'bg-cyan-ion/20 border-cyan-ion text-cyan-ion shadow-md shadow-cyan-ion/20'
                      : 'bg-navy/70 border-navy-light/40 text-ivory-muted hover:border-navy-light hover:text-ivory'
                  }`}
                >
                  <div className="font-bold text-xs">{labels.name}</div>
                  <div className="text-[9px] opacity-80 mt-0.5">{labels.desc}</div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Advanced Controls & Audio/VFX Shortcuts */}
        {(onOpenControlsEditor || onOpenAudioVfx) && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {onOpenControlsEditor && (
              <button
                type="button"
                onClick={() => {
                  sound.playUiClick();
                  onClose();
                  onOpenControlsEditor();
                }}
                className="min-h-[44px] px-3 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-violet-500/35 text-violet-200 text-xs font-bold flex items-center justify-center gap-2 transition"
              >
                <Gamepad2 className="w-4 h-4 text-violet-400" />
                <span>Tùy Chỉnh Phím &amp; HUD</span>
              </button>
            )}
            {onOpenAudioVfx && (
              <button
                type="button"
                onClick={() => {
                  sound.playUiClick();
                  onClose();
                  onOpenAudioVfx();
                }}
                className="min-h-[44px] px-3 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-fuchsia-500/35 text-fuchsia-200 text-xs font-bold flex items-center justify-center gap-2 transition"
              >
                <Sliders className="w-4 h-4 text-fuchsia-400" />
                <span>Âm Thanh &amp; Đồ Họa 3D</span>
              </button>
            )}
          </div>
        )}

        {/* Persistence & Backup */}
        <div className="p-4 rounded-xl bg-obsidian border border-navy-light/60 space-y-3">
          <h4 className="font-serif text-xs font-bold uppercase tracking-wider text-ivory">
            Sao Lưu Tiến Trình
          </h4>

          <div className="grid grid-cols-2 gap-2 text-xs">
            <button
              onClick={handleExportData}
              className="p-2 rounded-xl bg-navy hover:bg-navy-light text-cyan-ion border border-cyan-ion/40 font-semibold flex items-center justify-center gap-1.5 transition-all"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Xuất Dữ Liệu JSON</span>
            </button>

            <label className="p-2 rounded-xl bg-navy hover:bg-navy-light text-copper border border-copper/40 font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-all">
              <Upload className="w-3.5 h-3.5" />
              <span>Nhập Dữ Liệu</span>
              <input type="file" accept=".json" onChange={handleImportData} className="hidden" />
            </label>
          </div>

          <button
            type="button"
            onClick={handleResetData}
            className="w-full min-h-[44px] py-2.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-rose-200 border border-rose-500/40 text-sm font-bold flex items-center justify-center gap-2 transition"
          >
            <Trash2 className="w-4 h-4" />
            <span>Khôi Phục Cài Đặt Gốc (Xóa Tiến Trình)</span>
          </button>
        </div>
      </div>
    </ModalPortal>
  );
};
