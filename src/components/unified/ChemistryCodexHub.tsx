// src/components/unified/ChemistryCodexHub.tsx
// Consolidated Tab 4 (/codex — Cẩm Nang Hóa Học):
// 3 clean sub-tabs: Bảng Tuần Hoàn 118 Nguyên Tố | Phản Ứng & Combo | Tài Liệu Học Tập

import React, { Suspense, useEffect, useMemo, useState } from 'react';
import { PlayerProfile } from '../../domain/types';
import type { PublicUser } from '../../services/rustApiClient';
import { DailySrsTab } from '../DailySrsTab';
import { sound } from '../../audio/soundEngine';
import { Atom, FlaskConical, BookOpen, Search, Sparkles } from 'lucide-react';

const PeriodicCodexTab = React.lazy(() =>
  import('../PeriodicCodexTab').then((m) => ({ default: m.PeriodicCodexTab })),
);

export interface ChemistryCodexHubProps {
  profile: PlayerProfile;
  rustUser: PublicUser | null;
  onUpdateProfile: (updater: (prev: PlayerProfile) => PlayerProfile) => void;
  onNavigateCoreTab: (tab: 'PLAY' | 'DECK' | 'REWARDS' | 'CODEX') => void;
  focusElementZ?: number | null;
}

interface CoreComboGuide {
  id: string;
  reactants: string;
  equation: string;
  title: string;
  effect: string;
  category: 'Tăng Giáp' | 'Hồi Máu' | 'Thiêu Đốt' | 'Xuyên Giáp' | 'Bùng Nổ';
}

const CORE_COMBO_GUIDES: CoreComboGuide[] = [
  {
    id: 'nacl',
    reactants: 'Na + Cl',
    equation: '2Na + Cl₂ → 2NaCl',
    title: 'Kết Tinh Muối Ăn (NaCl)',
    effect: 'Tạo +400 Giáp bảo vệ toàn sân và hồi +300 LP cho người chơi.',
    category: 'Tăng Giáp',
  },
  {
    id: 'h2o',
    reactants: 'H + O',
    equation: '2H₂ + O₂ → 2H₂O',
    title: 'Tổng Hợp Nước Tinh Khiết (H₂O)',
    effect: 'Hồi ngay +600 LP và phục hồi +300 HP cho tất cả thẻ nguyên tố phe ta.',
    category: 'Hồi Máu',
  },
  {
    id: 'co2',
    reactants: 'C + O',
    equation: 'C + O₂ → CO₂',
    title: 'Thiêu Đốt Carbon (CO₂)',
    effect: 'Gây 700 sát thương thiêu đốt trực tiếp lên LP đối thủ và -200 ATK phe địch.',
    category: 'Thiêu Đốt',
  },
  {
    id: 'neutralize',
    reactants: 'HCl + NaOH (Axit + Bazơ)',
    equation: 'HCl + NaOH → NaCl + H₂O',
    title: 'Trung Hòa Xuyên Giáp',
    effect: 'Phá toàn bộ giáp/khiên đối phương và gây 800 sát thương xuyên giáp tức thì.',
    category: 'Xuyên Giáp',
  },
  {
    id: 'na_h2o',
    reactants: 'Na + H₂O (hoặc K + H₂O)',
    equation: '2Na + 2H₂O → 2NaOH + H₂↑',
    title: 'Bùng Nổ Kim Loại Kiềm',
    effect: 'Gây 900 sát thương bùng nổ diện rộng lên hàng trước kẻ địch.',
    category: 'Bùng Nổ',
  },
  {
    id: 'thermite',
    reactants: 'Al + Fe / Fe + O',
    equation: '2Al + Fe₂O₃ → Al₂O₃ + 2Fe (2500°C)',
    title: 'Phản Ứng Nhiệt Nhôm',
    effect: 'Gây 850 sát thương xuyên phòng thủ lên quái thú mạnh nhất của đối thủ.',
    category: 'Xuyên Giáp',
  },
  {
    id: 'agcl',
    reactants: 'Ag + Cl',
    equation: 'Ag⁺ + Cl⁻ → AgCl↓',
    title: 'Kết Tủa Trắng Khống Chế',
    effect: 'Đóng băng 1 mục tiêu địch trong 1 lượt và cộng +300 Giáp.',
    category: 'Tăng Giáp',
  },
  {
    id: 'ch4_o2',
    reactants: 'H + C + O',
    equation: 'CH₄ + 2O₂ → CO₂ + 2H₂O',
    title: 'Cháy Hoàn Toàn Khí Mêtan',
    effect: 'Gây 750 sát thương nhiệt và tăng +2 Năng Lượng Mol ngay trong lượt.',
    category: 'Thiêu Đốt',
  },
];

const STUDY_TOPICS = [
  {
    title: '1. Dãy Hoạt Động Hóa Học Kim Loại',
    formula: 'K · Na · Ca · Mg · Al · Zn · Fe · Pb · (H) · Cu · Ag · Au',
    summary:
      'Kim loại đứng trước H (Na, K, Mg, Al, Zn, Fe) đẩy được H₂ ra khỏi dung dịch axit loãng (HCl, H₂SO₄ loãng). Đồng (Cu), Bạc (Ag), Vàng (Au) đứng sau H nên KHÔNG phản ứng với HCl loãng.',
  },
  {
    title: '2. Các Nhóm Nguyên Tố Chủ Lực Trong ELEMENTA',
    formula: 'IA (Kiềm) • VIIA (Halogen) • VIIIA (Khí Hiếm) • Khối d (Chuyển Tiếp)',
    summary:
      'Nhóm IA (Li, Na, K) có năng lượng ion hóa thấp nên gây sát thương nổ lớn. Nhóm VIIA (F, Cl, Br) có độ âm điện rất cao chuyên ăn mòn & xuyên giáp. Nhóm VIIIA (He, Ne, Ar) trơ hóa học, tạo khiên phòng thủ tuyệt đối.',
  },
  {
    title: '3. Phản Ứng Trung Hòa Axit – Bazơ & Thang pH',
    formula: 'H⁺ + OH⁻ → H₂O  |  pH < 7 (Axit) • pH = 7 (Trung tính) • pH > 7 (Bazơ)',
    summary:
      'Kết hợp Axit mạnh (HCl, H₂SO₄) với Bazơ mạnh (NaOH, KOH) luôn tạo muối và nước, tỏa nhiệt trung hòa và giải trừ hiệu ứng ăn mòn trên đấu trường.',
  },
];

export const ChemistryCodexHub: React.FC<ChemistryCodexHubProps> = ({
  profile,
  rustUser,
  onUpdateProfile,
  onNavigateCoreTab,
  focusElementZ = null,
}) => {
  const [subTab, setSubTab] = useState<'PERIODIC' | 'REACTIONS' | 'STUDY'>('PERIODIC');
  const [search, setSearch] = useState('');

  useEffect(() => {
    if (focusElementZ) {
      setSubTab('PERIODIC');
    }
  }, [focusElementZ]);

  const filteredCombos = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return CORE_COMBO_GUIDES;
    return CORE_COMBO_GUIDES.filter(
      (c) =>
        c.title.toLowerCase().includes(q) ||
        c.reactants.toLowerCase().includes(q) ||
        c.equation.toLowerCase().includes(q) ||
        c.effect.toLowerCase().includes(q),
    );
  }, [search]);

  return (
    <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 space-y-6 animate-fadeIn">
      {/* Header + 3 Sub-Tabs */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/90 p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl sm:text-3xl font-black text-white">Cẩm Nang Hóa Học</h1>
          <p className="text-base text-slate-300">
            Tra cứu 118 nguyên tố chuẩn IUPAC, công thức combo chiến đấu và tài liệu học tập GDPT 2018.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              sound.playUiClick();
              setSubTab('PERIODIC');
            }}
            className={`min-h-[46px] px-4 py-2 rounded-xl text-base font-bold inline-flex items-center gap-2 border transition ${
              subTab === 'PERIODIC'
                ? 'bg-cyan-400 text-slate-950 border-cyan-300 shadow'
                : 'bg-slate-950 text-slate-200 border-slate-700 hover:border-slate-500'
            }`}
          >
            <Atom className="w-5 h-5" />
            <span>Bảng Tuần Hoàn 118 Nguyên Tố</span>
          </button>

          <button
            type="button"
            onClick={() => {
              sound.playUiClick();
              setSubTab('REACTIONS');
            }}
            className={`min-h-[46px] px-4 py-2 rounded-xl text-base font-bold inline-flex items-center gap-2 border transition ${
              subTab === 'REACTIONS'
                ? 'bg-amber-400 text-slate-950 border-amber-300 shadow'
                : 'bg-slate-950 text-slate-200 border-slate-700 hover:border-slate-500'
            }`}
          >
            <FlaskConical className="w-5 h-5" />
            <span>Phản Ứng &amp; Combo</span>
          </button>

          <button
            type="button"
            onClick={() => {
              sound.playUiClick();
              setSubTab('STUDY');
            }}
            className={`min-h-[46px] px-4 py-2 rounded-xl text-base font-bold inline-flex items-center gap-2 border transition ${
              subTab === 'STUDY'
                ? 'bg-emerald-400 text-slate-950 border-emerald-300 shadow'
                : 'bg-slate-950 text-slate-200 border-slate-700 hover:border-slate-500'
            }`}
          >
            <BookOpen className="w-5 h-5" />
            <span>Tài Liệu Học Tập</span>
          </button>
        </div>
      </div>

      {/* Sub-Tab 1: 118-Element Periodic Table */}
      {subTab === 'PERIODIC' && (
        <Suspense
          fallback={
            <div className="p-10 text-center text-base text-slate-300">
              Đang tải Bảng Tuần Hoàn 118 Nguyên Tố...
            </div>
          }
        >
          <PeriodicCodexTab
            profile={profile}
            onUpdateProfile={onUpdateProfile}
            unlockedElementZ={rustUser?.unlocked_elements}
            externalFocusElementZ={focusElementZ}
            onNavigateTab={(t) => {
              const u = t.toUpperCase();
              if (u === 'DECK' || u === 'COLLECTION') onNavigateCoreTab('DECK');
              else if (u === 'SHOP' || u === 'REWARDS') onNavigateCoreTab('REWARDS');
              else onNavigateCoreTab('PLAY');
            }}
          />
        </Suspense>
      )}

      {/* Sub-Tab 2: Chemical Reactions & Combat Combos */}
      {subTab === 'REACTIONS' && (
        <div className="space-y-5">
          <div className="relative max-w-xl">
            <Search className="w-5 h-5 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm phản ứng (ví dụ: NaCl, H2O, CO2, Axit, Nhiệt nhôm...)"
              className="w-full min-h-[48px] pl-12 pr-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-base text-white placeholder-slate-400 focus:border-cyan-400 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredCombos.map((combo) => (
              <div
                key={combo.id}
                className="rounded-2xl border border-slate-800 bg-slate-900/95 p-5 space-y-3 shadow-lg"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="px-3 py-1 rounded-full bg-cyan-500/15 border border-cyan-400/40 text-cyan-200 text-sm font-mono font-bold">
                    {combo.reactants}
                  </span>
                  <span className="px-3 py-1 rounded-full bg-amber-500/15 border border-amber-400/40 text-amber-200 text-sm font-bold">
                    {combo.category}
                  </span>
                </div>

                <h2 className="text-xl font-bold text-white">{combo.title}</h2>

                <div className="px-4 py-2.5 rounded-xl bg-slate-950 border border-slate-800 font-mono text-base font-bold text-cyan-300">
                  {combo.equation}
                </div>

                <p className="text-base text-slate-200 leading-relaxed">{combo.effect}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Sub-Tab 3: Study Guides & Spaced Repetition Review */}
      {subTab === 'STUDY' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            {STUDY_TOPICS.map((topic, idx) => (
              <div
                key={idx}
                className="rounded-2xl border border-slate-800 bg-slate-900/95 p-5 space-y-3"
              >
                <div className="flex items-center gap-2 text-emerald-300 text-sm font-bold uppercase">
                  <Sparkles className="w-4 h-4" />
                  <span>Kiến Thức Trọng Tâm</span>
                </div>
                <h2 className="text-xl font-bold text-white">{topic.title}</h2>
                <div className="px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 font-mono text-sm font-bold text-amber-300">
                  {topic.formula}
                </div>
                <p className="text-base text-slate-200 leading-relaxed">{topic.summary}</p>
              </div>
            ))}
          </div>

          <div className="rounded-2xl border border-slate-800 bg-slate-900/90 p-5">
            <h2 className="text-xl font-bold text-white mb-4">
              Ôn Tập Ghi Nhớ Chủ Động (CA-SRS)
            </h2>
            <DailySrsTab
              profile={profile}
              onUpdateSrsItems={(items, xpEarned) =>
                onUpdateProfile((prev) => ({
                  ...prev,
                  srsItems: items,
                  xp: prev.xp + xpEarned,
                  stats: {
                    ...prev.stats,
                    srsReviewsCompleted: prev.stats.srsReviewsCompleted + 1,
                  },
                }))
              }
            />
          </div>
        </div>
      )}
    </div>
  );
};
