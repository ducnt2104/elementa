// src/components/v4/HandbookV4Tab.tsx
// Tactical Handbook (Cẩm Nang Chiến Thuật) for ELEMENTA
// Clean visual diagrams for TCG (6 Phases & 5+5+1 Arena), MOBA (3v3/5v5 & Telegraphs),
// Elemental Reaction Matrix with balanced equations, Cross-Mode Synergy, and Fast Keyword Search.

import React, { useMemo, useState } from 'react';
import {
  Atom,
  BookOpen,
  Flame,
  FlaskConical,
  GraduationCap,
  Layers,
  Map as MapIcon,
  Search,
  Shield,
  Sparkles,
  Swords,
  Zap,
} from 'lucide-react';
import { ALL_ELEMENTS } from '../../data/elementsData';
import { ARCHETYPE_DECKS } from '../../data/archetypeDecksData';
import { HERO_SYNERGY_LINKS } from '../../domain/crossModeSynergy';
import { sound } from '../../audio/soundEngine';

export interface HandbookV4TabProps {
  onStartTutorial: () => void;
  onNavigate?: (tab: string) => void;
}

interface HandbookReaction {
  id: string;
  nameVi: string;
  category: string;
  equation: string;
  effectVi: string;
  keywords: string;
}

const HANDBOOK_REACTIONS: HandbookReaction[] = [
  {
    id: 'rx_na_h2o',
    nameVi: 'Bùng Nổ Kiềm – Nước (Na + H₂O)',
    category: 'Tỏa Nhiệt',
    equation: '2Na + 2H₂O → 2NaOH + H₂↑',
    effectVi: 'Gây sát thương nhiệt diện rộng + đẩy lùi kẻ địch (MOBA) / đốt 500–900 LP trực tiếp (TCG).',
    keywords: 'na natri nuoc h2o kiem no toa nhiet',
  },
  {
    id: 'rx_k_h2o',
    nameVi: 'Ngọn Lửa Tím Kali (K + H₂O)',
    category: 'Tỏa Nhiệt',
    equation: '2K + 2H₂O → 2KOH + H₂↑',
    effectVi: 'Bốc cháy ngọn lửa tím, gây sát thương bùng nổ cao hơn Natri và tăng ATK tạm thời.',
    keywords: 'k kali tim nuoc kiem',
  },
  {
    id: 'rx_hcl_naoh',
    nameVi: 'Trung Hòa Axit – Bazơ (HCl + NaOH)',
    category: 'Trung Hòa',
    equation: 'HCl + NaOH → NaCl + H₂O',
    effectVi: 'Giải độc ăn mòn, đưa pH về trung tính 7.0, hồi LP/HP và tạo lớp khiên bảo vệ.',
    keywords: 'hcl naoh axit bazo trung hoa ph hoi mau',
  },
  {
    id: 'rx_agcl',
    nameVi: 'Kết Tủa Trắng AgCl↓ Khống Chế',
    category: 'Kết Tủa',
    equation: 'AgNO₃ + NaCl → AgCl↓ + NaNO₃',
    effectVi: 'Đóng cứng mục tiêu bằng kết tủa không tan, khóa đòn tấn công hoặc làm choáng.',
    keywords: 'agcl ag cl ket tua trang choang khoa',
  },
  {
    id: 'rx_thermite',
    nameVi: 'Phản Ứng Nhiệt Nhôm (2500°C)',
    category: 'Oxi Hóa – Khử',
    equation: '2Al + Fe₂O₃ → 2Fe + Al₂O₃',
    effectVi: 'Sát thương chuẩn xuyên giáp trụ (MOBA) và xuyên phòng thủ (TCG).',
    keywords: 'al nhom fe sat nhiet nhom thermite xuyen giap',
  },
  {
    id: 'rx_baso4',
    nameVi: 'Pháo Đài Kết Tủa BaSO₄↓',
    category: 'Phòng Thủ',
    equation: 'BaCl₂ + H₂SO₄ → BaSO₄↓ + 2HCl',
    effectVi: 'Kết tủa trắng bền vững trước mọi axit, tạo tường chắn và miễn nhiễm ăn mòn.',
    keywords: 'ba bari so4 baso4 ket tua khien tuong',
  },
  {
    id: 'rx_aqua_regia',
    nameVi: 'Nước Cường Toan Hòa Tan Vàng',
    category: 'Siêu Ăn Mòn',
    equation: 'Au + HNO₃ + 4HCl → H[AuCl₄] + NO↑ + 2H₂O',
    effectVi: 'Phá vỡ khiên miễn nhiễm của kim loại quý và gây sát thương xuyên thủ.',
    keywords: 'au vang hno3 hcl cuong toan aqua regia',
  },
  {
    id: 'rx_fission',
    nameVi: 'Phân Hạch Hạt Nhân Uranium-235',
    category: 'Hạt Nhân',
    equation: '²³⁵U + ¹n → ¹⁴¹Ba + ⁹²Kr + 3¹n + 200 MeV',
    effectVi: 'Xung năng lượng siêu đại, đốt LP diện rộng và làm suy yếu toàn bộ hàng trước địch.',
    keywords: 'u uranium phong xa hat nhan phan hach',
  },
];

const TCG_PHASES = [
  { step: '1', name: 'Rút bài', desc: 'Rút 1 lá từ Bộ Bài Chính & nạp Mana theo lượt.' },
  { step: '2', name: 'Chuẩn bị', desc: 'Kích hoạt hiệu ứng duy trì Môi Trường & trạng thái.' },
  { step: '3', name: 'Chính 1', desc: 'Triệu hồi Nguyên Tố, Dung hợp, dùng Phép, úp Bẫy.' },
  { step: '4', name: 'Chiến đấu', desc: 'Tuyên bố tấn công quái thú địch hoặc tấn công trực tiếp LP.' },
  { step: '5', name: 'Chính 2', desc: 'Củng cố hàng thủ, úp thêm Bẫy hoặc đổi tư thế.' },
  { step: '6', name: 'Kết thúc', desc: 'Chuyển giao lượt, kiểm tra giới hạn 6 lá trên tay.' },
];

export const HandbookV4Tab: React.FC<HandbookV4TabProps> = ({
  onStartTutorial,
  onNavigate,
}) => {
  const [section, setSection] = useState<'OVERVIEW' | 'TCG' | 'MOBA' | 'REACTIONS' | 'SYNERGY'>('OVERVIEW');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const q = searchQuery.trim().toLowerCase();

  const matchedElements = useMemo(() => {
    if (!q) return ALL_ELEMENTS.slice(0, 12);
    return ALL_ELEMENTS.filter(
      (e) =>
        e.name_vi.toLowerCase().includes(q) ||
        e.name_iupac.toLowerCase().includes(q) ||
        e.symbol.toLowerCase() === q ||
        String(e.z) === q ||
        e.apps_vi.toLowerCase().includes(q),
    ).slice(0, 18);
  }, [q]);

  const matchedReactions = useMemo(() => {
    if (!q) return HANDBOOK_REACTIONS;
    return HANDBOOK_REACTIONS.filter(
      (r) =>
        r.nameVi.toLowerCase().includes(q) ||
        r.equation.toLowerCase().includes(q) ||
        r.effectVi.toLowerCase().includes(q) ||
        r.keywords.includes(q),
    );
  }, [q]);

  return (
    <div className="w-full max-w-7xl mx-auto px-4 py-6 space-y-6 animate-fadeIn">
      {/* Header + Live Keyword Search */}
      <div className="rounded-3xl bg-gradient-to-br from-slate-950 via-[#0F172A] to-slate-900 border border-cyan-500/35 p-6 shadow-2xl space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-[11px] font-bold bg-cyan-500/15 text-cyan-300 border border-cyan-500/35 uppercase">
              <BookOpen className="w-3.5 h-3.5" />
              Cẩm Nang Chiến Thuật ELEMENTA
            </div>
            <h1 className="text-2xl sm:text-3xl font-black text-white">
              Hướng Dẫn Luật Chơi, Sơ Đồ Chiến Thuật &amp; Phản Ứng Hóa Học
            </h1>
          </div>

          <button
            type="button"
            onClick={() => {
              sound.playUiClick();
              onStartTutorial();
            }}
            className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-slate-950 font-black text-xs uppercase tracking-wider flex items-center gap-2 shadow-lg shrink-0"
          >
            <GraduationCap className="w-4 h-4" />
            Mở Học Viện Thực Hành
          </button>
        </div>

        {/* Fast Keyword Search */}
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Tìm nhanh nguyên tố (Na, Fe, Z=79...), phương trình phản ứng (2Na + 2H2O, nhiệt nhôm, trung hòa)..."
            className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-950/90 border border-slate-700 focus:border-cyan-400 focus:outline-none text-sm text-white placeholder:text-slate-500"
          />
        </div>

        {/* Section Tabs */}
        <div className="flex flex-wrap gap-2">
          {([
            { id: 'OVERVIEW' as const, label: 'Tổng Quan & Tra Cứu Nhanh', icon: Sparkles },
            { id: 'TCG' as const, label: 'Sơ Đồ ELEMENTA TCG', icon: Swords },
            { id: 'MOBA' as const, label: 'Sơ Đồ ELEMENTA MOBA', icon: MapIcon },
            { id: 'REACTIONS' as const, label: 'Bảng Phản Ứng Hóa Học', icon: FlaskConical },
            { id: 'SYNERGY' as const, label: 'Liên Kết TCG ⇄ MOBA', icon: Zap },
          ]).map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  sound.playUiClick();
                  setSection(t.id);
                }}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 border transition-all ${
                  section === t.id
                    ? 'bg-cyan-500 text-slate-950 border-cyan-300 shadow'
                    : 'bg-slate-900 text-slate-300 border-slate-800 hover:border-slate-600'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Live Search Results when query active */}
      {q && (
        <div className="rounded-2xl bg-slate-900/90 border border-cyan-500/40 p-5 space-y-4">
          <div className="text-xs font-black uppercase tracking-wider text-cyan-300">
            Kết Quả Tìm Kiếm Cho &quot;{searchQuery}&quot; — {matchedReactions.length} phản ứng • {matchedElements.length} nguyên tố
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {matchedReactions.map((rx) => (
              <div key={rx.id} className="p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-1">
                <div className="text-xs font-bold text-white">{rx.nameVi}</div>
                <div className="text-xs font-mono font-bold text-emerald-300">⚗️ {rx.equation}</div>
                <p className="text-[11px] text-slate-400">{rx.effectVi}</p>
              </div>
            ))}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2">
            {matchedElements.map((el) => (
              <div key={el.z} className="p-2.5 rounded-xl bg-slate-950 border border-slate-800 text-xs">
                <div className="flex justify-between font-mono text-[10px] text-slate-400">
                  <span>Z={el.z}</span>
                  <span>{el.atomic_weight}</span>
                </div>
                <div className="text-lg font-black text-cyan-300">{el.symbol}</div>
                <div className="font-bold text-white truncate">{el.name_vi}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* SECTION: OVERVIEW */}
      {section === 'OVERVIEW' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* TCG Diagram Card */}
          <div className="rounded-2xl bg-slate-900/80 border border-amber-500/30 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-black text-amber-300 flex items-center gap-2">
                <Swords className="w-5 h-5" />
                Luồng 6 Pha ELEMENTA TCG (8000 LP)
              </h2>
              <span className="text-[11px] font-mono text-slate-400">5+5+1 Sân Đấu</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {TCG_PHASES.map((p) => (
                <div key={p.step} className="p-3 rounded-xl bg-slate-950/90 border border-slate-800 space-y-1">
                  <div className="text-[10px] font-mono font-black text-amber-400">PHA {p.step}</div>
                  <div className="text-xs font-extrabold text-white">{p.name}</div>
                  <p className="text-[11px] text-slate-400 leading-snug">{p.desc}</p>
                </div>
              ))}
            </div>
          </div>

          {/* MOBA Diagram Card */}
          <div className="rounded-2xl bg-slate-900/80 border border-cyan-500/30 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-black text-cyan-300 flex items-center gap-2">
                <Flame className="w-5 h-5" />
                Chiến Thuật Bản Đồ MOBA (3v3 &amp; 5v5)
              </h2>
              <span className="text-[11px] font-mono text-slate-400">60 FPS Real-Time</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
              <div className="p-3 rounded-xl bg-slate-950/90 border border-slate-800">
                <div className="font-bold text-cyan-200 mb-1">1. Đẩy Làn &amp; Last-Hit</div>
                <p className="text-slate-400 text-[11px]">
                  Hạ lính lấy vàng mua trang bị hóa học, đẩy đợt lính vào trụ trước khi công trụ để tránh sát thương trụ dồn.
                </p>
              </div>
              <div className="p-3 rounded-xl bg-slate-950/90 border border-slate-800">
                <div className="font-bold text-rose-300 mb-1">2. Né Đòn Telegraph</div>
                <p className="text-slate-400 text-[11px]">
                  Quan sát vòng tròn/mũi tên cảnh báo màu đỏ và thanh vận chiêu trên đầu tướng địch để lướt né kịp thời.
                </p>
              </div>
              <div className="p-3 rounded-xl bg-slate-950/90 border border-slate-800">
                <div className="font-bold text-emerald-300 mb-1">3. Phản Ứng Liên Tướng</div>
                <p className="text-slate-400 text-[11px]">
                  Giao thoa chiêu thức (VD: Na + sông H₂O, Al + Fe, HCl + NaOH) kích hoạt sát thương cộng hưởng &amp; khống chế.
                </p>
              </div>
              <div className="p-3 rounded-xl bg-slate-950/90 border border-slate-800">
                <div className="font-bold text-amber-300 mb-1">4. Phá Trụ &amp; Nhà Chính Nexus</div>
                <p className="text-slate-400 text-[11px]">
                  Ăn Quái Rừng Xúc Tác Pt để tăng sức mạnh toàn đội, mở đường phá Trụ Ngoài → Trụ Trong → Nhà Chính Nexus.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SECTION: TCG SCHEMATIC & 10 ARCHETYPE DECKS */}
      {section === 'TCG' && (
        <div className="space-y-5">
          {/* Visual 5+5+1 Arena Schematic */}
          <div className="rounded-2xl bg-slate-900/85 border border-amber-500/35 p-5 space-y-4">
            <h2 className="text-base font-black text-amber-300 flex items-center gap-2">
              <Layers className="w-5 h-5" />
              Sơ Đồ Bàn Đấu Chuẩn 5 + 5 + 1 (8000 LP)
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-7 gap-2 text-center font-mono text-[11px]">
              <div className="p-3 rounded-xl bg-emerald-950/50 border border-emerald-500/40 flex flex-col justify-center">
                <strong className="text-emerald-300">MÔI TRƯỜNG</strong>
                <span className="text-slate-400 text-[10px] mt-1">1 Ô Field (pH / t°)</span>
              </div>
              <div className="md:col-span-5 space-y-2">
                <div className="grid grid-cols-5 gap-1.5">
                  {[1, 2, 3, 4, 5].map((i) => (
                    <div key={i} className="p-2.5 rounded-lg bg-amber-500/15 border border-amber-400/40 text-amber-200 font-bold">
                      Quái {i}
                    </div>
                  ))}
                </div>
                <div className="grid grid-cols-5 gap-1.5">
                  {[1, 2, 3, 4, 5].map((i) => (
                    <div key={i} className="p-2.5 rounded-lg bg-fuchsia-500/15 border border-fuchsia-400/40 text-fuchsia-200 font-bold">
                      Phép/Bẫy {i}
                    </div>
                  ))}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-indigo-950/50 border border-indigo-500/40 flex flex-col justify-center">
                <strong className="text-indigo-300">BỘ BÀI &amp; MỘ</strong>
                <span className="text-slate-400 text-[10px] mt-1">40–60 Chính + Extra</span>
              </div>
            </div>
          </div>

          {/* 10 Archetype Decks Summary */}
          <div className="rounded-2xl bg-slate-900/85 border border-slate-800 p-5 space-y-3">
            <h3 className="text-sm font-black text-white uppercase tracking-wider">
              10 Bộ Bài Mẫu Chủ Đạo (Archetype Decks — 40 Lá)
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
              {ARCHETYPE_DECKS.map((d) => (
                <div key={d.id} className="p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-1">
                  <div className="text-xs font-extrabold text-white">{d.name}</div>
                  <div className="text-[10px] text-slate-400">{d.subtitle}</div>
                  <div className="text-[10px] font-mono text-emerald-300 pt-1">⚗️ {d.signatureEquation}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* SECTION: MOBA SCHEMATIC */}
      {section === 'MOBA' && (
        <div className="rounded-2xl bg-slate-900/85 border border-cyan-500/35 p-5 space-y-4">
          <h2 className="text-base font-black text-cyan-300 flex items-center gap-2">
            <MapIcon className="w-5 h-5" />
            Sơ Đồ Chiến Trường Thung Lũng Liên Kết (3v3 &amp; 5v5)
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
            <div className="p-4 rounded-xl bg-slate-950 border border-cyan-500/30 space-y-1.5">
              <div className="font-black text-cyan-300">Cấu Trúc 3 Làn (5v5) &amp; 2 Làn (3v3)</div>
              <p className="text-slate-300 leading-relaxed">
                Làn Trên (Đấu Sĩ/Chống Chịu), Làn Giữa (Pháp Sư Phản Ứng), Làn Dưới (Xạ Thủ &amp; Hỗ Trợ) kết nối bằng dòng Sông H₂O kích hoạt bùng nổ Kim Loại Kiềm.
              </p>
            </div>
            <div className="p-4 rounded-xl bg-slate-950 border border-emerald-500/30 space-y-1.5">
              <div className="font-black text-emerald-300">Rừng Nguyên Tố &amp; Bụi Tàng Hình</div>
              <p className="text-slate-300 leading-relaxed">
                Ẩn nấp trong bụi cỏ để phục kích đối thủ; tiêu diệt Thằn Lằn Axit, Golem Tinh Thể BaSO₄ và Thần Thú Xúc Tác Pt để nhận bùa lợi toàn đội.
              </p>
            </div>
            <div className="p-4 rounded-xl bg-slate-950 border border-rose-500/30 space-y-1.5">
              <div className="font-black text-rose-300">AI 4 Cấp &amp; Cảnh Báo Telegraph</div>
              <p className="text-slate-300 leading-relaxed">
                AI từ Dễ → Trung bình → Khó → Cao thủ biết farm lính, tránh trụ, rút lui khi thấp máu và luôn hiển thị vòng cảnh báo đỏ trước khi tung chiêu để bạn né tránh công bằng.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* SECTION: REACTIONS MATRIX */}
      {section === 'REACTIONS' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {matchedReactions.map((rx) => (
            <div
              key={rx.id}
              className="p-4 rounded-2xl bg-slate-900/85 border border-slate-800 hover:border-emerald-500/40 transition-all space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-black text-white">{rx.nameVi}</h3>
                <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 text-[10px] font-mono font-bold">
                  {rx.category}
                </span>
              </div>
              <div className="px-3 py-1.5 rounded-lg bg-slate-950 border border-emerald-500/30 font-mono text-xs font-bold text-emerald-300">
                ⚗️ {rx.equation}
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">{rx.effectVi}</p>
            </div>
          ))}
        </div>
      )}

      {/* SECTION: CROSS-MODE SYNERGY */}
      {section === 'SYNERGY' && (
        <div className="rounded-2xl bg-slate-900/85 border border-cyan-500/35 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-black text-cyan-300 flex items-center gap-2">
                <Atom className="w-5 h-5" />
                Cơ Chế Cộng Hưởng Liên Chế Độ (TCG ⇄ MOBA)
              </h2>
              <p className="text-xs text-slate-300 mt-0.5">
                Tiến trình của bạn được liên thông 2 chiều: Sở hữu 1/2/3 bản sao thẻ Nguyên tố mở khóa Tướng MOBA, Nội tại &amp; Skin; cày Thông Thạo Tướng MOBA nhận thẻ hiếm &amp; Hiệu ứng Độc quyền TCG.
              </p>
            </div>
            {onNavigate && (
              <button
                type="button"
                onClick={() => onNavigate('COLLECTION')}
                className="px-3.5 py-2 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-200 border border-cyan-400/40 text-xs font-bold"
              >
                Mở Kho Bài &amp; Tướng →
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {HERO_SYNERGY_LINKS.map((link) => (
              <div key={link.heroId} className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-mono font-black text-cyan-300 text-sm">
                    {link.elementSymbol} (Z={link.elementZ}) — {link.elementNameVi}
                  </span>
                  <Shield className="w-4 h-4 text-amber-400" />
                </div>
                <div className="text-[11px] text-emerald-300 font-bold">{link.passiveTitleVi}</div>
                <div className="text-[11px] text-slate-400">
                  Skin mở tại 3 thẻ: <span className="text-amber-200 font-semibold">{link.skinNameVi}</span>
                </div>
                <div className="text-[10px] font-mono text-slate-400 pt-1 border-t border-slate-800">
                  Thông thạo Lv.2 &amp; Lv.4: Thưởng {link.masteryRewards.map((r) => r.rewardCardNameVi).join(' + ')}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
