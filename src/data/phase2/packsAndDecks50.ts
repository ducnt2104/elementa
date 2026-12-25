// src/data/phase2/packsAndDecks50.ts
// 54 Handcrafted 3D Tiltable Metallic Booster Packs (`PHASE2_PACKS_54`)
// + 54 Handcrafted 40-Card Chemical Prebuilt Decks (`PHASE2_DECKS_54`, extending PREBUILT_DECKS_18 + 36 new authentic decks)
// Phase 2 — Part 3.6 (100% unique IUPAC/GDPT 2018 chemistry & AAA fantasy names, zero clones)

import type { VfxRarityTier } from '../../vfx/vfxTypes500';
import type { CardRarity } from '../../services/wasmBridge';
import { PREBUILT_DECKS_18, type PrebuiltDeckCatalogItem } from '../prebuiltDecksCatalog';

export type BackendPackKey =
  | 'pack_periodic_standard'
  | 'pack_alkali_fusion'
  | 'pack_nonmetal_reactions'
  | 'pack_quantum_premium';

export interface Phase2Pack3DItem {
  id: string;
  backendPackId: BackendPackKey;
  nameVi: string;
  eraTagVi: string;
  featuredSymbols: readonly string[];
  rarity: VfxRarityTier;
  currency: 'ELC' | 'ATM';
  price: number;
  gradientCss: string;
  accentHex: string;
  secondaryHex: string;
  foilPattern: 'prismatic' | 'hex' | 'draconic' | 'celestial' | 'voxel' | 'metallic';
  descVi: string;
}

type PackTuple = readonly [
  id: string,
  backendPackId: BackendPackKey,
  nameVi: string,
  eraTagVi: string,
  featuredSymbols: readonly string[],
  rarity: VfxRarityTier,
  currency: 'ELC' | 'ATM',
  price: number,
  gradientCss: string,
  accentHex: string,
  secondaryHex: string,
  foilPattern: Phase2Pack3DItem['foilPattern'],
  descVi: string,
];

const RAW_PACKS_54: readonly PackTuple[] = [
  ['pack3d_periodic_genesis', 'pack_periodic_standard', 'Gói Khởi Nguyên 118 Nguyên Tố', 'Kỷ Nguyên Cổ Điển', ['H', 'He', 'C', 'O', 'Fe'], 'Common', 'ELC', 100, 'linear-gradient(155deg,#0f172a,#0c4a6e,#020617)', '#38BDF8', '#22D3EE', 'metallic', '5 lá toàn bảng tuần hoàn · bảo đảm ≥1 thẻ Hiếm'],
  ['pack3d_alkali_detonation', 'pack_alkali_fusion', 'Gói Bùng Nổ Kim Loại Kiềm IA', 'Họ Kim Loại Kiềm', ['Li', 'Na', 'K', 'Rb', 'Cs'], 'Rare', 'ELC', 150, 'linear-gradient(155deg,#7c2d12,#ea580c,#1c1917)', '#F97316', '#FEF08A', 'metallic', 'Tăng tỷ lệ Natri, Kali, Xesi và thẻ phản ứng tỏa nhiệt'],
  ['pack3d_halogen_eclipse', 'pack_nonmetal_reactions', 'Gói Nguyệt Thực Halogen VIIA', 'Họ Halogen', ['F', 'Cl', 'Br', 'I', 'At'], 'Epic', 'ELC', 150, 'linear-gradient(155deg,#14532d,#0f766e,#020617)', '#84CC16', '#2DD4BF', 'hex', 'Tập trung nhóm phi kim âm điện cực đại và bẫy khí độc'],
  ['pack3d_noble_immortals', 'pack_quantum_premium', 'Gói Khí Hiếm Bất Diệt VIIIA', 'Họ Khí Hiếm', ['He', 'Ne', 'Ar', 'Kr', 'Xe'], 'Epic', 'ELC', 175, 'linear-gradient(155deg,#1e1b4b,#4c1d95,#020617)', '#818CF8', '#22D3EE', 'celestial', 'Chuyên lá bài phòng thủ lớp vỏ 8 electron miễn nhiễm'],
  ['pack3d_thermite_2500c', 'pack_alkali_fusion', 'Gói Siêu Nhiệt Nhôm 2500°C', 'Kỷ Nguyên Nhiệt Luyện', ['Al', 'Fe', 'O', 'Cr', 'Mn'], 'Legendary', 'ELC', 190, 'linear-gradient(155deg,#7f1d1d,#9a3412,#0c0a09)', '#F97316', '#FDE047', 'draconic', 'Khai phá bộ combo 2Al + Fe₂O₃ xuyên giáp nóng chảy'],
  ['pack3d_draconic_fission', 'pack_quantum_premium', 'Gói Lò Phân Hạch Draconic', 'Kỷ Nguyên Hạt Nhân', ['U', 'Pu', 'Th', 'Ra', 'Rn'], 'Cosmic', 'ATM', 25, 'linear-gradient(155deg,#3b0764,#7c2d12,#090418)', '#A855F7', '#F97316', 'draconic', 'Tỷ lệ x2.5 nổ thẻ Đồng Vị Phóng Xạ & Thần Thoại'],
  ['pack3d_teyvat_archon_gold', 'pack_quantum_premium', 'Gói Thiên Giới Giả Kim Teyvat', 'Chủ Đề Vũ Trụ', ['Au', 'Pt', 'Ag', 'Hg', 'W'], 'Cosmic', 'ATM', 28, 'linear-gradient(155deg,#1e1b4b,#78350f,#090d16)', '#FBBF24', '#38BDF8', 'celestial', 'Gói ánh kim hoàng gia tăng xác suất kim loại quý Huyền Thoại'],
  ['pack3d_aqua_regia_vault', 'pack_nonmetal_reactions', 'Gói Kho Báu Nước Cường Toan', 'Hóa Học Vô Cơ', ['Au', 'HCl', 'HNO₃', 'Pt'], 'Mythic', 'ATM', 22, 'linear-gradient(155deg,#78350f,#991b1b,#090d16)', '#FBBF24', '#EF4444', 'prismatic', 'Hội tụ siêu axit hòa tan Vàng và Bạch Kim huyền thoại'],
  ['pack3d_graphene_nanotech', 'pack_nonmetal_reactions', 'Gói Siêu Vật Liệu Graphene Nano', 'Vật Liệu Tương Lai', ['C', 'Si', 'B', 'N', 'Ti'], 'Legendary', 'ELC', 185, 'linear-gradient(155deg,#0f172a,#164e63,#020617)', '#22D3EE', '#94A3B8', 'hex', 'Thẻ bài Carbon ống nano, Graphene và chất bán dẫn Si'],
  ['pack3d_minecraft_voxel_ore', 'pack_alkali_fusion', 'Gói Khoáng Sản Voxel Kim Cương', 'Chủ Đề Voxel', ['C', 'Fe', 'Au', 'Cu', 'Red'], 'Epic', 'ELC', 165, 'linear-gradient(155deg,#0e7490,#312e81,#090612)', '#22D3EE', '#C084FC', 'voxel', 'Tập hợp tinh thể kim cương, quặng kim loại và thẻ phù phép'],
  ['pack3d_create_brass_engine', 'pack_alkali_fusion', 'Gói Xưởng Bánh Răng Create', 'Cơ Khí Động Lực', ['Cu', 'Zn', 'Sn', 'Fe', 'Al'], 'Epic', 'ELC', 160, 'linear-gradient(155deg,#451a03,#292524,#0c0a09)', '#D97706', '#FBBF24', 'metallic', 'Chuyên hợp kim đồng thau, sắt thép và thẻ xúc tác cơ học'],
  ['pack3d_thaumcraft_vis_pack', 'pack_quantum_premium', 'Gói Giả Kim Cổ Ngữ Thaumcraft', 'Huyền Bí Giả Kim', ['Hg', 'S', 'Au', 'P', 'Sb'], 'Legendary', 'ELC', 195, 'linear-gradient(155deg,#2e1065,#4c1d95,#090418)', '#A855F7', '#FBBF24', 'celestial', 'Gói bài nguyên tố giả kim cổ đại và thẻ môi trường đặc biệt'],
  ['pack3d_botania_phytochem', 'pack_nonmetal_reactions', 'Gói Hóa Thực Vật Botania', 'Hóa Sinh & Mana', ['C', 'H', 'O', 'N', 'Mg'], 'Rare', 'ELC', 145, 'linear-gradient(155deg,#064e3b,#047857,#020617)', '#34D399', '#F472B6', 'celestial', 'Thẻ diệp lục Magie, quang hợp và hợp chất hữu cơ tự nhiên'],
  ['pack3d_strong_acid_surge', 'pack_nonmetal_reactions', 'Gói Bão Axit Mạnh pH 0', 'Hệ Axit – Bazơ', ['HCl', 'H₂SO₄', 'HNO₃', 'HClO₄'], 'Epic', 'ELC', 165, 'linear-gradient(155deg,#1a2e05,#365314,#020617)', '#A3E635', '#84CC16', 'hex', 'Tăng tỷ lệ thẻ axit ăn mòn phá giáp và bẫy trung hòa'],
  ['pack3d_strong_base_bastion', 'pack_nonmetal_reactions', 'Gói Pháo Đài Kiềm Mạnh pH 14', 'Hệ Axit – Bazơ', ['NaOH', 'KOH', 'Ba(OH)₂', 'CaO'], 'Rare', 'ELC', 145, 'linear-gradient(155deg,#0c4a6e,#1d4ed8,#020617)', '#38BDF8', '#818CF8', 'hex', 'Chuyên thẻ bazơ mạnh trung hòa sát thương và tạo kết tủa'],
  ['pack3d_alkaline_earth_iia', 'pack_alkali_fusion', 'Gói Kiềm Thổ Rực Sáng IIA', 'Họ Kiềm Thổ', ['Be', 'Mg', 'Ca', 'Sr', 'Ba'], 'Rare', 'ELC', 140, 'linear-gradient(155deg,#422006,#78350f,#0f172a)', '#FACC15', '#F97316', 'metallic', 'Pháo sáng Magie chói lòa và tường kết tủa Canxi/Bari'],
  ['pack3d_lanthanide_prism', 'pack_quantum_premium', 'Gói Lăng Kính Đất Hiếm Lanthan', 'Họ Lanthanide', ['La', 'Ce', 'Nd', 'Eu', 'Gd'], 'Legendary', 'ELC', 190, 'linear-gradient(155deg,#4a044e,#1e3a8a,#020617)', '#E879F9', '#38BDF8', 'prismatic', 'Nam châm siêu mạnh Neodym và tinh thể phát quang Europi'],
  ['pack3d_actinide_meltdown', 'pack_quantum_premium', 'Gói Chuỗi Phóng Xạ Actini', 'Họ Actinide', ['Ac', 'Th', 'U', 'Np', 'Pu'], 'Mythic', 'ATM', 24, 'linear-gradient(155deg,#1a2e05,#581c87,#020617)', '#A3E635', '#A855F7', 'draconic', 'Tập trung nguyên tố phóng xạ nặng với sát thương xuyên giáp'],
  ['pack3d_superheavy_118_lab', 'pack_quantum_premium', 'Gói Siêu Nặng Chu Kỳ 7 (Z=118)', 'Kỷ Nguyên Hiện Đại', ['Fl', 'Mc', 'Lv', 'Ts', 'Og'], 'Cosmic', 'ATM', 30, 'linear-gradient(155deg,#090d16,#312e81,#701a75)', '#F472B6', '#22D3EE', 'prismatic', 'Săn các nguyên tố nhân tạo đỉnh cao Oganesson & Tennessine'],
  ['pack3d_cryo_liquid_n2', 'pack_periodic_standard', 'Gói Cực Hàn Nitơ Lỏng -196°C', 'Vật Lý Cryo', ['N', 'He', 'Ne', 'H₂O', 'CO₂'], 'Rare', 'ELC', 140, 'linear-gradient(155deg,#082f49,#0369a1,#020617)', '#7DD3FC', '#E0F2FE', 'celestial', 'Chuyên thẻ đóng băng làm chậm và môi trường 0 Kelvin'],
  ['pack3d_electrolysis_volt', 'pack_alkali_fusion', 'Gói Điện Phân Cao Áp Galvani', 'Điện Hóa Học', ['Cu', 'Zn', 'Ag', 'NaCl', 'H₂O'], 'Epic', 'ELC', 160, 'linear-gradient(155deg,#1e3a8a,#581c87,#020617)', '#38BDF8', '#C084FC', 'hex', 'Tăng cơ hội thẻ điều kiện Điện Phân tách đơn chất ngay trên sân'],
  ['pack3d_catalyst_zeolite', 'pack_nonmetal_reactions', 'Gói Xúc Tác Dây Chuyền', 'Động Hóa Học', ['Pt', 'Pd', 'MnO₂', 'V₂O₅', 'Ni'], 'Epic', 'ELC', 170, 'linear-gradient(155deg,#064e3b,#0f172a,#020617)', '#10B981', '#FBBF24', 'hex', 'Mở khóa hàng loạt thẻ Xúc Tác hạ năng lượng hoạt hóa phản ứng'],
  ['pack3d_organic_alkane_fire', 'pack_nonmetal_reactions', 'Gói Hidrocacbon & Nổ Khí', 'Hóa Hữu Cơ', ['CH₄', 'C₂H₄', 'C₂H₂', 'C₆H₆'], 'Rare', 'ELC', 145, 'linear-gradient(155deg,#4c1d95,#9a3412,#020617)', '#E879F9', '#F97316', 'metallic', 'Combo đốt cháy tỏa nhiệt mạnh và trùng hợp chuỗi polymer'],
  ['pack3d_ester_polymer_craft', 'pack_nonmetal_reactions', 'Gói Este Hương Thơm & Polymer', 'Hóa Hữu Cơ', ['C', 'H', 'O', 'CH₃COOH'], 'Common', 'ELC', 120, 'linear-gradient(155deg,#831843,#3b0764,#020617)', '#F472B6', '#FBCFE8', 'celestial', 'Thẻ bài hồi phục, tạo lá chắn dẻo và chuyển hóa tài nguyên'],
  ['pack3d_precipitate_lock', 'pack_nonmetal_reactions', 'Gói Kết Tủa Khóa Sân Địch', 'Phân Tích Định Tính', ['AgCl', 'BaSO₄', 'CaCO₃', 'Fe(OH)₃'], 'Rare', 'ELC', 150, 'linear-gradient(155deg,#1e293b,#0f766e,#020617)', '#94A3B8', '#67E8F9', 'hex', 'Chuyên khóa ô quái thú đối thủ bằng kết tủa không tan'],
  ['pack3d_redox_oxidizer_max', 'pack_nonmetal_reactions', 'Gói Oxi Hóa – Khử Cực Đại', 'Phản Ứng Redox', ['KMnO₄', 'K₂Cr₂O₇', 'H₂O₂', 'O₃'], 'Epic', 'ELC', 170, 'linear-gradient(155deg,#581c87,#991b1b,#020617)', '#D946EF', '#F97316', 'draconic', 'Thuốc tím KMnO₄ và đicromat bùng nổ sát thương xuyên khiên'],
  ['pack3d_alloy_titanium_forge', 'pack_alkali_fusion', 'Gói Hợp Kim Siêu Bền Titan', 'Luyện Kim Cao Cấp', ['Ti', 'W', 'Cr', 'Ni', 'Co'], 'Epic', 'ELC', 165, 'linear-gradient(155deg,#334155,#1e3a8a,#020617)', '#CBD5E1', '#38BDF8', 'metallic', 'Tướng và quái thú chỉ số DEF cực đại kháng mọi tia ăn mòn'],
  ['pack3d_precious_bullion', 'pack_quantum_premium', 'Gói Kim Loại Quý Hoàng Gia', 'Kim Loại Quý', ['Au', 'Ag', 'Pt', 'Pd', 'Rh'], 'Legendary', 'ELC', 210, 'linear-gradient(155deg,#78350f,#451a03,#090d16)', '#FBBF24', '#F8FAFC', 'prismatic', 'Săn các lá bài kim loại quý giá trị cao với hiệu ứng dát vàng'],
  ['pack3d_semiconductor_chip', 'pack_periodic_standard', 'Gói Vi Mạch Bán Dẫn Silic', 'Công Nghệ Chip', ['Si', 'Ge', 'Ga', 'As', 'In'], 'Rare', 'ELC', 145, 'linear-gradient(155deg,#083344,#1e1b4b,#020617)', '#22D3EE', '#818CF8', 'hex', 'Tối ưu rút bài và tuần hoàn năng lượng Mol cực nhanh'],
  ['pack3d_superconductor_lev', 'pack_quantum_premium', 'Gói Siêu Dẫn Từ Trường 0Ω', 'Vật Lý Siêu Dẫn', ['Y', 'Ba', 'Cu', 'Nb', 'He'], 'Legendary', 'ELC', 200, 'linear-gradient(155deg,#082f49,#312e81,#020617)', '#22D3EE', '#FFFFFF', 'celestial', 'Gói công nghệ siêu dẫn giảm chi phí Mol triệu hồi'],
  ['pack3d_antimatter_cern', 'pack_quantum_premium', 'Gói Hủy Cặp Phản Vật Chất CERN', 'Vật Lý Năng Lượng Cao', ['e⁺', 'e⁻', 'p⁻', 'γ'], 'Cosmic', 'ATM', 32, 'linear-gradient(155deg,#4c0519,#0c4a6e,#020617)', '#F43F5E', '#22D3EE', 'prismatic', 'Gói cực hiếm chứa thẻ phép năng lượng hủy cặp siêu hạng'],
  ['pack3d_cherenkov_blue_rod', 'pack_quantum_premium', 'Gói Thanh Nhiên Liệu Cherenkov', 'Lò Phản Ứng Nước Nhẹ', ['U', 'H₂O', 'B', 'Zr', 'Cd'], 'Legendary', 'ELC', 195, 'linear-gradient(155deg,#082f49,#0c4a6e,#020617)', '#06B6D4', '#38BDF8', 'draconic', 'Tăng tỷ lệ thẻ bức xạ lam và điều khiển thanh hấp thụ neutron'],
  ['pack3d_luminol_glow_night', 'pack_nonmetal_reactions', 'Gói Phát Quang Hóa Học Luminol', 'Quang Hóa Học', ['H₂O₂', 'Fe', 'P', 'N', 'O'], 'Rare', 'ELC', 145, 'linear-gradient(155deg,#0c4a6e,#3b0764,#020617)', '#38BDF8', '#A855F7', 'celestial', 'Các phản ứng phát sáng kỳ ảo trong đêm kèm hiệu ứng làm mù'],
  ['pack3d_mercury_amalgam', 'pack_alkali_fusion', 'Gói Hỗn Hống Thủy Ngân Lỏng', 'Kim Loại Lỏng', ['Hg', 'Ga', 'Cs', 'Br', 'Ag'], 'Epic', 'ELC', 165, 'linear-gradient(155deg,#334155,#0f172a,#020617)', '#F8FAFC', '#38BDF8', 'metallic', 'Tập trung nguyên tố thể lỏng linh hoạt biến hóa trạng thái'],
  ['pack3d_sulfur_volcano_s8', 'pack_nonmetal_reactions', 'Gói Núi Lửa Lưu Huỳnh S₈', 'Họ Chalcogen', ['O', 'S', 'Se', 'Te', 'H₂S'], 'Common', 'ELC', 120, 'linear-gradient(155deg,#422006,#7f1d1d,#0c0a09)', '#FACC15', '#F97316', 'metallic', 'Thẻ khí lưu huỳnh, axit sunfuric và sát thương độc theo lượt'],
  ['pack3d_phosphorus_flare', 'pack_nonmetal_reactions', 'Gói Lửa Ma Trơi Phốt Pho', 'Họ Pnictogen', ['N', 'P', 'As', 'Sb', 'Bi'], 'Rare', 'ELC', 145, 'linear-gradient(155deg,#7f1d1d,#14532d,#020617)', '#EF4444', '#4ADE80', 'hex', 'Phốt pho trắng tự bốc cháy kích hoạt phản ứng tự phát'],
  ['pack3d_diamond_allotrope', 'pack_quantum_premium', 'Gói Thù Hình Kim Cương & Fulleren', 'Khoa Học Cacbon', ['C', 'C₆₀', 'SiC', 'B₄C'], 'Legendary', 'ELC', 195, 'linear-gradient(155deg,#082f49,#1e293b,#020617)', '#67E8F9', '#FFFFFF', 'prismatic', 'Các thù hình cứng nhất tự nhiên với lớp tráng Foil kim cương'],
  ['pack3d_nether_basalt_pack', 'pack_alkali_fusion', 'Gói Hắc Diện & Nham Thạch Nether', 'Chủ Đề Minecraft', ['Si', 'Fe', 'S', 'Au', 'C'], 'Epic', 'ELC', 165, 'linear-gradient(155deg,#450a0a,#581c87,#090612)', '#EF4444', '#A855F7', 'voxel', 'Thẻ lửa, đá hắc diện siêu bền và tinh thể vàng Nether'],
  ['pack3d_end_crystal_pack', 'pack_quantum_premium', 'Gói Tinh Thể Cổng End Vũ Trụ', 'Chủ Đề Minecraft', ['Xe', 'Kr', 'Rn', 'U', 'Au'], 'Mythic', 'ATM', 24, 'linear-gradient(155deg,#022c22,#3b0764,#020617)', '#10B981', '#E879F9', 'voxel', 'Chứa các thực thể hư không và bùa phản đòn cực mạnh'],
  ['pack3d_sculk_deep_echo', 'pack_nonmetal_reactions', 'Gói Sóng Âm Hang Sâu Sculk', 'Chủ Đề Minecraft', ['Co', 'Cu', 'N', 'Cl', 'Se'], 'Epic', 'ELC', 165, 'linear-gradient(155deg,#042f2e,#082f49,#020617)', '#06B6D4', '#2DD4BF', 'voxel', 'Bẫy cảm biến kích hoạt ngay khi đối thủ đặt lá mới'],
  ['pack3d_liyue_geo_crystal', 'pack_alkali_fusion', 'Gói Nham Thạch Hoàng Kim Liyue', 'Chủ Đề Teyvat', ['Si', 'Ca', 'Al', 'Au', 'Ti'], 'Epic', 'ELC', 170, 'linear-gradient(155deg,#78350f,#292524,#020617)', '#F59E0B', '#FDE047', 'celestial', 'Tạo khiên khoáng vật dày đặc bất khả xâm phạm'],
  ['pack3d_inazuma_electro_pack', 'pack_quantum_premium', 'Gói Lôi Thần Hồ Quang Inazuma', 'Chủ Đề Teyvat', ['Cu', 'Ag', 'Li', 'Ne', 'F'], 'Legendary', 'ELC', 190, 'linear-gradient(155deg,#3b0764,#1e1b4b,#020617)', '#C084FC', '#38BDF8', 'celestial', 'Bộ bài chuỗi sét cao áp và tốc độ ra chiêu siêu nhanh'],
  ['pack3d_fontaine_hydro_pack', 'pack_nonmetal_reactions', 'Gói Thủy Triều Dung Môi Fontaine', 'Chủ Đề Teyvat', ['H₂O', 'H', 'O', 'NaCl', 'Ca'], 'Epic', 'ELC', 165, 'linear-gradient(155deg,#0c4a6e,#1e3a8a,#020617)', '#38BDF8', '#818CF8', 'celestial', 'Nước dung môi xúc tác kích hoạt hàng loạt chuỗi phản ứng'],
  ['pack3d_blood_moon_moba', 'pack_alkali_fusion', 'Gói Chiến Thần Huyết Nguyệt', 'Chủ Đề Liên Quân', ['Fe', 'Cr', 'Mn', 'Br', 'Hg'], 'Mythic', 'ATM', 22, 'linear-gradient(155deg,#450a0a,#18181b,#020617)', '#F43F5E', '#DC2626', 'draconic', 'Tăng tỷ lệ thẻ sát thủ dứt điểm nhanh và phản ứng đỏ'],
  ['pack3d_bangbang_artillery', 'pack_alkali_fusion', 'Gói Pháo Binh Plasma Bang Bang', 'Chủ Đề Bang Bang', ['Na', 'Mg', 'K', 'P', 'S'], 'Rare', 'ELC', 150, 'linear-gradient(155deg,#0f172a,#7c2d12,#020617)', '#22D3EE', '#F97316', 'metallic', 'Tập trung thẻ bắn xa, nổ AOE và nạp năng lượng cực nhanh'],
  ['pack3d_buffer_ph_balance', 'pack_periodic_standard', 'Gói Dung Dịch Đệm Hồi Phục', 'Cân Bằng Hóa Học', ['H₂CO₃', 'NaHCO₃', 'NH₃', 'H₂O'], 'Common', 'ELC', 115, 'linear-gradient(155deg,#064e3b,#0c4a6e,#020617)', '#34D399', '#38BDF8', 'hex', 'Hồi LP bền bỉ và bảo vệ sân khỏi hiệu ứng ăn mòn'],
  ['pack3d_corrosion_rust_war', 'pack_nonmetal_reactions', 'Gói Ăn Mòn Điện Hóa Phá Giáp', 'Ăn Mòn Kim Loại', ['Fe', 'O₂', 'H₂O', 'NaCl', 'HCl'], 'Common', 'ELC', 120, 'linear-gradient(155deg,#7c2d12,#1e293b,#020617)', '#EA580C', '#94A3B8', 'metallic', 'Bào mòn giáp kim loại địch mỗi lượt không ngừng nghỉ'],
  ['pack3d_cobalt_magnetic_storm', 'pack_alkali_fusion', 'Gói Bão Từ Trường Sắt–Coban–Niken', 'Bộ Ba Từ Tính', ['Fe', 'Co', 'Ni', 'Nd', 'Sm'], 'Rare', 'ELC', 150, 'linear-gradient(155deg,#172554,#312e81,#020617)', '#60A5FA', '#A855F7', 'hex', 'Hút bài đối thủ và tạo liên kết cộng hưởng công thủ'],
  ['pack3d_haber_bosch_industrial', 'pack_nonmetal_reactions', 'Gói Công Nghiệp Haber–Bosch', 'Hóa Công Nghiệp', ['N₂', 'H₂', 'NH₃', 'Fe'], 'Common', 'ELC', 125, 'linear-gradient(155deg,#0f172a,#334155,#020617)', '#38BDF8', '#FBBF24', 'metallic', 'Chứa thẻ điều kiện Áp Suất Cao & Xúc Tác Sắt tổng hợp NH₃'],
  ['pack3d_ozone_uv_shield', 'pack_periodic_standard', 'Gói Tầng Ozon & Tia Cực Tím UV', 'Hóa Khí Quyển', ['O₂', 'O₃', 'N₂', 'Ar', 'Cl'], 'Rare', 'ELC', 145, 'linear-gradient(155deg,#0c4a6e,#4c1d95,#020617)', '#7DD3FC', '#C084FC', 'celestial', 'Thẻ điều kiện Tia UV kích hoạt chuỗi phản ứng thế Halogen'],
  ['pack3d_solar_fusion_star', 'pack_quantum_premium', 'Gói Nhiệt Hạch Lõi Mặt Trời', 'Thiên Văn Hạt Nhân', ['H', 'D', 'T', 'He', 'Li'], 'Cosmic', 'ATM', 28, 'linear-gradient(155deg,#7c2d12,#b45309,#090d16)', '#FDE047', '#F97316', 'prismatic', 'Phản ứng tổng hợp hạt nhân sinh nguồn năng lượng vô hạn'],
  ['pack3d_royal_master_duel', 'pack_quantum_premium', 'Gói Tuyển Tập Đấu Sĩ Hoàng Gia', 'Giải Đấu Master', ['Au', 'Na', 'Cl', 'H₂SO₄', 'U'], 'Legendary', 'ELC', 210, 'linear-gradient(155deg,#1e1b4b,#78350f,#020617)', '#F59E0B', '#38BDF8', 'prismatic', 'Tập hợp 50 lá bài meta mạnh nhất mùa giải TCG'],
  ['pack3d_prismatic_118_foil', 'pack_quantum_premium', 'Gói Quang Phổ 118 Lá Foil', 'Phiên Bản Đặc Biệt', ['H', 'C', 'Na', 'Au', 'Og'], 'Cosmic', 'ATM', 30, 'linear-gradient(155deg,#701a75,#0c4a6e,#064e3b)', '#F472B6', '#22D3EE', 'prismatic', 'Mọi lá bài mở ra đều rực rỡ hiệu ứng Holographic quang phổ'],
  ['pack3d_infinity_singularity', 'pack_quantum_premium', 'Gói Kỳ Dị Vô Cực ELEMENTA', 'Hữu Hạn Tối Thượng', ['Au', 'U', 'Og', 'e⁺', 'C'], 'Cosmic', 'ATM', 35, 'linear-gradient(155deg,#020617,#3b0764,#78350f)', '#FFFFFF', '#A855F7', 'prismatic', 'Gói đỉnh cao nhất — tỷ lệ nổ Thần Thoại & Fake-Out x3'],
];

export const PHASE2_PACKS_54: readonly Phase2Pack3DItem[] = RAW_PACKS_54.map((r) => ({
  id: r[0],
  backendPackId: r[1],
  nameVi: r[2],
  eraTagVi: r[3],
  featuredSymbols: r[4],
  rarity: r[5],
  currency: r[6],
  price: r[7],
  gradientCss: r[8],
  accentHex: r[9],
  secondaryHex: r[10],
  foilPattern: r[11],
  descVi: r[12],
}));

// ============================================================================
// 54 HANDCRAFTED 40-CARD CHEMICAL PREBUILT DECKS (`PHASE2_DECKS_54`)
// Preserves all 18 Phase 1 decks (`PREBUILT_DECKS_18`) + 36 brand-new specialized decks!
// ============================================================================
type ExtraDeckTuple = readonly [
  id: string,
  name_vi: string,
  archetype_vi: string,
  difficulty_vi: PrebuiltDeckCatalogItem['difficulty_vi'],
  keySymbols: string[],
  signatureEquation: string,
  comboGuide_vi: string,
  description_vi: string,
  currency: 'ELC' | 'ATM',
  price: number,
  rarity: CardRarity,
  gradient: string,
  preferredCardKeywords: string[],
];

const EXTRA_DECKS_36: readonly ExtraDeckTuple[] = [
  ['deck_graphene_nanotube', 'Siêu Vật Liệu Graphene Nano', 'Cacbon sp² · Giáp Siêu Bền', 'Khó', ['C', 'Si', 'B', 'N', 'Ti'], 'nC (sp²) → Mạng Lục Giác Graphene', 'Xây tường Carbon siêu dẫn lực kháng nổ, sau đó khuếch đại ATK xuyên thủng đội hình địch.', 'Bộ bài công nghệ nano dựa trên thù hình Cacbon bất khả xâm phạm.', 'ELC', 1350, 'Epic', 'from-slate-900 via-cyan-950/80 to-slate-950', ['C', 'Si', 'Ti', 'Fe', 'Shield']],
  ['deck_aqua_regia_gold_dissolve', 'Nước Cường Toan Hòa Tan Vàng', 'Siêu Axit · Phá Hủy Kim Loại Quý', 'Chuyên sâu', ['Au', 'HNO₃', 'HCl', 'Pt', 'NO'], 'Au + HNO₃ + 3HCl → HAuCl₄ + NO↑ + 2H₂O', 'Kết hợp HNO₃ + 3HCl tạo Nước Cường Toan xuyên phá cả lá bài Vàng Au-79 & Bạch Kim.', 'Chiến thuật hủy diệt mọi hàng phòng thủ kim loại quý kiên cố nhất.', 'ATM', 190, 'MythicIsotope', 'from-amber-950 via-red-950/80 to-slate-950', ['Au', 'HCl', 'HNO3', 'Pt', 'Cl']],
  ['deck_meissner_superconductor', 'Siêu Dẫn Từ Trường Meissner', '0 Điện Trở · Miễn Phí Mol', 'Chuyên sâu', ['Y', 'Ba', 'Cu', 'He', 'N'], 'T < Tc → R = 0Ω (Hiệu Ứng Meissner)', 'Hạ nhiệt độ sân bằng Nitơ/Heli lỏng để kích hoạt trạng thái siêu dẫn giảm chi phí gọi bài.', 'Tăng tốc triển khai combo không tốn năng lượng nhờ hiệu ứng lượng tử.', 'ATM', 180, 'Legendary', 'from-sky-950 via-indigo-950/80 to-slate-950', ['He', 'Cu', 'Ba', 'N', 'O']],
  ['deck_antimatter_annihilation', 'Hủy Cặp Phản Vật Chất CERN', 'Năng Lượng E = mc² · Dứt Điểm', 'Chuyên sâu', ['H', 'He', 'U', 'Au', 'Fe'], 'e⁻ + e⁺ → 2γ (1.022 MeV)', 'Tích năng lượng cực đại suốt 4 lượt rồi kích nổ hủy cặp dọn sạch toàn bộ bàn đấu 10 ô.', 'Bộ bài bom hạt nhân tốc độ cao đầy mạo hiểm và mãn nhãn.', 'ATM', 240, 'MythicIsotope', 'from-rose-950 via-purple-950/80 to-slate-950', ['U', 'H', 'He', 'Au', 'O']],
  ['deck_zeolite_enzyme_catalyst', 'Xúc Tác Sinh Học & Zeolit', 'Hạ Năng Lượng · Đánh Chuỗi x4', 'Trung bình', ['Fe', 'Pt', 'Mn', 'O', 'H₂O'], '2H₂O₂ —(MnO₂/Catalase)→ 2H₂O + O₂↑', 'Dùng thẻ xúc tác mở khóa đồng loạt các phản ứng cần điều kiện mà không tốn lượt chờ.', 'Vận hành bộ máy phản ứng dây chuyền liên hoàn mỗi lượt.', 'ELC', 1180, 'Epic', 'from-emerald-950 via-teal-950/80 to-slate-950', ['Fe', 'Mn', 'O', 'H2O', 'Pt']],
  ['deck_fluoroantimonic_superacid', 'Siêu Axit Fluoroantimonic', 'pH < -20 · Ăn Mòn Tuyệt Đối', 'Khó', ['F', 'H', 'Sb', 'Cl', 'S'], 'HF + SbF₅ → H[SbF₆] (Siêu Axit)', 'Mạnh hơn axit sunfuric hàng tỷ tỷ lần — bẻ gãy cả liên kết hydrocarbon trơ nhất.', 'Nỗi ác mộng của mọi bộ bài thủ giáp dày và khí hiếm.', 'ATM', 175, 'Legendary', 'from-lime-950 via-emerald-950/80 to-slate-950', ['F', 'H', 'Cl', 'HCl', 'H2SO4']],
  ['deck_haber_bosch_ammonia', 'Nhà Máy Haber–Bosch Công Nghiệp', 'Áp Suất 200 atm · Sinh Tài Nguyên', 'Trung bình', ['N', 'H', 'Fe', 'NH₃', 'O'], 'N₂ + 3H₂ ⇌ 2NH₃ (450°C, 200 atm, Fe)', 'Kích hoạt thẻ môi trường Áp Suất Cao để liên tục tạo NH₃ nâng cấp ATK toàn bộ hàng tiền tuyến.', 'Bộ bài kiểm soát nhịp độ chuẩn xác như nhà máy hóa chất.', 'ELC', 980, 'Rare', 'from-slate-800 via-sky-950/80 to-slate-950', ['N', 'H', 'Fe', 'O', 'Na']],
  ['deck_ostwald_nitric_chain', 'Quy Trình Ostwald Axit Nitric', 'Xúc Tác Pt · Chuỗi 3 Bước', 'Khó', ['NH₃', 'O₂', 'Pt', 'NO', 'HNO₃'], '4NH₃ + 5O₂ —(Pt)→ 4NO + 6H₂O → HNO₃', 'Tạo chuỗi chuyển hóa 3 tầng sinh thẻ NO, NO₂ và kết liễu bằng HNO₃ đặc nóng.', 'Bộ bài yêu thích của cao thủ mê phản ứng sinh thẻ liên hoàn.', 'ELC', 1120, 'Epic', 'from-amber-950 via-orange-950/70 to-slate-950', ['N', 'O', 'H', 'Pt', 'HNO3']],
  ['deck_contact_process_h2so4', 'Quy Trình Tiếp Xúc H₂SO₄ Đặc', 'Xúc Tác V₂O₅ · Háo Nước', 'Trung bình', ['S', 'O', 'Fe', 'H₂O', 'H₂SO₄'], '2SO₂ + O₂ —(V₂O₅)→ 2SO₃ → H₂SO₄', 'Đốt quặng pirit sắt sinh SO₂, oxi hóa tạo H₂SO₄ đặc hút sạch H₂O trên sân đối thủ.', 'Khắc chế cứng các bộ bài phụ thuộc vào dung môi nước.', 'ELC', 1040, 'Rare', 'from-yellow-950 via-amber-950/80 to-slate-950', ['S', 'O', 'Fe', 'H2O', 'H2SO4']],
  ['deck_luminol_chemiluminescence', 'Phát Quang Hóa Học Luminol', 'Quang Hóa · Làm Mù & Phản Đòn', 'Trung bình', ['H₂O₂', 'Fe', 'N', 'O', 'Cu'], 'Luminol + H₂O₂ —(Fe³⁺)→ Ánh Sáng Lam', 'Phát sáng xanh chói làm giảm độ chính xác đòn đánh đối thủ và hồi Mol nhanh.', 'Lối chơi ảo diệu pha trộn giữa kiểm soát và phản công.', 'ELC', 960, 'Rare', 'from-cyan-950 via-blue-950/80 to-slate-950', ['Fe', 'Cu', 'O', 'H', 'N']],
  ['deck_briggs_rauscher_clock', 'Đồng Hồ Dao Động Briggs–Rauscher', 'Đảo Màu 3 Nhịp · Biến Hóa', 'Khó', ['I', 'H₂O₂', 'Mn', 'O', 'H'], 'Không Màu → Vàng Hổ Phách → Xanh Đen', 'Mỗi lượt tự luân chuyển giữa 3 trạng thái Công / Thủ / Hồi Phục đầy bất ngờ.', 'Bộ bài đa dụng cho người thích kiểm soát nhịp độ trận đấu.', 'ELC', 1150, 'Epic', 'from-indigo-950 via-amber-950/60 to-slate-950', ['I', 'Mn', 'O', 'H', 'Cl']],
  ['deck_hot_ice_crystallize', 'Băng Nóng Natri Axetat', 'Kết Tinh Tức Thì · Khóa Sân', 'Dễ chơi', ['Na', 'C', 'H', 'O', 'H₂O'], 'CH₃COONa (Quá Bão Hòa) → Tinh Thể + Nhiệt', 'Đóng băng tức thời 2 ô đối thủ trong khi vẫn tỏa nhiệt gây sát thương trực tiếp.', 'Dễ nắm bắt, hiệu quả cao trong cả Leo Tháp và Đấu Thường.', 'ELC', 880, 'Rare', 'from-sky-950 via-cyan-950/80 to-slate-950', ['Na', 'C', 'H', 'O', 'H2O']],
  ['deck_silicon_wafer_quantum', 'Chip Bán Dẫn Silic Si-14', 'Rút Bài Siêu Tốc · Vòng Lặp', 'Trung bình', ['Si', 'Ge', 'B', 'P', 'Au'], 'Si (Pha Tạp n/p) → Mạch Logic Tăng Tốc', 'Rút thêm 2 lá mỗi lượt và xoay vòng mộ bài cực nhanh nhờ hiệu ứng bán dẫn.', 'Lý tưởng cho game thủ thích cảm giác xoay bài mượt mà.', 'ELC', 1020, 'Rare', 'from-slate-900 via-teal-950/80 to-slate-950', ['Si', 'P', 'Au', 'Cu', 'C']],
  ['deck_noble_gas_laser', 'Laser Khí Hiếm He–Ne & Excimer', 'Bắn Tỉa Xuyên Sân · Chuẩn Xác', 'Khó', ['He', 'Ne', 'Ar', 'Kr', 'F'], 'He–Ne / KrF* → Tia Laser Đơn Sắc', 'Kết hợp khí hiếm với Halogen tạo tia Excimer laser bắn thẳng vào LP đối thủ.', 'Nâng cấp lối chơi khí hiếm từ phòng thủ sang tấn công xuyên tâm.', 'ELC', 1290, 'Epic', 'from-violet-950 via-fuchsia-950/80 to-slate-950', ['He', 'Ne', 'Ar', 'F', 'Cl']],
  ['deck_thorium_molten_salt', 'Lò Muối Nóng Chảy Thori-232', 'An Toàn Hạt Nhân · Sức Mạnh Cuối Trận', 'Khó', ['Th', 'U', 'F', 'Li', 'Be'], 'Th-232 + n → U-233 + Năng Lượng Bền', 'Ổn định hơn lò Uranium truyền thống, càng đánh về cuối trận càng tăng sát thương vượt trội.', 'Đế chế hạt nhân thế hệ 4 không lo tự sát thương ngược.', 'ATM', 165, 'Legendary', 'from-purple-950 via-emerald-950/70 to-slate-950', ['U', 'Li', 'F', 'Na', 'Cl']],
  ['deck_cryogenic_zero_kelvin', 'Không Tuyệt Đối -273.15°C', 'Đóng Băng Toàn Sân · Tê Liệt', 'Trung bình', ['He', 'N', 'O', 'H₂O', 'Ne'], 'T → 0 K (Ngưng Tụ Bose–Einstein)', 'Đóng băng tốc độ tấn công địch và ngăn mọi phản ứng cần nhiệt độ cao.', 'Khắc chế hoàn toàn bộ bài Nhiệt Nhôm và Kim Loại Kiềm.', 'ELC', 1140, 'Epic', 'from-sky-950 via-slate-900 to-cyan-950', ['He', 'N', 'Ne', 'H2O', 'O']],
  ['deck_diamond_carbon_fortress', 'Pháo Đài Kim Cương Tứ Diện', 'Mạng Tinh Thể C · DEF 3500+', 'Dễ chơi', ['C', 'Si', 'Ti', 'Al', 'O'], 'C (sp³ Tứ Diện) → Độ Cứng 10 Mohs', 'Triển khai các quái thú kim cương có DEF vượt trội, phản đòn mỗi khi bị tấn công.', 'Vững chắc như đá tảng cho người yêu thích lối đánh thủ phản.', 'ELC', 1220, 'Epic', 'from-cyan-950 via-slate-800 to-slate-950', ['C', 'Si', 'Al', 'Ti', 'O']],
  ['deck_mercury_liquid_mirror', 'Hỗn Hống Thủy Ngân Biến Ảo', 'Lỏng Linh Hoạt · Đánh Cắp ATK', 'Khó', ['Hg', 'Ag', 'Au', 'Al', 'Ga'], 'Hg + Al → Hỗn Hống Phá Màng Oxit', 'Hòa tan lớp giáp bảo vệ Al₂O₃ của địch rồi hấp thụ chỉ số tấn công cho mình.', 'Chiến thuật tinh quái phá vỡ các đội hình phòng thủ kim loại.', 'ELC', 1160, 'Epic', 'from-slate-800 via-zinc-900 to-sky-950', ['Hg', 'Ag', 'Au', 'Al', 'Cu']],
  ['deck_lanthanide_magnet_core', 'Siêu Nam Châm Đất Hiếm NdFeB', 'Từ Trường · Hút & Gom Mục Tiêu', 'Trung bình', ['Fe', 'Co', 'Ni', 'B', 'Cu'], 'Nd₂Fe₁₄B → Lực Từ Trường Cực Đại', 'Gom các thẻ đối thủ lại cạnh nhau để kích nổ phản ứng dây chuyền AOE tối đa.', 'Kết hợp hoàn hảo với luật tự phản ứng khi đứng liền kề!', 'ELC', 1240, 'Epic', 'from-blue-950 via-purple-950/80 to-slate-950', ['Fe', 'Co', 'Cu', 'Al', 'Zn']],
  ['deck_alkaline_earth_flare', 'Pháo Sáng Magie & Kiềm Thổ', 'Nhóm IIA · Xuyên Khói & Chói Mắt', 'Dễ chơi', ['Mg', 'Ca', 'Ba', 'O', 'CO₂'], '2Mg + CO₂ → 2MgO + C (Cháy Cả Trong CO₂!)', 'Magie cháy sáng rực rỡ ngay cả trong môi trường khí CO₂ dập lửa của đối thủ.', 'Bộ bài công trực diện, dễ ghép combo với Oxy và Axit.', 'ELC', 860, 'Rare', 'from-amber-900 via-yellow-950/70 to-slate-950', ['Mg', 'Ca', 'O', 'C', 'Cl']],
  ['deck_silver_mirror_aldehyd', 'Phản Ứng Tráng Gương Bạc Ag-47', 'Hữu Cơ · Phản Chiếu Sát Thương', 'Trung bình', ['Ag', 'NH₃', 'O', 'H', 'C'], 'R-CHO + 2[Ag(NH₃)₂]OH → 2Ag↓ Sáng Bóng', 'Tạo lớp gương bạc trên sân phản xạ 50% sát thương phép thuật về phía đối thủ.', 'Đẹp mắt, giàu tính giáo dục và cực khó chịu khi đối đầu.', 'ELC', 990, 'Rare', 'from-slate-800 via-sky-900/70 to-slate-950', ['Ag', 'N', 'O', 'H', 'C']],
  ['deck_ozone_uv_photochem', 'Bão Quang Hóa Tia Cực Tím UV', 'Kích Hoạt Bức Xạ · Chuỗi Gốc Tự Do', 'Khó', ['Cl', 'F', 'CH₄', 'O', 'H'], 'CH₄ + Cl₂ —(UV)→ CH₃Cl + HCl (Gốc Tự Do)', 'Bật thẻ môi trường Tia UV để biến khí Clo và Metan thành chuỗi nổ gốc tự do liên tục.', 'Sức mạnh tăng theo cấp số nhân nếu duy trì được ánh sáng UV.', 'ELC', 1120, 'Epic', 'from-violet-950 via-cyan-950/80 to-slate-950', ['Cl', 'F', 'C', 'H', 'O']],
  ['deck_create_brass_automaton', 'Cỗ Máy Bánh Răng Đồng Thau', 'Create Steampunk · Hợp Kim Đúc', 'Trung bình', ['Cu', 'Zn', 'Fe', 'Sn', 'Al'], 'Cu + Zn → Hợp Kim Đồng Thau Siêu Dẻo', 'Tăng cường sức bền cơ học và tự động sinh thêm điểm Mol mỗi lượt đấu.', 'Phong cách kỹ sư cơ khí Create mạnh mẽ và ổn định.', 'ELC', 1080, 'Epic', 'from-amber-950 via-stone-900 to-slate-950', ['Cu', 'Zn', 'Fe', 'Al', 'Na']],
  ['deck_thaumcraft_alchemy_ring', 'Trận Pháp Giả Kim Thaumcraft', 'Biến Đổi Nguyên Tố · Huyền Bí', 'Khó', ['Au', 'Hg', 'S', 'P', 'Pb'], 'Biến Đổi Quặng → Vàng Giả Kim Au-79', 'Chuyển hóa các lá bài giá trị thấp trên sân thành thẻ hợp chất Huyền Thoại.', 'Thú vị, sáng tạo và tràn ngập hiệu ứng vòng cổ ngữ.', 'ATM', 160, 'Legendary', 'from-purple-950 via-amber-950/60 to-slate-950', ['Au', 'Hg', 'S', 'P', 'Fe']],
  ['deck_botania_chlorophyll', 'Quang Hợp Ngọc Mana Botania', 'Hồi Máu & Tăng Trưởng Bền Bỉ', 'Dễ chơi', ['Mg', 'C', 'H₂O', 'O₂', 'N'], '6CO₂ + 6H₂O —(Ánh Sáng, Mg)→ C₆H₁₂O₆ + 6O₂', 'Tận dụng khí CO₂ đối thủ thải ra để chuyển hóa ngược thành năng lượng và hồi LP.', 'Xanh sạch đẹp, sống dai và phản công mạnh cuối trận.', 'ELC', 940, 'Rare', 'from-emerald-950 via-green-950/80 to-slate-950', ['Mg', 'C', 'O', 'H2O', 'H']],
  ['deck_minecraft_nether_blaze', 'Bão Dung Nham Pháo Đài Nether', 'Lửa & Lưu Huỳnh · Đốt Liên Hoàn', 'Trung bình', ['S', 'P', 'Na', 'K', 'O'], 'S + O₂ → SO₂ · P₄ + 5O₂ → P₄O₁₀', 'Phủ kín sân bằng tro nóng và đốt cháy LP đối thủ không ngừng qua từng lượt.', 'Phong cách tấn công rực lửa lấy cảm hứng chiều không gian Nether.', 'ELC', 1060, 'Epic', 'from-red-950 via-orange-950/80 to-stone-950', ['S', 'P', 'Na', 'K', 'O']],
  ['deck_minecraft_end_void', 'Hư Không Tinh Thể Cổng End', 'Khí Hiếm & Phóng Xạ · Hấp Thụ', 'Chuyên sâu', ['Xe', 'Kr', 'U', 'F', 'Au'], 'Xe + 2F₂ → XeF₄ (Phá Vỡ Quy Tắc Trơ)', 'Bẻ cong quy luật khí hiếm bằng hợp chất Xenon Flo siêu độc đáo.', 'Bộ bài bí ẩn hiếm gặp với chuỗi combo bất ngờ.', 'ATM', 185, 'Legendary', 'from-teal-950 via-purple-950/80 to-slate-950', ['He', 'Ne', 'Ar', 'F', 'U']],
  ['deck_teyvat_vaporize_pyro', 'Bốc Hơi Thủy–Hỏa Teyvat x2.0', 'Khuếch Đại Sát Thương · Genshin', 'Trung bình', ['Na', 'K', 'H₂O', 'H', 'O'], 'Hỏa + Thủy → Khuếch Đại x2.0 Sát Thương', 'Gắn ấn Thủy lên mục tiêu rồi kích nổ bằng Kim loại kiềm/Hỏa để nhân đôi sát thương.', 'Cảm giác đánh combo khuếch đại chuẩn phong cách Genshin Impact.', 'ELC', 1250, 'Epic', 'from-orange-950 via-sky-950/80 to-slate-950', ['Na', 'K', 'H2O', 'H', 'O']],
  ['deck_teyvat_superconduct_cryo', 'Siêu Dẫn Lôi–Băng Teyvat', 'Giảm Giáp 40% · Đánh Vật Lý', 'Trung bình', ['Cu', 'Li', 'N', 'He', 'Fe'], 'Lôi + Băng → Giảm 40% DEF Toàn Sân', 'Phá tan hàng thủ địch bằng phản ứng Siêu Dẫn rồi dồn sát thương kim loại nặng.', 'Nhịp độ nhanh, cực mạnh trước các bộ bài phòng thủ.', 'ELC', 1220, 'Epic', 'from-purple-950 via-sky-950/80 to-slate-950', ['Cu', 'Li', 'He', 'N', 'Fe']],
  ['deck_blood_moon_chromium', 'Huyết Nguyệt Crom & Mangan', 'Đa Số Oxi Hóa · Biến Hóa +7', 'Khó', ['Cr', 'Mn', 'Fe', 'O', 'H₂SO₄'], 'Mn⁺⁷ → Mn⁺² · Cr⁺⁶ → Cr⁺³ (Đổi Màu)', 'Chuyển đổi linh hoạt trạng thái oxi hóa từ +2 đến +7 để công thủ toàn diện.', 'Sức mạnh biến hóa khôn lường của bộ đôi kim loại chuyển tiếp.', 'ELC', 1190, 'Epic', 'from-rose-950 via-red-950/80 to-slate-950', ['Fe', 'O', 'H2SO4', 'Cu', 'Zn']],
  ['deck_bangbang_nitro_cannon', 'Pháo Thần Công Nitơ & Phốt Pho', 'Sát Thương Nổ AOE · Dứt Điểm', 'Dễ chơi', ['N', 'P', 'K', 'S', 'C'], '2KNO₃ + S + 3C → K₂S + N₂↑ + 3CO₂↑', 'Kích hoạt tổ hợp thuốc nổ đen kinh điển gây sát thương lan khắp hàng tiền tuyến.', 'Đơn giản, trực diện và uy lực bùng nổ theo phong cách Bang Bang.', 'ELC', 920, 'Rare', 'from-orange-950 via-slate-900 to-cyan-950', ['K', 'N', 'S', 'C', 'P']],
  ['deck_platinum_fuel_cell', 'Pin Nhiên Liệu Hiđro Bạch Kim', 'Năng Lượng Sạch · Bất Tận', 'Trung bình', ['H', 'O', 'Pt', 'H₂O', 'Ni'], '2H₂ + O₂ —(Pt)→ 2H₂O + Điện Năng', 'Biến mọi thẻ H và O dư thừa thành điện năng hồi LP và tăng thêm lượt triệu hồi.', 'Lối chơi bền vững, sạch sẽ và thắng áp đảo về tài nguyên.', 'ELC', 1150, 'Epic', 'from-slate-800 via-cyan-900/70 to-slate-950', ['H', 'O', 'Pt', 'H2O', 'Na']],
  ['deck_solar_hydrogen_fusion', 'Nhiệt Hạch Lõi Mặt Trời H→He', 'Phản Ứng Sao · Sức Mạnh Vũ Trụ', 'Chuyên sâu', ['H', 'He', 'Li', 'C', 'O'], '4 ¹H → ⁴He + 2e⁺ + 26.7 MeV', 'Dung hợp các thẻ Hiđro chi phí thấp thành Mặt Trời Heli bất tử thống trị bàn đấu.', 'Bộ bài thần thoại biểu trưng cho năng lượng của các vì sao.', 'ATM', 210, 'MythicIsotope', 'from-amber-900 via-orange-950 to-indigo-950', ['H', 'He', 'Li', 'O', 'C']],
  ['deck_phosphorus_white_ignite', 'Phốt Pho Trắng Tự Kích Nổ', 'Tự Phát · Áp Lực Sớm', 'Trung bình', ['P', 'O', 'Cl', 'Na', 'H₂O'], 'P₄ + 5O₂ → P₄O₁₀ (Tự Bốc Cháy 40°C)', 'Áp đảo từ lượt 1 bằng phản ứng tự phát không cần chờ thẻ kích hoạt.', 'Tốc độ cực nhanh cho người thích kết thúc trận trong 3 phút.', 'ELC', 950, 'Rare', 'from-red-950 via-amber-950/70 to-slate-950', ['P', 'O', 'Cl', 'Na', 'H2O']],
  ['deck_cobalt_blue_complex', 'Phức Chất Hoàng Gia Coban & Đồng', 'Liên Kết Phối Trí · Bền Vững', 'Trung bình', ['Co', 'Cu', 'NH₃', 'Cl', 'H₂O'], '[Cu(NH₃)₄]²⁺ (Xanh Thẫm Phối Trí)', 'Ghép nhiều nguyên tố vào 1 phức chất siêu mạnh miễn nhiễm hiệu ứng bẫy.', 'Mang vẻ đẹp tinh tế của hóa học phức chất vô cơ.', 'ELC', 1020, 'Rare', 'from-blue-950 via-indigo-950/80 to-slate-950', ['Cu', 'Cl', 'H2O', 'N', 'Fe']],
  ['deck_elementa_omega_118', 'Hội Tụ Tối Thượng 118 Nguyên Tố', 'All-Star Meta · 5 Chuỗi Combo', 'Chuyên sâu', ['Au', 'U', 'Na', 'Cl', 'H₂SO₄'], 'Tổng Hợp Đa Chuỗi Kiềm – Axit – Nhiệt – Hạt Nhân', 'Tập hợp những lá bài tinh hoa nhất của toàn bộ Bảng Tuần Hoàn trong một cỗ máy hoàn hảo.', 'Bộ bài đỉnh cao tối thượng dành cho Đại Cao Thủ ELEMENTA.', 'ATM', 280, 'MythicIsotope', 'from-indigo-950 via-fuchsia-950/80 to-amber-950/80', ['Au', 'U', 'Na', 'Cl', 'H2SO4', 'Fe', 'H2O']],
];

const HYDRATED_EXTRA_36: readonly PrebuiltDeckCatalogItem[] = EXTRA_DECKS_36.map((r) => ({
  id: r[0],
  name_vi: r[1],
  archetype_vi: r[2],
  cardCount: 40,
  difficulty_vi: r[3],
  keySymbols: r[4],
  signatureEquation: r[5],
  comboGuide_vi: r[6],
  description_vi: r[7],
  currency: r[8],
  price: r[9],
  rarity: r[10],
  gradient: r[11],
  preferredCardKeywords: r[12],
}));

export const PHASE2_DECKS_54: readonly PrebuiltDeckCatalogItem[] = [
  ...PREBUILT_DECKS_18,
  ...HYDRATED_EXTRA_36,
];
