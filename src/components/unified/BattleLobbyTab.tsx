// src/components/unified/BattleLobbyTab.tsx
// Consolidated Default Home Hub (/play — Sảnh Chiến Đấu)
// Displays 2 clear core mode cards (TCG with 3 sub-modes & MOBA with 2 sub-modes) + 1 prominent Quick Play CTA.

import React, { useMemo, useState } from 'react';
import { PlayerProfile } from '../../domain/types';
import type { PublicUser } from '../../services/rustApiClient';
import { HEROES_CATALOG } from '../../game/data/heroesData';
import { sound } from '../../audio/soundEngine';
import {
  applyComboPreset,
  BUILTIN_COMBO_PRESETS,
  getActiveComboLoadout,
  subscribeComboLoadout,
  type ComboLoadout,
} from '../../vfx/loadoutPresets';
import { PHASE2_SKINS_54 } from '../../data/phase2/skinsCatalog50';
import { PHASE2_CARDBACKS_54 } from '../../data/phase2/arenasAndCardBacks50';
import { applyPhase2Theme } from '../../data/phase2/themesCatalog50';
import { adaptiveAudio } from '../../vfx/soundManagerV4';
import { triggerGlobalSystemVfx } from '../vfx/GlobalSystemVfxLayer';
import {
  Swords,
  Flame,
  Play,
  Trophy,
  Mountain,
  Zap,
  Shield,
  Clock,
  CheckCircle2,
  Atom,
  Sparkles,
  Layers,
  Gauge,
} from 'lucide-react';

export type TcgSubMode = 'NORMAL' | 'TOWER' | 'RANKED';
export type MobaSubMode = 'QUICK_3MIN' | 'TACTICAL';

export interface LobbyLaunchRequest {
  game: 'TCG' | 'MOBA';
  tcgSubMode?: TcgSubMode;
  towerFloor?: number;
  mobaSubMode?: MobaSubMode;
  heroId?: string;
}

export interface BattleLobbyTabProps {
  profile: PlayerProfile;
  rustUser: PublicUser | null;
  selectedHeroId: string;
  onSelectHeroId: (heroId: string) => void;
  onLaunchMatch: (req: LobbyLaunchRequest) => void;
  onNavigateDeck: () => void;
  onNavigateRewards: () => void;
  onOpenGraphics?: () => void;
  onOpenVfxVault?: () => void;
}

export const BattleLobbyTab: React.FC<BattleLobbyTabProps> = ({
  profile,
  rustUser,
  selectedHeroId,
  onSelectHeroId,
  onLaunchMatch,
  onNavigateDeck,
  onNavigateRewards,
  onOpenGraphics,
  onOpenVfxVault,
}) => {
  const [focusedGame, setFocusedGame] = useState<'TCG' | 'MOBA'>('TCG');
  const [tcgSubMode, setTcgSubMode] = useState<TcgSubMode>('NORMAL');
  const [towerFloor, setTowerFloor] = useState<number>(() =>
    Math.min(15, Math.max(1, rustUser?.tower_floor ?? 1)),
  );
  const [mobaSubMode, setMobaSubMode] = useState<MobaSubMode>('QUICK_3MIN');
  const [loadout, setLoadout] = useState<ComboLoadout>(() => getActiveComboLoadout());
  const [stageTilt, setStageTilt] = useState({ rx: 0, ry: 0 });

  React.useEffect(() => {
    return subscribeComboLoadout((l) => setLoadout(l));
  }, []);

  const equippedSkin = useMemo(
    () => PHASE2_SKINS_54.find((s) => s.id === loadout.heroSkinId) ?? PHASE2_SKINS_54[0],
    [loadout.heroSkinId],
  );
  const equippedCardBack = useMemo(
    () => PHASE2_CARDBACKS_54.find((c) => c.id === loadout.cardBackId) ?? PHASE2_CARDBACKS_54[0],
    [loadout.cardBackId],
  );

  const unlockedHeroSet = useMemo(() => {
    const base = new Set<string>(
      profile.unlockedHeroes && profile.unlockedHeroes.length > 0
        ? profile.unlockedHeroes
        : ['hero_na_brawler', 'hero_fe_warden', 'hero_h_scout'],
    );
    if (rustUser?.unlocked_heroes) {
      for (const h of rustUser.unlocked_heroes) base.add(h);
    }
    return base;
  }, [profile.unlockedHeroes, rustUser?.unlocked_heroes]);

  const selectableHeroes = useMemo(() => {
    const unlocked = HEROES_CATALOG.filter((h) => unlockedHeroSet.has(h.id));
    return unlocked.length > 0 ? unlocked : HEROES_CATALOG.slice(0, 3);
  }, [unlockedHeroSet]);

  const activeHero =
    selectableHeroes.find((h) => h.id === selectedHeroId) ?? selectableHeroes[0];

  const wins = rustUser ? rustUser.wins : profile.stats.battlesWon;
  const rankTier = rustUser?.rank_tier || profile.tcgBotRank?.tier || 'Đồng (Cu-29)';
  const rankMmr = rustUser?.rank_mmr ?? profile.tcgBotRank?.mmr ?? 1000;
  const bestFloor = rustUser?.tower_best_floor ?? 0;
  const unlockedElementsCount =
    rustUser?.unlocked_elements?.length ?? profile.unlockedElementZ?.length ?? 15;

  const handleQuickPlay = () => {
    sound.playUiClick();
    if (focusedGame === 'TCG') {
      onLaunchMatch({
        game: 'TCG',
        tcgSubMode,
        towerFloor,
      });
    } else {
      onLaunchMatch({
        game: 'MOBA',
        mobaSubMode,
        heroId: activeHero.id,
      });
    }
  };

  const quickPlayLabel =
    focusedGame === 'TCG'
      ? `Vào Trận Nhanh • TCG (${
          tcgSubMode === 'NORMAL'
            ? 'Đấu Thường'
            : tcgSubMode === 'TOWER'
              ? `Tháp Tầng ${towerFloor}`
              : 'Xếp Hạng'
        })`
      : `Vào Trận Nhanh • MOBA (${
          mobaSubMode === 'QUICK_3MIN' ? 'Thực Chiến 3 Phút' : 'Đấu Trường Chiến Thuật'
        })`;

  return (
    <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-8 animate-fadeIn">
      {/* =====================================================================
          HERO BANNER + PROMINENT QUICK PLAY CTA
          ===================================================================== */}
      <section className="rounded-2xl border border-slate-800 bg-gradient-to-br from-slate-900 via-slate-900 to-slate-950 p-6 sm:p-8 shadow-2xl space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-3 max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-cyan-500/15 border border-cyan-400/40 text-cyan-200 text-sm font-semibold">
              <Sparkles className="w-4 h-4 text-cyan-300" />
              <span>Đấu Trường Nguyên Tố Hóa Học • Dễ Hiểu Trong 30 Giây</span>
            </div>

            <h1 className="text-3xl sm:text-4xl font-black text-white tracking-tight">
              Sảnh Chiến Đấu ELEMENTA
            </h1>

            <p className="text-base text-slate-300 leading-relaxed">
              Chọn chế độ <strong className="text-amber-300">Đấu Bài TCG</strong> hoặc{' '}
              <strong className="text-cyan-300">Đấu Trường MOBA</strong> bên dưới, kết hợp phản ứng
              hóa học để tạo combo và nhận thưởng ELC / ATM sau mỗi trận.
            </p>
          </div>

          {/* INTERACTIVE 3D/2.5D CENTRAL HERO & SIGNATURE CARD SHOWCASE STAGE */}
          <div
            onMouseMove={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              const nx = (e.clientX - rect.left) / rect.width - 0.5;
              const ny = (e.clientY - rect.top) / rect.height - 0.5;
              setStageTilt({ rx: -ny * 16, ry: nx * 20 });
            }}
            onMouseLeave={() => setStageTilt({ rx: 0, ry: 0 })}
            onClick={(e) => {
              sound.playUiClick();
              triggerGlobalSystemVfx(equippedSkin.skillVfxId, e.clientX, e.clientY, 1.05);
            }}
            title="Di chuột xoay 3D · Click để thử hiệu ứng kỹ năng trang bị!"
            className="relative flex-1 min-w-[260px] max-w-[360px] h-[205px] rounded-2xl border border-slate-700/80 overflow-hidden cursor-pointer select-none flex items-center justify-center mx-auto lg:mx-0"
            style={{
              background: `radial-gradient(circle at 50% 45%, ${equippedSkin.accentHex}33 0%, #050814 72%)`,
              boxShadow: `inset 0 0 42px ${equippedSkin.accentHex}26`,
            }}
          >
            {/* Rotating Atomic & Draconic Rings */}
            <div
              className="pointer-events-none absolute w-44 h-44 rounded-full border border-dashed opacity-45 animate-spin"
              style={{ borderColor: equippedSkin.accentHex, animationDuration: '16s' }}
            />
            <div
              className="pointer-events-none absolute w-56 h-56 rounded-full border opacity-25 animate-spin"
              style={{
                borderColor: equippedSkin.secondaryHex,
                animationDuration: '24s',
                animationDirection: 'reverse',
              }}
            />

            {/* 3D Tilt Centerpiece: Equipped Hero Skin + Signature Card Back */}
            <div
              className="relative z-10 flex items-center gap-4 transition-transform duration-150 ease-out px-4"
              style={{
                transform: `perspective(850px) rotateX(${stageTilt.rx}deg) rotateY(${stageTilt.ry}deg)`,
              }}
            >
              <div
                className="w-24 h-24 rounded-2xl border-2 bg-slate-950/85 backdrop-blur-md flex flex-col items-center justify-center shadow-2xl shrink-0"
                style={{
                  borderColor: equippedSkin.accentHex,
                  boxShadow: `0 0 28px ${equippedSkin.accentHex}55`,
                }}
              >
                <span className="text-3xl font-black" style={{ color: equippedSkin.accentHex }}>
                  {equippedSkin.heroSymbol}
                </span>
                <span className="text-[11px] font-extrabold text-amber-200">
                  Bậc {equippedSkin.tierBadge}
                </span>
              </div>

              <div
                className="w-20 h-28 rounded-xl border-2 flex flex-col items-center justify-center shadow-2xl shrink-0"
                style={{
                  background: equippedCardBack.gradientCss,
                  borderColor: equippedCardBack.accentHex,
                }}
              >
                <span className="text-2xl">{equippedCardBack.emblemSymbol}</span>
                <span className="text-[9px] font-extrabold uppercase tracking-wider text-white/85 mt-1">
                  3D FOIL
                </span>
              </div>
            </div>

            <div className="pointer-events-none absolute bottom-2 inset-x-3 flex items-center justify-between text-[11px] font-bold">
              <span className="text-white truncate max-w-[180px]">{equippedSkin.nameVi}</span>
              <span className="text-cyan-300 shrink-0">Click thử VFX ✨</span>
            </div>
          </div>

          {/* Most Prominent Quick Play CTA on Screen */}
          <div className="flex flex-col items-stretch sm:items-end gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleQuickPlay}
              data-testid="quick-play-cta"
              className="min-h-[56px] px-7 py-3.5 rounded-2xl bg-gradient-to-r from-cyan-400 via-sky-400 to-emerald-400 hover:brightness-110 text-slate-950 text-lg font-black shadow-xl shadow-cyan-500/25 flex items-center justify-center gap-3 transition"
            >
              <Play className="w-6 h-6 fill-current shrink-0" />
              <span>Vào Trận Nhanh</span>
            </button>
            <span className="text-sm text-slate-300 font-medium text-center sm:text-right">
              {quickPlayLabel}
            </span>
            <div className="flex items-center justify-center sm:justify-end gap-2 pt-1">
              {onOpenGraphics && (
                <button
                  type="button"
                  onClick={() => {
                    sound.playUiClick();
                    onOpenGraphics();
                  }}
                  className="min-h-[38px] px-3 rounded-xl bg-slate-950/90 hover:bg-slate-800 border border-slate-700 text-emerald-300 text-xs font-extrabold inline-flex items-center gap-1.5 transition"
                >
                  <Gauge className="w-4 h-4" /> Đồ Họa 4 Mức
                </button>
              )}
              {onOpenVfxVault && (
                <button
                  type="button"
                  onClick={() => {
                    sound.playUiClick();
                    onOpenVfxVault();
                  }}
                  className="min-h-[38px] px-3 rounded-xl bg-fuchsia-500/15 hover:bg-fuchsia-500/25 border border-fuchsia-400/50 text-fuchsia-200 text-xs font-extrabold inline-flex items-center gap-1.5 transition"
                >
                  <Sparkles className="w-4 h-4" /> Kho 530+ VFX
                </button>
              )}
            </div>
          </div>
        </div>

        {/* 1-Click Combo Loadout Preset Strip */}
        <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-slate-800/80">
          <span className="text-xs font-extrabold uppercase tracking-wider text-slate-400 mr-1">
            Combo Loadout 1-Click:
          </span>
          {BUILTIN_COMBO_PRESETS.map((preset) => {
            const active = loadout.id === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={(e) => {
                  sound.playUiClick();
                  applyComboPreset(preset);
                  applyPhase2Theme(preset.themeId);
                  adaptiveAudio.setLobbyTrack(preset.bgmId, false);
                  triggerGlobalSystemVfx(preset.explosionFxId, e.clientX, e.clientY, 0.9);
                }}
                className={`px-3 py-1.5 rounded-xl border text-xs font-extrabold inline-flex items-center gap-1.5 transition ${
                  active
                    ? 'bg-white text-slate-950 border-white shadow'
                    : 'bg-slate-950/80 text-slate-300 border-slate-700 hover:border-slate-500 hover:text-white'
                }`}
              >
                <span
                  className="w-2.5 h-2.5 rounded-full"
                  style={{ backgroundColor: preset.accentHex }}
                />
                <span>{preset.nameVi}</span>
              </button>
            );
          })}
        </div>

        {/* Compact Status Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-4 border-t border-slate-800">
          <div className="rounded-xl bg-slate-950/80 border border-slate-800 px-4 py-3">
            <div className="text-sm text-slate-400 font-medium">Xếp Hạng</div>
            <div className="text-base font-bold text-amber-300 mt-0.5 truncate">
              {rankTier} ({rankMmr})
            </div>
          </div>
          <div className="rounded-xl bg-slate-950/80 border border-slate-800 px-4 py-3">
            <div className="text-sm text-slate-400 font-medium">Trận Thắng</div>
            <div className="text-base font-bold text-emerald-300 mt-0.5">{wins} trận</div>
          </div>
          <div className="rounded-xl bg-slate-950/80 border border-slate-800 px-4 py-3">
            <div className="text-sm text-slate-400 font-medium">Tháp 15 Tầng</div>
            <div className="text-base font-bold text-cyan-300 mt-0.5">
              Cao nhất: Tầng {bestFloor}/15
            </div>
          </div>
          <div className="rounded-xl bg-slate-950/80 border border-slate-800 px-4 py-3">
            <div className="text-sm text-slate-400 font-medium">Nguyên Tố Dùng Chung</div>
            <div className="text-base font-bold text-white mt-0.5">
              {unlockedElementsCount} / 118 nguyên tố
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          EXACTLY 2 LARGE CORE MODE CARDS WITH INLINE SUB-MODES
          ===================================================================== */}
      <section
        aria-label="Chọn chế độ chiến đấu"
        className="grid grid-cols-1 lg:grid-cols-2 gap-6"
      >
        {/* CARD 1: ĐẤU BÀI TCG */}
        <div
          onClick={() => setFocusedGame('TCG')}
          className={`rounded-2xl border-2 p-6 sm:p-7 bg-slate-900/95 flex flex-col justify-between gap-6 shadow-xl transition cursor-pointer ${
            focusedGame === 'TCG'
              ? 'border-amber-400 shadow-amber-500/15'
              : 'border-slate-800 hover:border-amber-500/50'
          }`}
        >
          <div className="space-y-5">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <div className="w-14 h-14 rounded-2xl bg-amber-500/20 border border-amber-400/45 text-amber-300 flex items-center justify-center shrink-0">
                  <Swords className="w-7 h-7" />
                </div>
                <div>
                  <span className="inline-block text-sm font-mono font-bold text-amber-300 uppercase">
                    Đánh Theo Lượt • 4000 LP
                  </span>
                  <h2 className="text-2xl font-extrabold text-white">Đấu Bài TCG</h2>
                </div>
              </div>
              {focusedGame === 'TCG' && (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/20 border border-amber-400/50 text-amber-200 text-sm font-bold shrink-0">
                  <CheckCircle2 className="w-4 h-4" />
                  Đang Chọn
                </span>
              )}
            </div>

            <p className="text-base text-slate-200 leading-relaxed">
              Triệu hồi tối đa 5 nguyên tố bằng Năng Lượng Mol tự hồi (+1 mỗi lượt). Khi có cặp
              phản ứng hóa học hợp lệ, nút <strong className="text-amber-300">Kích Hoạt Phản Ứng</strong> sẽ
              tự động phát sáng!
            </p>

            {/* 3 TCG Sub-Modes */}
            <div className="space-y-2.5">
              <div className="text-sm font-bold uppercase tracking-wide text-slate-300">
                Chọn Kiểu Chơi TCG
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {(
                  [
                    {
                      id: 'NORMAL' as const,
                      label: 'Đấu Thường',
                      desc: 'Thử bộ bài & phản ứng',
                      icon: <Zap className="w-4 h-4" />,
                    },
                    {
                      id: 'TOWER' as const,
                      label: 'Leo Tháp 15 Tầng',
                      desc: 'Vượt ải Boss nguyên tố',
                      icon: <Mountain className="w-4 h-4" />,
                    },
                    {
                      id: 'RANKED' as const,
                      label: 'Xếp Hạng',
                      desc: 'Đua MMR & thưởng lớn',
                      icon: <Trophy className="w-4 h-4" />,
                    },
                  ] as const
                ).map((sub) => {
                  const active = tcgSubMode === sub.id;
                  return (
                    <button
                      key={sub.id}
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        sound.playUiClick();
                        setFocusedGame('TCG');
                        setTcgSubMode(sub.id);
                      }}
                      className={`min-h-[60px] p-3 rounded-xl border text-left transition flex flex-col justify-center gap-1 ${
                        active
                          ? 'bg-amber-500/20 border-amber-400 text-white'
                          : 'bg-slate-950/70 border-slate-800 text-slate-300 hover:border-slate-600 hover:text-white'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 text-sm font-bold">
                        <span className={active ? 'text-amber-300' : 'text-slate-400'}>
                          {sub.icon}
                        </span>
                        <span>{sub.label}</span>
                      </div>
                      <span className="text-sm text-slate-400 leading-snug">{sub.desc}</span>
                    </button>
                  );
                })}
              </div>

              {/* Tower Floor Picker when TOWER sub-mode is active */}
              {tcgSubMode === 'TOWER' && (
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="p-3.5 rounded-xl bg-slate-950/90 border border-amber-500/35 flex flex-wrap items-center justify-between gap-3"
                >
                  <span className="text-sm font-semibold text-amber-200">
                    Chọn Tầng Tháp (1 – 15):
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setTowerFloor((f) => Math.max(1, f - 1))}
                      className="min-h-[44px] min-w-[44px] rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-white font-bold text-base"
                    >
                      -
                    </button>
                    <span className="min-w-[84px] text-center font-mono text-base font-extrabold text-amber-300">
                      Tầng {towerFloor}
                    </span>
                    <button
                      type="button"
                      onClick={() => setTowerFloor((f) => Math.min(15, f + 1))}
                      className="min-h-[44px] min-w-[44px] rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-white font-bold text-base"
                    >
                      +
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          <button
            type="button"
            data-testid="launch-tcg-btn"
            onClick={(e) => {
              e.stopPropagation();
              sound.playUiClick();
              onLaunchMatch({ game: 'TCG', tcgSubMode, towerFloor });
            }}
            className="w-full min-h-[52px] px-5 py-3 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 hover:brightness-110 text-slate-950 text-base font-extrabold flex items-center justify-center gap-2.5 shadow-lg shadow-amber-500/20 transition"
          >
            <Swords className="w-5 h-5" />
            <span>
              Vào Trận Đấu Bài TCG (
              {tcgSubMode === 'NORMAL'
                ? 'Đấu Thường'
                : tcgSubMode === 'TOWER'
                  ? `Tháp Tầng ${towerFloor}`
                  : 'Xếp Hạng'}
              )
            </span>
          </button>
        </div>

        {/* CARD 2: ĐẤU TRƯỜNG MOBA */}
        <div
          onClick={() => setFocusedGame('MOBA')}
          className={`rounded-2xl border-2 p-6 sm:p-7 bg-slate-900/95 flex flex-col justify-between gap-6 shadow-xl transition cursor-pointer ${
            focusedGame === 'MOBA'
              ? 'border-cyan-400 shadow-cyan-500/15'
              : 'border-slate-800 hover:border-cyan-500/50'
          }`}
        >
          <div className="space-y-5">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <div className="w-14 h-14 rounded-2xl bg-cyan-500/20 border border-cyan-400/45 text-cyan-300 flex items-center justify-center shrink-0">
                  <Flame className="w-7 h-7" />
                </div>
                <div>
                  <span className="inline-block text-sm font-mono font-bold text-cyan-300 uppercase">
                    Hành Động 60FPS • Q / W / E / R / Space
                  </span>
                  <h2 className="text-2xl font-extrabold text-white">Đấu Trường MOBA</h2>
                </div>
              </div>
              {focusedGame === 'MOBA' && (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-cyan-500/20 border border-cyan-400/50 text-cyan-200 text-sm font-bold shrink-0">
                  <CheckCircle2 className="w-4 h-4" />
                  Đang Chọn
                </span>
              )}
            </div>

            <p className="text-base text-slate-200 leading-relaxed">
              Điều khiển Tướng Nguyên Tố chiến đấu mượt 60FPS với giao diện tinh gọn: 3 kỹ năng
              chính, 1 nút Đánh Thường và 1 nút <strong className="text-cyan-300">Phản Ứng Đặc Biệt</strong>.
            </p>

            {/* 2 MOBA Sub-Modes */}
            <div className="space-y-2.5">
              <div className="text-sm font-bold uppercase tracking-wide text-slate-300">
                Chọn Kiểu Chơi MOBA
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {(
                  [
                    {
                      id: 'QUICK_3MIN' as const,
                      label: 'Thực Chiến Nhanh 3 Phút',
                      desc: 'Đồng hồ 03:00 • Giao tranh 3v3 tốc độ cao',
                      icon: <Clock className="w-4 h-4" />,
                    },
                    {
                      id: 'TACTICAL' as const,
                      label: 'Đấu Trường Chiến Thuật',
                      desc: 'Bản đồ 5v5 đầy đủ 3 làn, trụ & Nhà Chính',
                      icon: <Shield className="w-4 h-4" />,
                    },
                  ] as const
                ).map((sub) => {
                  const active = mobaSubMode === sub.id;
                  return (
                    <button
                      key={sub.id}
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        sound.playUiClick();
                        setFocusedGame('MOBA');
                        setMobaSubMode(sub.id);
                      }}
                      className={`min-h-[68px] p-3.5 rounded-xl border text-left transition flex flex-col justify-center gap-1 ${
                        active
                          ? 'bg-cyan-500/20 border-cyan-400 text-white'
                          : 'bg-slate-950/70 border-slate-800 text-slate-300 hover:border-slate-600 hover:text-white'
                      }`}
                    >
                      <div className="flex items-center gap-2 text-base font-bold">
                        <span className={active ? 'text-cyan-300' : 'text-slate-400'}>
                          {sub.icon}
                        </span>
                        <span>{sub.label}</span>
                      </div>
                      <span className="text-sm text-slate-400 leading-snug">{sub.desc}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Quick Hero Picker */}
            <div className="space-y-2" onClick={(e) => e.stopPropagation()}>
              <div className="flex items-center justify-between text-sm">
                <span className="font-bold text-slate-300">
                  Tướng Xuất Trận:{' '}
                  <strong className="text-cyan-300">{activeHero.name_vi}</strong>
                </span>
                <button
                  type="button"
                  onClick={onNavigateDeck}
                  className="text-cyan-300 hover:text-cyan-200 font-semibold underline underline-offset-4"
                >
                  Đổi / Mở khóa tướng
                </button>
              </div>
              <div className="flex flex-wrap gap-2">
                {selectableHeroes.slice(0, 6).map((hero) => {
                  const isSel = hero.id === activeHero.id;
                  return (
                    <button
                      key={hero.id}
                      type="button"
                      onClick={() => {
                        sound.playUiClick();
                        setFocusedGame('MOBA');
                        onSelectHeroId(hero.id);
                      }}
                      className={`min-h-[44px] px-3.5 py-2 rounded-xl border text-sm font-bold flex items-center gap-2 transition ${
                        isSel
                          ? 'bg-cyan-500/20 border-cyan-400 text-white'
                          : 'bg-slate-950/70 border-slate-800 text-slate-300 hover:border-slate-600'
                      }`}
                    >
                      <span
                        className="w-7 h-7 rounded-lg flex items-center justify-center font-mono font-black text-slate-950 text-sm shrink-0"
                        style={{ backgroundColor: hero.colorTheme }}
                      >
                        {hero.symbol}
                      </span>
                      <span>{hero.name_vi.split('—')[0].trim()}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <button
            type="button"
            data-testid="launch-moba-btn"
            onClick={(e) => {
              e.stopPropagation();
              sound.playUiClick();
              onLaunchMatch({
                game: 'MOBA',
                mobaSubMode,
                heroId: activeHero.id,
              });
            }}
            className="w-full min-h-[52px] px-5 py-3 rounded-xl bg-gradient-to-r from-cyan-400 to-sky-500 hover:brightness-110 text-slate-950 text-base font-extrabold flex items-center justify-center gap-2.5 shadow-lg shadow-cyan-500/20 transition"
          >
            <Flame className="w-5 h-5" />
            <span>
              Vào Đấu Trường MOBA (
              {mobaSubMode === 'QUICK_3MIN' ? 'Thực Chiến 3 Phút' : 'Đấu Trường Chiến Thuật'})
            </span>
          </button>
        </div>
      </section>

      {/* =====================================================================
          COMPACT QUICK LINKS TO DECK & REWARDS (NO EXTRA NAV CLUTTER)
          ===================================================================== */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <button
          type="button"
          onClick={() => {
            sound.playUiClick();
            onNavigateDeck();
          }}
          className="min-h-[72px] p-5 rounded-2xl border border-slate-800 bg-slate-900/80 hover:border-cyan-400/50 flex items-center justify-between gap-4 text-left transition"
        >
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-emerald-500/15 border border-emerald-400/35 text-emerald-300 flex items-center justify-center shrink-0">
              <Layers className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-white">Tùy Chỉnh Bộ Bài &amp; Tướng</h3>
              <p className="text-sm text-slate-300">
                Quản lý bộ bài TCG và mở khóa Tướng MOBA dùng chung tiến độ nguyên tố.
              </p>
            </div>
          </div>
          <Atom className="w-5 h-5 text-emerald-300 shrink-0" />
        </button>

        <button
          type="button"
          onClick={() => {
            sound.playUiClick();
            onNavigateRewards();
          }}
          className="min-h-[72px] p-5 rounded-2xl border border-slate-800 bg-slate-900/80 hover:border-amber-400/50 flex items-center justify-between gap-4 text-left transition"
        >
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-amber-500/15 border border-amber-400/35 text-amber-300 flex items-center justify-center shrink-0">
              <Trophy className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-white">Cửa Hàng, Nhiệm Vụ &amp; Sự Kiện</h3>
              <p className="text-sm text-slate-300">
                Điểm danh nhận ELC/ATM, mở gói thẻ nguyên tố và tham gia sự kiện mùa.
              </p>
            </div>
          </div>
          <Sparkles className="w-5 h-5 text-amber-300 shrink-0" />
        </button>
      </section>
    </div>
  );
};
