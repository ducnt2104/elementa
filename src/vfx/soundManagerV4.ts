// Standalone Web Audio API Adaptive BGM + Zero-Latency SFX Engine for ELEMENTA v4.0 / v4.5
// 100% SSR & Headless-safe (never throws if AudioContext or window is unavailable).
// Custom Audio URI playback strictly routes through `/api/v4/audio/proxy?url=...`.

import { rustApiClient } from '../services/rustApiClient';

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
  | 'ui_click';

export interface AudioSettingsV4 {
  bgmVolume: number;
  sfxVolume: number;
  voiceVolume: number;
  muted: boolean;
  customAudioUrl: string | null;
}

const AUDIO_SETTINGS_KEY = 'elementa_v4_audio_settings';

const DEFAULT_SETTINGS: AudioSettingsV4 = {
  bgmVolume: 0.35,
  sfxVolume: 0.65,
  voiceVolume: 0.75,
  muted: false,
  customAudioUrl: null,
};

interface TrackPattern {
  bpm: number;
  bassHz: readonly number[];
  arpHz: readonly number[];
  leadWave: OscillatorType;
  filterHz: number;
}

const TRACK_PATTERNS: Record<BgmTrack, TrackPattern> = {
  lobby: {
    bpm: 88,
    bassHz: [65.41, 65.41, 77.78, 58.27],
    arpHz: [261.63, 311.13, 392.0, 466.16, 392.0, 311.13, 523.25, 392.0],
    leadWave: 'sine',
    filterHz: 1100,
  },
  deck: {
    bpm: 102,
    bassHz: [73.42, 87.31, 65.41, 82.41],
    arpHz: [293.66, 349.23, 440.0, 523.25, 440.0, 392.0, 349.23, 329.63],
    leadWave: 'triangle',
    filterHz: 1450,
  },
  duel: {
    bpm: 126,
    bassHz: [82.41, 82.41, 87.31, 98.0],
    arpHz: [329.63, 349.23, 493.88, 659.25, 493.88, 392.0, 349.23, 329.63],
    leadWave: 'sawtooth',
    filterHz: 1800,
  },
  moba: {
    bpm: 138,
    bassHz: [55.0, 65.41, 73.42, 82.41],
    arpHz: [440.0, 523.25, 659.25, 587.33, 523.25, 659.25, 783.99, 659.25],
    leadWave: 'sawtooth',
    filterHz: 2100,
  },
  clutch: {
    bpm: 158,
    bassHz: [61.74, 65.41, 61.74, 73.42],
    arpHz: [493.88, 523.25, 659.25, 783.99, 987.77, 783.99, 659.25, 587.33],
    leadWave: 'sawtooth',
    filterHz: 2600,
  },
  victory: {
    bpm: 116,
    bassHz: [65.41, 87.31, 98.0, 130.81],
    arpHz: [523.25, 659.25, 783.99, 1046.5, 783.99, 659.25, 880.0, 1046.5],
    leadWave: 'triangle',
    filterHz: 2400,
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
    const raw = window.localStorage.getItem(AUDIO_SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<AudioSettingsV4>;
    return {
      bgmVolume: clamp01(parsed.bgmVolume ?? DEFAULT_SETTINGS.bgmVolume),
      sfxVolume: clamp01(parsed.sfxVolume ?? DEFAULT_SETTINGS.sfxVolume),
      voiceVolume: clamp01(parsed.voiceVolume ?? DEFAULT_SETTINGS.voiceVolume),
      muted: Boolean(parsed.muted),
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
    window.localStorage.setItem(AUDIO_SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // ignore storage errors
  }
}

type SettingsListener = (settings: AudioSettingsV4) => void;

export class SoundManagerV4 {
  private ctx: AudioContext | null = null;
  private bgmGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private voiceGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private settings: AudioSettingsV4 = loadSettings();
  private currentTrack: BgmTrack | null = null;
  private bgmStep = 0;
  private bgmTimer: ReturnType<typeof setInterval> | null = null;

  private customAudioEl: HTMLAudioElement | null = null;
  private customAudioPlaying = false;
  private readonly listeners = new Set<SettingsListener>();

  public getSettings(): AudioSettingsV4 {
    return { ...this.settings };
  }

  public subscribeSettings(listener: SettingsListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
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
  }

  public setBgmVolume(volume: number): void {
    this.settings.bgmVolume = clamp01(volume);
    this.notify();
  }

  public setSfxVolume(volume: number): void {
    this.settings.sfxVolume = clamp01(volume);
    this.notify();
  }

  public setVoiceVolume(volume: number): void {
    this.settings.voiceVolume = clamp01(volume);
    this.notify();
  }

  public setMuted(muted: boolean): void {
    this.settings.muted = muted;
    this.notify();
  }

  public getCurrentBgm(): BgmTrack | null {
    return this.currentTrack;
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
      const bgmGain = ctx.createGain();
      const sfxGain = ctx.createGain();
      const voiceGain = ctx.createGain();

      bgmGain.connect(ctx.destination);
      sfxGain.connect(ctx.destination);
      voiceGain.connect(ctx.destination);

      this.ctx = ctx;
      this.bgmGain = bgmGain;
      this.sfxGain = sfxGain;
      this.voiceGain = voiceGain;
      this.syncGainNodes();
      return ctx;
    } catch {
      return null;
    }
  }

  private syncGainNodes(): void {
    const muteFactor = this.settings.muted ? 0 : 1;
    if (this.ctx && this.bgmGain && this.sfxGain && this.voiceGain) {
      const now = this.ctx.currentTime;
      this.bgmGain.gain.setTargetAtTime(this.settings.bgmVolume * muteFactor * 0.45, now, 0.04);
      this.sfxGain.gain.setTargetAtTime(this.settings.sfxVolume * muteFactor * 0.7, now, 0.015);
      this.voiceGain.gain.setTargetAtTime(this.settings.voiceVolume * muteFactor, now, 0.03);
    }
    if (this.customAudioEl) {
      this.customAudioEl.muted = this.settings.muted;
      this.customAudioEl.volume = clamp01(this.settings.bgmVolume);
    }
  }

  private getNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuffer && this.noiseBuffer.sampleRate === ctx.sampleRate) {
      return this.noiseBuffer;
    }
    const len = Math.floor(ctx.sampleRate * 0.6);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buf;
    return buf;
  }

  // ==========================================================================
  // ADAPTIVE PROCEDURAL BGM
  // ==========================================================================

  public playBgm(track: BgmTrack): void {
    if (this.currentTrack === track && this.bgmTimer !== null) return;
    this.stopCustomAudio();
    this.stopBgm();
    this.currentTrack = track;
    this.bgmStep = 0;

    const ctx = this.ensureContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }

    const pattern = TRACK_PATTERNS[track];
    const stepMs = Math.round((60_000 / pattern.bpm) / 2); // eighth-note pulse

    const playStep = () => {
      if (!this.ctx || !this.bgmGain || this.settings.muted || this.settings.bgmVolume <= 0.001) {
        return;
      }
      if (this.ctx.state !== 'running') return;

      const now = this.ctx.currentTime;
      const step = this.bgmStep++;
      const arpFreq = pattern.arpHz[step % pattern.arpHz.length];
      const bassFreq = pattern.bassHz[Math.floor(step / 4) % pattern.bassHz.length];

      // Melodic synth pulse
      this.scheduleTone(this.ctx, this.bgmGain, {
        freq: arpFreq,
        wave: pattern.leadWave,
        start: now,
        duration: (stepMs / 1000) * 0.88,
        gain: track === 'clutch' ? 0.16 : 0.12,
        filterHz: pattern.filterHz,
      });

      // Sub-bass on downbeats
      if (step % 2 === 0) {
        this.scheduleTone(this.ctx, this.bgmGain, {
          freq: bassFreq,
          wave: 'triangle',
          start: now,
          duration: (stepMs / 1000) * 1.75,
          gain: track === 'clutch' || track === 'moba' ? 0.24 : 0.17,
          filterHz: 320,
        });
      }

      // Urgent clutch heartbeat pulse
      if (track === 'clutch' && (step % 4 === 0 || step % 4 === 1)) {
        this.scheduleTone(this.ctx, this.bgmGain, {
          freq: 110,
          endFreq: 42,
          wave: 'sine',
          start: now,
          duration: 0.11,
          gain: 0.28,
        });
      }
    };

    playStep();
    this.bgmTimer = setInterval(playStep, stepMs);
  }

  public stopBgm(): void {
    if (this.bgmTimer !== null) {
      clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
    this.currentTrack = null;
  }

  /** Automatically switches into high-tempo `clutch` track below 30% HP/LP. */
  public setCombatHpRatio(hpRatio: number, normalTrack: 'duel' | 'moba' = 'duel'): void {
    if (hpRatio > 0 && hpRatio < 0.3) {
      this.playBgm('clutch');
    } else if (this.currentTrack === 'clutch') {
      this.playBgm(normalTrack);
    }
  }

  // ==========================================================================
  // ZERO-LATENCY PROCEDURAL SFX (14 SIGNATURE EFFECTS)
  // ==========================================================================

  public playSfx(name: SfxName, volumeScale = 1): void {
    if (this.settings.muted || this.settings.sfxVolume <= 0.001) return;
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
          this.scheduleNoise(ctx, this.sfxGain, now, 0.22, 3200, 0.36 * v);
          this.scheduleTone(ctx, this.sfxGain, {
            freq: 300,
            endFreq: 1200,
            wave: 'sawtooth',
            start: now,
            duration: 0.2,
            gain: 0.18 * v,
            filterHz: 2600,
          });
          break;

        case 'pack_reveal_legendary': {
          const chord = [523.25, 659.25, 783.99, 1046.5, 1318.5];
          chord.forEach((f, idx) => {
            this.scheduleTone(ctx, this.sfxGain!, {
              freq: f,
              wave: 'triangle',
              start: now + idx * 0.055,
              duration: 0.48,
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
  // CUSTOM AUDIO URI PLAYER (STRICTLY ROUTED THROUGH `/api/v4/audio/proxy`)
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
      audio.volume = clamp01(this.settings.bgmVolume);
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

    env.gain.setValueAtTime(0.0001, opts.start);
    env.gain.linearRampToValueAtTime(opts.gain, opts.start + Math.min(0.015, opts.duration * 0.25));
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
    osc.stop(opts.start + opts.duration + 0.02);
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

export const soundManagerV4 = new SoundManagerV4();
export default soundManagerV4;
