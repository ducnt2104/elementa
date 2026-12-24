import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Atom,
  Award,
  BookOpen,
  Calendar,
  CheckCircle2,
  Coins,
  Compass,
  Crown,
  EyeOff,
  Flame,
  FlaskConical,
  Gamepad2,
  Gift,
  History,
  Keyboard,
  Layers,
  Map as MapIcon,
  Play,
  Radiation,
  Search,
  ShoppingBag,
  Smartphone,
  Sparkles,
  Star,
  Swords,
  Target,
  Trophy,
  Zap,
} from 'lucide-react';
import { sound } from '../../audio/soundEngine';
import { ALL_ELEMENTS } from '../../data/elementsData';
import {
  CoreChemicalReaction,
  FuzzySearchHit,
  wasmBridge,
} from '../../services/wasmBridge';
import { ElementData } from '../../domain/types';

export interface HandbookV4TabProps {
  onStartTutorial: () => void;
  onNavigate?: (tab: string) => void;
}

type ChapterId = 1 | 2 | 3 | 4;

type ReactionCategoryKey =
  | 'ALL'
  | 'AlkaliWaterExplosion'
  | 'AcidBaseNeutralization'
  | 'PrecipitationCrowdControl'
  | 'ThermiteRedox'
  | 'NuclearRadioactive'
  | 'NobleGasShield';

interface HandbookReactionItem {
  id: string;
  name_vi: string;
  category: string;
  reactants: string[];
  balanced_equation: string;
  exothermic: boolean;
  condition: string | null;
  effect_badge: string;
  note_vi: string;
}

interface TriggeredReactionLog {
  id: string;
  name_vi: string;
  equation: string;
  category: string;
  mode: string;
  count: number;
  timestamp: number;
}

const TUTORIAL_CLAIMED_KEY = 'elementa_tutorial_v4_claimed';
const TRIGGERED_REACTIONS_KEY = 'elementa_triggered_reactions';

// Authentic balanced reactions curated directly from `crates/elementa-core/src/reactions.rs`
// Used instantly on first frame and merged/enriched with live catalog on load.
const FALLBACK_HANDBOOK_REACTIONS: HandbookReactionItem[] = [
  // Kiềm + Nước
  {
    id: 'rx_na_h2o',
    name_vi: 'Bùng nổ Natri + Nước',
    category: 'AlkaliWaterExplosion',
    reactants: ['Na', 'H2O'],
    balanced_equation: '2Na + 2H2O -> 2NaOH + H2',
    exothermic: true,
    condition: null,
    effect_badge: 'AOE 85 • Đẩy lùi • +1 H₂',
    note_vi: 'Tỏa nhiệt mạnh, bắn tung bọt khí H₂ dễ cháy.',
  },
  {
    id: 'rx_k_h2o',
    name_vi: 'Bùng nổ Tím Kali + Nước',
    category: 'AlkaliWaterExplosion',
    reactants: ['K', 'H2O'],
    balanced_equation: '2K + 2H2O -> 2KOH + H2',
    exothermic: true,
    condition: null,
    effect_badge: 'AOE 95 • Ngọn lửa tím',
    note_vi: 'Kali tự bốc cháy ngọn lửa tím hoa cà khi chạm nước.',
  },
  {
    id: 'rx_cs_h2o',
    name_vi: 'Đại Nổ Xesi + Nước',
    category: 'AlkaliWaterExplosion',
    reactants: ['Cs', 'H2O'],
    balanced_equation: '2Cs + 2H2O -> 2CsOH + H2',
    exothermic: true,
    condition: null,
    effect_badge: 'AOE 130 • Sóng xung kích',
    note_vi: 'Kim loại kiềm bền phản ứng dữ dội nhất với nước.',
  },
  {
    id: 'rx_li_h2o',
    name_vi: 'Liti tác dụng với Nước',
    category: 'AlkaliWaterExplosion',
    reactants: ['Li', 'H2O'],
    balanced_equation: '2Li + 2H2O -> 2LiOH + H2',
    exothermic: true,
    condition: null,
    effect_badge: 'AOE 65 • +1 Token H₂',
    note_vi: 'Liti nổi trên mặt nước, sủi bọt khí H₂ liên tục.',
  },
  {
    id: 'rx_ca_h2o',
    name_vi: 'Canxi tác dụng với Nước',
    category: 'AlkaliWaterExplosion',
    reactants: ['Ca', 'H2O'],
    balanced_equation: 'Ca + 2H2O -> Ca(OH)2 + H2',
    exothermic: true,
    condition: null,
    effect_badge: 'AOE 70 • Kiềm hóa',
    note_vi: 'Tạo dung dịch nước vôi trong Ca(OH)₂ và khí H₂.',
  },
  // Axit - Bazơ
  {
    id: 'rx_hcl_naoh',
    name_vi: 'Trung hòa HCl + NaOH',
    category: 'AcidBaseNeutralization',
    reactants: ['HCl', 'NaOH'],
    balanced_equation: 'HCl + NaOH -> NaCl + H2O',
    exothermic: true,
    condition: null,
    effect_badge: 'Giải độc • Hồi 70 • Khiên 35',
    note_vi: 'Đưa pH về trung tính, xóa ngay hiệu ứng ăn mòn.',
  },
  {
    id: 'rx_h2so4_naoh',
    name_vi: 'Trung hòa H2SO4 + NaOH',
    category: 'AcidBaseNeutralization',
    reactants: ['H2SO4', 'NaOH'],
    balanced_equation: 'H2SO4 + 2NaOH -> Na2SO4 + 2H2O',
    exothermic: true,
    condition: null,
    effect_badge: 'Giải độc • Hồi 82 • Khiên 41',
    note_vi: 'Tỷ lệ 1:2 giữa acid hai nấc và bazơ mạnh, hồi phục lớn.',
  },
  {
    id: 'rx_h3po4_naoh',
    name_vi: 'Trung hòa H3PO4 + 3NaOH',
    category: 'AcidBaseNeutralization',
    reactants: ['H3PO4', 'NaOH'],
    balanced_equation: 'H3PO4 + 3NaOH -> Na3PO4 + 3H2O',
    exothermic: true,
    condition: null,
    effect_badge: 'Giải độc • Hồi 85 • Đệm pH',
    note_vi: 'Acid ba nấc trung hòa hoàn toàn tạo hệ đệm bền.',
  },
  {
    id: 'rx_hcl_nh3',
    name_vi: 'Khói trắng Amoni Clorua',
    category: 'AcidBaseNeutralization',
    reactants: ['NH3', 'HCl'],
    balanced_equation: 'NH3 + HCl -> NH4Cl',
    exothermic: true,
    condition: null,
    effect_badge: 'Giải hiệu ứng • Hồi 65',
    note_vi: 'Hai khí không màu gặp nhau kết tinh đám khói trắng.',
  },
  // Kết tủa
  {
    id: 'rx_ag_cl_precip',
    name_vi: 'Kết tủa Trắng AgCl↓',
    category: 'PrecipitationCrowdControl',
    reactants: ['AgNO3', 'NaCl'],
    balanced_equation: 'AgNO3 + NaCl -> AgCl + NaNO3',
    exothermic: false,
    condition: null,
    effect_badge: 'Hóa Đá 2 lượt • Khóa công',
    note_vi: 'Ag⁺ + Cl⁻ → AgCl↓ kết tủa trắng vón cục bất động mục tiêu.',
  },
  {
    id: 'rx_ba_so4_precip',
    name_vi: 'Pháo Đài Kết Tủa BaSO4↓',
    category: 'PrecipitationCrowdControl',
    reactants: ['BaCl2', 'Na2SO4'],
    balanced_equation: 'BaCl2 + Na2SO4 -> BaSO4 + 2NaCl',
    exothermic: false,
    condition: null,
    effect_badge: 'Hóa Đá 2 lượt • Không tan acid',
    note_vi: 'BaSO₄ kết tủa bền vững không bị hòa tan bởi acid mạnh.',
  },
  {
    id: 'rx_pb_i2_precip',
    name_vi: 'Mưa Vàng Chì Iodide PbI2↓',
    category: 'PrecipitationCrowdControl',
    reactants: ['Pb(NO3)2', 'KI'],
    balanced_equation: 'Pb(NO3)2 + 2KI -> PbI2 + 2KNO3',
    exothermic: false,
    condition: null,
    effect_badge: 'Hóa Đá 2 lượt • Vàng rực',
    note_vi: 'Tinh thể PbI₂ vàng óng khóa chặt tốc độ di chuyển địch.',
  },
  {
    id: 'rx_cu_oh2_precip',
    name_vi: 'Bẫy Kết Tủa Xanh Lam Cu(OH)2↓',
    category: 'PrecipitationCrowdControl',
    reactants: ['CuSO4', 'NaOH'],
    balanced_equation: 'CuSO4 + 2NaOH -> Cu(OH)2 + Na2SO4',
    exothermic: false,
    condition: null,
    effect_badge: 'Hóa Đá 1 lượt • Trói keo',
    note_vi: 'Kết tủa keo xanh lam đặc trưng của ion Cu²⁺.',
  },
  // Nhiệt nhôm & Oxi hóa khử
  {
    id: 'rx_thermite_fe2o3',
    name_vi: 'Phản ứng Nhiệt Nhôm (Thermite)',
    category: 'ThermiteRedox',
    reactants: ['Al', 'Fe2O3'],
    balanced_equation: '2Al + Fe2O3 -> Al2O3 + 2Fe',
    exothermic: true,
    condition: 'Heat',
    effect_badge: 'AOE 115 • Xuyên giáp • Đốt 57',
    note_vi: 'Đạt 2500°C, xuyên thủng mọi lớp giáp kim loại.',
  },
  {
    id: 'rx_thermite_fe3o4',
    name_vi: 'Nhiệt Nhôm Oxit Sắt Từ',
    category: 'ThermiteRedox',
    reactants: ['Al', 'Fe3O4'],
    balanced_equation: '8Al + 3Fe3O4 -> 4Al2O3 + 9Fe',
    exothermic: true,
    condition: 'Heat',
    effect_badge: 'AOE 120 • Xuyên giáp cực đại',
    note_vi: 'Khử hoàn toàn oxit sắt từ tạo sắt nóng chảy rực sáng.',
  },
  {
    id: 'rx_thermite_cuo',
    name_vi: 'Nhiệt Nhôm Đồng Oxide',
    category: 'ThermiteRedox',
    reactants: ['Al', 'CuO'],
    balanced_equation: '2Al + 3CuO -> Al2O3 + 3Cu',
    exothermic: true,
    condition: 'Heat',
    effect_badge: 'AOE 110 • Tia lửa xanh lục',
    note_vi: 'Phản ứng nhiệt nhôm tốc độ siêu nhanh, thiêu đốt diện rộng.',
  },
  {
    id: 'rx_zn_cuso4',
    name_vi: 'Pin Daniell (Zn + CuSO4)',
    category: 'ThermiteRedox',
    reactants: ['Zn', 'CuSO4'],
    balanced_equation: 'Zn + CuSO4 -> ZnSO4 + Cu',
    exothermic: true,
    condition: null,
    effect_badge: 'AOE 74 • Xuyên giáp • 1.10V',
    note_vi: 'Kẽm đẩy Đồng tạo dòng điện hóa giải phóng năng lượng.',
  },
  // Phóng xạ
  {
    id: 'rx_u235_fission',
    name_vi: 'Phân Hạch Dây Chuyền U-235',
    category: 'NuclearRadioactive',
    reactants: ['U', 'n'],
    balanced_equation: 'U-235 + n -> Ba-141 + Kr-92 + 3n',
    exothermic: true,
    condition: 'Neutron',
    effect_badge: 'Sát Thương Chuẩn 140 • Đẩy lùi',
    note_vi: 'Giải phóng 200 MeV xuyên hoàn toàn giáp và kháng phép.',
  },
  {
    id: 'rx_pu239_fission',
    name_vi: 'Phân Hạch Plutoni-239',
    category: 'NuclearRadioactive',
    reactants: ['Pu', 'n'],
    balanced_equation: 'Pu-239 + n -> Xe + Zr + 3n',
    exothermic: true,
    condition: 'Neutron',
    effect_badge: 'Sát Thương Chuẩn 150 • Bức xạ',
    note_vi: 'Phân hạch chuỗi cực mạnh, tiêu hao nhẹ HP chu kỳ bán rã.',
  },
  {
    id: 'rx_dt_fusion',
    name_vi: 'Nhiệt Hạch Deuteri - Triti',
    category: 'NuclearRadioactive',
    reactants: ['H', 'H'],
    balanced_equation: '2H -> He + n',
    exothermic: true,
    condition: 'Plasma',
    effect_badge: 'Sát Thương Chuẩn 155 • 17.6 MeV',
    note_vi: 'Phản ứng lõi mặt trời giải phóng năng lượng thuần khiết.',
  },
  {
    id: 'rx_po210_alpha',
    name_vi: 'Bức Xạ Alpha Poloni-210',
    category: 'NuclearRadioactive',
    reactants: ['Po'],
    balanced_equation: 'Po-210 -> Pb-206 + He-4',
    exothermic: true,
    condition: 'Decay',
    effect_badge: 'Sát Thương Chuẩn 115',
    note_vi: 'Phát hạt alpha cường độ cao xuyên qua khiên thông thường.',
  },
  // Khí hiếm
  {
    id: 'rx_he_shield',
    name_vi: 'Màn Chắn Siêu Lạnh Heli',
    category: 'NobleGasShield',
    reactants: ['He'],
    balanced_equation: 'He (1s²) -> Khiên Trơ 4.2K',
    exothermic: false,
    condition: 'Cryo',
    effect_badge: 'Khiên Miễn CC 85 • Hồi 28',
    note_vi: 'Cấu hình bão hòa chặn đứng mọi hiệu ứng khống chế.',
  },
  {
    id: 'rx_ar_blanket',
    name_vi: 'Lớp Phủ Khí Trơ Argon',
    category: 'NobleGasShield',
    reactants: ['Ar', 'O2'],
    balanced_equation: 'Ar + O2 -> Màn Chắn Khí Trơ',
    exothermic: false,
    condition: null,
    effect_badge: 'Khiên Miễn CC 90 • Chống cháy',
    note_vi: 'Đẩy lùi O₂, vô hiệu hóa thiêu đốt và gỉ sét kim loại.',
  },
  {
    id: 'rx_xe_f4',
    name_vi: 'Tổng hợp Xenon Tetrafluoride',
    category: 'NobleGasShield',
    reactants: ['Xe', 'F2'],
    balanced_equation: 'Xe + 2F2 -> XeF4',
    exothermic: true,
    condition: 'Heat',
    effect_badge: 'Khiên Miễn CC 102 • Hồi 34',
    note_vi: 'Phá vỡ tính trơ ở 400°C tạo giáp tinh thể vuông phẳng.',
  },
  {
    id: 'rx_og_relativistic',
    name_vi: 'Lá Chắn Tương Đối Tính Oganesson',
    category: 'NobleGasShield',
    reactants: ['Og'],
    balanced_equation: 'Og (Z=118) -> Vỏ Lượng Tử',
    exothermic: false,
    condition: null,
    effect_badge: 'Khiên Miễn CC 120 • Tối thượng',
    note_vi: 'Hiệu ứng tương đối tính hấp thụ toàn bộ khống chế diện rộng.',
  },
];

const CHAPTER_TABS: Array<{
  id: ChapterId;
  num: string;
  shortTitle: string;
  fullTitle: string;
  icon: React.FC<{ className?: string }>;
}> = [
  { id: 1, num: '01', shortTitle: 'Bắt Đầu & Liên Thông', fullTitle: 'Chương 1 — Bắt Đầu & Liên Thông 2 Chế Độ', icon: Compass },
  { id: 2, num: '02', shortTitle: 'Đấu Bài TCG', fullTitle: 'Chương 2 — Toàn Tập Đấu Bài (Chuẩn Yu-Gi-Oh!)', icon: Layers },
  { id: 3, num: '03', shortTitle: 'Đấu Trường MOBA', fullTitle: 'Chương 3 — Toàn Tập Đấu Trường MOBA 2.5D', icon: Swords },
  { id: 4, num: '04', shortTitle: 'Phản Ứng & Nguyên Tố', fullTitle: 'Chương 4 — Bảng Phản Ứng & Bách Khoa Nguyên Tố', icon: FlaskConical },
];

const CROSS_MODE_FLOW = [
  {
    step: '01',
    title: 'Mở Thẻ Nguyên Tố',
    badge: 'Gói Thẻ / Chế Tạo',
    example: 'Mở gói nhận Thẻ Na (Natri), Fe (Sắt), Ag (Bạc) hoặc Urani.',
    icon: Layers,
    accent: 'text-cyan-ion border-cyan-ion/40 bg-cyan-ion/10',
  },
  {
    step: '02',
    title: 'Tự Mở Khóa Tướng MOBA',
    badge: 'Sở Hữu 1 Dùng 2',
    example: 'Sở hữu Thẻ Na trong Kho → Tướng Na Chiến Binh tự mở khóa ngay ở MOBA.',
    icon: Swords,
    accent: 'text-amber-300 border-amber-400/40 bg-amber-400/10',
  },
  {
    step: '03',
    title: 'Đồng Bộ Thông Thạo Lv.1–10',
    badge: 'Chung Tiến Trình',
    example: 'Chơi TCG hay MOBA đều tăng chung Thông Thạo → mở Khung Avatar & Hào Quang.',
    icon: Award,
    accent: 'text-lime-mineral border-lime-mineral/40 bg-lime-mineral/10',
  },
  {
    step: '04',
    title: 'Ghép Thẻ Thành Chiêu Q/W/E/R',
    badge: 'Xưởng Kỹ Năng',
    example: 'Lắp thẻ Na + H₂O vào Ô Q → Tướng Na tung Thủy Phân Bùng Nổ trên chiến trường.',
    icon: Zap,
    accent: 'text-coral-reaction border-coral-reaction/40 bg-coral-reaction/10',
  },
];

const TEN_EARN_WAYS = [
  { id: 1, title: 'Thực Chiến 3 Phút', reward: '+500 ELC • 1 Gói', icon: Play, action: 'tutorial' as const },
  { id: 2, title: 'Điểm Danh 7/30 Ngày', reward: '+ELC • Ngày 7 Huyền Thoại', icon: Calendar, action: 'ECONOMY' as const },
  { id: 3, title: 'Nhiệm Vụ Ngày & Tuần', reward: '4 Rương 25%–100%', icon: CheckCircle2, action: 'MISSIONS' as const },
  { id: 4, title: 'Thắng TCG & MOBA', reward: '+ELC + Thông Thạo', icon: Swords, action: 'PLAY' as const },
  { id: 5, title: 'Lab Tia Chớp 30s', reward: '+ELC cân bằng nhanh', icon: Zap, action: 'ECONOMY' as const },
  { id: 6, title: 'Vòng Quay Nguyên Tố', reward: '1 Lượt/ngày • ATM/Gói', icon: Sparkles, action: 'ECONOMY' as const },
  { id: 7, title: 'Tháp Thí Nghiệm 15T', reward: 'Boss Hợp Chất • +ATM', icon: Flame, action: 'TCG_MENU' as const },
  { id: 8, title: 'Mốc Bảng Tuần Hoàn', reward: 'Đủ Họ • +ATM & Danh Hiệu', icon: Atom, action: 'CODEX' as const },
  { id: 9, title: 'Thưởng Xếp Hạng', reward: 'Đồng → Đồng Vị Huyền Thoại', icon: Trophy, action: 'RANKED' as const },
  { id: 10, title: 'Giftcode & Hòm Thư', reward: 'Quà Server & Sự Kiện', icon: Gift, action: 'EVENTS' as const },
];

type BoardZoneKey = 'FIELD' | 'MONSTER' | 'SPELL_TRAP' | 'MAIN_DECK' | 'EXTRA_DECK' | 'GY' | 'BANISHED';

const BOARD_ZONE_INFO: Record<BoardZoneKey, { title: string; rule: string; badge: string }> = {
  FIELD: {
    title: 'Ô Môi Trường (1 Ô)',
    badge: 'Field Zone',
    rule: 'Đặt Phép Môi Trường (Bể H₂SO₄, Lò Hạt Nhân, Chân Không) tác động toàn sân.',
  },
  MONSTER: {
    title: '5 Ô Quái Thú Chính (M1–M5)',
    badge: 'Main Monster',
    rule: 'Triệu hồi Nguyên Tố & Boss Dung Hợp theo Thế Công (dọc) hoặc Thế Thủ/Úp (ngang).',
  },
  SPELL_TRAP: {
    title: '5 Ô Phép & Bẫy (S1–S5)',
    badge: 'Spell / Trap',
    rule: 'Kích hoạt Phép Hợp Chất hoặc Úp Bẫy Phản Công (Bẫy cần úp 1 lượt trước khi lật).',
  },
  MAIN_DECK: {
    title: 'Bộ Bài Chính (40–60 Lá)',
    badge: 'Main Deck',
    rule: 'Tối đa 3 bản sao mỗi lá. Hết bài không thể rút sẽ bị xử thua ngay.',
  },
  EXTRA_DECK: {
    title: 'Bộ Bài Phụ (Tối Đa 15 Lá)',
    badge: 'Extra Deck',
    rule: 'Chứa Boss Hợp Chất Dung Hợp (Fusion), Đồng Bộ (Synchro) và Chồng Lớp (Xyz).',
  },
  GY: {
    title: 'Mộ Bài (Graveyard)',
    badge: 'GY',
    rule: 'Nơi chứa thẻ đã phá hủy hoặc Phép/Bẫy đã dùng — nhiều thẻ có thể tái chế từ đây.',
  },
  BANISHED: {
    title: 'Khu Trục Xuất (Banished)',
    badge: 'Banished',
    rule: 'Thẻ bị loại hoàn toàn khỏi vòng tuần hoàn trận đấu, cực khó hồi sinh.',
  },
};

const SIX_PHASES = [
  { code: 'DP', name: 'Rút Bài', rule: 'Rút 1 lá mở lượt (Người đi trước Lượt 1 bỏ qua bước này).' },
  { code: 'SP', name: 'Pha Chờ', rule: 'Giải hiệu ứng định kỳ đầu lượt (đốt nhiệt, phân rã bán rã).' },
  { code: 'MP1', name: 'Pha Chính 1', rule: 'Triệu hồi thường (1 lần), Triệu hồi Đặc Biệt, kích Phép, Úp Bẫy.' },
  { code: 'BP', name: 'Chiến Đấu', rule: 'Tuyên bố tấn công, tính sát thương LP & kích hoạt Va Chạm Hóa Học.' },
  { code: 'MP2', name: 'Pha Chính 2', rule: 'Củng cố đội hình, Dung Hợp bổ sung hoặc úp Bẫy bảo vệ sau giao chiến.' },
  { code: 'EP', name: 'Kết Lượt', rule: 'Giải hiệu ứng cuối lượt, xả bài thừa nếu trên tay quá 6 lá.' },
];

const REACTION_CATEGORY_FILTERS: Array<{
  key: ReactionCategoryKey;
  label: string;
  chipClass: string;
}> = [
  { key: 'ALL', label: 'Tất Cả', chipClass: 'border-cyan-ion/50 text-cyan-ion bg-cyan-ion/10' },
  { key: 'AlkaliWaterExplosion', label: 'Kiềm + Nước', chipClass: 'border-amber-400/50 text-amber-300 bg-amber-400/10' },
  { key: 'AcidBaseNeutralization', label: 'Axit - Bazơ', chipClass: 'border-lime-mineral/50 text-lime-mineral bg-lime-mineral/10' },
  { key: 'PrecipitationCrowdControl', label: 'Kết Tủa', chipClass: 'border-sky-400/50 text-sky-300 bg-sky-400/10' },
  { key: 'ThermiteRedox', label: 'Nhiệt Nhôm', chipClass: 'border-coral-reaction/50 text-coral-reaction bg-coral-reaction/10' },
  { key: 'NuclearRadioactive', label: 'Phóng Xạ', chipClass: 'border-emerald-400/50 text-emerald-300 bg-emerald-400/10' },
  { key: 'NobleGasShield', label: 'Khí Hiếm', chipClass: 'border-purple-400/50 text-purple-300 bg-purple-400/10' },
];

const ELEMENT_FAMILY_FILTERS: Array<{
  key: string;
  label: string;
  synergy: string;
}> = [
  { key: 'ALL', label: 'Tất cả (118)', synergy: 'Chọn họ để xem cộng hưởng 2 / 4 / 6 nguyên tố' },
  { key: 'ALKALI_METAL', label: 'Kim Loại Kiềm', synergy: '2/4/6: +20%/+45%/+80% sát thương nổ với Nước' },
  { key: 'ALKALINE_EARTH', label: 'Kiềm Thổ', synergy: '2/4/6: +15%/+35%/+60% Giáp Oxit & Tạo kết tủa' },
  { key: 'TRANSITION_METAL', label: 'Chuyển Tiếp', synergy: '2/4/6: +18%/+40%/+70% Giáp Hợp Kim & Xúc Tác' },
  { key: 'HALOGEN', label: 'Halogen', synergy: '2/4/6: Đòn đánh gây Ăn Mòn + tăng tốc đẩy muối' },
  { key: 'NOBLE_GAS', label: 'Khí Hiếm', synergy: '2/4/6: Nhận Khiên Trơ miễn khống chế đầu mỗi lượt' },
  { key: 'NONMETAL', label: 'Phi Kim', synergy: '2/4/6: Giảm tiêu hao năng lượng & tăng sát thương cháy' },
  { key: 'ACTINIDE', label: 'Phóng Xạ', synergy: '2/4/6: +25%/+55%/+95% Sát Thương Chuẩn xuyên giáp' },
];

const SUBSCRIPT_MAP: Record<string, string> = {
  '0': '₀',
  '1': '₁',
  '2': '₂',
  '3': '₃',
  '4': '₄',
  '5': '₅',
  '6': '₆',
  '7': '₇',
  '8': '₈',
  '9': '₉',
};

function formatPrettyEquation(eq: string): string {
  return eq
    .replace(/->/g, '→')
    .replace(/([A-Za-z)])(\d+)/g, (_m, prefix: string, digits: string) => {
      const sub = digits
        .split('')
        .map((d) => SUBSCRIPT_MAP[d] ?? d)
        .join('');
      return `${prefix}${sub}`;
    });
}

function summarizeReactionEffect(r: CoreChemicalReaction): string {
  const parts: string[] = [];
  if (r.effect.true_damage > 0) parts.push(`Sát thương chuẩn ${r.effect.true_damage}`);
  if (r.effect.aoe_damage > 0) parts.push(`AOE ${r.effect.aoe_damage}`);
  if (r.effect.stun_petrify_turns > 0) parts.push(`Hóa đá ${r.effect.stun_petrify_turns}L`);
  if (r.effect.cleanse_and_heal > 0) parts.push(`Giải độc +${r.effect.cleanse_and_heal}`);
  if (r.effect.cc_immune_shield > 0) parts.push(`Khiên trơ ${r.effect.cc_immune_shield}`);
  if (r.effect.armor_pierce_burn > 0) parts.push(`Xuyên/Đốt ${r.effect.armor_pierce_burn}`);
  if (r.effect.spawn_h2_tokens > 0) parts.push(`+${r.effect.spawn_h2_tokens} H₂`);
  return parts.slice(0, 3).join(' • ') || r.effect.applied_status;
}

function categoryLabelVi(cat: string): string {
  const map: Record<string, string> = {
    AlkaliWaterExplosion: 'Kiềm + Nước',
    AcidBaseNeutralization: 'Axit - Bazơ',
    PrecipitationCrowdControl: 'Kết Tủa',
    ThermiteRedox: 'Nhiệt Nhôm',
    HalogenDisplacement: 'Halogen',
    OrganicIndustrial: 'Hữu Cơ',
    NuclearRadioactive: 'Phóng Xạ',
    NobleGasShield: 'Khí Hiếm',
    Combustion: 'Cháy Nổ',
    Electrolysis: 'Điện Phân',
    CatalystBoost: 'Xúc Tác',
    MetalAcidCorrosion: 'Kim Loại - Axit',
  };
  return map[cat] ?? cat;
}

function categoryBadgeColor(cat: string): string {
  switch (cat) {
    case 'AlkaliWaterExplosion':
      return 'bg-amber-400/15 text-amber-300 border-amber-400/40';
    case 'AcidBaseNeutralization':
      return 'bg-lime-mineral/15 text-lime-mineral border-lime-mineral/40';
    case 'PrecipitationCrowdControl':
      return 'bg-sky-400/15 text-sky-300 border-sky-400/40';
    case 'ThermiteRedox':
      return 'bg-coral-reaction/15 text-coral-reaction border-coral-reaction/40';
    case 'NuclearRadioactive':
      return 'bg-emerald-400/15 text-emerald-300 border-emerald-400/40';
    case 'NobleGasShield':
      return 'bg-purple-400/15 text-purple-300 border-purple-400/40';
    default:
      return 'bg-cyan-ion/15 text-cyan-ion border-cyan-ion/40';
  }
}

function elementCategoryBadge(cat: ElementData['category']): { label: string; cls: string } {
  switch (cat) {
    case 'ALKALI_METAL':
      return { label: 'Kim loại kiềm', cls: 'border-amber-400/60 bg-amber-500/15 text-amber-200' };
    case 'ALKALINE_EARTH':
      return { label: 'Kiềm thổ', cls: 'border-orange-400/60 bg-orange-500/15 text-orange-200' };
    case 'TRANSITION_METAL':
      return { label: 'Chuyển tiếp', cls: 'border-cyan-ion/60 bg-cyan-ion/15 text-cyan-ion' };
    case 'HALOGEN':
      return { label: 'Halogen', cls: 'border-coral-reaction/60 bg-coral-reaction/15 text-coral-reaction' };
    case 'NOBLE_GAS':
      return { label: 'Khí hiếm', cls: 'border-purple-400/60 bg-purple-500/15 text-purple-200' };
    case 'ACTINIDE':
      return { label: 'Họ Actini', cls: 'border-emerald-400/60 bg-emerald-500/15 text-emerald-200' };
    case 'LANTHANIDE':
      return { label: 'Đất hiếm', cls: 'border-teal-400/60 bg-teal-500/15 text-teal-200' };
    case 'METALLOID':
      return { label: 'Á kim', cls: 'border-sky-400/60 bg-sky-500/15 text-sky-200' };
    case 'POST_TRANSITION':
      return { label: 'Sau chuyển tiếp', cls: 'border-indigo-400/60 bg-indigo-500/15 text-indigo-200' };
    default:
      return { label: 'Phi kim', cls: 'border-lime-mineral/60 bg-lime-mineral/15 text-lime-mineral' };
  }
}

function loadTriggeredReactions(): TriggeredReactionLog[] {
  try {
    if (typeof window === 'undefined') return [];
    const raw = window.localStorage.getItem(TRIGGERED_REACTIONS_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);

    if (Array.isArray(parsed)) {
      return parsed
        .map((item, idx): TriggeredReactionLog | null => {
          if (typeof item === 'string') {
            return {
              id: `${item}_${idx}`,
              name_vi: item,
              equation: item,
              category: 'Phản ứng',
              mode: 'TCG',
              count: 1,
              timestamp: Date.now(),
            };
          }
          if (item && typeof item === 'object') {
            const o = item as Record<string, unknown>;
            const id = String(o.id ?? o.reaction_id ?? o.equation ?? `rx_${idx}`);
            return {
              id,
              name_vi: String(o.name_vi ?? o.name ?? id),
              equation: String(o.equation ?? o.balanced_equation ?? ''),
              category: String(o.category ?? 'Phản ứng'),
              mode: String(o.mode ?? 'TCG'),
              count: Math.max(1, Number(o.count) || 1),
              timestamp: Number(o.timestamp) || Date.now(),
            };
          }
          return null;
        })
        .filter((x): x is TriggeredReactionLog => x !== null)
        .sort((a, b) => b.timestamp - a.timestamp);
    }

    if (parsed && typeof parsed === 'object') {
      return Object.entries(parsed as Record<string, unknown>).map(([key, val]) => {
        if (typeof val === 'number') {
          return {
            id: key,
            name_vi: key,
            equation: key,
            category: 'Phản ứng',
            mode: 'TCG',
            count: val,
            timestamp: Date.now(),
          };
        }
        const o = (val && typeof val === 'object' ? val : {}) as Record<string, unknown>;
        return {
          id: key,
          name_vi: String(o.name_vi ?? o.name ?? key),
          equation: String(o.equation ?? o.balanced_equation ?? ''),
          category: String(o.category ?? 'Phản ứng'),
          mode: String(o.mode ?? 'TCG'),
          count: Math.max(1, Number(o.count) || 1),
          timestamp: Number(o.timestamp) || Date.now(),
        };
      });
    }
    return [];
  } catch {
    return [];
  }
}

export const HandbookV4Tab: React.FC<HandbookV4TabProps> = ({
  onStartTutorial,
  onNavigate,
}) => {
  const topRef = useRef<HTMLDivElement | null>(null);
  const [chapter, setChapter] = useState<ChapterId>(1);
  const [tutorialClaimed, setTutorialClaimed] = useState<boolean>(() => {
    try {
      return typeof window !== 'undefined' && window.localStorage.getItem(TUTORIAL_CLAIMED_KEY) === '1';
    } catch {
      return false;
    }
  });

  // Chapter 1 interactive flow highlight
  const [activeFlowIdx, setActiveFlowIdx] = useState<number>(0);

  // Chapter 2 interactive board & phases
  const [selectedZone, setSelectedZone] = useState<BoardZoneKey>('MONSTER');
  const [selectedPhaseIdx, setSelectedPhaseIdx] = useState<number>(3);

  // Chapter 4 search, reactions catalog, periodic dex, and triggered history
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [activeRxCategory, setActiveRxCategory] = useState<ReactionCategoryKey>('ALL');
  const [catalogReactions, setCatalogReactions] = useState<HandbookReactionItem[]>(
    FALLBACK_HANDBOOK_REACTIONS,
  );
  const [searchHits, setSearchHits] = useState<FuzzySearchHit[] | null>(null);
  const [activeElementFamily, setActiveElementFamily] = useState<string>('ALL');
  const [selectedElement, setSelectedElement] = useState<ElementData>(
    () => ALL_ELEMENTS.find((e) => e.symbol === 'Na') ?? ALL_ELEMENTS[0],
  );
  const [triggeredLogs, setTriggeredLogs] = useState<TriggeredReactionLog[]>(() =>
    loadTriggeredReactions(),
  );

  // Load full authentic reactions catalog from Rust core if available
  useEffect(() => {
    let alive = true;
    wasmBridge
      .getCoreCatalog()
      .then((bundle) => {
        if (!alive || !bundle.reactions || bundle.reactions.length < 15) return;
        const mapped: HandbookReactionItem[] = bundle.reactions.map((r) => ({
          id: r.id,
          name_vi: r.name_vi,
          category: r.category,
          reactants: r.reactants,
          balanced_equation: r.balanced_equation,
          exothermic: r.exothermic,
          condition: r.condition,
          effect_badge: summarizeReactionEffect(r),
          note_vi: r.note_vi,
        }));
        setCatalogReactions(mapped);
      })
      .catch(() => {
        // Fallback already populated
      });
    return () => {
      alive = false;
    };
  }, []);

  // Refresh triggered reactions log & tutorial claimed state dynamically
  useEffect(() => {
    const syncStorage = () => {
      setTriggeredLogs(loadTriggeredReactions());
      try {
        setTutorialClaimed(window.localStorage.getItem(TUTORIAL_CLAIMED_KEY) === '1');
      } catch {
        // ignore
      }
    };
    window.addEventListener('storage', syncStorage);
    window.addEventListener('elementa:reaction-triggered', syncStorage);
    return () => {
      window.removeEventListener('storage', syncStorage);
      window.removeEventListener('elementa:reaction-triggered', syncStorage);
    };
  }, []);

  // Fast live fuzzy search via wasmBridge.fuzzySearch with local fallback
  useEffect(() => {
    const q = searchQuery.trim();
    if (!q) {
      setSearchHits(null);
      return;
    }
    let cancelled = false;
    wasmBridge
      .fuzzySearch(q, 30)
      .then((hits) => {
        if (cancelled) return;
        setSearchHits(hits);
      })
      .catch(() => {
        if (cancelled) return;
        setSearchHits(null);
      });
    return () => {
      cancelled = true;
    };
  }, [searchQuery]);

  const handleSelectChapter = (nextChapter: ChapterId) => {
    sound.playUiClick();
    setChapter(nextChapter);
    if (topRef.current) {
      topRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  // Filtered reactions combining category filter + fuzzySearch hits + local fallback matching
  const filteredReactions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const byCat =
      activeRxCategory === 'ALL'
        ? catalogReactions
        : catalogReactions.filter((r) => r.category === activeRxCategory);

    if (!q) {
      return byCat.slice(0, 24);
    }

    const hitIdSet = new Set(
      (searchHits ?? []).filter((h) => h.domain === 'Reaction').map((h) => h.id),
    );

    const matched = byCat.filter((r) => {
      if (hitIdSet.has(r.id)) return true;
      return (
        r.name_vi.toLowerCase().includes(q) ||
        r.balanced_equation.toLowerCase().includes(q) ||
        r.reactants.some((rc) => rc.toLowerCase().includes(q)) ||
        categoryLabelVi(r.category).toLowerCase().includes(q) ||
        r.note_vi.toLowerCase().includes(q)
      );
    });

    return matched.slice(0, 30);
  }, [catalogReactions, activeRxCategory, searchQuery, searchHits]);

  // Filtered Periodic Dex elements
  const filteredElements = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const hitSymbols = new Set(
      (searchHits ?? []).filter((h) => h.domain === 'Element').map((h) => h.id.toLowerCase()),
    );

    return ALL_ELEMENTS.filter((el) => {
      if (activeElementFamily !== 'ALL' && el.category !== activeElementFamily) return false;
      if (!q) return true;
      if (hitSymbols.has(el.symbol.toLowerCase()) || hitSymbols.has(String(el.z))) return true;
      return (
        el.symbol.toLowerCase() === q ||
        el.symbol.toLowerCase().includes(q) ||
        el.name_vi.toLowerCase().includes(q) ||
        el.name_iupac.toLowerCase().includes(q) ||
        String(el.z) === q
      );
    });
  }, [activeElementFamily, searchQuery, searchHits]);

  const relatedElementReactions = useMemo(() => {
    const sym = selectedElement.symbol;
    const formulaTokenRegex = new RegExp(`(^|[^A-Za-z])${sym}(?![a-z])`);
    return catalogReactions
      .filter(
        (r) =>
          r.reactants.some((rc) => formulaTokenRegex.test(rc)) ||
          formulaTokenRegex.test(r.balanced_equation),
      )
      .slice(0, 4);
  }, [selectedElement, catalogReactions]);

  const activeFamilySynergy =
    ELEMENT_FAMILY_FILTERS.find((f) => f.key === activeElementFamily)?.synergy ??
    ELEMENT_FAMILY_FILTERS[0].synergy;

  const activeZoneMeta = BOARD_ZONE_INFO[selectedZone];
  const activePhaseMeta = SIX_PHASES[selectedPhaseIdx];

  return (
    <div ref={topRef} className="w-full max-w-6xl mx-auto px-3 sm:px-6 pb-14 pt-3 sm:pt-5 space-y-5 overflow-x-hidden">
      {/* Header + 4 Clean Single-Scroll Chapter Tabs (NO nested sub-menus) */}
      <section className="rounded-2xl border border-navy-light/80 bg-navy-dark/95 p-3 sm:p-4 space-y-3 shadow-xl">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-cyan-ion/15 border border-cyan-ion/40 flex items-center justify-center shrink-0">
              <BookOpen className="w-5 h-5 text-cyan-ion" />
            </div>
            <div className="min-w-0">
              <h1 className="text-base sm:text-xl font-black text-ivory leading-snug tracking-tight">
                Sổ Tay Toàn Diện ELEMENTA
              </h1>
              <p className="text-xs text-ivory-muted">
                4 Chương liền mạch • Tra cứu nhanh Đấu Bài TCG, MOBA 2.5D & Hóa Học
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              sound.playUiClick();
              onStartTutorial();
            }}
            className="min-h-[44px] px-3.5 py-2 rounded-xl bg-gradient-to-r from-cyan-ion to-lime-mineral text-obsidian font-extrabold text-xs sm:text-sm flex items-center gap-2 hover:brightness-105 shadow-md shadow-cyan-ion/20 shrink-0"
          >
            <Play className="w-4 h-4 fill-current shrink-0" />
            <span className="truncate">Thực Chiến 3 Phút</span>
          </button>
        </div>

        {/* Exactly 4 Top Chapter Tabs */}
        <nav
          aria-label="Chọn chương sổ tay"
          className="grid grid-cols-2 lg:grid-cols-4 gap-2"
        >
          {CHAPTER_TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = chapter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                aria-current={isActive ? 'page' : undefined}
                onClick={() => handleSelectChapter(tab.id)}
                className={`min-h-[48px] px-3 py-2.5 rounded-xl border text-left transition-colors flex items-center gap-2.5 min-w-0 ${
                  isActive
                    ? 'bg-cyan-ion text-obsidian border-cyan-ion font-black shadow-md shadow-cyan-ion/25'
                    : 'bg-navy/90 border-navy-light/80 text-ivory-muted hover:text-ivory hover:border-cyan-ion/40 font-bold'
                }`}
              >
                <span
                  className={`px-1.5 py-0.5 rounded font-mono text-[11px] font-black shrink-0 ${
                    isActive ? 'bg-obsidian/20 text-obsidian' : 'bg-obsidian/70 text-cyan-ion'
                  }`}
                >
                  {tab.num}
                </span>
                <Icon className="w-4 h-4 shrink-0" />
                <span className="text-xs sm:text-sm leading-snug truncate">{tab.shortTitle}</span>
              </button>
            );
          })}
        </nav>
      </section>

      {/* ========================================================================
          CHƯƠNG 1 — BẮT ĐẦU & LIÊN THÔNG 2 CHẾ ĐỘ
         ======================================================================== */}
      {chapter === 1 && (
        <div className="space-y-6 animate-fadeIn">
          {/* Hero CTA Card */}
          <section className="rounded-2xl border border-cyan-ion/40 bg-gradient-to-br from-navy via-navy-dark to-obsidian p-4 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-1.5 min-w-0">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-cyan-ion/15 border border-cyan-ion/40 text-cyan-ion text-[11px] font-bold">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>CHƯƠNG 1 • KHỞI ĐẦU NHANH</span>
                </div>
                <h2 className="text-lg sm:text-2xl font-black text-ivory leading-snug">
                  1 Kho Nguyên Tố — Làm Chủ Cả Đấu Bài & MOBA 2.5D
                </h2>
              </div>
              {tutorialClaimed && (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-lime-mineral/15 border border-lime-mineral/50 text-lime-mineral text-xs font-bold">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Đã nhận quà Tân Thủ
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  sound.playUiClick();
                  onStartTutorial();
                }}
                className="min-h-[48px] px-4 sm:px-5 py-3 rounded-xl bg-gradient-to-r from-cyan-ion via-sky-300 to-lime-mineral text-obsidian font-black text-xs sm:text-sm flex items-center gap-2 shadow-lg shadow-cyan-ion/25 hover:brightness-105"
              >
                <Play className="w-4 h-4 fill-current shrink-0" />
                <span>Học Chơi Nhanh 3 Phút (+500 ELC &amp; 1 Gói Thẻ)</span>
              </button>

              {onNavigate && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      sound.playUiClick();
                      onNavigate('TCG_MENU');
                    }}
                    className="min-h-[44px] px-3.5 py-2 rounded-xl border border-navy-light bg-navy hover:border-cyan-ion/60 text-ivory font-bold text-xs sm:text-sm flex items-center gap-1.5"
                  >
                    <Layers className="w-4 h-4 text-cyan-ion" />
                    <span>Vào Đấu Bài</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      sound.playUiClick();
                      onNavigate('MOBA_MENU');
                    }}
                    className="min-h-[44px] px-3.5 py-2 rounded-xl border border-navy-light bg-navy hover:border-coral-reaction/60 text-ivory font-bold text-xs sm:text-sm flex items-center gap-1.5"
                  >
                    <Swords className="w-4 h-4 text-coral-reaction" />
                    <span>Vào MOBA 2.5D</span>
                  </button>
                </>
              )}
            </div>
          </section>

          {/* Visual Cross-Mode Flow Diagram */}
          <section className="rounded-2xl border border-navy-light/80 bg-navy-dark/90 p-4 sm:p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm sm:text-base font-black text-ivory flex items-center gap-2">
                <Zap className="w-4 h-4 text-cyan-ion" />
                <span>Chuỗi Liên Thông 2 Chế Độ</span>
              </h3>
              <span className="text-[11px] font-mono text-ivory-muted">Chạm từng bước xem ví dụ</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 relative">
              {CROSS_MODE_FLOW.map((item, idx) => {
                const Icon = item.icon;
                const active = activeFlowIdx === idx;
                return (
                  <button
                    key={item.step}
                    type="button"
                    onClick={() => {
                      sound.playUiClick();
                      setActiveFlowIdx(idx);
                    }}
                    className={`relative rounded-xl border p-3.5 text-left transition-all flex flex-col justify-between gap-2.5 min-w-0 ${
                      active
                        ? 'border-cyan-ion bg-navy ring-2 ring-cyan-ion/40'
                        : 'border-navy-light/70 bg-obsidian/75 hover:border-cyan-ion/40'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className={`w-9 h-9 rounded-lg border flex items-center justify-center shrink-0 ${item.accent}`}>
                        <Icon className="w-4 h-4" />
                      </span>
                      <span className="font-mono text-xs font-black text-ivory-muted">
                        BƯỚC {item.step}
                      </span>
                    </div>
                    <div className="space-y-1">
                      <div className="text-sm font-extrabold text-ivory leading-snug">{item.title}</div>
                      <span className="inline-block px-2 py-0.5 rounded bg-navy-light/70 text-[10px] font-bold text-cyan-ion">
                        {item.badge}
                      </span>
                    </div>
                    {idx < CROSS_MODE_FLOW.length - 1 && (
                      <ArrowRight className="hidden lg:block w-4 h-4 text-cyan-ion/70 absolute -right-3.5 top-1/2 -translate-y-1/2 z-10" />
                    )}
                  </button>
                );
              })}
            </div>

            {/* Interactive Flow Example Strip */}
            <div className="rounded-xl border border-cyan-ion/30 bg-cyan-ion/10 px-3.5 py-2.5 flex items-center gap-2.5">
              <span className="px-2 py-0.5 rounded bg-cyan-ion text-obsidian font-mono font-black text-xs shrink-0">
                BƯỚC {CROSS_MODE_FLOW[activeFlowIdx].step}
              </span>
              <p className="text-xs sm:text-sm font-semibold text-ivory leading-snug">
                {CROSS_MODE_FLOW[activeFlowIdx].example}
              </p>
            </div>
          </section>

          {/* 10 Ways to Earn ELC & ATM */}
          <section className="rounded-2xl border border-navy-light/80 bg-navy-dark/90 p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm sm:text-base font-black text-ivory flex items-center gap-2">
                <Coins className="w-4 h-4 text-amber-300" />
                <span>10 Nguồn Kiếm ELC &amp; ATM Miễn Phí</span>
              </h3>
              <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono">
                <span className="px-2 py-0.5 rounded bg-lime-mineral/15 border border-lime-mineral/40 text-lime-mineral font-bold">
                  ELC • Electron Coin
                </span>
                <span className="px-2 py-0.5 rounded bg-cyan-ion/15 border border-cyan-ion/40 text-cyan-ion font-bold">
                  ATM • Atom Crystal
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
              {TEN_EARN_WAYS.map((way) => {
                const Icon = way.icon;
                const clickable = way.action === 'tutorial' || Boolean(onNavigate);
                return (
                  <button
                    key={way.id}
                    type="button"
                    disabled={!clickable}
                    onClick={() => {
                      sound.playUiClick();
                      if (way.action === 'tutorial') {
                        onStartTutorial();
                      } else if (onNavigate) {
                        onNavigate(way.action);
                      }
                    }}
                    className={`rounded-xl border border-navy-light/70 bg-obsidian/80 p-3 text-left flex flex-col justify-between gap-2 transition-colors min-w-0 ${
                      clickable ? 'hover:border-cyan-ion/50 cursor-pointer' : 'cursor-default'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <Icon className="w-4 h-4 text-cyan-ion shrink-0" />
                      <span className="font-mono text-[10px] font-bold text-ivory-muted">
                        #{way.id}
                      </span>
                    </div>
                    <div className="space-y-1 min-w-0">
                      <div className="text-xs font-extrabold text-ivory leading-snug truncate">
                        {way.title}
                      </div>
                      <div className="text-[11px] font-mono font-semibold text-lime-mineral leading-snug">
                        {way.reward}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {/* ========================================================================
          CHƯƠNG 2 — TOÀN TẬP ĐẤU BÀI (CHUẨN YU-GI-OH!)
         ======================================================================== */}
      {chapter === 2 && (
        <div className="space-y-6 animate-fadeIn">
          {/* LP Modes Header */}
          <section className="rounded-2xl border border-navy-light/80 bg-navy-dark/95 p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="text-[11px] font-mono font-bold text-cyan-ion">CHƯƠNG 2 • ĐẤU BÀI CHIẾN THUẬT</span>
                <h2 className="text-lg sm:text-xl font-black text-ivory leading-snug">
                  Sơ Đồ Bàn Đấu 5+5+1 &amp; Luật LP Chuẩn
                </h2>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-3 py-1.5 rounded-xl bg-cyan-ion/15 border border-cyan-ion/50 font-mono font-black text-xs text-cyan-ion tabular-nums">
                  8000 LP • Standard / Ranked
                </span>
                <span className="px-3 py-1.5 rounded-xl bg-amber-400/15 border border-amber-400/50 font-mono font-black text-xs text-amber-300 tabular-nums">
                  4000 LP • Speed Duel
                </span>
              </div>
            </div>

            {/* Interactive 5+5+1 Mini-Board Diagram */}
            <div className="rounded-xl border border-navy-light bg-obsidian/90 p-3 sm:p-4 space-y-3">
              <div className="flex items-center justify-between text-[11px] text-ivory-muted">
                <span className="font-bold text-ivory">Chạm vào từng ô để xem luật chi tiết</span>
                <span className="font-mono">Main 40–60 • Extra 15</span>
              </div>

              {/* 7-column tabletop grid: [Field/Extra] [5 Main Zones] [GY+Banished / Main Deck] */}
              <div className="grid grid-cols-7 gap-1 sm:gap-2">
                {/* Row 1: Field | M1 M2 M3 M4 M5 | GY & Banished */}
                <button
                  type="button"
                  onClick={() => {
                    sound.playUiClick();
                    setSelectedZone('FIELD');
                  }}
                  className={`min-h-[56px] sm:min-h-[60px] rounded-lg border p-1 sm:p-1.5 text-center flex flex-col items-center justify-center transition-colors min-w-0 ${
                    selectedZone === 'FIELD'
                      ? 'border-lime-mineral bg-lime-mineral/20 text-lime-mineral ring-2 ring-lime-mineral/60'
                      : 'border-lime-mineral/40 bg-lime-mineral/5 text-lime-mineral/80 hover:bg-lime-mineral/15'
                  }`}
                >
                  <span className="font-mono font-black text-[9px] sm:text-xs">FIELD</span>
                  <span className="text-[9px] hidden sm:inline">Môi trường</span>
                </button>

                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={`m-${n}`}
                    type="button"
                    onClick={() => {
                      sound.playUiClick();
                      setSelectedZone('MONSTER');
                    }}
                    className={`min-h-[56px] sm:min-h-[60px] rounded-lg border p-1 sm:p-1.5 text-center flex flex-col items-center justify-center transition-colors min-w-0 ${
                      selectedZone === 'MONSTER'
                        ? 'border-amber-400 bg-amber-400/20 text-amber-200 ring-2 ring-amber-400/60'
                        : 'border-amber-400/40 bg-amber-500/5 text-amber-300/80 hover:bg-amber-400/15'
                    }`}
                  >
                    <span className="font-mono font-black text-[10px] sm:text-xs">M{n}</span>
                    <span className="text-[9px] hidden sm:inline">Quái Thú</span>
                  </button>
                ))}

                <div className="grid grid-rows-2 gap-1 min-w-0">
                  <button
                    type="button"
                    onClick={() => {
                      sound.playUiClick();
                      setSelectedZone('GY');
                    }}
                    className={`rounded border px-0.5 text-[8px] sm:text-[9px] font-mono font-bold transition-colors truncate ${
                      selectedZone === 'GY'
                        ? 'border-ivory bg-ivory/20 text-ivory'
                        : 'border-navy-light bg-navy text-ivory-muted hover:text-ivory'
                    }`}
                  >
                    GY
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      sound.playUiClick();
                      setSelectedZone('BANISHED');
                    }}
                    className={`rounded border px-0.5 text-[8px] sm:text-[9px] font-mono font-bold transition-colors truncate ${
                      selectedZone === 'BANISHED'
                        ? 'border-coral-reaction bg-coral-reaction/20 text-coral-reaction'
                        : 'border-coral-reaction/40 bg-coral-reaction/5 text-coral-reaction/80'
                    }`}
                  >
                    TRỤC
                  </button>
                </div>

                {/* Row 2: Extra Deck | S1 S2 S3 S4 S5 | Main Deck */}
                <button
                  type="button"
                  onClick={() => {
                    sound.playUiClick();
                    setSelectedZone('EXTRA_DECK');
                  }}
                  className={`min-h-[56px] sm:min-h-[60px] rounded-lg border p-1 sm:p-1.5 text-center flex flex-col items-center justify-center transition-colors min-w-0 ${
                    selectedZone === 'EXTRA_DECK'
                      ? 'border-purple-400 bg-purple-500/25 text-purple-200 ring-2 ring-purple-400/60'
                      : 'border-purple-400/40 bg-purple-500/10 text-purple-300/80 hover:bg-purple-500/20'
                  }`}
                >
                  <span className="font-mono font-black text-[9px] sm:text-xs">EXTRA</span>
                  <span className="text-[8px] sm:text-[9px] font-mono">15</span>
                </button>

                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={`s-${n}`}
                    type="button"
                    onClick={() => {
                      sound.playUiClick();
                      setSelectedZone('SPELL_TRAP');
                    }}
                    className={`min-h-[56px] sm:min-h-[60px] rounded-lg border p-1 sm:p-1.5 text-center flex flex-col items-center justify-center transition-colors min-w-0 ${
                      selectedZone === 'SPELL_TRAP'
                        ? 'border-cyan-ion bg-cyan-ion/20 text-cyan-ion ring-2 ring-cyan-ion/60'
                        : 'border-cyan-ion/40 bg-cyan-ion/5 text-cyan-ion/80 hover:bg-cyan-ion/15'
                    }`}
                  >
                    <span className="font-mono font-black text-[10px] sm:text-xs">S{n}</span>
                    <span className="text-[9px] hidden sm:inline">Phép/Bẫy</span>
                  </button>
                ))}

                <button
                  type="button"
                  onClick={() => {
                    sound.playUiClick();
                    setSelectedZone('MAIN_DECK');
                  }}
                  className={`min-h-[56px] sm:min-h-[60px] rounded-lg border p-1 sm:p-1.5 text-center flex flex-col items-center justify-center transition-colors min-w-0 ${
                    selectedZone === 'MAIN_DECK'
                      ? 'border-copper-light bg-copper/25 text-copper-light ring-2 ring-copper-light/60'
                      : 'border-copper/50 bg-copper/10 text-copper-light/85 hover:bg-copper/20'
                  }`}
                >
                  <span className="font-mono font-black text-[9px] sm:text-xs">DECK</span>
                  <span className="text-[8px] sm:text-[9px] font-mono">40–60</span>
                </button>
              </div>

              {/* Active Zone Inspector */}
              <div className="rounded-lg border border-cyan-ion/30 bg-navy px-3 py-2.5 flex flex-wrap items-center gap-2">
                <span className="px-2 py-0.5 rounded bg-cyan-ion text-obsidian font-mono font-black text-[11px]">
                  {activeZoneMeta.badge}
                </span>
                <span className="text-xs sm:text-sm font-bold text-ivory">{activeZoneMeta.title}:</span>
                <span className="text-xs sm:text-sm text-ivory-muted">{activeZoneMeta.rule}</span>
              </div>
            </div>
          </section>

          {/* 6-Phase Bar + Turn 1 Rule */}
          <section className="rounded-2xl border border-navy-light/80 bg-navy-dark/90 p-4 sm:p-5 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm sm:text-base font-black text-ivory">
                6 Giai Đoạn Mỗi Lượt Đấu
              </h3>
              <span className="px-2.5 py-1 rounded-lg bg-coral-reaction/15 border border-coral-reaction/50 text-coral-reaction text-[11px] font-bold">
                Luật Lượt 1: Đi trước KHÔNG rút bài mở lượt &amp; KHÔNG có Pha BP
              </span>
            </div>

            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
              {SIX_PHASES.map((ph, idx) => {
                const active = selectedPhaseIdx === idx;
                return (
                  <button
                    key={ph.code}
                    type="button"
                    onClick={() => {
                      sound.playUiClick();
                      setSelectedPhaseIdx(idx);
                    }}
                    className={`min-h-[54px] rounded-xl border p-2 text-center transition-colors ${
                      active
                        ? 'border-cyan-ion bg-cyan-ion text-obsidian font-black'
                        : 'border-navy-light bg-obsidian/80 text-ivory hover:border-cyan-ion/50'
                    }`}
                  >
                    <div className="font-mono font-black text-sm">{ph.code}</div>
                    <div className={`text-[10px] font-semibold truncate ${active ? 'text-obsidian' : 'text-ivory-muted'}`}>
                      {ph.name}
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="rounded-xl border border-navy-light bg-obsidian/80 px-3.5 py-2.5 text-xs sm:text-sm text-ivory">
              <strong className="font-mono text-cyan-ion mr-2">{activePhaseMeta.code} ({activePhaseMeta.name}):</strong>
              <span>{activePhaseMeta.rule}</span>
            </div>
          </section>

          {/* Stance, Tribute Stars & Extra Deck Cheat-Sheet */}
          <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Stance & Tribute */}
            <div className="rounded-2xl border border-navy-light/80 bg-navy-dark/90 p-4 sm:p-5 space-y-4">
              <h3 className="text-sm sm:text-base font-black text-ivory flex items-center gap-2">
                <Star className="w-4 h-4 text-amber-300" />
                <span>Tư Thế Chiến Đấu &amp; Hiến Tế Sao</span>
              </h3>

              <div className="grid grid-cols-2 gap-2.5">
                <div className="rounded-xl border border-coral-reaction/40 bg-obsidian/85 p-3 space-y-1.5">
                  <div className="flex items-center gap-2">
                    <div className="w-5 h-7 rounded border-2 border-coral-reaction bg-coral-reaction/20 shrink-0" />
                    <span className="text-xs font-extrabold text-ivory">Thế Công (Dọc)</span>
                  </div>
                  <p className="text-[11px] text-ivory-muted leading-snug">
                    Dùng chỉ số <strong className="text-coral-reaction">ATK</strong>, được tấn công; thua trận bị trừ hiệu số LP.
                  </p>
                </div>

                <div className="rounded-xl border border-sky-400/40 bg-obsidian/85 p-3 space-y-1.5">
                  <div className="flex items-center gap-2">
                    <div className="w-7 h-5 rounded border-2 border-sky-400 bg-sky-400/20 shrink-0" />
                    <span className="text-xs font-extrabold text-ivory">Thế Thủ / Úp (Ngang)</span>
                  </div>
                  <p className="text-[11px] text-ivory-muted leading-snug">
                    Dùng chỉ số <strong className="text-sky-300">DEF</strong>, bảo vệ LP khi bị phá; úp mặt ẩn hiệu ứng.
                  </p>
                </div>
              </div>

              {/* Tribute Stars */}
              <div className="grid grid-cols-3 gap-2">
                <div className="rounded-xl border border-lime-mineral/40 bg-lime-mineral/10 p-2.5 text-center">
                  <div className="font-mono font-black text-xs text-lime-mineral">★ 1 – 4</div>
                  <div className="text-[11px] font-bold text-ivory mt-0.5">Miễn Phí</div>
                </div>
                <div className="rounded-xl border border-amber-400/40 bg-amber-400/10 p-2.5 text-center">
                  <div className="font-mono font-black text-xs text-amber-300">★ 5 – 6</div>
                  <div className="text-[11px] font-bold text-ivory mt-0.5">Hiến Tế 1 Quái</div>
                </div>
                <div className="rounded-xl border border-coral-reaction/40 bg-coral-reaction/10 p-2.5 text-center">
                  <div className="font-mono font-black text-xs text-coral-reaction">★ 7 – 12</div>
                  <div className="text-[11px] font-bold text-ivory mt-0.5">Hiến Tế 2 Quái</div>
                </div>
              </div>
            </div>

            {/* Extra Deck 3 Summon Types */}
            <div className="rounded-2xl border border-navy-light/80 bg-navy-dark/90 p-4 sm:p-5 space-y-3">
              <h3 className="text-sm sm:text-base font-black text-ivory flex items-center gap-2">
                <Layers className="w-4 h-4 text-purple-300" />
                <span>Triệu Hồi Bộ Bài Phụ (Extra Deck)</span>
              </h3>

              <div className="space-y-2">
                <div className="rounded-xl border border-purple-400/40 bg-purple-500/10 p-3 flex items-start justify-between gap-2">
                  <div>
                    <div className="text-xs font-extrabold text-purple-200">Dung Hợp (Fusion)</div>
                    <p className="text-[11px] text-ivory-muted mt-0.5">
                      Ghép nguyên liệu chuẩn tỷ lệ bằng Phép Dung Hợp (vd: <span className="font-mono text-ivory">2H + O → H₂O Tinh Linh</span>).
                    </p>
                  </div>
                  <span className="px-2 py-0.5 rounded bg-purple-400/20 font-mono text-[10px] font-bold text-purple-200 shrink-0">
                    TÍM
                  </span>
                </div>

                <div className="rounded-xl border border-slate-300/40 bg-slate-200/10 p-3 flex items-start justify-between gap-2">
                  <div>
                    <div className="text-xs font-extrabold text-ivory">Đồng Bộ (Synchro)</div>
                    <p className="text-[11px] text-ivory-muted mt-0.5">
                      <span className="font-mono text-ivory">1 Chất Xúc Tác (Tuner) + Quái thường</span> có tổng Sao khớp đúng cấp Boss.
                    </p>
                  </div>
                  <span className="px-2 py-0.5 rounded bg-ivory/20 font-mono text-[10px] font-bold text-ivory shrink-0">
                    TRẮNG
                  </span>
                </div>

                <div className="rounded-xl border border-amber-400/40 bg-obsidian/90 p-3 flex items-start justify-between gap-2">
                  <div>
                    <div className="text-xs font-extrabold text-amber-300">Chồng Lớp (Xyz)</div>
                    <p className="text-[11px] text-ivory-muted mt-0.5">
                      Xếp chồng <span className="font-mono text-ivory">2+ Quái cùng Sao</span> làm lõi năng lượng; tách 1 lớp để tung kỹ năng.
                    </p>
                  </div>
                  <span className="px-2 py-0.5 rounded bg-amber-400/20 font-mono text-[10px] font-bold text-amber-300 shrink-0">
                    ĐEN VÀNG
                  </span>
                </div>
              </div>
            </div>
          </section>

          {/* Spell Speed 1/2/3 & LIFO Chain Link Diagram */}
          <section className="rounded-2xl border border-navy-light/80 bg-navy-dark/90 p-4 sm:p-5 space-y-4">
            <h3 className="text-sm sm:text-base font-black text-ivory flex items-center gap-2">
              <Zap className="w-4 h-4 text-amber-300" />
              <span>Tốc Độ Phép (Spell Speed) &amp; Chuỗi Giải Ngược LIFO</span>
            </h3>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* Spell Speed 1/2/3 */}
              <div className="space-y-2">
                <div className="rounded-xl border border-cyan-ion/40 bg-obsidian/80 p-3 flex items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-extrabold text-cyan-ion">Spell Speed 1 — Tốc Độ Thường</div>
                    <div className="text-[11px] text-ivory-muted">Phép Thường, Phép Môi Trường, Hiệu ứng Quái • Chỉ dùng ở MP1/MP2</div>
                  </div>
                  <span className="px-2.5 py-1 rounded-lg bg-cyan-ion/15 font-mono font-black text-xs text-cyan-ion shrink-0">SS1</span>
                </div>
                <div className="rounded-xl border border-amber-400/40 bg-obsidian/80 p-3 flex items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-extrabold text-amber-300">Spell Speed 2 — Tốc Độ Nhanh</div>
                    <div className="text-[11px] text-ivory-muted">Phép Tốc Hành, Bẫy Thường, Hiệu ứng Nhanh • Nối đè cả lượt địch</div>
                  </div>
                  <span className="px-2.5 py-1 rounded-lg bg-amber-400/15 font-mono font-black text-xs text-amber-300 shrink-0">SS2</span>
                </div>
                <div className="rounded-xl border border-coral-reaction/40 bg-obsidian/80 p-3 flex items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-extrabold text-coral-reaction">Spell Speed 3 — Phản Công Tối Cao</div>
                    <div className="text-[11px] text-ivory-muted">Bẫy Phản Công (Counter Trap) • Chỉ SS3 mới chặn được SS3</div>
                  </div>
                  <span className="px-2.5 py-1 rounded-lg bg-coral-reaction/15 font-mono font-black text-xs text-coral-reaction shrink-0">SS3</span>
                </div>
              </div>

              {/* LIFO Visual Stack Diagram */}
              <div className="rounded-xl border border-navy-light bg-obsidian/90 p-3.5 space-y-2.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-bold text-ivory">Quy Tắc LIFO (Vào Sau → Giải Trước)</span>
                  <span className="font-mono font-bold text-amber-300">CL3 → CL2 → CL1</span>
                </div>

                <div className="space-y-2">
                  <div className="rounded-lg border border-coral-reaction/60 bg-coral-reaction/15 px-3 py-2 flex items-center justify-between gap-2">
                    <span className="font-mono font-black text-xs text-coral-reaction">CL3 (SS3)</span>
                    <span className="text-xs font-bold text-ivory truncate">Phản Công Khí Trơ Ar</span>
                    <span className="px-1.5 py-0.5 rounded bg-coral-reaction text-obsidian font-mono font-black text-[10px] shrink-0">
                      GIẢI #1
                    </span>
                  </div>
                  <div className="rounded-lg border border-amber-400/60 bg-amber-400/15 px-3 py-2 flex items-center justify-between gap-2">
                    <span className="font-mono font-black text-xs text-amber-300">CL2 (SS2)</span>
                    <span className="text-xs font-bold text-ivory truncate">Lật Bẫy Kết Tủa AgCl↓</span>
                    <span className="px-1.5 py-0.5 rounded bg-amber-400 text-obsidian font-mono font-black text-[10px] shrink-0">
                      GIẢI #2
                    </span>
                  </div>
                  <div className="rounded-lg border border-cyan-ion/60 bg-cyan-ion/15 px-3 py-2 flex items-center justify-between gap-2">
                    <span className="font-mono font-black text-xs text-cyan-ion">CL1 (SS1)</span>
                    <span className="text-xs font-bold text-ivory truncate">Địch kích Phép Nước H₂O</span>
                    <span className="px-1.5 py-0.5 rounded bg-cyan-ion text-obsidian font-mono font-black text-[10px] shrink-0">
                      GIẢI #3
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* Chemistry Clash Quick Examples */}
          <section className="rounded-2xl border border-navy-light/80 bg-navy-dark/90 p-4 sm:p-5 space-y-3">
            <h3 className="text-sm sm:text-base font-black text-ivory flex items-center gap-2">
              <Flame className="w-4 h-4 text-coral-reaction" />
              <span>Va Chạm Hóa Học Kinh Điển Trên Bàn Đấu</span>
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {[
                { eq: '2Na + 2H₂O → 2NaOH + H₂↑', name: 'Bùng Nổ Kiềm', eff: 'Nổ AOE + Đẩy lùi + Sinh Token H₂', color: 'border-amber-400/40 text-amber-300' },
                { eq: 'HCl + NaOH → NaCl + H₂O', name: 'Trung Hòa Acid-Bazơ', eff: 'Giải ăn mòn + Hồi LP + Khiên', color: 'border-lime-mineral/40 text-lime-mineral' },
                { eq: 'Ag⁺ + Cl⁻ → AgCl↓', name: 'Kết Tủa Hóa Đá', eff: 'Khóa tấn công & hiệu ứng 1–2 lượt', color: 'border-sky-400/40 text-sky-300' },
                { eq: '2Al + Fe₂O₃ → Al₂O₃ + 2Fe', name: 'Nhiệt Nhôm 2500°C', eff: 'Xuyên giáp kim loại + Thiêu đốt', color: 'border-coral-reaction/40 text-coral-reaction' },
              ].map((ex) => (
                <div key={ex.eq} className={`rounded-xl border bg-obsidian/85 p-3 space-y-1 ${ex.color}`}>
                  <div className="font-mono font-black text-xs sm:text-sm">{ex.eq}</div>
                  <div className="text-xs font-bold text-ivory">{ex.name}</div>
                  <div className="text-[11px] text-ivory-muted">{ex.eff}</div>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* ========================================================================
          CHƯƠNG 3 — TOÀN TẬP ĐẤU TRƯỜNG MOBA 2.5D
         ======================================================================== */}
      {chapter === 3 && (
        <div className="space-y-6 animate-fadeIn">
          {/* Maps: 3v3 vs 5v5 */}
          <section className="rounded-2xl border border-navy-light/80 bg-navy-dark/95 p-4 sm:p-5 space-y-4">
            <div>
              <span className="text-[11px] font-mono font-bold text-coral-reaction">CHƯƠNG 3 • ĐẤU TRƯỜNG THỜI GIAN THỰC</span>
              <h2 className="text-lg sm:text-xl font-black text-ivory leading-snug">
                Bản Đồ 3v3 &amp; 5v5 — Chiến Thuật MOBA 2.5D
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {/* 3v3 Map */}
              <div className="rounded-xl border border-cyan-ion/40 bg-obsidian/90 p-3.5 flex items-center gap-3.5">
                <svg viewBox="0 0 96 96" className="w-20 h-20 shrink-0 rounded-lg bg-navy border border-navy-light" aria-hidden="true">
                  <line x1="16" y1="80" x2="80" y2="16" stroke="#57C8C8" strokeWidth="10" strokeLinecap="round" strokeOpacity="0.28" />
                  <circle cx="18" cy="78" r="8" fill="#57C8C8" />
                  <circle cx="38" cy="58" r="4.5" fill="#7DD3FC" />
                  <circle cx="58" cy="38" r="4.5" fill="#F06A55" />
                  <circle cx="78" cy="18" r="8" fill="#F06A55" />
                </svg>
                <div className="space-y-1 min-w-0">
                  <span className="px-2 py-0.5 rounded bg-cyan-ion/15 text-cyan-ion font-mono text-[10px] font-bold">
                    NHỊP NHANH 5–8 PHÚT
                  </span>
                  <div className="text-sm font-black text-ivory">3v3 — 1 Đường Thẳng</div>
                  <p className="text-xs text-ivory-muted leading-snug">
                    Giao tranh tổng liên tục, 2 Trụ bảo vệ + Nhà Chính. Lý tưởng để thử combo phản ứng mới.
                  </p>
                </div>
              </div>

              {/* 5v5 Map */}
              <div className="rounded-xl border border-amber-400/40 bg-obsidian/90 p-3.5 flex items-center gap-3.5">
                <svg viewBox="0 0 96 96" className="w-20 h-20 shrink-0 rounded-lg bg-navy border border-navy-light" aria-hidden="true">
                  <path d="M16 78 L16 18 L78 18" fill="none" stroke="#B4CD70" strokeWidth="6" strokeOpacity="0.3" strokeLinejoin="round" />
                  <path d="M18 80 L78 80 L78 20" fill="none" stroke="#B4CD70" strokeWidth="6" strokeOpacity="0.3" strokeLinejoin="round" />
                  <line x1="18" y1="78" x2="78" y2="18" stroke="#57C8C8" strokeWidth="6" strokeOpacity="0.35" />
                  <circle cx="34" cy="34" r="5" fill="#A855F7" />
                  <circle cx="62" cy="62" r="5" fill="#F59E0B" />
                  <circle cx="16" cy="80" r="7" fill="#57C8C8" />
                  <circle cx="80" cy="16" r="7" fill="#F06A55" />
                </svg>
                <div className="space-y-1 min-w-0">
                  <span className="px-2 py-0.5 rounded bg-amber-400/15 text-amber-300 font-mono text-[10px] font-bold">
                    CHUẨN XẾP HẠNG
                  </span>
                  <div className="text-sm font-black text-ivory">5v5 — 3 Đường + Rừng</div>
                  <p className="text-xs text-ivory-muted leading-snug">
                    Đường Trên, Giữa, Dưới + Quái Rừng 2 cánh + Hang Rồng Plasma quyết định giao tranh lớn.
                  </p>
                </div>
              </div>
            </div>
          </section>

          {/* Core Arena Mechanics Grid */}
          <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {/* Tower Aggro */}
            <div className="rounded-2xl border border-navy-light/80 bg-navy-dark/90 p-4 space-y-2.5">
              <div className="flex items-center gap-2 text-sm font-black text-ivory">
                <Target className="w-4 h-4 text-coral-reaction" />
                <span>Khóa Mục Tiêu Trụ</span>
              </div>
              <div className="space-y-1.5 text-xs">
                <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-emerald-500/10 border border-emerald-400/40 text-emerald-300 font-semibold">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 shrink-0" />
                  <span>Xanh: An toàn — Lính đang chịu đòn</span>
                </div>
                <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-coral-reaction/15 border border-coral-reaction/50 text-coral-reaction font-semibold">
                  <span className="w-2.5 h-2.5 rounded-full bg-coral-reaction shrink-0" />
                  <span>Đỏ: Khóa bạn ngay khi đánh Tướng địch!</span>
                </div>
              </div>
            </div>

            {/* Last-Hit */}
            <div className="rounded-2xl border border-navy-light/80 bg-navy-dark/90 p-4 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 text-sm font-black text-ivory">
                  <Coins className="w-4 h-4 text-amber-300" />
                  <span>Kết Liễu Lính (Last-Hit)</span>
                </span>
                <span className="px-2 py-0.5 rounded bg-amber-400/20 font-mono font-black text-xs text-amber-300">
                  +35% VÀNG
                </span>
              </div>
              <p className="text-xs text-ivory-muted leading-snug">
                Canh đòn đánh cuối hạ gục lính để nhận thưởng +35% Vàng, lên đồ vượt cấp đối thủ.
              </p>
            </div>

            {/* Jungle Buffs */}
            <div className="rounded-2xl border border-navy-light/80 bg-navy-dark/90 p-4 space-y-2">
              <div className="flex items-center gap-2 text-sm font-black text-ivory">
                <MapIcon className="w-4 h-4 text-purple-300" />
                <span>Bùa Rừng &amp; Mục Tiêu Lớn</span>
              </div>
              <div className="flex flex-wrap gap-1.5 text-[11px] font-bold">
                <span className="px-2 py-1 rounded-lg bg-sky-500/15 border border-sky-400/40 text-sky-300">
                  Xúc Tác: Giảm hồi chiêu
                </span>
                <span className="px-2 py-1 rounded-lg bg-coral-reaction/15 border border-coral-reaction/40 text-coral-reaction">
                  Nhiệt Hạch: Đốt + Chậm
                </span>
                <span className="px-2 py-1 rounded-lg bg-purple-500/15 border border-purple-400/40 text-purple-200">
                  Rồng Plasma: +Sức mạnh đội
                </span>
              </div>
            </div>

            {/* Bush Stealth */}
            <div className="rounded-2xl border border-navy-light/80 bg-navy-dark/90 p-4 space-y-2">
              <div className="flex items-center gap-2 text-sm font-black text-ivory">
                <EyeOff className="w-4 h-4 text-lime-mineral" />
                <span>Ẩn Thân Bụi Cỏ</span>
              </div>
              <p className="text-xs text-ivory-muted leading-snug">
                Đứng trong bụi giúp tàng hình khỏi tầm nhìn địch để phục kích; lộ mặt ngay khi tung đòn.
              </p>
            </div>

            {/* Summoner Spells */}
            <div className="rounded-2xl border border-navy-light/80 bg-navy-dark/90 p-4 space-y-2">
              <div className="flex items-center gap-2 text-sm font-black text-ivory">
                <Sparkles className="w-4 h-4 text-cyan-ion" />
                <span>Phép Bổ Trợ (D / F)</span>
              </div>
              <div className="flex flex-wrap gap-1.5 text-[11px] font-semibold text-ivory">
                {['Tốc Biến', 'Thiêu Đốt', 'Hồi Máu', 'Thanh Tẩy', 'Trừng Phạt'].map((sp) => (
                  <span key={sp} className="px-2 py-0.5 rounded bg-navy border border-navy-light">
                    {sp}
                  </span>
                ))}
              </div>
            </div>

            {/* Quick-Buy 1-Tap */}
            <div className="rounded-2xl border border-navy-light/80 bg-navy-dark/90 p-4 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 text-sm font-black text-ivory">
                  <ShoppingBag className="w-4 h-4 text-copper-light" />
                  <span>Mua Nhanh 1 Chạm</span>
                </span>
                <span className="px-2 py-0.5 rounded bg-cyan-ion/15 font-mono text-[10px] font-bold text-cyan-ion">
                  1-TAP
                </span>
              </div>
              <p className="text-xs text-ivory-muted leading-snug">
                Trang bị hóa học đề xuất tự sáng góc màn hình khi đủ Vàng — bấm 1 chạm mua ngay trên đường.
              </p>
            </div>
          </section>

          {/* Crowd Control Icons Bar */}
          <section className="rounded-2xl border border-navy-light/80 bg-navy-dark/90 p-4 space-y-2.5">
            <h3 className="text-xs sm:text-sm font-black text-ivory uppercase tracking-wider">
              Biểu Tượng Khống Chế (CC) Cần Nhớ
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
              {[
                { name: 'Choáng / Kết Tủa', note: 'Bất động hoàn toàn', cls: 'border-sky-400/40 text-sky-300' },
                { name: 'Trói Chân', note: 'Cấm di chuyển', cls: 'border-lime-mineral/40 text-lime-mineral' },
                { name: 'Làm Chậm', note: 'Giảm tốc chạy', cls: 'border-cyan-ion/40 text-cyan-ion' },
                { name: 'Đẩy Lùi', note: 'Ngắt chiêu đang tụ', cls: 'border-amber-400/40 text-amber-300' },
                { name: 'Câm Lặng', note: 'Khóa Q/W/E/R', cls: 'border-purple-400/40 text-purple-300' },
                { name: 'Ăn Mòn / Đốt', note: 'Mất máu + Giảm giáp', cls: 'border-coral-reaction/40 text-coral-reaction' },
              ].map((cc) => (
                <div key={cc.name} className={`rounded-xl border bg-obsidian/85 p-2.5 ${cc.cls}`}>
                  <div className="text-xs font-extrabold">{cc.name}</div>
                  <div className="text-[10px] text-ivory-muted mt-0.5">{cc.note}</div>
                </div>
              ))}
            </div>
          </section>

          {/* Dual Control Guide Cards: PC & Mobile */}
          <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* PC Controls */}
            <div className="rounded-2xl border border-cyan-ion/40 bg-navy-dark/95 p-4 space-y-3">
              <div className="flex items-center gap-2 text-sm font-black text-cyan-ion">
                <Keyboard className="w-4 h-4" />
                <span>Điều Khiển PC (Chuột &amp; Phím)</span>
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="rounded-lg bg-obsidian/85 border border-navy-light p-2.5">
                  <span className="font-mono font-black text-ivory">Chuột Phải / WASD</span>
                  <div className="text-[11px] text-ivory-muted mt-0.5">Di chuyển &amp; đánh thường</div>
                </div>
                <div className="rounded-lg bg-obsidian/85 border border-navy-light p-2.5">
                  <span className="font-mono font-black text-cyan-ion">Q / W / E / R</span>
                  <div className="text-[11px] text-ivory-muted mt-0.5">4 Kỹ năng Nguyên Tố</div>
                </div>
                <div className="rounded-lg bg-obsidian/85 border border-navy-light p-2.5">
                  <span className="font-mono font-black text-amber-300">D / F</span>
                  <div className="text-[11px] text-ivory-muted mt-0.5">Phép Bổ Trợ tức thì</div>
                </div>
                <div className="rounded-lg bg-obsidian/85 border border-navy-light p-2.5">
                  <span className="font-mono font-black text-lime-mineral">B</span>
                  <div className="text-[11px] text-ivory-muted mt-0.5">Biến Về hồi máu tại Bệ Đá</div>
                </div>
              </div>
            </div>

            {/* Mobile Controls */}
            <div className="rounded-2xl border border-copper-light/40 bg-navy-dark/95 p-4 space-y-3">
              <div className="flex items-center gap-2 text-sm font-black text-copper-light">
                <Smartphone className="w-4 h-4" />
                <span>Điều Khiển Mobile (Cảm Ứng 2 Ngón)</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                <div className="rounded-lg bg-obsidian/85 border border-navy-light p-2.5">
                  <span className="font-bold text-ivory">Joystick Trái</span>
                  <div className="text-[11px] text-ivory-muted mt-0.5">Vuốt 360° chạy linh hoạt</div>
                </div>
                <div className="rounded-lg bg-obsidian/85 border border-navy-light p-2.5">
                  <span className="font-bold text-cyan-ion">Kéo Chiêu Phải</span>
                  <div className="text-[11px] text-ivory-muted mt-0.5">Giữ &amp; xoay ngắm hướng bắn</div>
                </div>
                <div className="rounded-lg bg-obsidian/85 border border-navy-light p-2.5">
                  <span className="font-bold text-coral-reaction">Vùng Hủy ✕</span>
                  <div className="text-[11px] text-ivory-muted mt-0.5">Kéo vào góc để hủy không tốn mana</div>
                </div>
              </div>
            </div>
          </section>

          {/* Card-to-MOBA Skill Forge Walkthrough */}
          <section className="rounded-2xl border border-amber-400/40 bg-gradient-to-r from-navy-dark via-navy to-obsidian p-4 sm:p-5 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm sm:text-base font-black text-ivory flex items-center gap-2">
                <Gamepad2 className="w-4 h-4 text-amber-300" />
                <span>Xưởng Kỹ Năng: Biến Thẻ Phản Ứng Thành Chiêu MOBA</span>
              </h3>
              <button
                type="button"
                onClick={() => {
                  sound.playUiClick();
                  onStartTutorial();
                }}
                className="min-h-[38px] px-3 py-1.5 rounded-lg bg-amber-400 text-obsidian font-extrabold text-xs flex items-center gap-1.5"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>Thử Ghép Ngay</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 items-center">
              <div className="rounded-xl border border-amber-400/50 bg-obsidian/90 p-3 text-center">
                <div className="font-mono font-black text-lg text-amber-300">Na</div>
                <div className="text-xs font-bold text-ivory">Thẻ Nguyên Tố</div>
              </div>
              <div className="rounded-xl border border-sky-400/50 bg-obsidian/90 p-3 text-center">
                <div className="font-mono font-black text-lg text-sky-300">+ H₂O</div>
                <div className="text-xs font-bold text-ivory">Thẻ Phản Ứng</div>
              </div>
              <div className="rounded-xl border border-cyan-ion bg-cyan-ion/15 p-3 text-center sm:col-span-2">
                <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-cyan-ion text-obsidian font-mono font-black text-[11px] mb-1">
                  CHIÊU Q • THỦY PHÂN BÙNG NỔ
                </div>
                <div className="font-mono font-bold text-xs sm:text-sm text-ivory">
                  2Na + 2H₂O → 2NaOH + H₂↑
                </div>
                <div className="text-[11px] text-ivory-muted mt-0.5">
                  Nổ AOE + Sóng đẩy lùi + Tỏa bọt khí H₂ gây cháy lan
                </div>
              </div>
            </div>
          </section>
        </div>
      )}

      {/* ========================================================================
          CHƯƠNG 4 — BẢNG PHẢN ỨNG & BÁCH KHOA NGUYÊN TỐ
         ======================================================================== */}
      {chapter === 4 && (
        <div className="space-y-6 animate-fadeIn">
          {/* Live Search + Category Filters */}
          <section className="rounded-2xl border border-navy-light/80 bg-navy-dark/95 p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="text-[11px] font-mono font-bold text-lime-mineral">CHƯƠNG 4 • TRA CỨU TỨC THÌ</span>
                <h2 className="text-lg sm:text-xl font-black text-ivory leading-snug">
                  Bảng Phản Ứng &amp; Bách Khoa 118 Nguyên Tố
                </h2>
              </div>
              <span className="px-2.5 py-1 rounded-lg bg-obsidian border border-navy-light font-mono text-xs text-cyan-ion tabular-nums">
                {catalogReactions.length} phản ứng • 118 nguyên tố
              </span>
            </div>

            {/* Fast Search Input */}
            <div className="relative">
              <Search className="w-4 h-4 text-cyan-ion absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm nhanh: Na, H2O, AgCl, Nhiệt nhôm, Urani, Khí hiếm..."
                aria-label="Tìm kiếm phản ứng hóa học và nguyên tố"
                className="w-full min-h-[46px] pl-10 pr-10 py-2.5 rounded-xl bg-obsidian border border-navy-light focus:border-cyan-ion focus:outline-none text-sm text-ivory placeholder:text-ivory-muted/70"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 px-2 py-1 rounded-md text-xs font-bold text-ivory-muted hover:text-ivory"
                >
                  Xóa
                </button>
              )}
            </div>

            {/* Reaction Category Chips */}
            <div className="flex flex-wrap gap-2">
              {REACTION_CATEGORY_FILTERS.map((cat) => {
                const active = activeRxCategory === cat.key;
                return (
                  <button
                    key={cat.key}
                    type="button"
                    onClick={() => {
                      sound.playUiClick();
                      setActiveRxCategory(cat.key);
                    }}
                    className={`min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-bold transition-colors ${
                      active
                        ? `${cat.chipClass} ring-1 ring-current`
                        : 'border-navy-light bg-obsidian/70 text-ivory-muted hover:text-ivory'
                    }`}
                  >
                    {cat.label}
                  </button>
                );
              })}
            </div>

            {/* Reactions Grid */}
            {filteredReactions.length === 0 ? (
              <div className="rounded-xl border border-dashed border-navy-light bg-obsidian/60 p-6 text-center text-xs text-ivory-muted">
                Không tìm thấy phản ứng khớp &ldquo;{searchQuery}&rdquo;. Thử từ khóa khác như Na, AgCl, Al, U...
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {filteredReactions.map((rx) => (
                  <article
                    key={rx.id}
                    className="rounded-xl border border-navy-light/80 bg-obsidian/85 p-3 space-y-1.5 hover:border-cyan-ion/40 transition-colors min-w-0"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-xs sm:text-sm font-extrabold text-ivory leading-snug min-w-0">
                        {rx.name_vi}
                      </h3>
                      <span
                        className={`px-2 py-0.5 rounded-md border text-[10px] font-bold shrink-0 ${categoryBadgeColor(
                          rx.category,
                        )}`}
                      >
                        {categoryLabelVi(rx.category)}
                      </span>
                    </div>

                    <div className="font-mono font-bold text-xs sm:text-sm text-cyan-ion bg-navy-dark/90 border border-navy-light/50 rounded-lg px-2.5 py-1.5 overflow-x-auto whitespace-nowrap">
                      {formatPrettyEquation(rx.balanced_equation)}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-1.5 text-[11px]">
                      <span className="font-mono font-semibold text-amber-300">{rx.effect_badge}</span>
                      <div className="flex items-center gap-1">
                        {rx.exothermic && (
                          <span className="px-1.5 py-0.5 rounded bg-coral-reaction/15 text-coral-reaction font-semibold text-[10px]">
                            Tỏa nhiệt
                          </span>
                        )}
                        {rx.condition && (
                          <span className="px-1.5 py-0.5 rounded bg-navy-light text-ivory-muted font-mono text-[10px]">
                            {rx.condition}
                          </span>
                        )}
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>

          {/* Periodic Dex Element Viewer */}
          <section className="rounded-2xl border border-navy-light/80 bg-navy-dark/95 p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm sm:text-base font-black text-ivory flex items-center gap-2">
                <Atom className="w-4 h-4 text-cyan-ion" />
                <span>Bách Khoa Nguyên Tố (Periodic Dex)</span>
              </h3>
              <span className="text-[11px] font-semibold text-lime-mineral">
                {activeFamilySynergy}
              </span>
            </div>

            {/* Family Filter Chips */}
            <div className="flex flex-wrap gap-1.5">
              {ELEMENT_FAMILY_FILTERS.map((fam) => {
                const active = activeElementFamily === fam.key;
                return (
                  <button
                    key={fam.key}
                    type="button"
                    onClick={() => {
                      sound.playUiClick();
                      setActiveElementFamily(fam.key);
                    }}
                    className={`min-h-[36px] px-2.5 py-1 rounded-lg border text-xs font-bold transition-colors ${
                      active
                        ? 'bg-cyan-ion text-obsidian border-cyan-ion'
                        : 'bg-obsidian/75 border-navy-light text-ivory-muted hover:text-ivory'
                    }`}
                  >
                    {fam.label}
                  </button>
                );
              })}
            </div>

            {/* Selected Element Inspector Card */}
            <div className="rounded-xl border border-cyan-ion/40 bg-obsidian/95 p-3.5 sm:p-4 grid grid-cols-1 md:grid-cols-12 gap-3.5 items-center">
              <div className="md:col-span-4 flex items-center gap-3">
                <div
                  className={`w-16 h-16 rounded-xl border-2 flex flex-col items-center justify-center shrink-0 ${
                    elementCategoryBadge(selectedElement.category).cls
                  }`}
                >
                  <span className="text-[10px] font-mono font-bold">Z={selectedElement.z}</span>
                  <span className="text-2xl font-mono font-black leading-none">{selectedElement.symbol}</span>
                </div>
                <div className="min-w-0">
                  <div className="text-base font-black text-ivory truncate">{selectedElement.name_vi}</div>
                  <div className="text-xs text-ivory-muted font-mono">
                    {selectedElement.name_iupac} • {selectedElement.atomic_weight} u
                  </div>
                  <span
                    className={`mt-1 inline-block px-2 py-0.5 rounded border text-[10px] font-bold ${
                      elementCategoryBadge(selectedElement.category).cls
                    }`}
                  >
                    {elementCategoryBadge(selectedElement.category).label}
                  </span>
                </div>
              </div>

              <div className="md:col-span-4 grid grid-cols-2 gap-2 text-xs">
                <div className="rounded-lg bg-navy/80 border border-navy-light p-2">
                  <div className="text-[10px] text-ivory-muted">Cấu hình e⁻</div>
                  <div className="font-mono font-bold text-ivory truncate">{selectedElement.electron_config}</div>
                </div>
                <div className="rounded-lg bg-navy/80 border border-navy-light p-2">
                  <div className="text-[10px] text-ivory-muted">Độ âm điện</div>
                  <div className="font-mono font-bold text-cyan-ion tabular-nums">
                    {selectedElement.electronegativity ?? 'Trơ'}
                  </div>
                </div>
                <div className="rounded-lg bg-navy/80 border border-navy-light p-2">
                  <div className="text-[10px] text-ivory-muted">Số oxi hóa</div>
                  <div className="font-mono font-bold text-amber-300 truncate">
                    {selectedElement.oxidation_states.map((v) => (v > 0 ? `+${v}` : String(v))).join(', ')}
                  </div>
                </div>
                <div className="rounded-lg bg-navy/80 border border-navy-light p-2">
                  <div className="text-[10px] text-ivory-muted">Chu kỳ / Nhóm</div>
                  <div className="font-mono font-bold text-ivory tabular-nums">
                    CK {selectedElement.period} • N{selectedElement.group}
                  </div>
                </div>
              </div>

              <div className="md:col-span-4 space-y-1.5">
                <div className="text-[11px] font-bold text-cyan-ion">Phản ứng tiêu biểu:</div>
                {relatedElementReactions.length > 0 ? (
                  <div className="space-y-1">
                    {relatedElementReactions.slice(0, 2).map((r) => (
                      <div
                        key={r.id}
                        className="rounded-lg bg-navy/90 border border-navy-light/70 px-2.5 py-1 font-mono text-[11px] text-ivory truncate"
                      >
                        {formatPrettyEquation(r.balanced_equation)}
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-xs text-ivory-muted leading-snug">{selectedElement.apps_vi}</div>
                )}
              </div>
            </div>

            {/* Compact Responsive Element Grid */}
            <div className="grid grid-cols-5 sm:grid-cols-9 md:grid-cols-12 gap-1.5 max-h-[250px] overflow-y-auto pr-1">
              {filteredElements.map((el) => {
                const isSel = el.z === selectedElement.z;
                const badge = elementCategoryBadge(el.category);
                return (
                  <button
                    key={el.z}
                    type="button"
                    onClick={() => {
                      sound.playUiClick();
                      setSelectedElement(el);
                    }}
                    className={`min-h-[52px] rounded-lg border p-1 text-center transition-all flex flex-col items-center justify-center ${
                      isSel
                        ? 'border-cyan-ion bg-cyan-ion text-obsidian font-black ring-2 ring-cyan-ion/60'
                        : `${badge.cls} hover:brightness-125`
                    }`}
                  >
                    <span className={`text-[9px] font-mono leading-none ${isSel ? 'text-obsidian/80' : 'opacity-75'}`}>
                      {el.z}
                    </span>
                    <span className="font-mono font-black text-sm leading-tight">{el.symbol}</span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Triggered Reactions History Log (`localStorage` elementa_triggered_reactions) */}
          <section className="rounded-2xl border border-navy-light/80 bg-navy-dark/95 p-4 sm:p-5 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm sm:text-base font-black text-ivory flex items-center gap-2">
                <History className="w-4 h-4 text-amber-300" />
                <span>Phản Ứng Đã Kích Hoạt</span>
              </h3>
              <span className="px-2.5 py-0.5 rounded-full bg-amber-400/15 border border-amber-400/40 font-mono font-bold text-xs text-amber-300 tabular-nums">
                {triggeredLogs.length} đã ghi nhận
              </span>
            </div>

            {triggeredLogs.length === 0 ? (
              <div className="rounded-xl border border-dashed border-navy-light bg-obsidian/70 p-4 flex flex-col sm:flex-row items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <Radiation className="w-5 h-5 text-cyan-ion shrink-0" />
                  <p className="text-xs sm:text-sm text-ivory-muted">
                    Chưa có phản ứng nào được kích hoạt. Chơi Màn Thực Chiến 3 Phút hoặc vào trận để lấp đầy nhật ký!
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    sound.playUiClick();
                    onStartTutorial();
                  }}
                  className="min-h-[42px] px-4 py-2 rounded-xl bg-cyan-ion text-obsidian font-extrabold text-xs shrink-0"
                >
                  Kích Hoạt Ngay
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {triggeredLogs.map((log) => (
                  <div
                    key={log.id}
                    className="rounded-xl border border-lime-mineral/35 bg-obsidian/85 p-3 space-y-1 min-w-0"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-ivory truncate">{log.name_vi}</span>
                      <span className="px-1.5 py-0.5 rounded bg-cyan-ion/15 font-mono font-bold text-[10px] text-cyan-ion shrink-0">
                        {log.mode} ×{log.count}
                      </span>
                    </div>
                    {log.equation && (
                      <div className="font-mono font-bold text-xs text-lime-mineral truncate">
                        {formatPrettyEquation(log.equation)}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* Clean Linear Prev / Next Chapter Footer */}
      <footer className="flex items-center justify-between gap-3 pt-2 border-t border-navy-light/60">
        <button
          type="button"
          disabled={chapter === 1}
          onClick={() => chapter > 1 && handleSelectChapter((chapter - 1) as ChapterId)}
          className="min-h-[44px] px-4 py-2 rounded-xl border border-navy-light bg-navy-dark text-ivory font-bold text-xs sm:text-sm flex items-center gap-1.5 disabled:opacity-35 hover:border-cyan-ion/50"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Chương Trước</span>
        </button>

        <div className="flex items-center gap-1.5 text-xs font-mono text-ivory-muted">
          <Crown className="w-3.5 h-3.5 text-amber-300" />
          <span>{chapter} / 4</span>
        </div>

        <button
          type="button"
          disabled={chapter === 4}
          onClick={() => chapter < 4 && handleSelectChapter((chapter + 1) as ChapterId)}
          className="min-h-[44px] px-4 py-2 rounded-xl border border-cyan-ion/50 bg-cyan-ion/15 text-cyan-ion font-bold text-xs sm:text-sm flex items-center gap-1.5 disabled:opacity-35 hover:bg-cyan-ion/25"
        >
          <span>Chương Tiếp</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </footer>
    </div>
  );
};

export default HandbookV4Tab;
