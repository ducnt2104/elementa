// ELEMENTA Adaptive Multi-Track Audio Engine & Studio Polyphonic Web Audio Synthesizer
// Supports high-quality audio file playback with smooth crossfade AND rich multi-layer
// procedural Web Audio fallback (chords, bassline, arpeggio, percussion, reverb/filter).
// 100% SSR & Headless-safe (never throws if AudioContext or window is unavailable).

import { rustApiClient } from '../services/rustApiClient';
import type { CardRarity } from '../services/wasmBridge';
import { PHASE2_BGM_54, type Phase2BgmTrack } from '../data/phase2/bgmCatalog50';

export type AdaptiveAudioContext =
  | 'lobby'
  | 'academy'
  | 'shop'
  | 'gacha'
  | 'tcg_normal'
  | 'tcg_climax'
  | 'moba_normal'
  | 'moba_climax'
  | 'victory'
  | 'defeat';

/** Backward-compatible legacy BGM track keys. */
export type BgmTrack = 'lobby' | 'deck' | 'duel' | 'moba' | 'clutch' | 'victory';

export type SfxName =
  | 'card_draw'
  | 'card_place'
  | 'pack_rip'
  | 'pack_reveal_legendary'
  | 'reaction_explosion'
  | 'reaction_acid'
  | 'reaction_freeze'
  | 'reaction_lightning'
  | 'moba_skill'
  | 'moba_kill'
  | 'coin_drop'
  | 'rank_up'
  | 'chain_link'
  | 'ui_click'
  | 'ui_alert'
  | 'pack_heartbeat'
  | 'fakeout_shatter';

export interface LobbyBgmTrackDef {
  id: string;
  shopItemId: string;
  name_vi: string;
  subtitle_vi: string;
  bpm: number;
  mood_vi: string;
  rarity: CardRarity;
  priceElc: number;
  isFreeStarter: boolean;
  audioUrl?: string;
  chordsHz: ReadonlyArray<readonly [number, number, number]>;
  bassHz: readonly number[];
  arpHz: readonly number[];
  filterHz: number;
  leadWave: OscillatorType;
}

export const LOBBY_BGM_TRACKS: readonly LobbyBgmTrackDef[] = [
  {
    id: 'bgm_quantum_symphony',
    shopItemId: 'audio_default',
    name_vi: 'Giao Hưởng Lượng Tử',
    subtitle_vi: 'Nhạc Sảnh Chính · Symphonic Electronic',
    bpm: 92,
    mood_vi: 'Hào hùng & Hiện đại',
    rarity: 'Common',
    priceElc: 0,
    isFreeStarter: true,
    chordsHz: [
      [130.81, 155.56, 196.0], // Cm
      [116.54, 146.83, 174.61], // Bb
      [103.83, 130.81, 155.56], // Ab
      [116.54, 146.83, 196.0], // Bb6
    ],
    bassHz: [65.41, 65.41, 58.27, 51.91],
    arpHz: [261.63, 311.13, 392.0, 523.25, 466.16, 392.0, 311.13, 392.0],
    filterHz: 1450,
    leadWave: 'triangle',
  },
  {
    id: 'bgm_neon_laboratory',
    shopItemId: 'audio_neon_lab',
    name_vi: 'Phòng Thí Nghiệm Neon',
    subtitle_vi: 'Synthwave Hóa Học · Nhịp Điện Tử',
    bpm: 106,
    mood_vi: 'Năng động & Công nghệ',
    rarity: 'Rare',
    priceElc: 650,
    isFreeStarter: false,
    chordsHz: [
      [146.83, 174.61, 220.0], // Dm
      [130.81, 164.81, 196.0], // C
      [116.54, 146.83, 174.61], // Bb
      [110.0, 138.59, 164.81], // A
    ],
    bassHz: [73.42, 65.41, 58.27, 55.0],
    arpHz: [293.66, 349.23, 440.0, 587.33, 523.25, 440.0, 349.23, 329.63],
    filterHz: 1750,
    leadWave: 'sawtooth',
  },
  {
    id: 'bgm_golden_alchemy',
    shopItemId: 'audio_golden_alchemy',
    name_vi: 'Khúc Dạo Đầu Giả Kim',
    subtitle_vi: 'Dàn Nhạc Hoàng Kim Au-79',
    bpm: 88,
    mood_vi: 'Huyền bí & Sang trọng',
    rarity: 'Epic',
    priceElc: 1200,
    isFreeStarter: false,
    chordsHz: [
      [164.81, 196.0, 246.94], // Em
      [146.83, 185.0, 220.0], // D
      [130.81, 164.81, 196.0], // C
      [123.47, 155.56, 185.0], // B
    ],
    bassHz: [82.41, 73.42, 65.41, 61.74],
    arpHz: [329.63, 392.0, 493.88, 659.25, 587.33, 493.88, 392.0, 440.0],
    filterHz: 1300,
    leadWave: 'sine',
  },
  {
    id: 'bgm_cherenkov_pulse',
    shopItemId: 'audio_cherenkov_pulse',
    name_vi: 'Hòa Âm Cherenkov',
    subtitle_vi: 'Lò Phản Ứng Xanh Hạt Nhân',
    bpm: 118,
    mood_vi: 'Kịch tính & Căng tràn',
    rarity: 'Epic',
    priceElc: 1400,
    isFreeStarter: false,
    chordsHz: [
      [138.59, 164.81, 207.65], // C#m
      [123.47, 146.83, 185.0], // Bm
      [110.0, 138.59, 164.81], // A
      [103.83, 130.81, 164.81], // G#
    ],
    bassHz: [69.3, 61.74, 55.0, 51.91],
    arpHz: [277.18, 329.63, 415.3, 554.37, 493.88, 415.3, 329.63, 415.3],
    filterHz: 2100,
    leadWave: 'sawtooth',
  },
  {
    id: 'bgm_cryo_horizon',
    shopItemId: 'audio_cryo_horizon',
    name_vi: 'Ánh Sáng Tinh Thể Băng',
    subtitle_vi: 'Ambient Cực Hàn -196°C',
    bpm: 84,
    mood_vi: 'Tĩnh lặng & Trong trẻo',
    rarity: 'Rare',
    priceElc: 800,
    isFreeStarter: false,
    chordsHz: [
      [174.61, 220.0, 261.63], // Fmaj
      [146.83, 174.61, 220.0], // Dm
      [130.81, 164.81, 196.0], // C
      [196.0, 246.94, 293.66], // G
    ],
    bassHz: [87.31, 73.42, 65.41, 98.0],
    arpHz: [523.25, 659.25, 783.99, 1046.5, 880.0, 783.99, 659.25, 587.33],
    filterHz: 1850,
    leadWave: 'sine',
  },
  {
    id: 'bgm_elementa_chronicle',
    shopItemId: 'audio_elementa_chronicle',
    name_vi: 'Biên Niên Sử 118 Nguyên Tố',
    subtitle_vi: 'Bản Trường Ca Huyền Thoại',
    bpm: 100,
    mood_vi: 'Sử thi & Bùng nổ',
    rarity: 'Legendary',
    priceElc: 2400,
    isFreeStarter: false,
    chordsHz: [
      [146.83, 185.0, 220.0], // D
      [110.0, 138.59, 164.81], // A
      [123.47, 146.83, 185.0], // Bm
      [98.0, 123.47, 146.83], // G
    ],
    bassHz: [73.42, 55.0, 61.74, 49.0],
    arpHz: [293.66, 369.99, 440.0, 587.33, 659.25, 587.33, 440.0, 369.99],
    filterHz: 2000,
    leadWave: 'triangle',
  },
] as const;

export interface AudioSettingsV4 {
  masterVolume: number;
  bgmVolume: number;
  sfxVolume: number;
  uiAlertVolume: number;
  /** Legacy alias kept in sync with `uiAlertVolume`. */
  voiceVolume: number;
  muted: boolean;
  lobbyTrackId: string;
  customAudioUrl: string | null;
}

export type AudioMixerSettings = AudioSettingsV4;

const AUDIO_SETTINGS_KEY = 'elementa_audio_mixer_settings';
const LEGACY_AUDIO_SETTINGS_KEY = 'elementa_v4_audio_settings';

const DEFAULT_SETTINGS: AudioSettingsV4 = {
  masterVolume: 0.85,
  bgmVolume: 0.42,
  sfxVolume: 0.72,
  uiAlertVolume: 0.75,
  voiceVolume: 0.75,
  muted: false,
  lobbyTrackId: 'bgm_quantum_symphony',
  customAudioUrl: null,
};

interface ContextMusicProfile {
  bpm: number;
  chordsHz: ReadonlyArray<readonly [number, number, number]>;
  bassHz: readonly number[];
  arpHz: readonly number[];
  leadWave: OscillatorType;
  filterHz: number;
  hasDrums: boolean;
  doubleTimeHats: boolean;
  heartbeatPulse: boolean;
  padGain: number;
  arpGain: number;
  bassGain: number;
  oneShotFanfare?: boolean;
}

const CONTEXT_PROFILES: Record<AdaptiveAudioContext, ContextMusicProfile> = {
  lobby: {
    bpm: 92,
    chordsHz: LOBBY_BGM_TRACKS[0].chordsHz,
    bassHz: LOBBY_BGM_TRACKS[0].bassHz,
    arpHz: LOBBY_BGM_TRACKS[0].arpHz,
    leadWave: 'triangle',
    filterHz: 1450,
    hasDrums: false,
    doubleTimeHats: false,
    heartbeatPulse: false,
    padGain: 0.14,
    arpGain: 0.1,
    bassGain: 0.16,
  },
  academy: {
    bpm: 80,
    chordsHz: [
      [174.61, 220.0, 261.63],
      [130.81, 164.81, 196.0],
      [146.83, 174.61, 220.0],
      [196.0, 246.94, 293.66],
    ],
    bassHz: [87.31, 65.41, 73.42, 98.0],
    arpHz: [349.23, 440.0, 523.25, 440.0, 392.0, 329.63, 392.0, 440.0],
    leadWave: 'sine',
    filterHz: 1200,
    hasDrums: false,
    doubleTimeHats: false,
    heartbeatPulse: false,
    padGain: 0.13,
    arpGain: 0.085,
    bassGain: 0.12,
  },
  shop: {
    bpm: 104,
    chordsHz: [
      [130.81, 164.81, 196.0],
      [146.83, 185.0, 220.0],
      [164.81, 196.0, 246.94],
      [146.83, 174.61, 220.0],
    ],
    bassHz: [65.41, 73.42, 82.41, 73.42],
    arpHz: [523.25, 659.25, 783.99, 659.25, 587.33, 698.46, 880.0, 698.46],
    leadWave: 'triangle',
    filterHz: 1650,
    hasDrums: true,
    doubleTimeHats: false,
    heartbeatPulse: false,
    padGain: 0.12,
    arpGain: 0.1,
    bassGain: 0.15,
  },
  gacha: {
    bpm: 116,
    chordsHz: [
      [138.59, 164.81, 207.65],
      [146.83, 174.61, 220.0],
      [155.56, 196.0, 233.08],
      [164.81, 207.65, 246.94],
    ],
    bassHz: [69.3, 73.42, 77.78, 82.41],
    arpHz: [554.37, 659.25, 830.61, 987.77, 830.61, 659.25, 880.0, 1108.73],
    leadWave: 'triangle',
    filterHz: 2150,
    hasDrums: false,
    doubleTimeHats: true,
    heartbeatPulse: true,
    padGain: 0.14,
    arpGain: 0.12,
    bassGain: 0.19,
  },
  tcg_normal: {
    bpm: 124,
    chordsHz: [
      [164.81, 196.0, 246.94],
      [130.81, 164.81, 196.0],
      [146.83, 174.61, 220.0],
      [123.47, 146.83, 185.0],
    ],
    bassHz: [82.41, 82.41, 65.41, 73.42],
    arpHz: [329.63, 392.0, 493.88, 659.25, 493.88, 392.0, 349.23, 329.63],
    leadWave: 'sawtooth',
    filterHz: 1850,
    hasDrums: true,
    doubleTimeHats: false,
    heartbeatPulse: false,
    padGain: 0.11,
    arpGain: 0.11,
    bassGain: 0.2,
  },
  tcg_climax: {
    bpm: 150,
    chordsHz: [
      [123.47, 146.83, 185.0],
      [130.81, 155.56, 196.0],
      [146.83, 174.61, 220.0],
      [164.81, 196.0, 246.94],
    ],
    bassHz: [61.74, 65.41, 73.42, 82.41],
    arpHz: [493.88, 587.33, 659.25, 783.99, 987.77, 783.99, 659.25, 587.33],
    leadWave: 'sawtooth',
    filterHz: 2650,
    hasDrums: true,
    doubleTimeHats: true,
    heartbeatPulse: true,
    padGain: 0.14,
    arpGain: 0.15,
    bassGain: 0.25,
  },
  moba_normal: {
    bpm: 134,
    chordsHz: [
      [110.0, 130.81, 164.81],
      [130.81, 164.81, 196.0],
      [146.83, 174.61, 220.0],
      [164.81, 196.0, 246.94],
    ],
    bassHz: [55.0, 65.41, 73.42, 82.41],
    arpHz: [440.0, 523.25, 659.25, 587.33, 523.25, 659.25, 783.99, 659.25],
    leadWave: 'sawtooth',
    filterHz: 2150,
    hasDrums: true,
    doubleTimeHats: false,
    heartbeatPulse: false,
    padGain: 0.12,
    arpGain: 0.12,
    bassGain: 0.22,
  },
  moba_climax: {
    bpm: 156,
    chordsHz: [
      [110.0, 130.81, 164.81],
      [116.54, 146.83, 174.61],
      [130.81, 164.81, 196.0],
      [146.83, 185.0, 220.0],
    ],
    bassHz: [55.0, 58.27, 65.41, 73.42],
    arpHz: [440.0, 523.25, 659.25, 880.0, 783.99, 659.25, 587.33, 659.25],
    leadWave: 'sawtooth',
    filterHz: 2900,
    hasDrums: true,
    doubleTimeHats: true,
    heartbeatPulse: true,
    padGain: 0.15,
    arpGain: 0.16,
    bassGain: 0.26,
  },
  victory: {
    bpm: 114,
    chordsHz: [
      [130.81, 164.81, 196.0],
      [174.61, 220.0, 261.63],
      [196.0, 246.94, 293.66],
      [261.63, 329.63, 392.0],
    ],
    bassHz: [65.41, 87.31, 98.0, 130.81],
    arpHz: [523.25, 659.25, 783.99, 1046.5, 783.99, 659.25, 880.0, 1046.5],
    leadWave: 'triangle',
    filterHz: 2500,
    hasDrums: true,
    doubleTimeHats: false,
    heartbeatPulse: false,
    padGain: 0.18,
    arpGain: 0.14,
    bassGain: 0.18,
    oneShotFanfare: true,
  },
  defeat: {
    bpm: 74,
    chordsHz: [
      [146.83, 174.61, 220.0],
      [130.81, 155.56, 196.0],
      [116.54, 146.83, 174.61],
      [110.0, 130.81, 164.81],
    ],
    bassHz: [73.42, 65.41, 58.27, 55.0],
    arpHz: [440.0, 392.0, 349.23, 329.63, 293.66, 261.63, 246.94, 220.0],
    leadWave: 'sine',
    filterHz: 950,
    hasDrums: false,
    doubleTimeHats: false,
    heartbeatPulse: false,
    padGain: 0.16,
    arpGain: 0.09,
    bassGain: 0.14,
  },
};

function clamp01(n: number): number {
  if (!Number.isFinite(n)) return 0.5;
  return Math.max(0, Math.min(1, n));
}

function loadSettings(): AudioSettingsV4 {
  if (typeof window === 'undefined' || typeof window.localStorage === 'undefined') {
    return { ...DEFAULT_SETTINGS };
  }
  try {
    const raw =
      window.localStorage.getItem(AUDIO_SETTINGS_KEY) ??
      window.localStorage.getItem(LEGACY_AUDIO_SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<AudioSettingsV4>;
    const uiAlert = clamp01(
      parsed.uiAlertVolume ?? parsed.voiceVolume ?? DEFAULT_SETTINGS.uiAlertVolume,
    );
    return {
      masterVolume: clamp01(parsed.masterVolume ?? DEFAULT_SETTINGS.masterVolume),
      bgmVolume: clamp01(parsed.bgmVolume ?? DEFAULT_SETTINGS.bgmVolume),
      sfxVolume: clamp01(parsed.sfxVolume ?? DEFAULT_SETTINGS.sfxVolume),
      uiAlertVolume: uiAlert,
      voiceVolume: uiAlert,
      muted: Boolean(parsed.muted),
      lobbyTrackId:
        typeof parsed.lobbyTrackId === 'string' &&
        LOBBY_BGM_TRACKS.some((t) => t.id === parsed.lobbyTrackId)
          ? parsed.lobbyTrackId
          : DEFAULT_SETTINGS.lobbyTrackId,
      customAudioUrl:
        typeof parsed.customAudioUrl === 'string' && parsed.customAudioUrl.startsWith('https://')
          ? parsed.customAudioUrl
          : null,
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

function saveSettings(settings: AudioSettingsV4): void {
  if (typeof window === 'undefined' || typeof window.localStorage === 'undefined') return;
  try {
    const json = JSON.stringify(settings);
    window.localStorage.setItem(AUDIO_SETTINGS_KEY, json);
    window.localStorage.setItem(LEGACY_AUDIO_SETTINGS_KEY, json);
  } catch {
    // ignore storage errors
  }
}

function mapLegacyTrackToContext(track: BgmTrack): AdaptiveAudioContext {
  switch (track) {
    case 'lobby':
      return 'lobby';
    case 'deck':
      return 'academy';
    case 'duel':
      return 'tcg_normal';
    case 'moba':
      return 'moba_normal';
    case 'clutch':
      return 'tcg_climax';
    case 'victory':
      return 'victory';
  }
}

function mapContextToLegacyTrack(ctx: AdaptiveAudioContext | null): BgmTrack | null {
  if (!ctx) return null;
  switch (ctx) {
    case 'lobby':
      return 'lobby';
    case 'academy':
    case 'shop':
    case 'gacha':
      return 'deck';
    case 'tcg_normal':
      return 'duel';
    case 'moba_normal':
      return 'moba';
    case 'tcg_climax':
    case 'moba_climax':
      return 'clutch';
    case 'victory':
    case 'defeat':
      return 'victory';
  }
}

type SettingsListener = (settings: AudioSettingsV4) => void;
type ContextListener = (ctx: AdaptiveAudioContext | null) => void;

export class SoundManagerV4 {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private bgmBusGain: GainNode | null = null;
  private bgmCrossfadeGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private uiAlertGain: GainNode | null = null;
  private reverbNode: ConvolverNode | null = null;
  private reverbSendGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private settings: AudioSettingsV4 = loadSettings();
  private currentContext: AdaptiveAudioContext | null = null;
  private adaptiveBattleEnabled = true;
  private bgmLoopEnabled = true;
  private bgmPaused = false;
  private lastBeatTs = 0;
  private bgmStep = 0;
  private bgmTimer: ReturnType<typeof setInterval> | null = null;
  private crossfadeTimer: ReturnType<typeof setTimeout> | null = null;

  private trackFileUrls = new Map<AdaptiveAudioContext, string>();
  private activeFileAudio: HTMLAudioElement | null = null;
  private customAudioEl: HTMLAudioElement | null = null;
  private customAudioPlaying = false;

  private readonly listeners = new Set<SettingsListener>();
  private readonly contextListeners = new Set<ContextListener>();

  public getSettings(): AudioSettingsV4 {
    return { ...this.settings };
  }

  public subscribeSettings(listener: SettingsListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  public subscribeContext(listener: ContextListener): () => void {
    this.contextListeners.add(listener);
    return () => this.contextListeners.delete(listener);
  }

  private notify(): void {
    const snap = this.getSettings();
    saveSettings(snap);
    this.syncGainNodes();
    for (const cb of this.listeners) {
      try {
        cb(snap);
      } catch {
        // ignore listener failure
      }
    }
    if (typeof window !== 'undefined') {
      try {
        window.dispatchEvent(new CustomEvent('elementa:audio-mixer-changed', { detail: snap }));
      } catch {
        // ignore
      }
    }
  }

  private notifyContext(): void {
    for (const cb of this.contextListeners) {
      try {
        cb(this.currentContext);
      } catch {
        // ignore
      }
    }
  }

  public setMasterVolume(volume: number): void {
    this.settings.masterVolume = clamp01(volume);
    this.notify();
  }

  public setBgmVolume(volume: number): void {
    this.settings.bgmVolume = clamp01(volume);
    this.notify();
  }

  public setSfxVolume(volume: number): void {
    this.settings.sfxVolume = clamp01(volume);
    this.notify();
  }

  public setUiAlertVolume(volume: number): void {
    const clamped = clamp01(volume);
    this.settings.uiAlertVolume = clamped;
    this.settings.voiceVolume = clamped;
    this.notify();
  }

  public setVoiceVolume(volume: number): void {
    this.setUiAlertVolume(volume);
  }

  public setMuted(muted: boolean): void {
    this.settings.muted = muted;
    this.notify();
  }

  public getAllBgmTracks(): readonly Phase2BgmTrack[] {
    return PHASE2_BGM_54;
  }

  public isBgmPlaying(): boolean {
    return !this.bgmPaused && !this.settings.muted && (this.bgmTimer !== null || this.activeFileAudio !== null);
  }

  public isAdaptiveBattleEnabled(): boolean {
    return this.adaptiveBattleEnabled;
  }

  public setAdaptiveBattleEnabled(enabled: boolean): void {
    this.adaptiveBattleEnabled = enabled;
    this.notify();
  }

  public isBgmLoopEnabled(): boolean {
    return this.bgmLoopEnabled;
  }

  public setBgmLoopEnabled(enabled: boolean): void {
    this.bgmLoopEnabled = enabled;
    this.notify();
  }

  /** Lightweight beat pulse (0..1) synced to current polyphonic synth beat for Audio-Reactive UI. */
  public getAudioReactivePulse(): number {
    if (!this.isBgmPlaying() || this.lastBeatTs === 0) return 0;
    const age = performance.now() - this.lastBeatTs;
    return Math.max(0, Math.min(1, 1 - age / 340));
  }

  public toggleBgmPlayPause(): boolean {
    this.unlock();
    if (this.isBgmPlaying()) {
      this.bgmPaused = true;
      this.clearSynthTimer();
      if (this.activeFileAudio) {
        try {
          this.activeFileAudio.pause();
        } catch {
          // ignore
        }
      }
      this.notifyContext();
      return false;
    }
    this.bgmPaused = false;
    if (this.settings.muted) {
      this.settings.muted = false;
      this.notify();
    }
    this.setContext(this.currentContext ?? 'lobby', true);
    return true;
  }

  public nextBgmTrack(): Phase2BgmTrack {
    const idx = PHASE2_BGM_54.findIndex((t) => t.id === this.settings.lobbyTrackId);
    const next = PHASE2_BGM_54[(idx + 1 + PHASE2_BGM_54.length) % PHASE2_BGM_54.length];
    this.setLobbyTrack(next.id, true);
    return next;
  }

  public prevBgmTrack(): Phase2BgmTrack {
    const idx = PHASE2_BGM_54.findIndex((t) => t.id === this.settings.lobbyTrackId);
    const prev = PHASE2_BGM_54[(idx - 1 + PHASE2_BGM_54.length) % PHASE2_BGM_54.length];
    this.setLobbyTrack(prev.id, true);
    return prev;
  }

  public setLobbyTrack(trackId: string, autoPlay = true): void {
    const found =
      PHASE2_BGM_54.find((t) => t.id === trackId || t.shopItemId === trackId) ??
      LOBBY_BGM_TRACKS.find((t) => t.id === trackId || t.shopItemId === trackId);
    if (!found) return;
    this.settings.lobbyTrackId = found.id;
    this.bgmPaused = false;
    this.notify();
    if (autoPlay) {
      this.setContext('lobby', true);
    }
  }

  public getLobbyTrack(): LobbyBgmTrackDef {
    return (
      PHASE2_BGM_54.find((t) => t.id === this.settings.lobbyTrackId) ??
      LOBBY_BGM_TRACKS.find((t) => t.id === this.settings.lobbyTrackId) ??
      PHASE2_BGM_54[0]
    );
  }

  public registerTrackUrl(context: AdaptiveAudioContext, url: string): void {
    this.trackFileUrls.set(context, url);
  }

  public getCurrentContext(): AdaptiveAudioContext | null {
    return this.currentContext;
  }

  public getCurrentBgm(): BgmTrack | null {
    return mapContextToLegacyTrack(this.currentContext);
  }

  public isCustomAudioPlaying(): boolean {
    return this.customAudioPlaying;
  }

  /** Lazily initialize and unlock Web Audio API safely (SSR/headless safe). */
  public unlock(): boolean {
    const ctx = this.ensureContext();
    if (!ctx) return false;
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
    return true;
  }

  private ensureContext(): AudioContext | null {
    if (this.ctx) return this.ctx;
    if (typeof window === 'undefined') return null;

    const AudioCtxCtor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtxCtor) return null;

    try {
      const ctx = new AudioCtxCtor();
      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.setValueAtTime(-10, ctx.currentTime);
      compressor.ratio.setValueAtTime(8, ctx.currentTime);
      compressor.connect(ctx.destination);

      const masterGain = ctx.createGain();
      masterGain.connect(compressor);

      const bgmBusGain = ctx.createGain();
      const bgmCrossfadeGain = ctx.createGain();
      bgmCrossfadeGain.gain.value = 1;
      bgmCrossfadeGain.connect(bgmBusGain);
      bgmBusGain.connect(masterGain);

      // Studio-grade synthetic impulse reverb for spacious synth pads & fanfares
      const reverbSendGain = ctx.createGain();
      reverbSendGain.gain.value = 0.24;
      const reverbNode = ctx.createConvolver();
      reverbNode.buffer = this.createImpulseResponse(ctx, 1.35, 2.6);
      bgmCrossfadeGain.connect(reverbSendGain);
      reverbSendGain.connect(reverbNode);
      reverbNode.connect(bgmBusGain);

      const sfxGain = ctx.createGain();
      sfxGain.connect(masterGain);

      const uiAlertGain = ctx.createGain();
      uiAlertGain.connect(masterGain);

      this.ctx = ctx;
      this.masterGain = masterGain;
      this.bgmBusGain = bgmBusGain;
      this.bgmCrossfadeGain = bgmCrossfadeGain;
      this.reverbNode = reverbNode;
      this.reverbSendGain = reverbSendGain;
      this.sfxGain = sfxGain;
      this.uiAlertGain = uiAlertGain;
      this.syncGainNodes();
      return ctx;
    } catch {
      return null;
    }
  }

  private createImpulseResponse(ctx: AudioContext, seconds: number, decay: number): AudioBuffer {
    const rate = ctx.sampleRate;
    const length = Math.max(1, Math.floor(rate * seconds));
    const impulse = ctx.createBuffer(2, length, rate);
    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      for (let i = 0; i < length; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, decay);
      }
    }
    return impulse;
  }

  private syncGainNodes(): void {
    const muteFactor = this.settings.muted ? 0 : 1;
    const master = this.settings.masterVolume * muteFactor;
    if (this.ctx && this.masterGain && this.bgmBusGain && this.sfxGain && this.uiAlertGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.setTargetAtTime(master, now, 0.03);
      this.bgmBusGain.gain.setTargetAtTime(this.settings.bgmVolume * 0.55, now, 0.05);
      this.sfxGain.gain.setTargetAtTime(this.settings.sfxVolume * 0.78, now, 0.015);
      this.uiAlertGain.gain.setTargetAtTime(this.settings.uiAlertVolume * 0.85, now, 0.02);
    }
    const effectiveBgm = clamp01(this.settings.bgmVolume * master);
    if (this.customAudioEl) {
      this.customAudioEl.muted = this.settings.muted;
      this.customAudioEl.volume = effectiveBgm;
    }
    if (this.activeFileAudio) {
      this.activeFileAudio.muted = this.settings.muted;
      this.activeFileAudio.volume = effectiveBgm;
    }
  }

  private getNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuffer && this.noiseBuffer.sampleRate === ctx.sampleRate) {
      return this.noiseBuffer;
    }
    const len = Math.floor(ctx.sampleRate * 0.65);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buf;
    return buf;
  }

  // ==========================================================================
  // ADAPTIVE CONTEXTUAL BGM ENGINE WITH SMOOTH CROSSFADE
  // ==========================================================================

  /**
   * Switch active BGM context smoothly with a 420ms crossfade.
   * Supports high-quality audio files when registered, with studio-grade polyphonic synth fallback.
   */
  public setContext(context: AdaptiveAudioContext, forceRestart = false): void {
    if (!forceRestart && this.currentContext === context && (this.bgmTimer !== null || this.activeFileAudio)) {
      return;
    }
    this.stopCustomAudio();

    const ctx = this.ensureContext();
    this.currentContext = context;
    this.notifyContext();

    if (context === 'victory') {
      this.playVictoryFanfare();
    } else if (context === 'defeat') {
      this.playDefeatCadence();
    }

    // Attempt registered audio file first, fall back to studio polyphonic synth cleanly
    const externalUrl = this.trackFileUrls.get(context);
    if (externalUrl && typeof Audio !== 'undefined') {
      this.crossfadeToAudioFile(externalUrl, context);
      return;
    }

    if (!ctx || !this.bgmCrossfadeGain) return;
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }

    // Smooth crossfade out -> switch pattern -> crossfade in
    const now = ctx.currentTime;
    this.bgmCrossfadeGain.gain.cancelScheduledValues(now);
    this.bgmCrossfadeGain.gain.setTargetAtTime(0.01, now, 0.09);

    if (this.crossfadeTimer) clearTimeout(this.crossfadeTimer);
    this.crossfadeTimer = setTimeout(() => {
      this.startPolyphonicSynth(context);
      if (this.ctx && this.bgmCrossfadeGain) {
        this.bgmCrossfadeGain.gain.setTargetAtTime(1, this.ctx.currentTime, 0.14);
      }
    }, 180);
  }

  private crossfadeToAudioFile(url: string, fallbackContext: AdaptiveAudioContext): void {
    this.clearSynthTimer();
    const prev = this.activeFileAudio;
    const nextAudio = new Audio(url);
    nextAudio.loop = fallbackContext !== 'victory' && fallbackContext !== 'defeat';
    nextAudio.crossOrigin = 'anonymous';
    nextAudio.muted = this.settings.muted;
    nextAudio.volume = 0;

    void nextAudio
      .play()
      .then(() => {
        this.activeFileAudio = nextAudio;
        const targetVol = clamp01(this.settings.bgmVolume * this.settings.masterVolume);
        let step = 0;
        const fade = setInterval(() => {
          step++;
          const ratio = Math.min(1, step / 12);
          nextAudio.volume = targetVol * ratio;
          if (prev) prev.volume = targetVol * (1 - ratio);
          if (step >= 12) {
            clearInterval(fade);
            if (prev) {
              prev.pause();
              prev.src = '';
            }
          }
        }, 35);
      })
      .catch(() => {
        this.startPolyphonicSynth(fallbackContext);
      });
  }

  private startPolyphonicSynth(context: AdaptiveAudioContext): void {
    this.clearSynthTimer();
    if (!this.ctx || !this.bgmCrossfadeGain) return;

    const baseProfile = CONTEXT_PROFILES[context];
    const lobbyTrack = context === 'lobby' ? this.getLobbyTrack() : null;
    const phase2Track = lobbyTrack
      ? PHASE2_BGM_54.find((t) => t.id === lobbyTrack.id) ?? null
      : null;
    const profile: ContextMusicProfile = lobbyTrack
      ? {
          ...baseProfile,
          bpm: lobbyTrack.bpm,
          chordsHz: lobbyTrack.chordsHz,
          bassHz: lobbyTrack.bassHz,
          arpHz: lobbyTrack.arpHz,
          leadWave: lobbyTrack.leadWave,
          filterHz: lobbyTrack.filterHz,
          hasDrums: phase2Track ? phase2Track.hasDrums : baseProfile.hasDrums,
        }
      : baseProfile;

    this.bgmStep = 0;
    const stepMs = Math.round(60_000 / profile.bpm / 2); // eighth-note pulse

    const tick = () => {
      if (
        !this.ctx ||
        !this.bgmCrossfadeGain ||
        this.settings.muted ||
        this.settings.bgmVolume <= 0.001 ||
        this.settings.masterVolume <= 0.001
      ) {
        return;
      }
      if (this.ctx.state !== 'running') return;

      const now = this.ctx.currentTime;
      const step = this.bgmStep++;
      if (step % 2 === 0 && typeof performance !== 'undefined') {
        this.lastBeatTs = performance.now();
      }
      if (!this.bgmLoopEnabled && context === 'lobby' && step > 0 && step % 64 === 0) {
        this.nextBgmTrack();
        return;
      }
      const stepSec = stepMs / 1000;
      const dest = this.bgmCrossfadeGain;

      // 1. Lush 3-voice Polyphonic Pad Chords every 8 steps (bar boundary)
      if (step % 8 === 0) {
        const chordIdx = Math.floor(step / 8) % profile.chordsHz.length;
        const chord = profile.chordsHz[chordIdx];
        chord.forEach((hz, voiceIdx) => {
          this.scheduleTone(this.ctx!, dest, {
            freq: hz * (voiceIdx === 1 ? 1.002 : 1),
            wave: 'triangle',
            start: now,
            duration: stepSec * 7.6,
            gain: profile.padGain * 0.42,
            filterHz: profile.filterHz * 0.72,
            attackSec: 0.14,
          });
        });
      }

      // 2. Melodic Harmonic Arpeggio / Pluck
      const arpFreq = profile.arpHz[step % profile.arpHz.length];
      this.scheduleTone(this.ctx, dest, {
        freq: arpFreq,
        wave: profile.leadWave,
        start: now,
        duration: stepSec * 0.86,
        gain: profile.arpGain,
        filterHz: profile.filterHz,
      });

      // 3. Punchy Driving Bassline
      if (step % 2 === 0) {
        const bassFreq = profile.bassHz[Math.floor(step / 4) % profile.bassHz.length];
        this.scheduleTone(this.ctx, dest, {
          freq: bassFreq,
          wave: profile.hasDrums ? 'sawtooth' : 'triangle',
          start: now,
          duration: stepSec * 1.65,
          gain: profile.bassGain,
          filterHz: 340,
        });
      }

      // 4. Synthesized Percussion (Kick, Snare, Crisp Hi-Hat)
      if (profile.hasDrums) {
        if (step % 4 === 0) {
          // Punchy electronic kick
          this.scheduleTone(this.ctx, dest, {
            freq: 132,
            endFreq: 40,
            wave: 'sine',
            start: now,
            duration: 0.13,
            gain: 0.34,
          });
        }
        if (step % 4 === 2) {
          // Snare crack
          this.scheduleNoise(this.ctx, dest, now, 0.09, 1800, 0.16);
        }
        if (profile.doubleTimeHats || step % 2 === 1) {
          // Crisp hi-hat tick
          this.scheduleNoise(this.ctx, dest, now, 0.035, 6800, 0.075);
        }
      }

      // 5. Climax / Gacha Heartbeat Tension Pulse
      if (profile.heartbeatPulse && (step % 4 === 0 || step % 4 === 1)) {
        this.scheduleTone(this.ctx, dest, {
          freq: 105,
          endFreq: 38,
          wave: 'sine',
          start: now,
          duration: 0.11,
          gain: 0.28,
        });
      }
    };

    tick();
    this.bgmTimer = setInterval(tick, stepMs);
  }

  private clearSynthTimer(): void {
    if (this.bgmTimer !== null) {
      clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
    if (this.crossfadeTimer !== null) {
      clearTimeout(this.crossfadeTimer);
      this.crossfadeTimer = null;
    }
  }

  /** Backward-compatible legacy BGM trigger. */
  public playBgm(track: BgmTrack): void {
    this.setContext(mapLegacyTrackToContext(track));
  }

  public stopBgm(): void {
    this.clearSynthTimer();
    if (this.activeFileAudio) {
      try {
        this.activeFileAudio.pause();
        this.activeFileAudio.src = '';
      } catch {
        // ignore
      }
      this.activeFileAudio = null;
    }
    this.currentContext = null;
    this.notifyContext();
  }

  /** Automatic TCG combat adaptive switcher (LP < 2500 or Boss summon -> tcg_climax). */
  public setTcgState(state: {
    playerLp: number;
    opponentLp: number;
    bossSummoned?: boolean;
  }): void {
    if (!this.adaptiveBattleEnabled) return;
    const isClimax =
      state.bossSummoned ||
      (state.playerLp > 0 && state.playerLp < 2500) ||
      (state.opponentLp > 0 && state.opponentLp < 2500);
    this.setContext(isClimax ? 'tcg_climax' : 'tcg_normal');
  }

  /** Automatic MOBA combat adaptive switcher (teamfight or Nexus assault -> moba_climax). */
  public setMobaState(state: { inTeamfight?: boolean; nexusUnderAttack?: boolean }): void {
    if (!this.adaptiveBattleEnabled) return;
    const isClimax = Boolean(state.inTeamfight || state.nexusUnderAttack);
    this.setContext(isClimax ? 'moba_climax' : 'moba_normal');
  }

  /** Backward-compatible HP ratio switcher. */
  public setCombatHpRatio(hpRatio: number, normalTrack: 'duel' | 'moba' = 'duel'): void {
    if (hpRatio > 0 && hpRatio < 0.3) {
      this.setContext(normalTrack === 'moba' ? 'moba_climax' : 'tcg_climax');
    } else if (this.currentContext === 'tcg_climax' || this.currentContext === 'moba_climax') {
      this.setContext(normalTrack === 'moba' ? 'moba_normal' : 'tcg_normal');
    }
  }

  // ==========================================================================
  // VICTORY / DEFEAT / PACK OPENING CINEMATIC STINGERS
  // ==========================================================================

  public playVictoryFanfare(): void {
    if (this.settings.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51];
    notes.forEach((hz, i) => {
      this.scheduleTone(ctx, this.sfxGain!, {
        freq: hz,
        wave: 'triangle',
        start: now + i * 0.08,
        duration: 0.52,
        gain: 0.24,
      });
    });
  }

  public playDefeatCadence(): void {
    if (this.settings.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;
    const notes = [392.0, 349.23, 311.13, 261.63];
    notes.forEach((hz, i) => {
      this.scheduleTone(ctx, this.sfxGain!, {
        freq: hz,
        wave: 'sine',
        start: now + i * 0.16,
        duration: 0.55,
        gain: 0.2,
      });
    });
  }

  /** Accelerating heartbeat pulse during 3D Booster Pack buildup (intensity 0..1). */
  public playPackHeartbeat(intensity = 0.5): void {
    if (this.settings.muted || this.settings.sfxVolume <= 0.001) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;
    const lvl = 0.24 + clamp01(intensity) * 0.26;
    this.scheduleTone(ctx, this.sfxGain, {
      freq: 98 + intensity * 34,
      endFreq: 38,
      wave: 'sine',
      start: now,
      duration: 0.11,
      gain: lvl,
    });
    this.scheduleTone(ctx, this.sfxGain, {
      freq: 122 + intensity * 40,
      endFreq: 46,
      wave: 'sine',
      start: now + 0.12,
      duration: 0.09,
      gain: lvl * 0.78,
    });
  }

  /** Dramatic glass/crystal fracture + golden explosion when a Fake-out Upgrade triggers! */
  public playFakeoutShatter(): void {
    if (this.settings.muted || this.settings.sfxVolume <= 0.001) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;

    // 1. Sharp crystalline shatter burst
    this.scheduleNoise(ctx, this.sfxGain, now, 0.24, 4800, 0.44);
    [1760, 2217, 2637, 3136].forEach((hz, i) => {
      this.scheduleTone(ctx, this.sfxGain!, {
        freq: hz,
        endFreq: hz * 0.78,
        wave: 'triangle',
        start: now + i * 0.025,
        duration: 0.22,
        gain: 0.18,
      });
    });

    // 2. Massive mythic brass/choir chord swell
    const chord = [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98];
    chord.forEach((hz, i) => {
      this.scheduleTone(ctx, this.sfxGain!, {
        freq: hz,
        wave: 'sawtooth',
        start: now + 0.14 + i * 0.04,
        duration: 0.72,
        gain: 0.22,
        filterHz: 2600,
      });
    });
  }

  public playRarityFanfare(rarity: CardRarity): void {
    if (rarity === 'MythicIsotope') {
      this.playFakeoutShatter();
      return;
    }
    if (rarity === 'Legendary') {
      this.playSfx('pack_reveal_legendary', 1);
      return;
    }
    if (rarity === 'Epic') {
      this.playSfx('rank_up', 0.85);
      return;
    }
    if (rarity === 'Rare') {
      this.playSfx('chain_link', 0.8);
      return;
    }
    this.playSfx('card_draw', 0.7);
  }

  public playUiAlert(kind: 'info' | 'success' | 'warning' = 'info'): void {
    if (this.settings.muted || this.settings.uiAlertVolume <= 0.001) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.uiAlertGain) return;
    const now = ctx.currentTime;
    const seq =
      kind === 'success'
        ? [587.33, 880.0]
        : kind === 'warning'
          ? [440.0, 349.23]
          : [659.25, 783.99];
    seq.forEach((hz, i) => {
      this.scheduleTone(ctx, this.uiAlertGain!, {
        freq: hz,
        wave: 'sine',
        start: now + i * 0.075,
        duration: 0.16,
        gain: 0.24,
      });
    });
  }

  // ==========================================================================
  // ZERO-LATENCY PROCEDURAL SFX
  // ==========================================================================

  public playSfx(name: SfxName, volumeScale = 1): void {
    if (this.settings.muted) return;
    const isAlert = name === 'ui_alert';
    if (isAlert) {
      this.playUiAlert('info');
      return;
    }
    if (name === 'pack_heartbeat') {
      this.playPackHeartbeat(volumeScale);
      return;
    }
    if (name === 'fakeout_shatter') {
      this.playFakeoutShatter();
      return;
    }
    if (this.settings.sfxVolume <= 0.001) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }

    const now = ctx.currentTime;
    const v = clamp01(volumeScale);

    try {
      switch (name) {
        case 'ui_click':
          this.scheduleTone(ctx, this.sfxGain, {
            freq: 760,
            endFreq: 520,
            wave: 'triangle',
            start: now,
            duration: 0.045,
            gain: 0.18 * v,
          });
          break;

        case 'card_draw':
          this.scheduleNoise(ctx, this.sfxGain, now, 0.09, 2400, 0.22 * v);
          this.scheduleTone(ctx, this.sfxGain, {
            freq: 420,
            endFreq: 880,
            wave: 'sine',
            start: now,
            duration: 0.09,
            gain: 0.16 * v,
          });
          break;

        case 'card_place':
          this.scheduleTone(ctx, this.sfxGain, {
            freq: 220,
            endFreq: 85,
            wave: 'triangle',
            start: now,
            duration: 0.11,
            gain: 0.34 * v,
          });
          this.scheduleNoise(ctx, this.sfxGain, now, 0.05, 900, 0.18 * v);
          break;

        case 'pack_rip':
          this.scheduleNoise(ctx, this.sfxGain, now, 0.24, 3400, 0.38 * v);
          this.scheduleTone(ctx, this.sfxGain, {
            freq: 300,
            endFreq: 1320,
            wave: 'sawtooth',
            start: now,
            duration: 0.22,
            gain: 0.2 * v,
            filterHz: 2800,
          });
          break;

        case 'pack_reveal_legendary': {
          const chord = [523.25, 659.25, 783.99, 1046.5, 1318.5];
          chord.forEach((f, idx) => {
            this.scheduleTone(ctx, this.sfxGain!, {
              freq: f,
              wave: 'triangle',
              start: now + idx * 0.055,
              duration: 0.5,
              gain: 0.24 * v,
            });
          });
          break;
        }

        case 'reaction_explosion':
          this.scheduleNoise(ctx, this.sfxGain, now, 0.42, 620, 0.52 * v);
          this.scheduleTone(ctx, this.sfxGain, {
            freq: 150,
            endFreq: 32,
            wave: 'sawtooth',
            start: now,
            duration: 0.38,
            gain: 0.42 * v,
            filterHz: 420,
          });
          break;

        case 'reaction_acid':
          this.scheduleNoise(ctx, this.sfxGain, now, 0.32, 4200, 0.28 * v);
          for (let i = 0; i < 4; i++) {
            this.scheduleTone(ctx, this.sfxGain, {
              freq: 380 + i * 140,
              endFreq: 680 + i * 160,
              wave: 'sine',
              start: now + i * 0.055,
              duration: 0.08,
              gain: 0.16 * v,
            });
          }
          break;

        case 'reaction_freeze':
          [1180, 1560, 2090].forEach((f, idx) => {
            this.scheduleTone(ctx, this.sfxGain!, {
              freq: f,
              endFreq: f * 0.92,
              wave: 'sine',
              start: now + idx * 0.04,
              duration: 0.26,
              gain: 0.2 * v,
            });
          });
          break;

        case 'reaction_lightning':
          this.scheduleNoise(ctx, this.sfxGain, now, 0.2, 5200, 0.34 * v);
          this.scheduleTone(ctx, this.sfxGain, {
            freq: 1600,
            endFreq: 210,
            wave: 'sawtooth',
            start: now,
            duration: 0.18,
            gain: 0.26 * v,
            filterHz: 3400,
          });
          break;

        case 'moba_skill':
          this.scheduleTone(ctx, this.sfxGain, {
            freq: 340,
            endFreq: 960,
            wave: 'sawtooth',
            start: now,
            duration: 0.14,
            gain: 0.22 * v,
            filterHz: 2200,
          });
          break;

        case 'moba_kill':
          [440, 554.37, 659.25, 880].forEach((f, idx) => {
            this.scheduleTone(ctx, this.sfxGain!, {
              freq: f,
              wave: 'sawtooth',
              start: now + idx * 0.06,
              duration: 0.25,
              gain: 0.22 * v,
              filterHz: 2000,
            });
          });
          break;

        case 'coin_drop':
          this.scheduleTone(ctx, this.sfxGain, {
            freq: 1318.5,
            wave: 'sine',
            start: now,
            duration: 0.12,
            gain: 0.22 * v,
          });
          this.scheduleTone(ctx, this.sfxGain, {
            freq: 1760.0,
            wave: 'sine',
            start: now + 0.065,
            duration: 0.2,
            gain: 0.22 * v,
          });
          break;

        case 'rank_up':
          [392.0, 523.25, 659.25, 783.99, 1046.5].forEach((f, idx) => {
            this.scheduleTone(ctx, this.sfxGain!, {
              freq: f,
              wave: 'triangle',
              start: now + idx * 0.08,
              duration: 0.36,
              gain: 0.26 * v,
            });
          });
          break;

        case 'chain_link':
          this.scheduleTone(ctx, this.sfxGain, {
            freq: 880,
            endFreq: 1320,
            wave: 'triangle',
            start: now,
            duration: 0.13,
            gain: 0.24 * v,
          });
          this.scheduleTone(ctx, this.sfxGain, {
            freq: 1320,
            endFreq: 1760,
            wave: 'sine',
            start: now + 0.06,
            duration: 0.16,
            gain: 0.2 * v,
          });
          break;
      }
    } catch {
      // Never throw on audio synthesis edge cases
    }
  }

  // ==========================================================================
  // CUSTOM AUDIO URI PLAYER (ROUTED THROUGH SAFE BACKEND PROXY)
  // ==========================================================================

  public async playCustomAudioUrl(httpsUrl: string): Promise<boolean> {
    if (typeof Audio === 'undefined') return false;
    const proxiedUrl = rustApiClient.getAudioProxyUrl(httpsUrl);
    this.stopBgm();
    this.stopCustomAudio();

    try {
      const audio = new Audio(proxiedUrl);
      audio.loop = true;
      audio.crossOrigin = 'anonymous';
      audio.muted = this.settings.muted;
      audio.volume = clamp01(this.settings.bgmVolume * this.settings.masterVolume);
      this.customAudioEl = audio;
      await audio.play();
      this.customAudioPlaying = true;
      this.settings.customAudioUrl = httpsUrl.trim();
      this.notify();
      return true;
    } catch {
      this.stopCustomAudio();
      return false;
    }
  }

  public stopCustomAudio(): void {
    if (this.customAudioEl) {
      try {
        this.customAudioEl.pause();
        this.customAudioEl.src = '';
      } catch {
        // ignore
      }
      this.customAudioEl = null;
    }
    this.customAudioPlaying = false;
  }

  // ==========================================================================
  // LOW-LEVEL WEB AUDIO HELPERS
  // ==========================================================================

  private scheduleTone(
    ctx: AudioContext,
    destination: AudioNode,
    opts: {
      freq: number;
      endFreq?: number;
      wave: OscillatorType;
      start: number;
      duration: number;
      gain: number;
      filterHz?: number;
      attackSec?: number;
    },
  ): void {
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = opts.wave;
    osc.frequency.setValueAtTime(opts.freq, opts.start);
    if (opts.endFreq) {
      osc.frequency.exponentialRampToValueAtTime(
        Math.max(20, opts.endFreq),
        opts.start + opts.duration,
      );
    }

    const attack = opts.attackSec ?? Math.min(0.015, opts.duration * 0.25);
    env.gain.setValueAtTime(0.0001, opts.start);
    env.gain.linearRampToValueAtTime(opts.gain, opts.start + attack);
    env.gain.exponentialRampToValueAtTime(0.0001, opts.start + opts.duration);

    if (opts.filterHz) {
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(opts.filterHz, opts.start);
      osc.connect(filter);
      filter.connect(env);
    } else {
      osc.connect(env);
    }

    env.connect(destination);
    osc.start(opts.start);
    osc.stop(opts.start + opts.duration + 0.03);
  }

  private scheduleNoise(
    ctx: AudioContext,
    destination: AudioNode,
    start: number,
    duration: number,
    filterHz: number,
    gainLevel: number,
  ): void {
    const src = ctx.createBufferSource();
    src.buffer = this.getNoiseBuffer(ctx);
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(filterHz, start);
    filter.Q.setValueAtTime(1.2, start);

    const env = ctx.createGain();
    env.gain.setValueAtTime(gainLevel, start);
    env.gain.exponentialRampToValueAtTime(0.0001, start + duration);

    src.connect(filter);
    filter.connect(env);
    env.connect(destination);
    src.start(start);
    src.stop(start + duration + 0.02);
  }
}

export const adaptiveAudio = new SoundManagerV4();
export const soundManagerV4 = adaptiveAudio;
export default adaptiveAudio;
