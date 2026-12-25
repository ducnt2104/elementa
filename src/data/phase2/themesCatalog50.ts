// src/data/phase2/themesCatalog50.ts
// 54 Handcrafted System-Wide UI Themes & Material Skins (Phase 2 — Part 3.5)
// Transforms CSS color palette, surface material (glass/metal/voxel/stone/neon/royal),
// corner geometry, typography tone, ambient shader backdrop & UI click resonance across 100% of ELEMENTA.

import type { VfxRarityTier } from '../../vfx/vfxTypes500';

export type ThemeSurfaceMaterial = 'glass' | 'metal' | 'voxel' | 'stone' | 'neon' | 'royal';
export type ThemeRadiusStyle = 'sharp' | 'rounded' | 'bevel' | 'pill';
export type ThemeTitleFont = 'display' | 'serif' | 'mono' | 'scifi';

export interface Phase2UiTheme {
  id: string;
  nameVi: string;
  lineTagVi: string;
  rarity: VfxRarityTier;
  currency: 'ELC' | 'ATM';
  price: number;
  surfaceMaterial: ThemeSurfaceMaterial;
  radiusStyle: ThemeRadiusStyle;
  titleFont: ThemeTitleFont;
  bgPrimary: string;
  bgSurface: string;
  accentPrimary: string;
  accentSecondary: string;
  glowColor: string;
  borderGlow: string;
  previewGradient: string;
  ambientShaderId: string;
  clickVfxId: string;
  descVi: string;
  isFreeStarter?: boolean;
}

type ThemeTuple = readonly [
  id: string,
  nameVi: string,
  lineTagVi: string,
  rarity: VfxRarityTier,
  currency: 'ELC' | 'ATM',
  price: number,
  surfaceMaterial: ThemeSurfaceMaterial,
  radiusStyle: ThemeRadiusStyle,
  titleFont: ThemeTitleFont,
  bgPrimary: string,
  bgSurface: string,
  accentPrimary: string,
  accentSecondary: string,
  ambientShaderId: string,
  clickVfxId: string,
  descVi: string,
  isFreeStarter?: boolean,
];

const RAW_THEMES_54: readonly ThemeTuple[] = [
  ['theme_cyber_lab_obsidian', 'Phòng Lab Lượng Tử Obsidian', 'Khoa Học Lượng Tử', 'Common', 'ELC', 0, 'glass', 'rounded', 'scifi', '#020617', '#0f172a', '#38BDF8', '#22D3EE', 'vfx_env_audio_quantum_grid', 'vfx_cur_cherenkov_pulse', 'Kính tối sâu tiêu chuẩn phòng thí nghiệm quang học ELEMENTA', true],
  ['theme_teyvat_celestial_gold', 'Teyvat Thiên Giới Hoàng Kim', 'Genshin Celestial', 'Cosmic', 'ATM', 260, 'royal', 'bevel', 'serif', '#0c0a1f', '#1e1b4b', '#FBBF24', '#38BDF8', 'vfx_env_celestial_meteor_shower', 'vfx_cur_celestial_wish_chime', 'Viền vàng thiên cầu, kính tinh vân và hiệu ứng sao băng Teyvat'],
  ['theme_draconic_plasma_core', 'Lò Phản Ứng Draconic Plasma', 'Minecraft Draconic', 'Cosmic', 'ATM', 250, 'neon', 'bevel', 'scifi', '#090418', '#2e1065', '#A855F7', '#F97316', 'vfx_env_draconic_reactor_sky', 'vfx_cur_thaumcraft_rune_click', 'Ánh năng lượng lò Draconic tím-cam rực cháy trên nền vũ trụ'],
  ['theme_minecraft_enchanted_obs', 'Hắc Diện Thạch Phù Phép', 'Minecraft Enchant', 'Legendary', 'ELC', 1420, 'voxel', 'sharp', 'mono', '#090612', '#1c1230', '#C084FC', '#F0ABFC', 'vfx_env_shader_bsl_godrays', 'vfx_cur_voxel_shatter_click', 'Góc cạnh khối lập phương phủ ánh lấp lánh Enchantment Glint'],
  ['theme_thermite_magma_forge', 'Lò Luyện Nhiệt Nhôm 2500°C', 'Hóa Học Nhiệt Luyện', 'Epic', 'ELC', 980, 'metal', 'bevel', 'display', '#140704', '#2c1108', '#F97316', '#FDE047', 'vfx_env_volcanic_ash_storm', 'vfx_cur_magma_spark_burst', 'Thép đen rèn nóng đỏ với tia lửa kim loại bay lơ lửng'],
  ['theme_create_brass_clockwork', 'Xưởng Cơ Khí Đồng Thau Create', 'Minecraft Create', 'Legendary', 'ELC', 1360, 'metal', 'bevel', 'serif', '#14100a', '#292014', '#D97706', '#FBBF24', 'vfx_env_shader_bsl_godrays', 'vfx_cur_create_brass_cog', 'Chất liệu đồng thau đánh bóng kết hợp bánh răng xoay tinh xảo'],
  ['theme_neon_cyber_chem_2099', 'Cyber-Chem Neon 2099', 'Cyberpunk Lab', 'Epic', 'ELC', 1020, 'neon', 'sharp', 'mono', '#050814', '#111834', '#22D3EE', '#F43F5E', 'vfx_env_audio_quantum_grid', 'vfx_cur_electro_arc_snap', 'Bảng mạch hồng-lam rực sáng phong cách tương lai Cyberpunk'],
  ['theme_crystal_ice_zero_k', 'Băng Tinh Thể Không Tuyệt Đối', 'Cực Hàn 0 Kelvin', 'Epic', 'ELC', 960, 'glass', 'rounded', 'scifi', '#04121f', '#0c2740', '#7DD3FC', '#E0F2FE', 'vfx_env_zero_kelvin_snowfall', 'vfx_cur_cryo_frost_crystal', 'Kính băng trong suốt phản chiếu bông tuyết lục giác lạnh giá'],
  ['theme_sakura_alchemy_pastel', 'Hoa Anh Đào Giả Kim Pastel', 'Teyvat Inazuma', 'Epic', 'ELC', 990, 'glass', 'pill', 'serif', '#1b0a18', '#33122b', '#F472B6', '#FBCFE8', 'vfx_env_celestial_meteor_shower', 'vfx_cur_botania_mana_dust', 'Sắc hồng anh đào tinh tế pha kính mờ thanh lịch và dịu mắt'],
  ['theme_royal_gold_master_duel', 'Đấu Sĩ Hoàng Gia Master Duel', 'Master Duel Gold', 'Legendary', 'ELC', 1480, 'royal', 'bevel', 'serif', '#0a0b14', '#181c30', '#F59E0B', '#38BDF8', 'vfx_env_celestial_meteor_shower', 'vfx_cur_genshin_star_ribbon', 'Khung viền vàng kim sang trọng lấy cảm hứng giải đấu bài đỉnh cao'],
  ['theme_radioactive_cherenkov', 'Xanh Bức Xạ Cherenkov', 'Hạt Nhân Cern', 'Legendary', 'ELC', 1380, 'neon', 'rounded', 'mono', '#020b16', '#062038', '#06B6D4', '#38BDF8', 'vfx_env_audio_quantum_grid', 'vfx_cur_cherenkov_pulse', 'Sắc xanh lam hạt nhân huyền ảo tỏa ra trong bể làm mát lò'],
  ['theme_blood_moon_arena', 'Huyết Nguyệt Chiến Trường', 'Liên Quân SSS', 'Mythic', 'ATM', 195, 'royal', 'bevel', 'display', '#140407', '#2b0910', '#F43F5E', '#DC2626', 'vfx_env_volcanic_ash_storm', 'vfx_cur_magma_spark_burst', 'Đỏ thẫm trăng máu sắc lạnh dành cho chiến thần MOBA'],
  ['theme_botania_emerald_grove', 'Rừng Ngọc Mana Botania', 'Minecraft Botania', 'Epic', 'ELC', 940, 'glass', 'pill', 'serif', '#03150e', '#082c1d', '#34D399', '#67E8F9', 'vfx_env_shader_bsl_godrays', 'vfx_cur_botania_mana_dust', 'Lá ngọc lục bảo phát quang hòa cùng làn bụi tiên thư thái'],
  ['theme_thaumcraft_arcane_study', 'Thư Viện Cổ Ngữ Thaumcraft', 'Minecraft Arcane', 'Legendary', 'ELC', 1340, 'stone', 'bevel', 'serif', '#100820', '#211140', '#A855F7', '#FBBF24', 'vfx_env_draconic_reactor_sky', 'vfx_cur_thaumcraft_rune_click', 'Đá cổ khắc rune tím vàng mang đậm hơi thở giả kim huyền bí'],
  ['theme_end_dimension_void', 'Hư Không Chiều Không Gian End', 'Minecraft End', 'Mythic', 'ATM', 190, 'voxel', 'sharp', 'mono', '#03080d', '#0b1d26', '#10B981', '#A855F7', 'vfx_env_draconic_reactor_sky', 'vfx_cur_voxel_shatter_click', 'Hắc thạch đen sâu điểm sao xanh lục đặc trưng cổng End'],
  ['theme_nether_basalt_fortress', 'Pháo Đài Bazan Nham Thạch', 'Minecraft Nether', 'Rare', 'ELC', 680, 'stone', 'sharp', 'display', '#160807', '#2c1310', '#EF4444', '#F59E0B', 'vfx_env_volcanic_ash_storm', 'vfx_cur_molten_alkali_trail', 'Đá bazan núi lửa khắc khe dung nham phát sáng rực rỡ'],
  ['theme_deep_dark_sculk_echo', 'Hang Sâu Cảm Biến Sculk', 'Minecraft Sculk', 'Epic', 'ELC', 980, 'stone', 'sharp', 'mono', '#020b0d', '#062026', '#06B6D4', '#2DD4BF', 'vfx_env_audio_quantum_grid', 'vfx_cur_sonar_hydrogen_wave', 'Đá đen sâu thẳm phát xung sóng âm xanh ngọc đầy mê hoặc'],
  ['theme_amethyst_crystal_cave', 'Hang Tinh Thể Thạch Anh', 'Khoáng Vật Học', 'Rare', 'ELC', 660, 'glass', 'bevel', 'serif', '#13071d', '#280f3d', '#D946EF', '#F0ABFC', 'vfx_env_celestial_meteor_shower', 'vfx_cur_botania_mana_dust', 'Mặt cắt thạch anh tím phát ra ánh khúc xạ lung linh'],
  ['theme_acid_biohazard_neon', 'Phòng Độc Axit Sunfuric', 'Hóa Học Vô Cơ', 'Rare', 'ELC', 650, 'neon', 'sharp', 'mono', '#081204', '#142609', '#A3E635', '#84CC16', 'vfx_env_audio_quantum_grid', 'vfx_cur_acid_corrosion_drop', 'Xanh axit phát quang sống động với hiệu ứng bọt khí ăn mòn'],
  ['theme_aqua_regia_imperial', 'Nước Cường Toan Đế Vương', 'Giả Kim Hoàng Gia', 'Mythic', 'ATM', 210, 'royal', 'bevel', 'serif', '#160c04', '#2e1a08', '#FBBF24', '#EF4444', 'vfx_env_volcanic_ash_storm', 'vfx_cur_celestial_wish_chime', 'Sự kết hợp hoàng kim Au-79 và ánh cam đỏ cường toan uy quyền'],
  ['theme_graphene_carbon_stealth', 'Giáp Nano Carbon Graphene', 'Vật Liệu Siêu Bền', 'Epic', 'ELC', 950, 'metal', 'sharp', 'scifi', '#070a0f', '#121822', '#22D3EE', '#94A3B8', 'vfx_env_audio_quantum_grid', 'vfx_cur_electron_orbit', 'Vân lục giác carbon đen mờ phối đường chỉ lam sắc bén'],
  ['theme_mercury_liquid_chrome', 'Thủy Ngân Lỏng Phản Quang', 'Kim Loại Lỏng', 'Legendary', 'ELC', 1350, 'metal', 'pill', 'scifi', '#0b0f17', '#1a2232', '#F8FAFC', '#38BDF8', 'vfx_env_zero_kelvin_snowfall', 'vfx_cur_sonar_hydrogen_wave', 'Bề mặt bạc lỏng sáng bóng hiện đại mang phong cách tối giản'],
  ['theme_aurora_borealis_sky', 'Cực Quang Bắc Cực Neon', 'Khí Quyển Ion', 'Mythic', 'ATM', 185, 'glass', 'rounded', 'scifi', '#030d14', '#08202f', '#34D399', '#A855F7', 'vfx_env_northern_aurora_veil', 'vfx_cur_genshin_star_ribbon', 'Dải cực quang lục-lam-tím chuyển sắc mềm mại phía sau kính mờ'],
  ['theme_solar_eclipse_corona', 'Nhật Thực Toàn Phần Corona', 'Thiên Văn Plasma', 'Cosmic', 'ATM', 240, 'royal', 'rounded', 'display', '#050409', '#140f1c', '#F97316', '#FEF08A', 'vfx_env_volcanic_ash_storm', 'vfx_cur_magma_spark_burst', 'Đêm nhật thực huyền bí nổi bật vòng hào quang cam rực lửa'],
  ['theme_liyue_amber_geo', 'Hổ Phách Nham Thạch Liyue', 'Genshin Geo', 'Epic', 'ELC', 980, 'stone', 'bevel', 'serif', '#140e06', '#291d0c', '#F59E0B', '#FDE047', 'vfx_env_shader_bsl_godrays', 'vfx_cur_genshin_star_ribbon', 'Vân đá vàng hổ phách ấm áp lấy cảm hứng núi đá cổ điển'],
  ['theme_inazuma_electro_violet', 'Lôi Điện Vĩnh Hằng Inazuma', 'Genshin Electro', 'Legendary', 'ELC', 1400, 'neon', 'bevel', 'serif', '#0e071c', '#1e0f3b', '#C084FC', '#38BDF8', 'vfx_env_draconic_reactor_sky', 'vfx_cur_electro_arc_snap', 'Tím lôi thần sắc sảo với tia hồ quang lướt nhanh qua các khung'],
  ['theme_fontaine_hydro_opera', 'Thủy Triều Pha Lê Fontaine', 'Genshin Hydro', 'Epic', 'ELC', 990, 'glass', 'pill', 'serif', '#041224', '#0a2547', '#38BDF8', '#818CF8', 'vfx_env_shader_bsl_godrays', 'vfx_cur_sonar_hydrogen_wave', 'Kính nước xanh hoàng gia tinh xảo điểm viền bạc sang trọng'],
  ['theme_sumeru_dendro_academy', 'Học Viện Thảo Mộc Sumeru', 'Genshin Dendro', 'Epic', 'ELC', 960, 'glass', 'rounded', 'serif', '#04140d', '#0b2b1d', '#22C55E', '#FACC15', 'vfx_env_shader_bsl_godrays', 'vfx_cur_botania_mana_dust', 'Sắc xanh trí tuệ kết hợp vàng ánh nắng thư viện cổ đại'],
  ['theme_natlan_pyro_canyon', 'Hẻm Núi Dung Nham Natlan', 'Genshin Pyro', 'Legendary', 'ELC', 1380, 'stone', 'bevel', 'display', '#180604', '#330e09', '#F97316', '#EF4444', 'vfx_env_volcanic_ash_storm', 'vfx_cur_molten_alkali_trail', 'Hoa văn bộ tộc lửa rực cháy tràn đầy nhiệt huyết chiến đấu'],
  ['theme_snezhnaya_frost_palace', 'Cung Điện Băng Tuyết Phương Bắc', 'Genshin Cryo', 'Legendary', 'ELC', 1390, 'royal', 'bevel', 'serif', '#07101f', '#11223d', '#93C5FD', '#E0F2FE', 'vfx_env_zero_kelvin_snowfall', 'vfx_cur_cryo_frost_crystal', 'Băng trắng quý tộc phối viền xanh lam hoàng gia lạnh lùng'],
  ['theme_bangbang_tactical_hud', 'Chiến Giáp Pháo Binh Bang Bang', 'Bang Bang Sci-Fi', 'Rare', 'ELC', 690, 'metal', 'sharp', 'mono', '#070e17', '#112033', '#22D3EE', '#F97316', 'vfx_env_audio_quantum_grid', 'vfx_cur_magma_spark_burst', 'Giao diện radar ngắm bắn góc cạnh đậm chất chiến cơ thiết giáp'],
  ['theme_oled_void_minimal', 'OLED Đen Tuyệt Đối Tối Giản', 'Tối Ưu Mắt', 'Common', 'ELC', 380, 'glass', 'rounded', 'scifi', '#000000', '#090d16', '#38BDF8', '#94A3B8', 'vfx_env_audio_quantum_grid', 'vfx_cur_electron_orbit', 'Nền đen tuyệt đối tiết kiệm pin và bảo vệ thị lực học ban đêm'],
  ['theme_copper_patina_museum', 'Bảo Tàng Đồng Xanh Patina', 'Hóa Học Cổ Điển', 'Common', 'ELC', 450, 'metal', 'rounded', 'serif', '#061514', '#0e2c2a', '#14B8A6', '#D97706', 'vfx_env_shader_bsl_godrays', 'vfx_cur_create_brass_cog', 'Tông đồng cổ oxi hóa thanh nhã mang vẻ đẹp học thuật cổ điển'],
  ['theme_cobalt_sapphire_royal', 'Lam Ngọc Coban Hoàng Gia', 'Kim Loại Chuyển Tiếp', 'Rare', 'ELC', 670, 'royal', 'rounded', 'serif', '#050c1f', '#0d1e47', '#60A5FA', '#DBEAFE', 'vfx_env_celestial_meteor_shower', 'vfx_cur_electron_orbit', 'Sắc xanh coban sâu thẳm tương phản cao với viền bạc trắng'],
  ['theme_sulfur_volcano_glow', 'Miệng Núi Lửa Lưu Huỳnh', 'Phi Kim S₈', 'Common', 'ELC', 460, 'stone', 'bevel', 'display', '#141003', '#292107', '#FACC15', '#F97316', 'vfx_env_volcanic_ash_storm', 'vfx_cur_molten_alkali_trail', 'Vàng rực tinh thể lưu huỳnh nổi bật trên nền đá núi lửa đen'],
  ['theme_platinum_white_lab', 'Bạch Kim Pt-78 Ánh Bạc', 'Kim Loại Quý', 'Legendary', 'ELC', 1420, 'metal', 'pill', 'scifi', '#0c1018', '#1b2333', '#F8FAFC', '#7DD3FC', 'vfx_env_zero_kelvin_snowfall', 'vfx_cur_cryo_frost_crystal', 'Tông bạch kim sang trọng phản sáng dịu mắt và chuẩn xác'],
  ['theme_benzene_organic_violet', 'Vòng Thơm Benzen Hữu Cơ', 'Hóa Hữu Cơ', 'Rare', 'ELC', 660, 'neon', 'rounded', 'scifi', '#12061c', '#260d3b', '#E879F9', '#C084FC', 'vfx_env_audio_quantum_grid', 'vfx_cur_electro_arc_snap', 'Lục giác vòng thơm phát sáng hồng tím trẻ trung và cá tính'],
  ['theme_diamond_prism_clarity', 'Lăng Kính Kim Cương Tứ Diện', 'Tinh Thể Cacbon', 'Mythic', 'ATM', 200, 'glass', 'bevel', 'scifi', '#04101a', '#0c2438', '#67E8F9', '#FFFFFF', 'vfx_env_zero_kelvin_snowfall', 'vfx_cur_cryo_frost_crystal', 'Trong suốt sắc nét như mặt cắt kim cương tinh khiết nhất'],
  ['theme_radium_luminous_retro', 'Dạ Quang Rađi Cổ Điển 1920', 'Phóng Xạ Cổ Điển', 'Rare', 'ELC', 690, 'metal', 'rounded', 'mono', '#070f07', '#112411', '#4ADE80', '#A3E635', 'vfx_env_audio_quantum_grid', 'vfx_cur_acid_corrosion_drop', 'Ánh xanh dạ quang phòng thí nghiệm cổ điển Marie Curie'],
  ['theme_superconductor_meissner', 'Từ Trường Siêu Dẫn Meissner', 'Vật Lý Lượng Tử', 'Legendary', 'ELC', 1440, 'neon', 'pill', 'scifi', '#030d17', '#082238', '#22D3EE', '#818CF8', 'vfx_env_northern_aurora_veil', 'vfx_cur_cherenkov_pulse', 'Đường sức từ lơ lửng xanh lam mang cảm giác tương lai'],
  ['theme_redstone_circuit_craft', 'Mạch Điện Redstone Voxel', 'Minecraft Redstone', 'Rare', 'ELC', 680, 'voxel', 'sharp', 'mono', '#140505', '#2b0b0b', '#EF4444', '#FCA5A5', 'vfx_env_audio_quantum_grid', 'vfx_cur_voxel_shatter_click', 'Giao diện khối vuông mạch đỏ kích hoạt xung tín hiệu sắc nét'],
  ['theme_lapis_lazuli_enchant', 'Ngọc Lưu Ly Bàn Phù Phép', 'Minecraft Lapis', 'Rare', 'ELC', 670, 'voxel', 'sharp', 'serif', '#050b1f', '#0d1c4a', '#3B82F6', '#FBBF24', 'vfx_env_shader_bsl_godrays', 'vfx_cur_voxel_shatter_click', 'Xanh lưu ly đậm viền vàng lấy cảm hứng bàn phù phép cổ'],
  ['theme_prismarine_ocean_temple', 'Đền Đại Dương Prismarine', 'Minecraft Ocean', 'Epic', 'ELC', 960, 'stone', 'bevel', 'serif', '#031518', '#083036', '#2DD4BF', '#38BDF8', 'vfx_env_northern_aurora_veil', 'vfx_cur_sonar_hydrogen_wave', 'Ngói đá ngọc biển xanh ngọc bích tỏa ánh sáng dưới đáy đại dương'],
  ['theme_emerald_jade_dynasty', 'Ngọc Bích Thanh Long Đế Triều', 'Liên Quân Cổ Phong', 'Legendary', 'ELC', 1380, 'royal', 'bevel', 'serif', '#04140e', '#0a2b1f', '#10B981', '#FDE047', 'vfx_env_shader_bsl_godrays', 'vfx_cur_botania_mana_dust', 'Khung ngọc bích viền vàng cổ phong uy nghiêm và thanh thoát'],
  ['theme_phoenix_crimson_plume', 'Phượng Hoàng Lửa Bất Tử', 'Liên Quân Huyền Thoại', 'Mythic', 'ATM', 205, 'royal', 'bevel', 'display', '#170604', '#330d09', '#EF4444', '#FBBF24', 'vfx_env_volcanic_ash_storm', 'vfx_cur_magma_spark_burst', 'Đỏ rực cánh phượng kết hợp ánh vàng bất diệt tràn đầy khí thế'],
  ['theme_starlight_nebula_void', 'Tinh Vân Ngân Hà Vô Tận', 'Vũ Trụ Cosmic', 'Cosmic', 'ATM', 255, 'glass', 'pill', 'scifi', '#050514', '#111133', '#818CF8', '#F472B6', 'vfx_env_celestial_meteor_shower', 'vfx_cur_celestial_wish_chime', 'Tinh vân hồng-tím-lam sâu hun hút với hàng trăm vì sao xoay'],
  ['theme_halide_emerald_gas', 'Buồng Khí Halogen Lục Bảo', 'Nhóm VIIA', 'Common', 'ELC', 470, 'glass', 'rounded', 'mono', '#051409', '#0d2b14', '#84CC16', '#34D399', 'vfx_env_audio_quantum_grid', 'vfx_cur_acid_corrosion_drop', 'Xanh lục clo tinh chỉnh dịu mắt cho game thủ hệ kiểm soát'],
  ['theme_noble_gas_neon_signs', 'Biển Đèn Khí Hiếm Neon', 'Nhóm VIIIA', 'Epic', 'ELC', 990, 'neon', 'pill', 'display', '#0a0517', '#1b0d38', '#F43F5E', '#38BDF8', 'vfx_env_audio_quantum_grid', 'vfx_cur_electro_arc_snap', 'Ống phóng điện khí Ne/Ar/Kr rực rỡ như đại lộ đêm Tokyo'],
  ['theme_titanium_aerospace_pro', 'Hàng Không Vũ Trụ Titan Ti-22', 'Kỹ Thuật Cao', 'Common', 'ELC', 480, 'metal', 'sharp', 'scifi', '#090d14', '#161f2e', '#CBD5E1', '#38BDF8', 'vfx_env_audio_quantum_grid', 'vfx_cur_electron_orbit', 'Kim loại phay xước chuẩn buồng lái phi thuyền khoa học'],
  ['theme_silver_mirror_aldehyd', 'Tráng Gương Bạc Ag-47', 'Hóa Học Phân Tích', 'Rare', 'ELC', 660, 'glass', 'rounded', 'serif', '#0b0f17', '#182130', '#E2E8F0', '#7DD3FC', 'vfx_env_zero_kelvin_snowfall', 'vfx_cur_cryo_frost_crystal', 'Mặt gương bạc mịn sáng nhẹ thanh lịch và chuẩn xác'],
  ['theme_zeolite_catalyst_hex', 'Mạng Xúc Tác Zeolit Lục Giác', 'Hóa Học Xúc Tác', 'Common', 'ELC', 460, 'stone', 'bevel', 'mono', '#051411', '#0c2b25', '#10B981', '#22D3EE', 'vfx_env_shader_bsl_godrays', 'vfx_cur_sonar_hydrogen_wave', 'Cấu trúc lỗ xốp lục giác xanh ngọc mang phong cách kỹ nghệ'],
  ['theme_antimatter_annihilation', 'Lò Phản Vật Chất CERN', 'Vật Lý Hạt', 'Cosmic', 'ATM', 270, 'neon', 'bevel', 'scifi', '#070312', '#170830', '#F43F5E', '#22D3EE', 'vfx_env_draconic_reactor_sky', 'vfx_cur_celestial_wish_chime', 'Đối cực đỏ-lam rực sáng của va chạm electron và positron'],
  ['theme_prismatic_rainbow_holo', 'Quang Phổ 118 Nguyên Tố', 'Hologram Đa Sắc', 'Cosmic', 'ATM', 280, 'glass', 'pill', 'display', '#080614', '#171230', '#F472B6', '#22D3EE', 'vfx_env_northern_aurora_veil', 'vfx_cur_celestial_wish_chime', 'Viền quang phổ đa sắc biến đổi mềm mại trên mọi thẻ và nút bấm'],
  ['theme_elementa_infinity_omega', 'ELEMENTA Vô Cực Omega', 'Độc Bản Tối Thượng', 'Cosmic', 'ATM', 320, 'royal', 'bevel', 'serif', '#03040a', '#0f1126', '#FFFFFF', '#A855F7', 'vfx_env_celestial_meteor_shower', 'vfx_cur_celestial_wish_chime', 'Chủ đề tối thượng kết hợp toàn bộ tinh hoa ánh sáng và không gian'],
];

export const PHASE2_THEMES_54: readonly Phase2UiTheme[] = RAW_THEMES_54.map((r) => ({
  id: r[0],
  nameVi: r[1],
  lineTagVi: r[2],
  rarity: r[3],
  currency: r[4],
  price: r[5],
  surfaceMaterial: r[6],
  radiusStyle: r[7],
  titleFont: r[8],
  bgPrimary: r[9],
  bgSurface: r[10],
  accentPrimary: r[11],
  accentSecondary: r[12],
  glowColor: `${r[11]}55`,
  borderGlow: `${r[11]}70`,
  previewGradient: `linear-gradient(135deg, ${r[9]} 0%, ${r[10]} 55%, ${r[11]}33 100%)`,
  ambientShaderId: r[13],
  clickVfxId: r[14],
  descVi: r[15],
  isFreeStarter: Boolean(r[16]),
}));

const PHASE2_THEME_MAP = new Map<string, Phase2UiTheme>(PHASE2_THEMES_54.map((t) => [t.id, t]));
const PHASE2_THEME_KEY = 'elementa_phase2_active_theme_v2';
const PHASE2_STYLE_ID = 'elementa-phase2-theme-runtime';

let activePersistedThemeId = 'theme_cyber_lab_obsidian';
let isThemePreviewActive = false;

export function getPhase2ThemeById(id: string): Phase2UiTheme | undefined {
  return PHASE2_THEME_MAP.get(id);
}

export function getEquippedPhase2ThemeId(): string {
  if (typeof window === 'undefined' || typeof window.localStorage === 'undefined') {
    return activePersistedThemeId;
  }
  try {
    const saved = window.localStorage.getItem(PHASE2_THEME_KEY);
    if (saved && PHASE2_THEME_MAP.has(saved)) {
      activePersistedThemeId = saved;
    }
  } catch {
    // ignore
  }
  return activePersistedThemeId;
}

function injectPhase2ThemeDom(theme: Phase2UiTheme): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.style.setProperty('--bg-primary', theme.bgPrimary);
  root.style.setProperty('--bg-surface', theme.bgSurface);
  root.style.setProperty('--accent-primary', theme.accentPrimary);
  root.style.setProperty('--accent-secondary', theme.accentSecondary);
  root.style.setProperty('--glow-color', theme.glowColor);
  root.style.setProperty('--border-glow', theme.borderGlow);
  root.dataset.elementaTheme = theme.id;
  root.dataset.elementaMaterial = theme.surfaceMaterial;
  root.dataset.elementaRadius = theme.radiusStyle;

  let styleEl = document.getElementById(PHASE2_STYLE_ID) as HTMLStyleElement | null;
  if (!styleEl) {
    styleEl = document.createElement('style');
    styleEl.id = PHASE2_STYLE_ID;
    document.head.appendChild(styleEl);
  }
  styleEl.textContent = `
    body {
      background-color: ${theme.bgPrimary} !important;
      background-image:
        radial-gradient(circle at 14% 12%, ${theme.accentPrimary}20 0%, transparent 44%),
        radial-gradient(circle at 86% 84%, ${theme.accentSecondary}1b 0%, transparent 48%),
        linear-gradient(180deg, ${theme.bgPrimary} 0%, ${theme.bgSurface} 100%) !important;
      background-attachment: fixed;
    }
    [data-elementa-material="voxel"] .rounded-2xl { border-radius: 6px !important; }
    [data-elementa-material="neon"] .elementa-theme-ring { box-shadow: 0 0 24px ${theme.accentPrimary}44; }
    [data-elementa-material="royal"] .elementa-theme-ring { box-shadow: 0 0 26px ${theme.accentPrimary}38, inset 0 0 12px ${theme.accentSecondary}24; }
  `;
}

export function applyPhase2Theme(
  themeOrId: Phase2UiTheme | string,
  options?: { preview?: boolean },
): Phase2UiTheme | null {
  const theme = typeof themeOrId === 'string' ? PHASE2_THEME_MAP.get(themeOrId) : themeOrId;
  if (!theme) return null;
  injectPhase2ThemeDom(theme);

  if (options?.preview) {
    isThemePreviewActive = true;
  } else {
    isThemePreviewActive = false;
    activePersistedThemeId = theme.id;
    if (typeof window !== 'undefined' && typeof window.localStorage !== 'undefined') {
      try {
        window.localStorage.setItem(PHASE2_THEME_KEY, theme.id);
      } catch {
        // ignore
      }
    }
  }
  return theme;
}

export function revertPhase2ThemePreview(): void {
  if (!isThemePreviewActive) return;
  isThemePreviewActive = false;
  const saved = PHASE2_THEME_MAP.get(getEquippedPhase2ThemeId()) ?? PHASE2_THEMES_54[0];
  injectPhase2ThemeDom(saved);
}

export function restorePersistedPhase2Theme(): Phase2UiTheme {
  const saved = PHASE2_THEME_MAP.get(getEquippedPhase2ThemeId()) ?? PHASE2_THEMES_54[0];
  injectPhase2ThemeDom(saved);
  return saved;
}
