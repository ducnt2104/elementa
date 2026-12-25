// src/components/unified/DeckAndHeroesTab.tsx
// Consolidated Tab 2 (/deck — Bộ Bài & Tướng):
// Combines TCG Deck Builder + MOBA Heroes & Skills with shared elemental progression.

import React, { useMemo, useState } from 'react';
import { PlayerProfile, DuelDeckConfig } from '../../domain/types';
import type { PublicUser } from '../../services/rustApiClient';
import { TacticalDeckBuilderTab } from '../deck/TacticalDeckBuilderTab';
import { HEROES_CATALOG } from '../../game/data/heroesData';
import { evaluateCrossModeSynergy } from '../../domain/crossModeSynergy';
import { UNIFIED_ECONOMY_PRICES } from '../../domain/currencySystem';
import { sound } from '../../audio/soundEngine';
import {
  Layers,
  Flame,
  CheckCircle2,
  Lock,
  Sparkles,
  Sword,
  Shield,
  Zap,
  Atom,
} from 'lucide-react';

export interface DeckAndHeroesTabProps {
  profile: PlayerProfile;
  rustUser: PublicUser | null;
  selectedHeroId: string;
  onSelectHeroId: (heroId: string) => void;
  onSaveDeck: (deck: DuelDeckConfig) => void;
  onUpdateProfile: (updater: (prev: PlayerProfile) => PlayerProfile) => void;
  onLaunchMobaWithHero: (heroId: string) => void;
}

const HERO_UNLOCK_COST = UNIFIED_ECONOMY_PRICES.HERO_UNLOCK_ELC;

export const DeckAndHeroesTab: React.FC<DeckAndHeroesTabProps> = ({
  profile,
  rustUser,
  selectedHeroId,
  onSelectHeroId,
  onSaveDeck,
  onUpdateProfile,
  onLaunchMobaWithHero,
}) => {
  const [subTab, setSubTab] = useState<'TCG_DECK' | 'MOBA_HEROES'>('TCG_DECK');
  const [inspectHeroId, setInspectHeroId] = useState<string>(selectedHeroId || HEROES_CATALOG[0].id);
  const [feedback, setFeedback] = useState<{ ok: boolean; msg: string } | null>(null);

  const synergy = useMemo(() => evaluateCrossModeSynergy(profile), [profile]);

  const unlockedHeroSet = useMemo(() => {
    const set = new Set<string>(
      profile.unlockedHeroes && profile.unlockedHeroes.length > 0
        ? profile.unlockedHeroes
        : ['hero_na_brawler', 'hero_fe_warden', 'hero_h_scout'],
    );
    if (rustUser?.unlocked_heroes) {
      for (const h of rustUser.unlocked_heroes) set.add(h);
    }
    return set;
  }, [profile.unlockedHeroes, rustUser?.unlocked_heroes]);

  const inspectedHero =
    HEROES_CATALOG.find((h) => h.id === inspectHeroId) ?? HEROES_CATALOG[0];
  const isInspectedOwned = unlockedHeroSet.has(inspectedHero.id);

  const handleUnlockHero = (heroId: string, heroName: string, symbol: string) => {
    sound.playUiClick();
    if (unlockedHeroSet.has(heroId)) return;
    if (profile.knowledgeTokens < HERO_UNLOCK_COST) {
      setFeedback({
        ok: false,
        msg: `Cần ${HERO_UNLOCK_COST} ELC để mở khóa ${heroName} (Hiện có: ${profile.knowledgeTokens.toLocaleString('vi-VN')} ELC).`,
      });
      return;
    }

    onUpdateProfile((prev) => ({
      ...prev,
      knowledgeTokens: prev.knowledgeTokens - HERO_UNLOCK_COST,
      unlockedHeroes: Array.from(new Set([...(prev.unlockedHeroes || []), heroId])),
      auditTransactions: [
        ...(prev.auditTransactions || []),
        {
          id: `tx_hero_${heroId}_${Date.now()}`,
          type: 'HERO_PURCHASE',
          amount: -HERO_UNLOCK_COST,
          timestamp: new Date().toISOString(),
          detail: `Mở khóa Tướng Nguyên Tố ${heroName} (${symbol})`,
        },
      ],
    }));
    onSelectHeroId(heroId);
    sound.playVictory();
    setFeedback({
      ok: true,
      msg: `Đã mở khóa tướng ${heroName}! Tiến độ nguyên tố đã đồng bộ cho cả TCG & MOBA.`,
    });
  };

  return (
    <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 space-y-6 animate-fadeIn">
      {/* Header + Sub-Tab Switcher */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/90 p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl sm:text-3xl font-black text-white">Bộ Bài &amp; Tướng</h1>
          <p className="text-base text-slate-300">
            Sở hữu nguyên tố dùng chung giữa <strong className="text-amber-300">Bộ Bài TCG</strong>{' '}
            và <strong className="text-cyan-300">Tướng MOBA</strong> ({synergy.heroesUnlockedBySynergy}/
            {synergy.totalLinkedHeroes} liên thông).
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              sound.playUiClick();
              setSubTab('TCG_DECK');
            }}
            className={`min-h-[48px] px-5 py-2.5 rounded-xl text-base font-bold inline-flex items-center gap-2 border transition ${
              subTab === 'TCG_DECK'
                ? 'bg-amber-400 text-slate-950 border-amber-300 shadow-lg'
                : 'bg-slate-950 text-slate-200 border-slate-700 hover:border-slate-500'
            }`}
          >
            <Layers className="w-5 h-5" />
            <span>Bộ Bài TCG</span>
          </button>

          <button
            type="button"
            onClick={() => {
              sound.playUiClick();
              setSubTab('MOBA_HEROES');
            }}
            className={`min-h-[48px] px-5 py-2.5 rounded-xl text-base font-bold inline-flex items-center gap-2 border transition ${
              subTab === 'MOBA_HEROES'
                ? 'bg-cyan-400 text-slate-950 border-cyan-300 shadow-lg'
                : 'bg-slate-950 text-slate-200 border-slate-700 hover:border-slate-500'
            }`}
          >
            <Flame className="w-5 h-5" />
            <span>Tướng &amp; Kỹ Năng MOBA</span>
          </button>
        </div>
      </div>

      {subTab === 'TCG_DECK' ? (
        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 overflow-hidden">
          <TacticalDeckBuilderTab profile={profile} onSaveDeck={onSaveDeck} />
        </div>
      ) : (
        <div className="space-y-5">
          {feedback && (
            <div
              className={`rounded-xl border px-4 py-3 text-base font-semibold flex items-center gap-2.5 ${
                feedback.ok
                  ? 'bg-emerald-500/15 border-emerald-400/50 text-emerald-200'
                  : 'bg-rose-500/15 border-rose-400/50 text-rose-200'
              }`}
            >
              <Sparkles className="w-5 h-5 shrink-0" />
              <span>{feedback.msg}</span>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Hero Roster Grid */}
            <div className="lg:col-span-5 space-y-3">
              <div className="flex items-center justify-between text-sm font-semibold text-slate-300">
                <span>Danh Sách Tướng Nguyên Tố</span>
                <span className="font-mono text-cyan-300">
                  {unlockedHeroSet.size} / {HEROES_CATALOG.length} đã mở
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-3">
                {HEROES_CATALOG.map((hero) => {
                  const owned = unlockedHeroSet.has(hero.id);
                  const active = hero.id === inspectedHero.id;
                  const equipped = hero.id === selectedHeroId;
                  return (
                    <button
                      key={hero.id}
                      type="button"
                      onClick={() => {
                        sound.playUiClick();
                        setInspectHeroId(hero.id);
                        setFeedback(null);
                      }}
                      className={`min-h-[68px] p-3.5 rounded-2xl border text-left flex items-center justify-between gap-3 transition ${
                        active
                          ? 'bg-cyan-500/15 border-cyan-400 shadow-md'
                          : 'bg-slate-900 border-slate-800 hover:border-slate-600'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className="w-12 h-12 rounded-xl flex items-center justify-center font-mono font-black text-xl text-slate-950 shrink-0 shadow"
                          style={{ backgroundColor: hero.colorTheme }}
                        >
                          {hero.symbol}
                        </div>
                        <div className="min-w-0">
                          <div className="text-base font-bold text-white truncate">
                            {hero.name_vi}
                          </div>
                          <div className="text-sm text-slate-300 truncate">{hero.role}</div>
                        </div>
                      </div>

                      <div className="shrink-0">
                        {equipped ? (
                          <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-cyan-400 text-slate-950 text-sm font-extrabold">
                            <CheckCircle2 className="w-4 h-4" />
                            Ra Trận
                          </span>
                        ) : owned ? (
                          <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 text-sm font-bold">
                            Đã Mở
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-amber-500/20 border border-amber-400/40 text-amber-200 text-sm font-bold">
                            <Lock className="w-3.5 h-3.5" />
                            {HERO_UNLOCK_COST} ELC
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Selected Hero Skills & Stats Detail */}
            <div className="lg:col-span-7 rounded-2xl border border-slate-800 bg-slate-900/95 p-6 space-y-6">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-800 pb-5">
                <div className="flex items-center gap-4">
                  <div
                    className="w-16 h-16 rounded-2xl flex items-center justify-center font-mono font-black text-3xl text-slate-950 shadow-lg shrink-0"
                    style={{ backgroundColor: inspectedHero.colorTheme }}
                  >
                    {inspectedHero.symbol}
                  </div>
                  <div>
                    <div className="text-sm font-mono font-bold text-cyan-300 uppercase">
                      {inspectedHero.role} • {inspectedHero.title_vi}
                    </div>
                    <h2 className="text-2xl font-extrabold text-white mt-0.5">
                      {inspectedHero.name_vi}
                    </h2>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2.5">
                  {isInspectedOwned ? (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          sound.playUiClick();
                          onSelectHeroId(inspectedHero.id);
                          setFeedback({
                            ok: true,
                            msg: `Đã đặt ${inspectedHero.name_vi} làm Tướng ra trận mặc định!`,
                          });
                        }}
                        className="min-h-[46px] px-4 rounded-xl border border-cyan-400/50 bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-200 text-base font-bold transition"
                      >
                        Chọn Mặc Định
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          sound.playUiClick();
                          onSelectHeroId(inspectedHero.id);
                          onLaunchMobaWithHero(inspectedHero.id);
                        }}
                        className="min-h-[46px] px-5 rounded-xl bg-gradient-to-r from-cyan-400 to-sky-500 hover:brightness-110 text-slate-950 text-base font-extrabold transition"
                      >
                        Vào Trận MOBA Ngay
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() =>
                        handleUnlockHero(
                          inspectedHero.id,
                          inspectedHero.name_vi,
                          inspectedHero.symbol,
                        )
                      }
                      className="min-h-[46px] px-5 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 hover:brightness-110 text-slate-950 text-base font-extrabold transition"
                    >
                      Mở Khóa ({HERO_UNLOCK_COST} ELC)
                    </button>
                  )}
                </div>
              </div>

              {/* Base Stats */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800">
                  <div className="text-sm text-slate-400 flex items-center gap-1.5">
                    <Shield className="w-4 h-4 text-emerald-400" /> Máu Tối Đa
                  </div>
                  <div className="text-lg font-mono font-extrabold text-white mt-1">
                    {inspectedHero.baseStats.maxHp}
                  </div>
                </div>
                <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800">
                  <div className="text-sm text-slate-400 flex items-center gap-1.5">
                    <Sword className="w-4 h-4 text-amber-400" /> Sát Thương
                  </div>
                  <div className="text-lg font-mono font-extrabold text-white mt-1">
                    {inspectedHero.baseStats.attackDamage}
                  </div>
                </div>
                <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800">
                  <div className="text-sm text-slate-400 flex items-center gap-1.5">
                    <Atom className="w-4 h-4 text-cyan-400" /> Giáp
                  </div>
                  <div className="text-lg font-mono font-extrabold text-white mt-1">
                    {inspectedHero.baseStats.armor}
                  </div>
                </div>
                <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800">
                  <div className="text-sm text-slate-400 flex items-center gap-1.5">
                    <Zap className="w-4 h-4 text-violet-400" /> Tốc Chạy
                  </div>
                  <div className="text-lg font-mono font-extrabold text-white mt-1">
                    {inspectedHero.baseStats.movementSpeed}
                  </div>
                </div>
              </div>

              {/* 4 Active Skills (Q / W / E / R) */}
              <div className="space-y-3">
                <h3 className="text-xl font-bold text-white">Bộ Kỹ Năng Nguyên Tố (Q · W · E · R)</h3>
                <div className="grid grid-cols-1 gap-3">
                  {(['q', 'w', 'e', 'r'] as const).map((slot) => {
                    const sk = inspectedHero.skills[slot];
                    const isUlt = slot === 'r';
                    return (
                      <div
                        key={slot}
                        className={`p-4 rounded-xl border ${
                          isUlt
                            ? 'bg-amber-500/10 border-amber-400/40'
                            : 'bg-slate-950/85 border-slate-800'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2.5">
                            <span
                              className={`px-2.5 py-1 rounded-lg font-mono text-sm font-black ${
                                isUlt
                                  ? 'bg-amber-400 text-slate-950'
                                  : 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/40'
                              }`}
                            >
                              {isUlt ? 'R • PHẢN ỨNG ĐẶC BIỆT' : `Phím ${slot.toUpperCase()}`}
                            </span>
                            <span className="text-base font-bold text-white">{sk.name_vi}</span>
                          </div>
                          <span className="text-sm font-mono text-slate-300">
                            Hồi chiêu: {sk.cooldownSeconds}s • Năng lượng: {sk.manaCost}
                          </span>
                        </div>
                        <p className="text-base text-slate-200 mt-2 leading-relaxed">
                          {sk.description_vi}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
