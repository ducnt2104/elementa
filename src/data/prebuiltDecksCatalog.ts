// src/data/prebuiltDecksCatalog.ts
// 18 Distinct Chemical Prebuilt Decks (40 cards each, authentic IUPAC/GDPT 2018 chemistry & gameplay identities)
// Shared Single Source of Truth across Cửa Hàng (CosmeticShopV4Tab) and Bộ Bài (TacticalDeckBuilderTab).

import type { CardRarity } from '../services/wasmBridge';
import { PLAYABLE_CARDS } from './playableCardsData';

export interface PrebuiltDeckCatalogItem {
  id: string;
  name_vi: string;
  archetype_vi: string;
  cardCount: number;
  difficulty_vi: 'Dễ chơi' | 'Trung bình' | 'Khó' | 'Chuyên sâu';
  keySymbols: string[];
  signatureEquation: string;
  comboGuide_vi: string;
  description_vi: string;
  currency: 'ELC' | 'ATM';
  price: number;
  rarity: CardRarity;
  gradient: string;
  isFreeStarter?: boolean;
  preferredCardKeywords: string[];
}

export const PREBUILT_DECKS_18: readonly PrebuiltDeckCatalogItem[] = [
  {
    id: 'deck_tan_thu_can_bang',
    name_vi: 'Tân Thủ Cân Bằng',
    archetype_vi: 'Cơ Bản · 40 Lá',
    cardCount: 40,
    difficulty_vi: 'Dễ chơi',
    keySymbols: ['H', 'O', 'Na', 'Cl', 'Fe'],
    signatureEquation: '2Na + Cl₂ → 2NaCl · 2H₂ + O₂ → 2H₂O',
    comboGuide_vi: 'Kết hợp Na + Cl tạo khiên muối ăn NaCl, H + O hồi 600 LP và duy trì thế trận cân bằng.',
    description_vi: 'Bộ bài cân bằng công thủ với phản ứng trung hòa & kết tinh dễ kích hoạt.',
    currency: 'ELC',
    price: 0,
    rarity: 'Common',
    gradient: 'from-slate-800 via-cyan-950/70 to-slate-900',
    isFreeStarter: true,
    preferredCardKeywords: ['Na', 'Cl', 'H', 'O', 'Fe', 'H2O', 'NaCl'],
  },
  {
    id: 'deck_kim_loai_kiem',
    name_vi: 'Kim Loại Kiềm Bùng Nổ',
    archetype_vi: 'Nhóm IA · Sốc Sát Thương',
    cardCount: 40,
    difficulty_vi: 'Trung bình',
    keySymbols: ['Li', 'Na', 'K', 'Rb', 'Cs'],
    signatureEquation: '2Na + 2H₂O → 2NaOH + H₂↑ (ΔH < 0)',
    comboGuide_vi: 'Đặt Kim loại kiềm (Na, K, Cs) sát H₂O để kích hoạt nổ dây chuyền, sinh NaOH & H₂ tiếp tục đốt chuỗi.',
    description_vi: 'Chuyên nổ phản ứng tỏa nhiệt mãnh liệt với H₂O và dứt điểm nhanh.',
    currency: 'ELC',
    price: 850,
    rarity: 'Rare',
    gradient: 'from-amber-950/90 via-red-950/80 to-slate-900',
    preferredCardKeywords: ['Li', 'Na', 'K', 'Rb', 'Cs', 'H2O', 'NaOH'],
  },
  {
    id: 'deck_halogen_khong_che',
    name_vi: 'Halogen Khống Chế',
    archetype_vi: 'Nhóm VIIA · Kiểm Soát',
    cardCount: 40,
    difficulty_vi: 'Trung bình',
    keySymbols: ['F', 'Cl', 'Br', 'I', 'Ag'],
    signatureEquation: 'Ag⁺ + Cl⁻ → AgCl↓ · H₂ + F₂ → 2HF',
    comboGuide_vi: 'Áp đảo bằng độ âm điện cực đại của Flo/Clo, khóa bài địch bằng kết tủa AgCl và bẫy khí độc.',
    description_vi: 'Độ âm điện cực đại, khóa bài đối thủ bằng bẫy khí Clo và kết tủa AgCl.',
    currency: 'ELC',
    price: 920,
    rarity: 'Rare',
    gradient: 'from-emerald-950/90 via-teal-950/80 to-slate-900',
    preferredCardKeywords: ['F', 'Cl', 'Br', 'I', 'Ag', 'HCl', 'AgCl'],
  },
  {
    id: 'deck_khi_hiem_bat_diet',
    name_vi: 'Khí Hiếm Bất Diệt',
    archetype_vi: 'Nhóm VIIIA · Phòng Thủ Phản Đòn',
    cardCount: 40,
    difficulty_vi: 'Dễ chơi',
    keySymbols: ['He', 'Ne', 'Ar', 'Kr', 'Xe'],
    signatureEquation: 'Octet Bão Hòa 8e⁻ (Miễn Nhiễm Ăn Mòn)',
    comboGuide_vi: 'Dựng tường khiên trơ của He/Ne/Ar chặn đòn nổ nhiệt, tích lũy Mol và phản công cuối trận.',
    description_vi: 'Lớp vỏ electron bão hòa miễn nhiễm ăn mòn, bảo toàn LP và phản công.',
    currency: 'ELC',
    price: 1050,
    rarity: 'Epic',
    gradient: 'from-indigo-950/90 via-purple-950/80 to-slate-900',
    preferredCardKeywords: ['He', 'Ne', 'Ar', 'Kr', 'Xe', 'Shield'],
  },
  {
    id: 'deck_chuyen_tiep_da_hoa_tri',
    name_vi: 'Kim Loại Chuyển Tiếp',
    archetype_vi: 'Khối d · Đa Hóa Trị',
    cardCount: 40,
    difficulty_vi: 'Trung bình',
    keySymbols: ['Fe', 'Cu', 'Zn', 'Ti', 'Au'],
    signatureEquation: 'Fe + CuSO₄ → FeSO₄ + Cu↓',
    comboGuide_vi: 'Vận dụng dãy hoạt động hóa học đẩy kim loại yếu hơn, tạo hợp kim và phức chất bền vững.',
    description_vi: 'Chiến binh kim loại bền bỉ kết hợp giáp thụ động hóa & dung hợp hợp kim.',
    currency: 'ELC',
    price: 980,
    rarity: 'Rare',
    gradient: 'from-slate-800 via-blue-950/80 to-slate-900',
    preferredCardKeywords: ['Fe', 'Cu', 'Zn', 'Ti', 'Au', 'Fe2O3', 'CuSO4'],
  },
  {
    id: 'deck_axit_bazo_huy_diet',
    name_vi: 'Axit–Bazơ Hủy Diệt',
    archetype_vi: 'pH & Ăn Mòn · Phá Giáp',
    cardCount: 40,
    difficulty_vi: 'Khó',
    keySymbols: ['HCl', 'H₂SO₄', 'NaOH', 'KOH', 'HNO₃'],
    signatureEquation: 'HCl + NaOH → NaCl + H₂O (Trung Hòa Xuyên Giáp)',
    comboGuide_vi: 'Bào mòn DEF bằng Axit mạnh (pH < 2), sau đó ném Bazơ mạnh kích nổ trung hòa phá toàn bộ giáp.',
    description_vi: 'Điều khiển thang pH chiến trường, bào mòn DEF và kích hoạt chuỗi trung hòa.',
    currency: 'ELC',
    price: 1180,
    rarity: 'Epic',
    gradient: 'from-lime-950/80 via-emerald-950/80 to-slate-900',
    preferredCardKeywords: ['HCl', 'H2SO4', 'NaOH', 'KOH', 'HNO3'],
  },
  {
    id: 'deck_nhiet_nhom_sieu_nhiet',
    name_vi: 'Phản Ứng Nhiệt Nhôm Siêu Nhiệt',
    archetype_vi: '2500°C · Xuyên Giáp Tối Thượng',
    cardCount: 40,
    difficulty_vi: 'Trung bình',
    keySymbols: ['Al', 'Fe₂O₃', 'Mg', 'O₂', 'Fe'],
    signatureEquation: '2Al + Fe₂O₃ —(2500°C)→ Al₂O₃ + 2Fe',
    comboGuide_vi: 'Kích hoạt thẻ điều kiện Nhiệt độ cao 2500°C để Al khử Fe₂O₃, đúc giáp Al₂O₃ và triệu hồi Fe nóng chảy.',
    description_vi: 'Siêu combo Nhiệt Nhôm 2500°C xuyên mọi lớp giáp và sinh 2 chiến binh sản phẩm trên sân.',
    currency: 'ELC',
    price: 1250,
    rarity: 'Epic',
    gradient: 'from-orange-950/90 via-amber-900/75 to-slate-900',
    preferredCardKeywords: ['Al', 'Fe2O3', 'Fe', 'O', 'Mg', 'Al2O3'],
  },
  {
    id: 'deck_lo_phan_ung_hat_nhan',
    name_vi: 'Lò Phản Ứng Hạt Nhân & Phóng Xạ',
    archetype_vi: 'Họ Actini · Phân Hạch Diện Rộng',
    cardCount: 40,
    difficulty_vi: 'Chuyên sâu',
    keySymbols: ['U', 'Pu', 'Ra', 'Th', 'Po'],
    signatureEquation: '²³⁵U + ¹n → ¹⁴¹Ba + ⁹²Kr + 3¹n + 200 MeV',
    comboGuide_vi: 'Tích lũy hạt neutron & thẻ điều kiện Bức Xạ để kích nổ phân hạch dây chuyền quét sạch 10 ô sân địch.',
    description_vi: 'Sức mạnh đồng vị phóng xạ cao cấp tích lũy năng lượng phân hạch quét sạch bàn đấu.',
    currency: 'ATM',
    price: 180,
    rarity: 'Legendary',
    gradient: 'from-amber-900/80 via-rose-950/85 to-slate-900',
    preferredCardKeywords: ['U', 'Pu', 'Ra', 'Th', 'Ba', 'Kr'],
  },
  {
    id: 'deck_dien_phan_pin_galvani',
    name_vi: 'Điện Phân & Pin Điện Hóa',
    archetype_vi: 'Galvani / Nernst · Năng Lượng Mol',
    cardCount: 40,
    difficulty_vi: 'Khó',
    keySymbols: ['Zn', 'Cu', 'NaCl', 'H₂O', 'e⁻'],
    signatureEquation: '2NaCl —(đpnc)→ 2Na + Cl₂↑ · Zn|Zn²⁺||Cu²⁺|Cu',
    comboGuide_vi: 'Dùng thẻ Điện Phân tách ngược muối NaCl thành Na & Cl₂ ngay trên sân, tái chế combo vô hạn.',
    description_vi: 'Biến đổi thế điện cực chuẩn E°, điện phân muối tái sinh đơn chất hoạt tính mạnh liên tục.',
    currency: 'ELC',
    price: 1320,
    rarity: 'Epic',
    gradient: 'from-sky-950/90 via-cyan-950/80 to-slate-900',
    preferredCardKeywords: ['Zn', 'Cu', 'NaCl', 'H2O', 'Al', 'Ag'],
  },
  {
    id: 'deck_ket_tua_khoa_san',
    name_vi: 'Kết Tủa Khóa Sân',
    archetype_vi: 'AgCl · BaSO₄ · CaCO₃ · Kiểm Soát',
    cardCount: 40,
    difficulty_vi: 'Trung bình',
    keySymbols: ['Ag', 'Ba', 'Ca', 'SO₄', 'CO₃'],
    signatureEquation: 'Ba²⁺ + SO₄²⁻ → BaSO₄↓ · Ca²⁺ + CO₃²⁻ → CaCO₃↓',
    comboGuide_vi: 'Tạo kết tủa không tan (AgCl, BaSO₄, CaCO₃) đóng băng và khóa cứng ô sân của đối thủ.',
    description_vi: 'Chiến thuật kết tủa trắng siêu bền, khóa chặt ô quái thú địch và tăng giáp tinh thể.',
    currency: 'ELC',
    price: 1080,
    rarity: 'Rare',
    gradient: 'from-slate-800 via-indigo-950/75 to-slate-900',
    preferredCardKeywords: ['Ag', 'Ba', 'Ca', 'CaCO3', 'Cl', 'S'],
  },
  {
    id: 'deck_dot_chay_khi_doc',
    name_vi: 'Đốt Cháy & Khí Độc Tích Lũy',
    archetype_vi: 'CO · SO₂ · H₂S · NO₂ · Sát Thương Theo Lượt',
    cardCount: 40,
    difficulty_vi: 'Trung bình',
    keySymbols: ['S', 'C', 'N', 'O', 'H₂S'],
    signatureEquation: 'S + O₂ —(t°)→ SO₂↑ · 2H₂S + SO₂ → 3S↓ + 2H₂O',
    comboGuide_vi: 'Phủ khí độc SO₂, H₂S, NO₂ lên sân địch rút máu LP mỗi lượt, kết liễu bằng phản ứng oxi hóa.',
    description_vi: 'Gây hiệu ứng thiêu đốt & khí độc cộng dồn mỗi lượt, khiến đối phương cạn LP nhanh chóng.',
    currency: 'ELC',
    price: 1120,
    rarity: 'Epic',
    gradient: 'from-purple-950/90 via-stone-900/90 to-slate-950',
    preferredCardKeywords: ['S', 'C', 'N', 'O', 'SO2', 'CO2', 'HNO3'],
  },
  {
    id: 'deck_huu_co_hidrocacbon',
    name_vi: 'Hữu Cơ Hidrocacbon & Nổ Khí',
    archetype_vi: 'CH₄ · C₂H₂ · C₂H₄ · Tia UV',
    cardCount: 40,
    difficulty_vi: 'Trung bình',
    keySymbols: ['C', 'H', 'CH₄', 'C₂H₄', 'O₂'],
    signatureEquation: 'CH₄ + 2O₂ —(t°)→ CO₂ + 2H₂O · CH₄ + Cl₂ —(UV)→ CH₃Cl',
    comboGuide_vi: 'Kích nổ hỗn hợp CH₄/C₂H₂ + O₂ tạo nhiệt lượng cực lớn hoặc thế halogen dưới ánh sáng tia UV.',
    description_vi: 'Mạch cộng hóa trị Carbon biến hóa linh hoạt, kích nổ khí đốt công suất cao.',
    currency: 'ELC',
    price: 1150,
    rarity: 'Epic',
    gradient: 'from-fuchsia-950/85 via-purple-950/80 to-slate-900',
    preferredCardKeywords: ['C', 'H', 'O', 'CO2', 'C2H4', 'Cl'],
  },
  {
    id: 'deck_este_polymer_hoa',
    name_vi: 'Este – Xà Phòng Hóa & Polymer Hóa',
    archetype_vi: 'Hóa Học 12 · Liên Kết Đại Phân Tử',
    cardCount: 40,
    difficulty_vi: 'Khó',
    keySymbols: ['C₂H₅OH', 'CH₃COOH', 'PE', 'Nilon', 'NaOH'],
    signatureEquation: 'nCH₂=CH₂ —(t°,p,xt)→ (-CH₂-CH₂-)ₙ',
    comboGuide_vi: 'Trùng hợp liên kết nhiều thẻ hữu cơ thành khối Polymer giáp dày, kết hợp thủy phân xà phòng hóa.',
    description_vi: 'Xây dựng đại phân tử Polymer kiên cố từ đơn phân hữu cơ, cộng dồn chỉ số cực đại.',
    currency: 'ELC',
    price: 1220,
    rarity: 'Epic',
    gradient: 'from-teal-950/90 via-emerald-950/75 to-slate-900',
    preferredCardKeywords: ['C', 'H', 'O', 'C2H5OH', 'CH3COOH', 'NaOH'],
  },
  {
    id: 'deck_xuc_tac_day_chuyen',
    name_vi: 'Xúc Tác Chuỗi Dây Chuyền',
    archetype_vi: 'MnO₂ · Fe · Pt · V₂O₅ · Combo x4',
    cardCount: 40,
    difficulty_vi: 'Chuyên sâu',
    keySymbols: ['Pt', 'Fe', 'Mn', 'V', 'NH₃'],
    signatureEquation: 'N₂ + 3H₂ ⇌(t°,p,Fe) 2NH₃ · 2KClO₃ —(MnO₂,t°)→ 2KCl + 3O₂↑',
    comboGuide_vi: 'Hạ thấp năng lượng hoạt hóa Ea nhờ xúc tác Pt/Fe/MnO₂ để kích hoạt liên hoàn 3–4 phản ứng trong 1 lượt.',
    description_vi: 'Chuyên gia xúc tác công nghiệp mở khóa siêu phản ứng dây chuyền giảm chi phí Mol.',
    currency: 'ATM',
    price: 140,
    rarity: 'Legendary',
    gradient: 'from-cyan-950/90 via-indigo-950/85 to-slate-900',
    preferredCardKeywords: ['Pt', 'Fe', 'N', 'H', 'NH3', 'O'],
  },
  {
    id: 'deck_an_mon_dien_hoa',
    name_vi: 'Ăn Mòn Điện Hóa',
    archetype_vi: 'Phá Giáp Kim Loại · Oxi Hóa Kép',
    cardCount: 40,
    difficulty_vi: 'Trung bình',
    keySymbols: ['Fe', 'C', 'HCl', 'O₂', 'H₂O'],
    signatureEquation: '4Fe + 3O₂ + 2nH₂O → 2Fe₂O₃·nH₂O (Phá Giáp 100%)',
    comboGuide_vi: 'Tạo cặp pin ăn mòn Fe–C trong môi trường ẩm/axit để nghiền nát mọi lá bài phòng thủ cao của đối thủ.',
    description_vi: 'Chuyên khắc chế đội hình phòng thủ bằng cơ chế ăn mòn điện hóa giảm giáp về 0.',
    currency: 'ELC',
    price: 1100,
    rarity: 'Rare',
    gradient: 'from-stone-900 via-amber-950/75 to-slate-950',
    preferredCardKeywords: ['Fe', 'C', 'HCl', 'O', 'H2O', 'Fe2O3'],
  },
  {
    id: 'deck_oxi_hoa_khu_cuc_dai',
    name_vi: 'Oxi Hóa – Khử Cực Đại',
    archetype_vi: 'KMnO₄ · HNO₃ · H₂SO₄ Đặc · Sốc Sát Thương',
    cardCount: 40,
    difficulty_vi: 'Khó',
    keySymbols: ['Mn', 'Cr', 'HNO₃', 'H₂SO₄', 'Cu'],
    signatureEquation: 'Cu + 4HNO₃(đặc) → Cu(NO₃)₂ + 2NO₂↑ + 2H₂O',
    comboGuide_vi: 'Dùng chất oxi hóa siêu mạnh hòa tan cả kim loại quý (Cu, Ag), gây sát thương xuyên khiên.',
    description_vi: 'Sức mạnh oxi hóa tối thượng của HNO₃, H₂SO₄ đặc nóng và muối permanganat.',
    currency: 'ELC',
    price: 1380,
    rarity: 'Epic',
    gradient: 'from-rose-950/90 via-fuchsia-950/80 to-slate-900',
    preferredCardKeywords: ['Cu', 'Ag', 'HNO3', 'H2SO4', 'O', 'S'],
  },
  {
    id: 'deck_dung_dich_dem_ph',
    name_vi: 'Dung Dịch Đệm & Cân Bằng pH',
    archetype_vi: 'Le Chatelier · Hồi Phục Bền Bỉ',
    cardCount: 40,
    difficulty_vi: 'Dễ chơi',
    keySymbols: ['H₂O', 'NaHCO₃', 'CH₃COOH', 'CaCO₃', 'NH₃'],
    signatureEquation: 'CH₃COOH ⇌ CH₃COO⁻ + H⁺ (Ổn Định pH = 7)',
    comboGuide_vi: 'Duy trì pH trung tính ổn định, giải trừ hiệu ứng ăn mòn/thiêu đốt và hồi LP bền bỉ qua từng lượt.',
    description_vi: 'Bộ bài kiểm soát & hồi phục, hóa giải mọi bẫy axit/bazơ và thắng áp đảo về tài nguyên.',
    currency: 'ELC',
    price: 1020,
    rarity: 'Rare',
    gradient: 'from-emerald-950/85 via-cyan-950/80 to-slate-900',
    preferredCardKeywords: ['H2O', 'CaCO3', 'CH3COOH', 'NH3', 'NaCl'],
  },
  {
    id: 'deck_tinh_the_hop_kim_sieu_ben',
    name_vi: 'Tinh Thể & Hợp Kim Siêu Bền',
    archetype_vi: 'Kim Cương · Titan · Inox · Phản Công',
    cardCount: 40,
    difficulty_vi: 'Trung bình',
    keySymbols: ['C', 'Ti', 'Fe', 'Cr', 'Au'],
    signatureEquation: 'Mạng Tinh Thể Lập Phương & Liên Kết Cộng Hóa Trị Bền',
    comboGuide_vi: 'Triệu hồi Kim Cương (C), Vàng (Au) và Titan tạo tuyến phòng thủ bất hoại, phản lại sát thương khi bị đánh.',
    description_vi: 'Kết hợp mạng tinh thể nguyên tử kim cương & hợp kim siêu cứng để phòng thủ phản công.',
    currency: 'ATM',
    price: 160,
    rarity: 'Legendary',
    gradient: 'from-blue-950/90 via-amber-950/75 to-slate-900',
    preferredCardKeywords: ['C', 'Au', 'Fe', 'Cu', 'Al', 'Ag'],
  },
];

/**
 * Deterministically resolves a valid 40-card Main Deck preview list for any of the 18 Prebuilt Decks
 * (obeying the 3-copy max rule and zero duplicate junk).
 */
export function resolvePrebuiltDeck40Cards(deck: PrebuiltDeckCatalogItem) {
  const kwLower = deck.preferredCardKeywords.map((k) => k.toLowerCase());
  const matched = PLAYABLE_CARDS.filter((c) => {
    const f = (c.chemicalFormula || '').toLowerCase();
    const n = c.name.toLowerCase();
    return kwLower.some((kw) => f === kw || f.includes(kw) || n.includes(kw));
  });

  const pool = [...matched, ...PLAYABLE_CARDS];
  const counts: Record<string, number> = {};
  const result = [];

  for (const card of pool) {
    if (result.length >= 40) break;
    const cur = counts[card.id] || 0;
    const cap = matched.includes(card) ? 3 : 2;
    if (cur < cap) {
      counts[card.id] = cur + 1;
      result.push(card);
    }
  }
  return result;
}
