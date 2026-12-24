// src/components/play/PlayHubTab.tsx
// Unified Play Hub & Matchmaking Gateway for ELEMENTA
// Strictly presents the 2 unified core modes (ELEMENTA TCG & ELEMENTA MOBA),
// Interactive Rookie Academy (Học Viện Tân Thủ), and Matchmaking (Ranked PvP / Friend Room / 4-Level AI).

import React, { useEffect, useState } from 'react';
import { PlayerProfile } from '../../domain/types';
import { AiLevel } from '../../domain/duelEngine';
import { BotDifficulty } from '../../game/ai/mobaBotAi';
import { ARCHETYPE_DECKS } from '../../data/archetypeDecksData';
import { evaluateCrossModeSynergy } from '../../domain/crossModeSynergy';
import { sound } from '../../audio/soundEngine';
import {
  Swords,
  Flame,
  GraduationCap,
  Trophy,
  Users,
  Bot,
  Play,
  Sparkles,
  Copy,
  Check,
  Clock,
  Film,
  Atom,
  Shield,
  Loader2,
  X,
} from 'lucide-react';

export interface PlayLaunchConfig {
  game: 'TCG' | 'MOBA';
  matchType: 'RANKED_PVP' | 'CASUAL_ROOM' | 'AI';
  aiLevel?: AiLevel;
  mobaDifficulty?: BotDifficulty;
  mobaMode?: 'SOLO_AI_3V3' | 'SOLO_AI_5V5';
  roomCode?: string;
  autoBotFill?: boolean;
  deckId?: string;
}

export interface PlayHubTabProps {
  profile: PlayerProfile;
  onSelectMode: (
    mode: 'TUTORIAL' | 'CAMPAIGN' | 'CASUAL_TCG' | 'RANKED_TCG' | 'MOBA' | 'MULTIPLAYER' | 'WORKSHOP',
    aiLevel?: AiLevel,
  ) => void;
  onOpenMultiplayerLobby?: () => void;
  onBackToMenu?: () => void;
  onLaunchMatch?: (config: PlayLaunchConfig) => void;
  onOpenTutorial?: () => void;
  onOpenReplay?: () => void;
}

const AI_TIERS: Array<{
  label: string;
  tcgLevel: AiLevel;
  mobaDiff: BotDifficulty;
  desc: string;
}> = [
  { label: 'Dễ', tcgLevel: 'NOVICE', mobaDiff: 'NOVICE', desc: 'Nhịp độ chậm, thích hợp làm quen' },
  { label: 'Trung bình', tcgLevel: 'ADEPT', mobaDiff: 'STANDARD', desc: 'Cân bằng chiến thuật & phản ứng' },
  { label: 'Khó', tcgLevel: 'EXPERT', mobaDiff: 'ADVANCED', desc: 'Tối ưu combo & né đòn thông minh' },
  { label: 'Cao thủ', tcgLevel: 'MENDELEEV', mobaDiff: 'CHALLENGER', desc: 'Phản ứng chuỗi & áp lực tối đa' },
];

function generateSixCharRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

export const PlayHubTab: React.FC<PlayHubTabProps> = ({
  profile,
  onSelectMode,
  onOpenMultiplayerLobby,
  onBackToMenu,
  onLaunchMatch,
  onOpenTutorial,
  onOpenReplay,
}) => {
  const [selectedGame, setSelectedGame] = useState<'TCG' | 'MOBA'>('TCG');
  const [matchType, setMatchType] = useState<'AI' | 'RANKED_PVP' | 'CASUAL_ROOM'>('AI');
  const [aiTierIdx, setAiTierIdx] = useState<number>(1); // Trung bình
  const [mobaFormat, setMobaFormat] = useState<'SOLO_AI_3V3' | 'SOLO_AI_5V5'>('SOLO_AI_5V5');
  const [selectedDeckId, setSelectedDeckId] = useState<string>(ARCHETYPE_DECKS[0].id);

  // Room & Auto-Bot Matchmaking States
  const [roomCode, setRoomCode] = useState<string>(() => generateSixCharRoomCode());
  const [joinCodeInput, setJoinCodeInput] = useState<string>('');
  const [copiedCode, setCopiedCode] = useState<boolean>(false);
  const [autoBotFill, setAutoBotFill] = useState<boolean>(true);
  const [autoBotTimeoutSec, setAutoBotTimeoutSec] = useState<15 | 30 | 45>(15);
  const [isQueuing, setIsQueuing] = useState<boolean>(false);
  const [queueElapsedSec, setQueueElapsedSec] = useState<number>(0);

  const synergy = evaluateCrossModeSynergy(profile);
  const chosenTier = AI_TIERS[aiTierIdx] || AI_TIERS[1];
  const chosenDeck = ARCHETYPE_DECKS.find((d) => d.id === selectedDeckId) || ARCHETYPE_DECKS[0];

  const dispatchLaunch = (overrideMatchType?: 'RANKED_PVP' | 'CASUAL_ROOM' | 'AI') => {
    const finalMatchType = overrideMatchType || matchType;
    const cfg: PlayLaunchConfig = {
      game: selectedGame,
      matchType: finalMatchType,
      aiLevel: finalMatchType === 'RANKED_PVP' ? 'RANKED_AI' : chosenTier.tcgLevel,
      mobaDifficulty: chosenTier.mobaDiff,
      mobaMode: mobaFormat,
      roomCode: finalMatchType === 'CASUAL_ROOM' ? (joinCodeInput.trim().toUpperCase() || roomCode) : undefined,
      autoBotFill,
      deckId: selectedGame === 'TCG' ? selectedDeckId : undefined,
    };

    if (onLaunchMatch) {
      onLaunchMatch(cfg);
      return;
    }

    // Full backward compatibility with legacy onSelectMode callers
    if (selectedGame === 'MOBA') {
      onSelectMode('MOBA', chosenTier.tcgLevel);
    } else if (finalMatchType === 'RANKED_PVP') {
      onSelectMode('RANKED_TCG', 'RANKED_AI');
    } else if (finalMatchType === 'CASUAL_ROOM' && onOpenMultiplayerLobby) {
      onOpenMultiplayerLobby();
    } else {
      onSelectMode('CASUAL_TCG', chosenTier.tcgLevel);
    }
  };

  // Matchmaking Queue Timer with Auto-Bot Smart Fill
  useEffect(() => {
    if (!isQueuing) {
      setQueueElapsedSec(0);
      return;
    }
    const timer = window.setInterval(() => {
      setQueueElapsedSec((prev) => {
        const next = prev + 1;
        if (autoBotFill && next >= autoBotTimeoutSec) {
          setIsQueuing(false);
          dispatchLaunch('AI');
        }
        return next;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isQueuing, autoBotFill, autoBotTimeoutSec]);

  const handleStartPrimary = () => {
    sound.playUiClick();
    if (matchType === 'RANKED_PVP') {
      setIsQueuing(true);
      return;
    }
    if (matchType === 'CASUAL_ROOM' && onOpenMultiplayerLobby && !onLaunchMatch) {
      onOpenMultiplayerLobby();
      return;
    }
    dispatchLaunch();
  };

  const handleCopyRoomCode = () => {
    sound.playUiClick();
    navigator.clipboard?.writeText(roomCode).catch(() => {});
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 1800);
  };

  return (
    <div className="w-full max-w-7xl mx-auto px-4 py-6 space-y-6 animate-fadeIn">
      {/* Header Banner */}
      <div className="relative rounded-3xl overflow-hidden border border-cyan-500/30 bg-gradient-to-br from-slate-950 via-[#0F172A] to-slate-900 p-6 sm:p-7 shadow-2xl">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_25%_25%,rgba(6,182,212,0.16),transparent_65%)] pointer-events-none" />
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-[11px] font-bold bg-cyan-500/15 text-cyan-300 border border-cyan-500/40 uppercase tracking-wider">
              <Atom className="w-3.5 h-3.5" />
              Trung Tâm Ghép Trận ELEMENTA
            </div>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
              Chọn Đấu Trường &amp; Bắt Đầu Chiến Đấu
            </h1>
            <p className="text-xs sm:text-sm text-slate-300">
              Hai chế độ chuẩn hóa duy nhất: <strong className="text-amber-300">ELEMENTA TCG (8000 LP)</strong> &amp; <strong className="text-cyan-300">ELEMENTA MOBA (3v3 / 5v5)</strong> — liên kết chéo đồng bộ 118 nguyên tố.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {onOpenReplay && (
              <button
                type="button"
                onClick={() => {
                  sound.playUiClick();
                  onOpenReplay();
                }}
                className="px-3.5 py-2 rounded-xl bg-slate-800/90 hover:bg-slate-700 text-amber-200 border border-amber-500/30 text-xs font-bold flex items-center gap-1.5 transition-all"
              >
                <Film className="w-4 h-4 text-amber-400" />
                Xem Lại Trận Đấu
              </button>
            )}
            {onBackToMenu && (
              <button
                type="button"
                onClick={() => {
                  sound.playUiClick();
                  onBackToMenu();
                }}
                className="px-3.5 py-2 rounded-xl bg-slate-800/90 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-bold transition-all"
              >
                ← Về Sảnh
              </button>
            )}
          </div>
        </div>
      </div>

      {/* 2 CORE UNIFIED PILLARS + ROOKIE ACADEMY */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Pillar 1: ELEMENTA TCG */}
        <button
          type="button"
          onClick={() => {
            sound.playUiClick();
            setSelectedGame('TCG');
          }}
          className={`text-left rounded-3xl p-6 border-2 transition-all flex flex-col justify-between gap-4 ${
            selectedGame === 'TCG'
              ? 'bg-gradient-to-br from-amber-950/60 via-slate-900 to-slate-950 border-amber-400 shadow-2xl shadow-amber-500/15 scale-[1.01]'
              : 'bg-slate-900/75 border-slate-800 hover:border-amber-500/40'
          }`}
        >
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-amber-400 to-orange-600 flex items-center justify-center text-slate-950 shadow-lg">
                <Swords className="w-6 h-6" />
              </div>
              <span className="px-2.5 py-1 rounded-full text-[10px] font-mono font-black bg-amber-500/20 text-amber-300 border border-amber-500/40">
                8000 LP • 6 PHA
              </span>
            </div>
            <div>
              <h2 className="text-xl font-black text-white">ELEMENTA TCG</h2>
              <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                Đấu bài chiến thuật 5 Quái Thú + 5 Phép/Bẫy + 1 Môi Trường. 118 nguyên tố, 10 bộ bài mẫu và phản ứng hóa học cân bằng thực chiến.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5 text-[10px] font-mono">
            <span className="px-2 py-0.5 rounded bg-slate-950/80 border border-slate-700 text-amber-200">
              Hạng: {profile.tcgBotRank?.tier || 'BRONZE'} ({profile.tcgBotRank?.mmr || 100} MMR)
            </span>
            <span className="px-2 py-0.5 rounded bg-slate-950/80 border border-slate-700 text-emerald-300">
              AI 4 cấp nhịp chuẩn
            </span>
          </div>
        </button>

        {/* Pillar 2: ELEMENTA MOBA */}
        <button
          type="button"
          onClick={() => {
            sound.playUiClick();
            setSelectedGame('MOBA');
          }}
          className={`text-left rounded-3xl p-6 border-2 transition-all flex flex-col justify-between gap-4 ${
            selectedGame === 'MOBA'
              ? 'bg-gradient-to-br from-cyan-950/60 via-slate-900 to-slate-950 border-cyan-400 shadow-2xl shadow-cyan-500/15 scale-[1.01]'
              : 'bg-slate-900/75 border-slate-800 hover:border-cyan-500/40'
          }`}
        >
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-cyan-400 to-blue-600 flex items-center justify-center text-slate-950 shadow-lg">
                <Flame className="w-6 h-6" />
              </div>
              <span className="px-2.5 py-1 rounded-full text-[10px] font-mono font-black bg-cyan-500/20 text-cyan-300 border border-cyan-500/40">
                3v3 &amp; 5v5
              </span>
            </div>
            <div>
              <h2 className="text-xl font-black text-white">ELEMENTA MOBA</h2>
              <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                Đấu trường thời gian thực 60 FPS: Phá Trụ, Lính, Quái Rừng, Bụi Tàng Hình, cảnh báo chiêu Telegraph và combo nguyên tố liên tướng.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5 text-[10px] font-mono">
            <span className="px-2 py-0.5 rounded bg-slate-950/80 border border-slate-700 text-cyan-200">
              {synergy.heroesUnlockedBySynergy}/{synergy.totalLinkedHeroes} Tướng mở qua TCG
            </span>
            <span className="px-2 py-0.5 rounded bg-slate-950/80 border border-slate-700 text-emerald-300">
              Thông thạo nhận thẻ hiếm
            </span>
          </div>
        </button>

        {/* Pillar 3: HỌC VIỆN TÂN THỦ (Interactive Rookie Academy) */}
        <div className="rounded-3xl p-6 border-2 border-emerald-500/40 bg-gradient-to-br from-emerald-950/50 via-slate-900 to-slate-950 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-emerald-400 to-teal-500 flex items-center justify-center text-slate-950 shadow-lg">
                <GraduationCap className="w-6 h-6" />
              </div>
              <span className="px-2.5 py-1 rounded-full text-[10px] font-mono font-black bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                QUÀ TÂN THỦ
              </span>
            </div>
            <div>
              <h2 className="text-xl font-black text-white">Học Viện Tân Thủ</h2>
              <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                Thực hành trực tiếp 2 học phần tương tác: Đấu Bài TCG từng bước có Spotlight &amp; Thao Trường MOBA né chiêu phá Nhà Chính.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              sound.playUiClick();
              if (onOpenTutorial) {
                onOpenTutorial();
              } else {
                onSelectMode('TUTORIAL');
              }
            }}
            className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-slate-950 font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 shadow-lg transition-all"
          >
            <GraduationCap className="w-4 h-4" />
            Vào Học Viện (+Bộ Bài 40 Lá &amp; 3 Tướng)
          </button>
        </div>
      </div>

      {/* UNIFIED MATCHMAKING CONSOLE */}
      <div className="rounded-3xl bg-slate-900/85 border border-slate-800 p-5 sm:p-6 space-y-5 shadow-2xl">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-4">
          <div>
            <h3 className="text-lg font-black text-white flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-cyan-400" />
              Ghép Trận: {selectedGame === 'TCG' ? 'ELEMENTA TCG (8000 LP)' : 'ELEMENTA MOBA'}
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Chọn thể thức Đấu Xếp Hạng PvP, Tạo Phòng Bạn Bè (mã 6 ký tự) hoặc Đấu Với Máy AI 4 cấp độ.
            </p>
          </div>

          {/* 3 Matchmaking Mode Tabs */}
          <div className="flex flex-wrap gap-1.5">
            {([
              { id: 'AI' as const, label: 'Đấu Với Máy (AI 4 Cấp)', icon: Bot },
              { id: 'RANKED_PVP' as const, label: 'Đấu Xếp Hạng (PvP)', icon: Trophy },
              { id: 'CASUAL_ROOM' as const, label: 'Phòng Bạn Bè (6 Ký Tự)', icon: Users },
            ]).map((tab) => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    sound.playUiClick();
                    setMatchType(tab.id);
                    setIsQueuing(false);
                  }}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 border transition-all ${
                    matchType === tab.id
                      ? 'bg-cyan-500 text-slate-950 border-cyan-300 shadow-lg shadow-cyan-500/20'
                      : 'bg-slate-800 text-slate-300 border-slate-700 hover:bg-slate-700'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Mode-Specific Configuration Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left 7 Cols: Match Configuration */}
          <div className="lg:col-span-7 space-y-4">
            {/* TCG Archetype Deck Picker OR MOBA 3v3/5v5 Format Picker */}
            {selectedGame === 'TCG' ? (
              <div className="space-y-2">
                <label className="text-xs font-bold uppercase tracking-wider text-amber-300 block">
                  Chọn Bộ Bài Ra Trận (10 Bộ Bài Mẫu 40 Lá + Bộ Bài Cá Nhân)
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-52 overflow-y-auto pr-1">
                  {ARCHETYPE_DECKS.map((deck) => (
                    <button
                      key={deck.id}
                      type="button"
                      onClick={() => {
                        sound.playUiClick();
                        setSelectedDeckId(deck.id);
                      }}
                      className={`p-2.5 rounded-xl border text-left transition-all ${
                        selectedDeckId === deck.id
                          ? 'bg-amber-500/15 border-amber-400 shadow'
                          : 'bg-slate-950/70 border-slate-800 hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-extrabold text-white truncate">{deck.name}</span>
                        <span className="text-[10px] font-mono text-amber-300 shrink-0">{deck.difficulty}</span>
                      </div>
                      <div className="text-[10px] font-mono text-emerald-300 truncate mt-0.5">
                        ⚗️ {deck.signatureEquation}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="space-y-2">
                <label className="text-xs font-bold uppercase tracking-wider text-cyan-300 block">
                  Thể Thức Bản Đồ MOBA
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      sound.playUiClick();
                      setMobaFormat('SOLO_AI_3V3');
                    }}
                    className={`p-4 rounded-2xl border text-left transition-all ${
                      mobaFormat === 'SOLO_AI_3V3'
                        ? 'bg-cyan-500/15 border-cyan-400 shadow-lg'
                        : 'bg-slate-950/70 border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    <div className="text-base font-black text-white">3v3 Giao Tranh Nhanh</div>
                    <p className="text-[11px] text-slate-400 mt-1">
                      2 làn đường (Giữa &amp; Dưới) + Rừng Nguyên Tố + Bụi Tàng Hình. Nhịp độ cao, 5–8 phút/trận.
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      sound.playUiClick();
                      setMobaFormat('SOLO_AI_5V5');
                    }}
                    className={`p-4 rounded-2xl border text-left transition-all ${
                      mobaFormat === 'SOLO_AI_5V5'
                        ? 'bg-cyan-500/15 border-cyan-400 shadow-lg'
                        : 'bg-slate-950/70 border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    <div className="text-base font-black text-white">5v5 Thung Lũng Liên Kết</div>
                    <p className="text-[11px] text-slate-400 mt-1">
                      Đủ 3 làn Trên – Giữa – Dưới, hệ thống Trụ, Lính, Quái Rừng, Sông &amp; Nhà Chính Nexus.
                    </p>
                  </button>
                </div>
              </div>
            )}

            {/* Match Type Specific Controls */}
            {matchType === 'AI' && (
              <div className="space-y-2">
                <label className="text-xs font-bold uppercase tracking-wider text-slate-300 block">
                  Cấp Độ AI Thông Minh (4 Cấp)
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {AI_TIERS.map((tier, idx) => (
                    <button
                      key={tier.label}
                      type="button"
                      onClick={() => {
                        sound.playUiClick();
                        setAiTierIdx(idx);
                      }}
                      className={`p-2.5 rounded-xl border text-left transition-all ${
                        aiTierIdx === idx
                          ? 'bg-cyan-500/20 border-cyan-400 text-white'
                          : 'bg-slate-950/70 border-slate-800 text-slate-400 hover:text-white'
                      }`}
                    >
                      <div className="text-xs font-black">{tier.label}</div>
                      <div className="text-[10px] text-slate-400 mt-0.5 leading-snug">{tier.desc}</div>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {matchType === 'CASUAL_ROOM' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-4 rounded-2xl bg-slate-950/80 border border-slate-800">
                <div className="space-y-2">
                  <div className="text-xs font-bold text-cyan-300">Tạo Phòng Bạn Bè (Mã 6 Ký Tự)</div>
                  <div className="flex items-center gap-2">
                    <div className="flex-1 px-3 py-2 rounded-xl bg-slate-900 border border-cyan-500/40 font-mono text-base font-black tracking-widest text-cyan-200 text-center">
                      {roomCode}
                    </div>
                    <button
                      type="button"
                      onClick={handleCopyRoomCode}
                      className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold flex items-center gap-1"
                    >
                      {copiedCode ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => setRoomCode(generateSixCharRoomCode())}
                    className="text-[11px] text-cyan-400 hover:underline font-mono"
                  >
                    Tạo mã phòng mới
                  </button>
                </div>

                <div className="space-y-2">
                  <div className="text-xs font-bold text-amber-300">Hoặc Nhập Mã Phòng Bạn Bè</div>
                  <input
                    type="text"
                    maxLength={6}
                    value={joinCodeInput}
                    onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                    placeholder="VD: NA2H2O"
                    className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 focus:border-amber-400 focus:outline-none font-mono text-sm uppercase tracking-widest text-white"
                  />
                  <p className="text-[11px] text-slate-400">
                    Mời bạn bè nhập đúng mã 6 ký tự để vào phòng thi đấu trực tuyến.
                  </p>
                </div>
              </div>
            )}

            {matchType === 'RANKED_PVP' && (
              <div className="p-4 rounded-2xl bg-slate-950/80 border border-rose-500/30 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-black text-rose-300 uppercase">
                      Hàng Chờ Xếp Hạng Trực Tuyến (PvP WebSocket)
                    </div>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Ghép đối thủ tương đương MMR. Kích hoạt tự ghép Bot thông minh nếu không muốn chờ lâu.
                    </p>
                  </div>
                  <span className="px-2.5 py-1 rounded-lg bg-rose-500/15 border border-rose-500/30 font-mono text-xs font-bold text-rose-200">
                    MMR: {selectedGame === 'TCG' ? profile.tcgBotRank?.mmr || 100 : profile.mobaBotRank?.mmr || 100}
                  </span>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-800">
                  <label className="flex items-center gap-2 text-xs text-slate-200 font-bold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={autoBotFill}
                      onChange={(e) => setAutoBotFill(e.target.checked)}
                      className="rounded border-slate-600 bg-slate-800 text-cyan-500"
                    />
                    Tự ghép Bot thông minh sau thời gian chờ
                  </label>

                  {autoBotFill && (
                    <div className="flex items-center gap-1 text-xs font-mono">
                      <Clock className="w-3.5 h-3.5 text-cyan-400" />
                      {([15, 30, 45] as const).map((sec) => (
                        <button
                          key={sec}
                          type="button"
                          onClick={() => setAutoBotTimeoutSec(sec)}
                          className={`px-2 py-0.5 rounded font-bold ${
                            autoBotTimeoutSec === sec
                              ? 'bg-cyan-500 text-slate-950'
                              : 'bg-slate-800 text-slate-400 hover:text-white'
                          }`}
                        >
                          {sec}s
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Right 5 Cols: Launch Summary & Action */}
          <div className="lg:col-span-5 rounded-2xl bg-slate-950/90 border border-slate-800 p-5 flex flex-col justify-between gap-4">
            <div className="space-y-3">
              <div className="text-xs font-black uppercase tracking-wider text-cyan-300 flex items-center gap-1.5">
                <Shield className="w-4 h-4" />
                Tóm Tắt Trận Đấu
              </div>

              <div className="space-y-2 text-xs">
                <div className="flex justify-between py-1.5 border-b border-slate-800">
                  <span className="text-slate-400">Chế độ:</span>
                  <span className="font-bold text-white">
                    {selectedGame === 'TCG' ? 'ELEMENTA TCG (8000 LP)' : `ELEMENTA MOBA (${mobaFormat === 'SOLO_AI_3V3' ? '3v3' : '5v5'})`}
                  </span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-slate-800">
                  <span className="text-slate-400">Thể thức:</span>
                  <span className="font-bold text-cyan-300">
                    {matchType === 'AI'
                      ? `Đấu Với Máy — ${chosenTier.label}`
                      : matchType === 'RANKED_PVP'
                        ? 'Đấu Xếp Hạng (PvP)'
                        : `Phòng Bạn Bè (${joinCodeInput.trim() || roomCode})`}
                  </span>
                </div>
                {selectedGame === 'TCG' && (
                  <div className="py-1.5 border-b border-slate-800 space-y-1">
                    <div className="flex justify-between">
                      <span className="text-slate-400">Bộ bài chọn:</span>
                      <span className="font-bold text-amber-300">{chosenDeck.name}</span>
                    </div>
                    <p className="text-[11px] text-slate-400 leading-snug">{chosenDeck.strategyTipVi}</p>
                  </div>
                )}
                <div className="flex justify-between py-1.5">
                  <span className="text-slate-400">Bảo vệ trận đấu (Battle Guard):</span>
                  <span className="font-bold text-emerald-400">Tự động lưu &amp; F5 Kết nối lại</span>
                </div>
              </div>
            </div>

            {isQueuing ? (
              <div className="space-y-3">
                <div className="p-3.5 rounded-xl bg-cyan-950/50 border border-cyan-500/40 flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <Loader2 className="w-5 h-5 text-cyan-400 animate-spin" />
                    <div>
                      <div className="text-xs font-black text-white">Đang tìm đối thủ... ({queueElapsedSec}s)</div>
                      <div className="text-[10px] text-cyan-300">
                        {autoBotFill
                          ? `Tự động ghép Bot thông minh sau ${Math.max(0, autoBotTimeoutSec - queueElapsedSec)}s`
                          : 'Đang chờ người chơi trực tuyến...'}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsQueuing(false)}
                    className="p-1.5 rounded-lg bg-slate-800 hover:bg-rose-500/20 text-slate-300 hover:text-rose-300"
                    title="Hủy tìm trận"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setIsQueuing(false);
                    dispatchLaunch('AI');
                  }}
                  className="w-full py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs uppercase"
                >
                  Vào Trận Ngay Với Bot Thông Minh
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={handleStartPrimary}
                className="w-full py-3.5 px-5 rounded-2xl bg-gradient-to-r from-cyan-500 via-sky-500 to-indigo-600 hover:from-cyan-400 hover:to-indigo-500 text-white font-black text-sm uppercase tracking-wider flex items-center justify-center gap-2 shadow-xl shadow-cyan-500/25 transition-all hover:scale-[1.01] active:scale-[0.99]"
              >
                <Play className="w-5 h-5 fill-current" />
                {matchType === 'RANKED_PVP'
                  ? 'Bắt Đầu Ghép Trận Xếp Hạng'
                  : matchType === 'CASUAL_ROOM'
                    ? 'Vào Phòng Bạn Bè'
                    : 'Vào Đấu Trường Ngay'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
