// src/data/phase2/arenasAndCardBacks50.ts
// 54 Handcrafted 2D/3D Arenas & Playmats (TCG & MOBA) + 54 Handcrafted 3D Card Backs (Phase 2 — Part 3.4)
// Each Arena supports interactive click ripples/sparks (Master Duel feel) & distinct environment shaders.

import type { VfxRarityTier } from '../../vfx/vfxTypes500';

export interface Phase2ArenaItem {
  id: string;
  nameVi: string;
  modeSupport: 'TCG & MOBA' | 'Bàn Đấu TCG 10 Ô' | 'Đấu Trường MOBA';
  biomeTag: string;
  rarity: VfxRarityTier;
  currency: 'ELC' | 'ATM';
  price: number;
  isFreeStarter?: boolean;
  gradientCss: string;
  accentHex: string;
  secondaryHex: string;
  tapVfxId: string;
  ambientShaderId: string;
  descVi: string;
}

export interface Phase2CardBackItem {
  id: string;
  nameVi: string;
  materialTag: 'Kim Loại Khắc Nổi' | 'Đá Quý Pha Lê' | 'Mạch Điện Neon' | '3D Chuyển Động';
  rarity: VfxRarityTier;
  currency: 'ELC' | 'ATM';
  price: number;
  isFreeStarter?: boolean;
  gradientCss: string;
  accentHex: string;
  secondaryHex: string;
  emblemSymbol: string;
  foilVfxId: string;
  descVi: string;
}

type ArenaTuple = readonly [
  id: string,
  nameVi: string,
  modeSupport: Phase2ArenaItem['modeSupport'],
  biomeTag: string,
  rarity: VfxRarityTier,
  currency: 'ELC' | 'ATM',
  price: number,
  gradientCss: string,
  accentHex: string,
  secondaryHex: string,
  tapVfxId: string,
  ambientShaderId: string,
  descVi: string,
  isFreeStarter?: boolean,
];

const RAW_ARENAS_54: readonly ArenaTuple[] = [
  ['arena_quantum_collider', 'Phòng Thí Nghiệm Lượng Tử', 'TCG & MOBA', 'Phòng Lab', 'Common', 'ELC', 0, 'linear-gradient(135deg,#071326 0%,#0f2942 50%,#020617 100%)', '#38BDF8', '#22D3EE', 'vfx_cur_cherenkov_pulse', 'vfx_env_audio_quantum_grid', 'Mặt sàn kính quang học chạm tạo sóng electron đồng tâm', true],
  ['arena_draconic_floating_core', 'Lò Phản Ứng Draconic Bay Lơ Lửng', 'TCG & MOBA', 'Draconic Mod', 'Cosmic', 'ATM', 380, 'linear-gradient(135deg,#1b0933 0%,#431407 55%,#090514 100%)', '#F97316', '#A855F7', 'vfx_cur_draconic_orb_trail', 'vfx_env_draconic_reactor_sky', 'Đảo lơ lửng bao quanh lõi plasma Draconic xoay 3D khổng lồ'],
  ['arena_teyvat_elemental_sanctum', 'Đền Thờ Nguyên Tố Teyvat', 'TCG & MOBA', 'Genshin', 'Cosmic', 'ATM', 360, 'linear-gradient(135deg,#1e1b4b 0%,#312e81 48%,#451a03 100%)', '#FBBF24', '#38BDF8', 'vfx_cur_genshin_star_ribbon', 'vfx_env_celestial_meteor_shower', 'Thánh điện đá trắng khắc 7 ấn nguyên tố dưới trời mưa sao băng'],
  ['arena_nether_lava_crucible', 'Đấu Trường Nham Thạch Nether', 'TCG & MOBA', 'Minecraft Nether', 'Legendary', 'ELC', 1750, 'linear-gradient(135deg,#450a0a 0%,#7c2d12 52%,#1c1917 100%)', '#F97316', '#EF4444', 'vfx_cur_nether_ember_ash', 'vfx_env_volcanic_ash_storm', 'Cầu đá bazan bắc ngang hồ dung nham sôi sục tro lửa'],
  ['arena_end_crystal_isle', 'Đảo Tinh Thể Hư Không End', 'TCG & MOBA', 'Minecraft End', 'Mythic', 'ATM', 280, 'linear-gradient(135deg,#022c22 0%,#2e1065 55%,#020617 100%)', '#A855F7', '#14B8A6', 'vfx_cur_end_portal_spark', 'vfx_env_end_void_stars', 'Tháp hắc diện thạch với tinh thể End phát tia hồi phục'],
  ['arena_create_gear_foundry', 'Nhà Máy Bánh Răng Create', 'TCG & MOBA', 'Create Mod', 'Legendary', 'ELC', 1680, 'linear-gradient(135deg,#292524 0%,#78350f 52%,#1c1917 100%)', '#D97706', '#FBBF24', 'vfx_cur_create_brass_cog', 'vfx_env_create_steam_foundry', 'Sàn công xưởng đồng thau với hàng loạt bánh răng lớn xoay khớp nhau'],
  ['arena_acid_ocean_platform', 'Giàn Khoan Đại Dương Axit', 'TCG & MOBA', 'Hóa Học', 'Epic', 'ELC', 1240, 'linear-gradient(135deg,#1a2e05 0%,#365314 50%,#052e16 100%)', '#84CC16', '#A855F7', 'vfx_cur_acid_corrosion_drop', 'vfx_env_acid_ocean_bubbles', 'Mặt sàn hợp kim kháng ăn mòn giữa biển dung dịch axit sôi bọt'],
  ['arena_zero_kelvin_glacier', 'Đỉnh Núi Băng Tuyết 0 Kelvin', 'TCG & MOBA', 'Cực Hàn', 'Legendary', 'ELC', 1620, 'linear-gradient(135deg,#082f49 0%,#0369a1 52%,#0c4a6e 100%)', '#7DD3FC', '#FFFFFF', 'vfx_cur_cryo_frost_crystal', 'vfx_env_zero_kelvin_snowfall', 'Băng vĩnh cửu phản chiếu cực quang ở độ không tuyệt đối'],
  ['arena_cern_hadron_tunnel', 'Trạm Gia Tốc Hạt CERN', 'TCG & MOBA', 'Vật Lý Hạt', 'Mythic', 'ATM', 260, 'linear-gradient(135deg,#0f172a 0%,#1e3a8a 50%,#020617 100%)', '#38BDF8', '#F97316', 'vfx_cur_electron_orbit', 'vfx_env_cern_collider_rings', 'Đường hầm siêu dẫn dài 27km với chùm tia proton tăng tốc quanh sân'],
  ['arena_cyberpunk_neon_rooftop', 'Sân Thượng Thành Phố Neon 2099', 'TCG & MOBA', 'Cyberpunk', 'Legendary', 'ELC', 1720, 'linear-gradient(135deg,#1e1b4b 0%,#831843 52%,#090d16 100%)', '#F43F5E', '#22D3EE', 'vfx_cur_bangbang_railgun_spark', 'vfx_env_cyberpunk_neon_rain', 'Bãi đáp hologram dưới cơn mưa neon tím-hồng chói lòa'],
  ['arena_thaumcraft_arcane_hall', 'Đại Sảnh Cổ Ngữ Thaumcraft', 'Bàn Đấu TCG 10 Ô', 'Thaumcraft', 'Legendary', 'ELC', 1640, 'linear-gradient(135deg,#2e1065 0%,#4c1d95 52%,#0f172a 100%)', '#C084FC', '#FBBF24', 'vfx_cur_thaumcraft_rune_click', 'vfx_env_thaumcraft_vis_aura', 'Bàn đá khắc vòng cổ ngữ 6 nguyên tố cơ bản phát sáng khi chạm'],
  ['arena_botania_mana_sanctuary', 'Thánh Địa Hoa Mana Botania', 'TCG & MOBA', 'Botania', 'Epic', 'ELC', 1320, 'linear-gradient(135deg,#064e3b 0%,#065f46 52%,#022c22 100%)', '#34D399', '#F472B6', 'vfx_cur_botania_mana_dust', 'vfx_env_botania_firefly_meadow', 'Thảm cỏ xanh mượt bao quanh hồ Mana rực sáng cùng đom đóm bay'],
  ['arena_bsl_shader_meadow', 'Thảo Nguyên Ánh Nắng BSL Shader', 'Đấu Trường MOBA', 'BSL Shader', 'Legendary', 'ELC', 1580, 'linear-gradient(135deg,#065f46 0%,#0e7490 50%,#854d0e 100%)', '#FEF08A', '#34D399', 'vfx_cur_anemo_wind_swirl', 'vfx_env_shader_bsl_godrays', 'Ánh nắng xuyên rừng tinh thể kết hợp mặt sông phản chiếu lung linh'],
  ['arena_seus_golden_sunset', 'Thung Lũng Hoàng Hôn SEUS', 'Đấu Trường MOBA', 'SEUS Shader', 'Epic', 'ELC', 1380, 'linear-gradient(135deg,#7c2d12 0%,#be185d 48%,#1e1b4b 100%)', '#FB923C', '#F472B6', 'vfx_cur_pyro_ember_fan', 'vfx_env_seus_sunset_rays', 'Ánh chiều tà ấm rực nhuộm vàng dòng sông dung môi giữa bản đồ'],
  ['arena_cherenkov_cooling_pool', 'Bể Làm Mát Hạt Nhân Cherenkov', 'Bàn Đấu TCG 10 Ô', 'Hạt Nhân', 'Epic', 'ELC', 1420, 'linear-gradient(135deg,#082f49 0%,#0284c7 52%,#020617 100%)', '#06B6D4', '#E0F2FE', 'vfx_cur_cherenkov_pulse', 'vfx_env_cherenkov_underwater', 'Bàn kính đặt ngay phía trên lõi thanh nhiên liệu phát quang xanh'],
  ['arena_golden_alchemy_palace', 'Cung Điện Giả Kim Hoàng Kim', 'TCG & MOBA', 'Giả Kim', 'Mythic', 'ATM', 250, 'linear-gradient(135deg,#451a03 0%,#854d0e 52%,#1c1917 100%)', '#FBBF24', '#FDE047', 'vfx_cur_gold_alchemy_dust', 'vfx_env_golden_alchemy_motes', 'Sàn đá cẩm thạch dát vàng 24K khắc đầy phương trình giả kim cổ'],
  ['arena_blood_moon_shrine', 'Đền Thờ Huyết Nguyệt', 'TCG & MOBA', 'Liên Quân', 'Mythic', 'ATM', 270, 'linear-gradient(135deg,#450a0a 0%,#881337 52%,#090d16 100%)', '#F43F5E', '#DC2626', 'vfx_cur_lienquan_shadow_mark', 'vfx_env_blood_moon_sky', 'Đền cổ dưới vầng trăng đỏ thẫm rực khí chất chiến đấu đỉnh cao'],
  ['arena_sakura_inazuma_court', 'Sân Đấu Anh Đào Teyvat', 'TCG & MOBA', 'Genshin', 'Legendary', 'ELC', 1650, 'linear-gradient(135deg,#3b0764 0%,#9d174d 50%,#1e1b4b 100%)', '#F472B6', '#FBCFE8', 'vfx_cur_celestial_wish_chime', 'vfx_env_sakura_breeze_sky', 'Cánh hoa anh đào bay ngập sân gỗ sơn mài dưới bầu trời hoàng hôn tím'],
  ['arena_amethyst_crystal_cave', 'Động Pha Lê Thạch Anh', 'Bàn Đấu TCG 10 Ô', 'Minecraft', 'Epic', 'ELC', 1220, 'linear-gradient(135deg,#3b0764 0%,#701a75 50%,#0f172a 100%)', '#D946EF', '#F0ABFC', 'vfx_cur_amethyst_resonance', 'vfx_env_amethyst_cavern_glow', 'Mặt bàn cắt từ khối thạch anh tím ngân vang mỗi lần triệu hồi'],
  ['arena_sculk_deep_citadel', 'Thành Cổ Hầm Ngục Sculk', 'Đấu Trường MOBA', 'Minecraft', 'Legendary', 'ELC', 1660, 'linear-gradient(135deg,#042f2e 0%,#0f172a 55%,#020617 100%)', '#06B6D4', '#14B8A6', 'vfx_cur_sculk_sensor_ripple', 'vfx_env_sculk_deep_dark_mist', 'Mọi kỹ năng đánh xuống sàn đều phát sóng âm xanh phát sáng'],
  ['arena_prismarine_atlantis', 'Đền Đại Dương Prismarine', 'Đấu Trường MOBA', 'Minecraft', 'Epic', 'ELC', 1280, 'linear-gradient(135deg,#042f2e 0%,#0e7490 52%,#082f49 100%)', '#14B8A6', '#38BDF8', 'vfx_cur_prismarine_wave_tap', 'vfx_env_prismarine_caustics', 'Thánh điện ngập ánh nước khúc xạ xanh ngọc lung linh'],
  ['arena_graphene_hex_deck', 'Sàn Chiến Đấu Mạng Graphene', 'Bàn Đấu TCG 10 Ô', 'Vật Liệu Mới', 'Epic', 'ELC', 1350, 'linear-gradient(135deg,#0f172a 0%,#1e293b 50%,#083344 100%)', '#22D3EE', '#94A3B8', 'vfx_cur_graphene_mesh_ripple', 'vfx_env_graphene_hex_horizon', 'Lưới tổ ong Carbon siêu bền phát sáng dọc theo các ô phản ứng'],
  ['arena_mercury_mirror_lake', 'Hồ Gương Thủy Ngân Vô Cực', 'Bàn Đấu TCG 10 Ô', 'Hóa Học', 'Legendary', 'ELC', 1700, 'linear-gradient(135deg,#1e293b 0%,#475569 50%,#0f172a 100%)', '#E2E8F0', '#38BDF8', 'vfx_cur_mercury_liquid_trail', 'vfx_env_mercury_liquid_mirror', 'Mặt hồ kim loại lỏng phản chiếu sắc nét toàn bộ thẻ bài trên sân'],
  ['arena_thermite_steel_mill', 'Xưởng Luyện Thép Nhiệt Nhôm', 'TCG & MOBA', 'Công Nghiệp', 'Epic', 'ELC', 1260, 'linear-gradient(135deg,#1c1917 0%,#7c2d12 52%,#0c0a09 100%)', '#FB923C', '#FACC15', 'vfx_cur_magma_spark_burst', 'vfx_env_iron_forge_sparks', 'Sàn thép rực nóng với dòng sắt nóng chảy 2500°C hai bên cạnh'],
  ['arena_diamond_cathedral', 'Thánh Đường Kim Cương Tứ Diện', 'Bàn Đấu TCG 10 Ô', 'Khoáng Vật', 'Mythic', 'ATM', 240, 'linear-gradient(135deg,#082f49 0%,#164e63 50%,#312e81 100%)', '#67E8F9', '#FFFFFF', 'vfx_cur_voxel_shatter_click', 'vfx_env_diamond_sky_prism', 'Kiến trúc tứ diện Carbon khúc xạ cầu vồng ở mọi góc nhìn'],
  ['arena_aurora_arctic_lab', 'Trạm Nghiên Cứu Bắc Cực', 'TCG & MOBA', 'Thiên Nhiên', 'Legendary', 'ELC', 1560, 'linear-gradient(135deg,#064e3b 0%,#0c4a6e 50%,#312e81 100%)', '#34D399', '#38BDF8', 'vfx_cur_cryo_frost_crystal', 'vfx_env_northern_aurora_veil', 'Bầu trời cực quang ba màu bao phủ đài quan sát hóa học băng giá'],
  ['arena_synthwave_horizon', 'Xa Lộ Lưới Synthwave 1988', 'Bàn Đấu TCG 10 Ô', 'Retro Wave', 'Epic', 'ELC', 1290, 'linear-gradient(135deg,#2e1065 0%,#9d174d 50%,#090d16 100%)', '#F43F5E', '#F97316', 'vfx_cur_neon_tube_ribbon', 'vfx_env_neon_synthwave_sun', 'Mặt trời hoàng hôn sọc ngang cùng lưới neon hồng-tím chạy về chân trời'],
  ['arena_periodic_observatory', 'Đài Thiên Văn 118 Nguyên Tố', 'TCG & MOBA', 'Thiên Văn', 'Cosmic', 'ATM', 340, 'linear-gradient(135deg,#090d16 0%,#1e1b4b 50%,#0c4a6e 100%)', '#FDE047', '#38BDF8', 'vfx_cur_cosmic_bifrost_cursor', 'vfx_env_periodic_constellation', 'Vòm trời vẽ 118 chòm sao nguyên tố xoay chậm quanh bàn đấu'],
  ['arena_sulfur_geyser_basin', 'Bồn Địa Suối Nóng Lưu Huỳnh', 'Đấu Trường MOBA', 'Địa Chất', 'Rare', 'ELC', 860, 'linear-gradient(135deg,#422006 0%,#713f12 52%,#1c1917 100%)', '#EAB308', '#FEF08A', 'vfx_cur_molten_alkali_trail', 'vfx_env_sulfur_geyser_mist', 'Hồ khoáng vàng lưu huỳnh bốc hơi ấm giữa vùng núi lửa'],
  ['arena_chlorine_bunker', 'Hầm Thử Nghiệm Halogen', 'Bàn Đấu TCG 10 Ô', 'Hóa Học', 'Rare', 'ELC', 820, 'linear-gradient(135deg,#1a2e05 0%,#3f6212 50%,#0f172a 100%)', '#84CC16', '#BEF264', 'vfx_cur_acid_corrosion_drop', 'vfx_env_chlorine_wasteland', 'Khoang cách ly áp suất âm chuyên kiểm thử khí F₂ và Cl₂'],
  ['arena_cobalt_abyss_station', 'Trạm Biển Sâu Xanh Coban', 'Đấu Trường MOBA', 'Đại Dương', 'Rare', 'ELC', 880, 'linear-gradient(135deg,#172554 0%,#1d4ed8 50%,#020617 100%)', '#60A5FA', '#38BDF8', 'vfx_cur_cobalt_sapphire_comet', 'vfx_env_cobalt_deep_ocean', 'Cửa kính chịu áp suất nhìn ra rặng san hô phát quang xanh thẫm'],
  ['arena_radium_vintage_lab', 'Phòng Lab Cổ Điển Marie Curie', 'Bàn Đấu TCG 10 Ô', 'Lịch Sử', 'Epic', 'ELC', 1180, 'linear-gradient(135deg,#18181b 0%,#365314 52%,#09090b 100%)', '#A3E635', '#FDE047', 'vfx_cur_radium_luminous_glow', 'vfx_env_radium_vintage_glow', 'Bàn gỗ sồi cổ điển với bình thủy tinh phát quang Rađi lịch sử'],
  ['arena_emerald_bamboo_grove', 'Rừng Trúc Sương Ngọc', 'Đấu Trường MOBA', 'Liên Quân', 'Rare', 'ELC', 920, 'linear-gradient(135deg,#022c22 0%,#065f46 52%,#0f172a 100%)', '#10B981', '#6EE7B7', 'vfx_cur_dendro_vine_bloom', 'vfx_env_emerald_bamboo_mist', 'Làn sương mai cùng rừng trúc xanh mát chuẩn đấu trường võ hiệp'],
  ['arena_silica_desert_ruins', 'Tàn Tích Sa Mạc Thạch Anh', 'Đấu Trường MOBA', 'Sa Mạc', 'Rare', 'ELC', 850, 'linear-gradient(135deg,#451a03 0%,#b45309 50%,#292524 100%)', '#FBBF24', '#D97706', 'vfx_cur_geo_gold_hexagon', 'vfx_env_sandstorm_silica', 'Cột đá cổ lộ thiên giữa sa mạc cát tinh thể SiO₂ lấp lánh'],
  ['arena_starlight_archive', 'Thư Viện Hoàng Gia Giả Kim', 'Bàn Đấu TCG 10 Ô', 'Genshin', 'Epic', 'ELC', 1360, 'linear-gradient(135deg,#1e1b4b 0%,#4c1d95 50%,#451a03 100%)', '#FBBF24', '#818CF8', 'vfx_cur_enchant_glint_wand', 'vfx_env_starlight_library_dust', 'Bàn gỗ chạm vàng giữa thư viện sách phép bay lơ lửng'],
  ['arena_plasma_tokamak_chamber', 'Buồng Nhiệt Hạch Tokamak', 'TCG & MOBA', 'Năng Lượng', 'Mythic', 'ATM', 290, 'linear-gradient(135deg,#3b0764 0%,#9d174d 50%,#0c4a6e 100%)', '#EC4899', '#38BDF8', 'vfx_cur_electro_arc_snap', 'vfx_env_plasma_aurora_storm', 'Bên trong buồng từ trường hình xuyến rực dòng plasma 100 triệu độ'],
  ['arena_ice_cathedral_dome', 'Thánh Đường Băng Giá', 'TCG & MOBA', 'Genshin', 'Legendary', 'ELC', 1600, 'linear-gradient(135deg,#0c4a6e 0%,#0284c7 50%,#1e1b4b 100%)', '#E0F2FE', '#38BDF8', 'vfx_cur_cryo_frost_crystal', 'vfx_env_ice_cathedral_rays', 'Cột băng cao vút đón tia nắng lạnh rực rỡ giữa đấu trường'],
  ['arena_nether_basalt_bridge', 'Cầu Đá Bazan Địa Ngục', 'Đấu Trường MOBA', 'Minecraft', 'Common', 'ELC', 620, 'linear-gradient(135deg,#1c1917 0%,#334155 50%,#0f172a 100%)', '#94A3B8', '#FB923C', 'vfx_cur_obsidian_shard_click', 'vfx_env_nether_basalt_smoke', 'Trụ đá bazan lục giác cổ điển bao phủ bởi tro bụi núi lửa'],
  ['arena_zeolite_crystal_mine', 'Hầm Mỏ Tinh Thể Zeolit', 'Bàn Đấu TCG 10 Ô', 'Hóa Học', 'Rare', 'ELC', 840, 'linear-gradient(135deg,#064e3b 0%,#0f766e 50%,#0f172a 100%)', '#10B981', '#22D3EE', 'vfx_cur_sonar_hydrogen_wave', 'vfx_env_zeolite_crystal_cavern', 'Mạng tinh thể xúc tác rỗng tỏa ánh sáng xanh dịu mắt'],
  ['arena_silver_rain_courtyard', 'Sân Tráng Gương Mưa Bạc', 'Bàn Đấu TCG 10 Ô', 'Hóa Học', 'Epic', 'ELC', 1250, 'linear-gradient(135deg,#1e293b 0%,#334155 50%,#0c4a6e 100%)', '#F8FAFC', '#BAE6FD', 'vfx_cur_platinum_mirror_glint', 'vfx_env_silver_rain_mirror', 'Nền gương bạc phẳng lặng nổi gợn sáng mỗi giọt mưa rơi xuống'],
  ['arena_quantum_foam_void', 'Biển Bọt Lượng Tử', 'Bàn Đấu TCG 10 Ô', 'Lượng Tử', 'Mythic', 'ATM', 250, 'linear-gradient(135deg,#020617 0%,#1e1b4b 50%,#3b0764 100%)', '#38BDF8', '#C084FC', 'vfx_cur_singularity_horizon', 'vfx_env_quantum_foam_shimmer', 'Không gian hạ nguyên tử với các cặp hạt ảo sinh-hủy liên tục'],
  ['arena_gold_temple_sanctum', 'Đền Thờ Hoàng Kim Cổ Đại', 'TCG & MOBA', 'Liên Quân', 'Epic', 'ELC', 1380, 'linear-gradient(135deg,#451a03 0%,#78350f 50%,#1c1917 100%)', '#FBBF24', '#F59E0B', 'vfx_cur_lienquan_blade_glint', 'vfx_env_gold_temple_incense', 'Sân đá cổ với làn khói vàng trầm hương uốn lượn'],
  ['arena_helium_sky_citadel', 'Thành Phố Trên Mây Khí Heli', 'TCG & MOBA', 'Bầu Trời', 'Rare', 'ELC', 900, 'linear-gradient(135deg,#0c4a6e 0%,#0284c7 50%,#38bdf8 100%)', '#E0F2FE', '#67E8F9', 'vfx_cur_helium_bubble_float', 'vfx_env_helium_sky_clouds', 'Khí cầu phòng lab nổi trên tầng mây trắng tinh khôi'],
  ['arena_thunderstorm_citadel', 'Pháo Đài Bão Lôi Điện', 'Đấu Trường MOBA', 'Genshin', 'Epic', 'ELC', 1420, 'linear-gradient(135deg,#1e1b4b 0%,#4c1d95 50%,#0f172a 100%)', '#C084FC', '#38BDF8', 'vfx_cur_electro_arc_snap', 'vfx_env_thunderstorm_horizon', 'Mây bão tím giăng kín cùng những tia chớp đánh ngang chân trời'],
  ['arena_redstone_computer_board', 'Bo Mạch Máy Tính Redstone', 'Bàn Đấu TCG 10 Ô', 'Minecraft', 'Epic', 'ELC', 1200, 'linear-gradient(135deg,#1c1917 0%,#450a0a 50%,#090d16 100%)', '#EF4444', '#F87171', 'vfx_cur_redstone_circuit_ping', 'vfx_env_volumetric_lab_fog', 'Đường dẫn mạch Redstone sáng tắt theo từng lượt đánh TCG'],
  ['arena_bangbang_mech_hangar', 'Xưởng Chiến Giáp Bang Bang', 'TCG & MOBA', 'Bang Bang', 'Rare', 'ELC', 940, 'linear-gradient(135deg,#0f172a 0%,#1e293b 50%,#0c4a6e 100%)', '#38BDF8', '#F97316', 'vfx_cur_bangbang_crosshair_lock', 'vfx_env_volumetric_lab_fog', 'Bệ phóng chiến giáp trang bị đèn radar và lưới tọa độ quân sự'],
  ['arena_organic_benzene_garden', 'Vườn Phân Tử Hữu Cơ', 'Bàn Đấu TCG 10 Ô', 'Hóa Học 12', 'Rare', 'ELC', 880, 'linear-gradient(135deg,#2e1065 0%,#701a75 50%,#064e3b 100%)', '#E879F9', '#34D399', 'vfx_cur_benzene_ring_stamp', 'vfx_env_botania_firefly_meadow', 'Sàn lục giác liên kết thơm phát sáng theo mỗi phản ứng hữu cơ'],
  ['arena_titanium_orbital_deck', 'Boong Tàu Quỹ Đạo Hợp Kim Titan', 'TCG & MOBA', 'Vũ Trụ', 'Legendary', 'ELC', 1740, 'linear-gradient(135deg,#020617 0%,#1e293b 50%,#0c4a6e 100%)', '#E2E8F0', '#38BDF8', 'vfx_cur_titanium_spark_shower', 'vfx_env_cosmic_nebula_spin', 'Boong tàu không gian ngoài quỹ đạo nhìn thẳng xuống dải ngân hà'],
  ['arena_copper_electrolysis_bath', 'Bể Mạ Điện Cực Đồng', 'Bàn Đấu TCG 10 Ô', 'Điện Hóa', 'Common', 'ELC', 580, 'linear-gradient(135deg,#042f2e 0%,#0e7490 50%,#78350f 100%)', '#14B8A6', '#F97316', 'vfx_cur_copper_cyan_flame', 'vfx_env_solvent_river_reflect', 'Hai bản cực âm dương sáng ánh xanh ion Cu²⁺ sinh động'],
  ['arena_beacon_nexus_plaza', 'Quảng Trường Đèn Hiệu Beacon', 'TCG & MOBA', 'Minecraft', 'Legendary', 'ELC', 1590, 'linear-gradient(135deg,#0f172a 0%,#0e7490 50%,#4c1d95 100%)', '#67E8F9', '#FDE047', 'vfx_cur_beacon_beam_tap', 'vfx_env_shader_bsl_godrays', 'Bốn góc bàn đặt kim tự tháp đèn hiệu chiếu chùm sáng thẳng trời'],
  ['arena_crab_nebula_remnant', 'Tàn Dư Siêu Tân Tinh Con Cua', 'TCG & MOBA', 'Vũ Trụ', 'Cosmic', 'ATM', 350, 'linear-gradient(135deg,#090d16 0%,#881337 48%,#0c4a6e 100%)', '#F43F5E', '#38BDF8', 'vfx_cur_cosmic_bifrost_cursor', 'vfx_env_supernova_remnant_sky', 'Chiến đấu giữa mạng sợi tinh vân đa sắc rực rỡ từ vụ nổ sao'],
  ['arena_blackhole_accretion_disk', 'Đĩa Bồi Tụ Hố Đen Vũ Trụ', 'TCG & MOBA', 'Vũ Trụ', 'Cosmic', 'ATM', 390, 'linear-gradient(135deg,#020617 0%,#7c2d12 50%,#020617 100%)', '#F97316', '#FEF08A', 'vfx_cur_singularity_horizon', 'vfx_env_antimatter_horizon_ring', 'Vòng sáng bẻ cong hấp dẫn xoay quanh tâm bàn đấu cực ấn tượng'],
  ['arena_pendulum_harmonic_stage', 'Sân Khấu Sóng Lượng Tử', 'Bàn Đấu TCG 10 Ô', 'Âm Nhạc', 'Epic', 'ELC', 1320, 'linear-gradient(135deg,#0f172a 0%,#312e81 50%,#064e3b 100%)', '#38BDF8', '#34D399', 'vfx_cur_sonar_hydrogen_wave', 'vfx_env_quantum_pendulum_wave', 'Nền sóng dao động đồng pha phản ứng theo nhịp nhạc đang nghe'],
  ['arena_genesis_elementa_throne', 'Thánh Điện Khởi Nguyên ELEMENTA', 'TCG & MOBA', 'Hữu Hạn', 'Cosmic', 'ATM', 450, 'linear-gradient(135deg,#1e1b4b 0%,#0e7490 48%,#854d0e 100%)', '#FDE047', '#22D3EE', 'vfx_cur_celestial_wish_chime', 'vfx_env_genesis_harmony_sky', 'Đấu trường biểu tượng hội tụ toàn bộ 118 nguyên tố và ánh sáng cầu vồng'],
];

type CardBackTuple = readonly [
  id: string,
  nameVi: string,
  materialTag: Phase2CardBackItem['materialTag'],
  rarity: VfxRarityTier,
  currency: 'ELC' | 'ATM',
  price: number,
  gradientCss: string,
  accentHex: string,
  secondaryHex: string,
  emblemSymbol: string,
  foilVfxId: string,
  descVi: string,
  isFreeStarter?: boolean,
];

const RAW_CARDBACKS_54: readonly CardBackTuple[] = [
  ['cardback_bohr_prism', 'Quỹ Đạo Bohr Khởi Nguyên', 'Mạch Điện Neon', 'Common', 'ELC', 0, 'linear-gradient(145deg,#0c1631,#040712)', '#38BDF8', '#22D3EE', '⚛', 'vfx_crd_cyber_holo_grid', 'Lưng bài tiêu chuẩn quỹ đạo nguyên tử lam phát sáng', true],
  ['cardback_thermite_ember', 'Lò Lửa Nhiệt Nhôm 2500°C', 'Kim Loại Khắc Nổi', 'Epic', 'ELC', 980, 'linear-gradient(145deg,#431407,#1c1917)', '#F97316', '#FEF08A', '🔥', 'vfx_crd_burning_ember_edge', 'Lớp thép nứt dung nham phát tia lửa ở viền lưng bài'],
  ['cardback_draconic_singularity', 'Lõi Lò Draconic Chuyển Động', '3D Chuyển Động', 'Cosmic', 'ATM', 220, 'linear-gradient(145deg,#2e1065,#431407)', '#A855F7', '#F97316', '☢', 'vfx_crd_draconic_reactor_rim', 'Lõi năng lượng xoay 3D liên tục ở tâm lưng bài'],
  ['cardback_celestial_astrolabe', 'Thiên Cầu Hoàng Kim Teyvat', '3D Chuyển Động', 'Cosmic', 'ATM', 240, 'linear-gradient(145deg,#1e1b4b,#451a03)', '#FBBF24', '#38BDF8', '✦', 'vfx_crd_celestial_gold_filigree', 'Vòng thiên cầu hoàng kim xoay mượt trên nền trời sao'],
  ['cardback_create_brass_gearbox', 'Hộp Số Bánh Răng Create', 'Kim Loại Khắc Nổi', 'Legendary', 'ELC', 1320, 'linear-gradient(145deg,#451a03,#292524)', '#D97706', '#FDE047', '⚙', 'vfx_crd_create_brass_bevel', 'Cụm bánh răng đồng thau ăn khớp xoay êm mặt sau lá bài'],
  ['cardback_minecraft_enchant_book', 'Sách Phù Phép Enchanted', '3D Chuyển Động', 'Legendary', 'ELC', 1380, 'linear-gradient(145deg,#3b0764,#1e1b4b)', '#C084FC', '#F0ABFC', '✧', 'vfx_crd_minecraft_enchant_foil', 'Bìa da cổ phủ lớp ánh sáng phù phép tím lấp lánh'],
  ['cardback_end_portal_eye', 'Con Mắt Cổng Hư Không End', '3D Chuyển Động', 'Mythic', 'ATM', 190, 'linear-gradient(145deg,#022c22,#1e1b4b)', '#10B981', '#A855F7', '◈', 'vfx_crd_end_void_border', 'Cổng không gian xanh thẫm điểm sao xoay sâu bên trong'],
  ['cardback_nether_obsidian_gate', 'Cổng Hắc Diện Thạch Nether', 'Đá Quý Pha Lê', 'Epic', 'ELC', 960, 'linear-gradient(145deg,#1e1b4b,#4c1d95)', '#A855F7', '#F97316', '❖', 'vfx_crd_obsidian_rune_gloss', 'Khung đá hắc diện khảm màn sáng tím xoáy ảo diệu'],
  ['cardback_thaumcraft_thaumonomicon', 'Cổ Thư Giả Kim Thaumcraft', 'Kim Loại Khắc Nổi', 'Legendary', 'ELC', 1350, 'linear-gradient(145deg,#2e1065,#0f172a)', '#A855F7', '#FBBF24', '✡', 'vfx_crd_thaumcraft_rune_border', 'Khắc ấn cổ ngữ xoay sáng trên nền nhung tím sang trọng'],
  ['cardback_botania_mana_tablet', 'Phiến Ngọc Mana Botania', 'Đá Quý Pha Lê', 'Epic', 'ELC', 940, 'linear-gradient(145deg,#064e3b,#022c22)', '#34D399', '#67E8F9', '❀', 'vfx_crd_botania_livingwood_trim', 'Viên ngọc mana xanh phát sáng giữa viền gỗ sống tinh xảo'],
  ['cardback_diamond_tetrahedron', 'Tinh Thể Kim Cương Tứ Diện', 'Đá Quý Pha Lê', 'Legendary', 'ELC', 1420, 'linear-gradient(145deg,#082f49,#0e7490)', '#67E8F9', '#FFFFFF', '◆', 'vfx_crd_diamond_facet_glint', 'Mặt cắt kim cương phản chiếu ánh sáng trắng sắc lạnh'],
  ['cardback_royal_gold_dragon', 'Rồng Vàng Hoàng Gia SSS', '3D Chuyển Động', 'Cosmic', 'ATM', 260, 'linear-gradient(145deg,#451a03,#7f1d1d)', '#FBBF24', '#EF4444', '🐉', 'vfx_crd_dragon_energy_border', 'Rồng vàng uốn lượn chạy viền bảo vệ bộ bài chủ lực'],
  ['cardback_blood_moon_crest', 'Gia Huy Trăng Máu', 'Kim Loại Khắc Nổi', 'Mythic', 'ATM', 180, 'linear-gradient(145deg,#450a0a,#0f172a)', '#F43F5E', '#DC2626', '☾', 'vfx_crd_crimson_blood_border', 'Trăng lưỡi liềm đỏ rực trên nền thép đen Liên Quân'],
  ['cardback_sakura_fan_silk', 'Quạt Lụa Hoa Anh Đào', 'Đá Quý Pha Lê', 'Epic', 'ELC', 950, 'linear-gradient(145deg,#831843,#1e1b4b)', '#F472B6', '#FBCFE8', '✿', 'vfx_crd_sakura_petal_frame', 'Hoa văn lụa hồng ánh bạc với cánh hoa trôi nhẹ'],
  ['cardback_cherenkov_fuel_rod', 'Thanh Nhiên Liệu Cherenkov', 'Mạch Điện Neon', 'Legendary', 'ELC', 1360, 'linear-gradient(145deg,#082f49,#020617)', '#06B6D4', '#38BDF8', '⚡', 'vfx_crd_cherenkov_blue_sheen', 'Ánh xanh bức xạ phát từ lõi tinh thể trung tâm'],
  ['cardback_cyberpunk_circuit_99', 'Bo Mạch Neon 2099', 'Mạch Điện Neon', 'Epic', 'ELC', 980, 'linear-gradient(145deg,#090d16,#3b0764)', '#22D3EE', '#F43F5E', '⬡', 'vfx_crd_neon_circuit_frame', 'Đường mạch phát sáng chạy xung điện hai màu hồng-lam'],
  ['cardback_graphene_armor_plate', 'Tấm Giáp Nano Graphene', 'Kim Loại Khắc Nổi', 'Epic', 'ELC', 920, 'linear-gradient(145deg,#0f172a,#1e293b)', '#22D3EE', '#94A3B8', '⬢', 'vfx_crd_graphene_carbon_weave', 'Vân lục giác siêu bền chống xước ánh xanh công nghệ'],
  ['cardback_mercury_liquid_pool', 'Mặt Gương Thủy Ngân Lỏng', '3D Chuyển Động', 'Legendary', 'ELC', 1390, 'linear-gradient(145deg,#334155,#0f172a)', '#F8FAFC', '#38BDF8', 'Hg', 'vfx_crd_mercury_chrome_foil', 'Lớp bạc lỏng gợn sóng bóng loáng theo hướng di chuột'],
  ['cardback_acid_flask_seal', 'Ấn Bình Axit Sunfuric', 'Đá Quý Pha Lê', 'Rare', 'ELC', 640, 'linear-gradient(145deg,#3b0764,#1a2e05)', '#A3E635', '#C084FC', '⚗', 'vfx_crd_acid_bubble_glass', 'Bình hóa chất phát bọt xanh neon sau lớp kính dày'],
  ['cardback_alkali_flame_badge', 'Huy Hiệu Lửa Kiềm Nhóm IA', 'Kim Loại Khắc Nổi', 'Rare', 'ELC', 620, 'linear-gradient(145deg,#7c2d12,#451a03)', '#F59E0B', '#FDE047', 'Na', 'vfx_crd_burning_ember_edge', 'Ký hiệu Natri dập nổi đồng đỏ rực lửa tỏa nhiệt'],
  ['cardback_halogen_biohazard', 'Niêm Phong Khí Độc Halogen', 'Mạch Điện Neon', 'Rare', 'ELC', 640, 'linear-gradient(145deg,#1a2e05,#052e16)', '#84CC16', '#BEF264', 'Cl', 'vfx_crd_chlorine_vapor_rim', 'Khung cảnh báo màu vàng lục đặc trưng nhóm VIIA'],
  ['cardback_noble_octet_shield', 'Khiên Bão Hòa 8 Electron', 'Đá Quý Pha Lê', 'Epic', 'ELC', 960, 'linear-gradient(145deg,#1e1b4b,#0f172a)', '#818CF8', '#22D3EE', 'He', 'vfx_crd_noble_void_halo', 'Vòng tám viên ngọc sáng biểu tượng sự bất diệt khí hiếm'],
  ['cardback_glacier_snowflake', 'Hoa Tuyết Không Tuyệt Đối', 'Đá Quý Pha Lê', 'Epic', 'ELC', 950, 'linear-gradient(145deg,#0c4a6e,#082f49)', '#BAE6FD', '#FFFFFF', '❄', 'vfx_crd_frost_rime_edge', 'Hoa băng lục giác tinh xảo phủ lớp sương phản quang'],
  ['cardback_amethyst_cluster', 'Cụm Thạch Anh Tím', 'Đá Quý Pha Lê', 'Rare', 'ELC', 680, 'linear-gradient(145deg,#4a044e,#1e1b4b)', '#D946EF', '#F0ABFC', '♦', 'vfx_crd_amethyst_crystal_corners', 'Tinh thể thạch anh xếp tỏa ánh sáng tím dịu'],
  ['cardback_sculk_sensor_core', 'Lõi Cảm Biến Sculk', '3D Chuyển Động', 'Epic', 'ELC', 1020, 'linear-gradient(145deg,#042f2e,#020617)', '#06B6D4', '#67E8F9', '◎', 'vfx_crd_sculk_vein_pulse', 'Đốm sáng xanh ngọc chớp nhịp trong nền đá đen sâu'],
  ['cardback_platinum_mirror', 'Tấm Gương Bạch Kim Pt-78', 'Kim Loại Khắc Nổi', 'Legendary', 'ELC', 1400, 'linear-gradient(145deg,#475569,#1e293b)', '#F8FAFC', '#BAE6FD', 'Pt', 'vfx_crd_platinum_star_emboss', 'Mặt kim loại quý siêu sáng khắc hoa văn ngôi sao'],
  ['cardback_gold_bullion_au79', 'Thỏi Vàng Nguyên Khối Au-79', 'Kim Loại Khắc Nổi', 'Legendary', 'ELC', 1480, 'linear-gradient(145deg,#78350f,#451a03)', '#FBBF24', '#FDE047', 'Au', 'vfx_crd_gold_leaf_emboss', 'Vân dát vàng 9999 lấp lánh biểu trưng đỉnh cao giả kim'],
  ['cardback_copper_patina_crest', 'Huy Chương Đồng Cổ', 'Kim Loại Khắc Nổi', 'Common', 'ELC', 420, 'linear-gradient(145deg,#134e4a,#78350f)', '#14B8A6', '#D97706', 'Cu', 'vfx_crd_copper_oxidized_foil', 'Chất liệu đồng oxi hóa màu xanh ngọc phong cách bảo tàng'],
  ['cardback_cobalt_royal_velvet', 'Nhung Lam Ngọc Coban', 'Đá Quý Pha Lê', 'Rare', 'ELC', 660, 'linear-gradient(145deg,#172554,#1e3a8a)', '#60A5FA', '#DBEAFE', 'Co', 'vfx_crd_cobalt_sapphire_gloss', 'Vân đá lam ngọc sang trọng điểm đường chỉ bạc'],
  ['cardback_benzene_neon_hex', 'Lục Giác Vòng Thơm Benzen', 'Mạch Điện Neon', 'Rare', 'ELC', 650, 'linear-gradient(145deg,#3b0764,#1e1b4b)', '#E879F9', '#C084FC', '⌬', 'vfx_crd_benzene_lattice_watermark', 'Ký hiệu vòng thơm hóa hữu cơ phát quang tím hồng'],
  ['cardback_uranium_warning_plate', 'Lá Chắn Đồng Vị U-235', 'Kim Loại Khắc Nổi', 'Epic', 'ELC', 1050, 'linear-gradient(145deg,#18181b,#365314)', '#A3E635', '#FACC15', '☢', 'vfx_crd_uranium_geiger_rim', 'Vân thép công nghiệp kèm biểu tượng đồng vị phát quang'],
  ['cardback_aurora_borealis_silk', 'Lụa Cực Quang Phương Bắc', '3D Chuyển Động', 'Mythic', 'ATM', 195, 'linear-gradient(145deg,#064e3b,#1e1b4b)', '#34D399', '#C084FC', '≈', 'vfx_crd_aurora_borealis_foil', 'Sóng cực quang chuyển màu lục-lam-tím mềm mại'],
  ['cardback_solar_eclipse_seal', 'Ấn Nhật Thực Toàn Phần', '3D Chuyển Động', 'Mythic', 'ATM', 210, 'linear-gradient(145deg,#020617,#7c2d12)', '#F97316', '#FEF08A', '◉', 'vfx_crd_solar_flare_crown', 'Đĩa mặt trời đen viền vòng lửa nhật hoa chói lọi'],
  ['cardback_galaxy_nebula_window', 'Cửa Sổ Ngân Hà Sâu Thẳm', '3D Chuyển Động', 'Cosmic', 'ATM', 250, 'linear-gradient(145deg,#090d16,#312e81)', '#818CF8', '#F472B6', '✧', 'vfx_crd_galaxy_depth_window', 'Nhìn xuyên mặt sau thấy tinh vân và hàng trăm vì sao trôi'],
  ['cardback_titanium_mech_armor', 'Giáp Chiến Cơ Titan', 'Kim Loại Khắc Nổi', 'Common', 'ELC', 450, 'linear-gradient(145deg,#334155,#0f172a)', '#CBD5E1', '#38BDF8', 'Ti', 'vfx_crd_titanium_brushed_metal', 'Tấm hợp kim Titan tán đinh chắc chắn kiểu chiến giáp'],
  ['cardback_silver_mirror_crest', 'Gương Bạc Phản Chiếu', 'Kim Loại Khắc Nổi', 'Rare', 'ELC', 650, 'linear-gradient(145deg,#334155,#1e293b)', '#F8FAFC', '#7DD3FC', 'Ag', 'vfx_crd_silver_frost_mirror', 'Bề mặt tráng bạc sáng loáng như phản ứng tráng gương'],
  ['cardback_sulfur_crown_s8', 'Vương Miện Lưu Huỳnh S₈', 'Đá Quý Pha Lê', 'Common', 'ELC', 440, 'linear-gradient(145deg,#422006,#1c1917)', '#FACC15', '#FEF08A', 'S₈', 'vfx_crd_sulfur_golden_crystal', 'Vòng 8 nguyên tử lưu huỳnh xếp hình vương miện vàng tươi'],
  ['cardback_hydro_water_crest', 'Thủy Ấn 104.5°', 'Đá Quý Pha Lê', 'Common', 'ELC', 460, 'linear-gradient(145deg,#082f49,#0369a1)', '#38BDF8', '#E0F2FE', '💧', 'vfx_crd_hydro_ripple_surface', 'Vòng nước gợn sóng xung quanh góc liên kết phân tử nước'],
  ['cardback_phoenix_plume_red', 'Lông Vũ Phượng Hoàng Lửa', '3D Chuyển Động', 'Mythic', 'ATM', 200, 'linear-gradient(145deg,#7f1d1d,#451a03)', '#EF4444', '#FBBF24', '🔥', 'vfx_crd_phoenix_flame_foil', 'Cánh lửa vàng đỏ rung rinh dọc lưng lá bài huyền thoại'],
  ['cardback_emerald_jade_tablet', 'Ngọc Bài Thanh Long', 'Đá Quý Pha Lê', 'Epic', 'ELC', 980, 'linear-gradient(145deg,#064e3b,#047857)', '#10B981', '#FDE047', '❖', 'vfx_crd_emerald_jade_carving', 'Chạm khắc hoa văn ngọc bích sáng viền vàng cổ điển'],
  ['cardback_redstone_pulse_chip', 'Vi Mạch Redstone Minecraft', 'Mạch Điện Neon', 'Rare', 'ELC', 680, 'linear-gradient(145deg,#450a0a,#1c1917)', '#EF4444', '#FCA5A5', '▣', 'vfx_crd_voxel_pixel_edge', 'Khối mạch đỏ nhấp nháy tín hiệu năng lượng liên tục'],
  ['cardback_beacon_light_pyramid', 'Kim Tự Tháp Đèn Hiệu', 'Đá Quý Pha Lê', 'Legendary', 'ELC', 1360, 'linear-gradient(145deg,#0c4a6e,#312e81)', '#67E8F9', '#FDE047', '▲', 'vfx_crd_diamond_facet_glint', 'Đỉnh kim tự tháp chiếu luồng sáng trắng xanh rực rỡ'],
  ['cardback_thermal_spectrum', 'Phổ Nhiệt Hồng Ngoại', 'Mạch Điện Neon', 'Epic', 'ELC', 960, 'linear-gradient(145deg,#1e3a8a,#991b1b)', '#EF4444', '#FACC15', '🌡', 'vfx_crd_thermal_infrared_foil', 'Dải màu nhiệt chuyển sắc rực rỡ theo góc nghiêng chuột'],
  ['cardback_prism_spectral_lines', 'Vạch Quang Phổ 118 Nguyên Tố', '3D Chuyển Động', 'Cosmic', 'ATM', 230, 'linear-gradient(145deg,#090d16,#1e1b4b)', '#F472B6', '#22D3EE', '🌈', 'vfx_crd_quantum_prism_rainbow', 'Hiển thị dải vạch quang phổ phát xạ đa sắc lấp lánh'],
  ['cardback_superconductor_lev', 'Đĩa Siêu Dẫn Meissner', '3D Chuyển Động', 'Legendary', 'ELC', 1420, 'linear-gradient(145deg,#083344,#1e1b4b)', '#22D3EE', '#FFFFFF', '◎', 'vfx_crd_superconductor_lev_glow', 'Vòng từ trường xanh nâng biểu tượng nguyên tử nổi hẳn lên'],
  ['cardback_meteor_wish_card', 'Sao Băng Cầu Nguyện', '3D Chuyển Động', 'Legendary', 'ELC', 1450, 'linear-gradient(145deg,#1e1b4b,#0c4a6e)', '#FDE047', '#38BDF8', '★', 'vfx_crd_meteor_streak_foil', 'Sao băng vàng lướt chéo mặt lưng bài trên nền đêm'],
  ['cardback_bangbang_crosshair', 'Tâm Ngắm Pháo Binh', 'Mạch Điện Neon', 'Common', 'ELC', 480, 'linear-gradient(145deg,#0f172a,#1e293b)', '#22D3EE', '#F43F5E', '⊕', 'vfx_crd_plasma_scan_foil', 'Màn hình radar tâm ngắm xoay quét phong cách Bang Bang'],
  ['cardback_radium_clock_dial', 'Mặt Số Dạ Quang Rađi', 'Kim Loại Khắc Nổi', 'Rare', 'ELC', 660, 'linear-gradient(145deg,#18181b,#1a2e05)', '#A3E635', '#4ADE80', '⏱', 'vfx_crd_uranium_geiger_rim', 'Mặt đồng hồ cổ điển phát ánh lân quang xanh lá'],
  ['cardback_zeolite_hex_cage', 'Lồng Tinh Thể Zeolit', 'Đá Quý Pha Lê', 'Common', 'ELC', 460, 'linear-gradient(145deg,#064e3b,#0f172a)', '#10B981', '#22D3EE', '⬡', 'vfx_crd_graphene_carbon_weave', 'Cấu trúc tinh thể rỗng nhiều lớp ánh ngọc thanh lịch'],
  ['cardback_lightning_shogun', 'Lôi Ấn Song Lưỡi', 'Mạch Điện Neon', 'Legendary', 'ELC', 1380, 'linear-gradient(145deg,#2e1065,#1e1b4b)', '#C084FC', '#FFFFFF', '⚡', 'vfx_crd_lightning_arc_frame', 'Biểu tượng lôi thần tím rực tia hồ quang quanh viền'],
  ['cardback_voxel_diamond_block', 'Khối Kim Cương Voxel', 'Đá Quý Pha Lê', 'Rare', 'ELC', 690, 'linear-gradient(145deg,#0e7490,#082f49)', '#22D3EE', '#A5F3FC', '❖', 'vfx_crd_voxel_pixel_edge', 'Hoa văn khối lập phương xanh ngọc đậm chất Minecraft'],
  ['cardback_prismatic_holo_ultra', 'Hologram Cầu Vồng Tối Thượng', '3D Chuyển Động', 'Mythic', 'ATM', 210, 'linear-gradient(145deg,#3b0764,#0c4a6e)', '#F472B6', '#FBBF24', '✦', 'vfx_crd_prismatic_holo_foil', 'Lớp tráng cầu vồng siêu mịn đổi sắc rực rỡ ở mọi góc'],
  ['cardback_popout_atom_3d', 'Nguyên Tử Nổi 3D Pop-Out', '3D Chuyển Động', 'Cosmic', 'ATM', 260, 'linear-gradient(145deg,#0c4a6e,#4c1d95)', '#38BDF8', '#FBBF24', '⚛', 'vfx_crd_3d_popout_projection', 'Mô hình nguyên tử 3D vươn nổi ra khỏi bề mặt lưng bài'],
  ['cardback_infinity_singularity', 'Kỳ Dị Vô Cực ELEMENTA', '3D Chuyển Động', 'Cosmic', 'ATM', 290, 'linear-gradient(145deg,#020617,#2e1065)', '#FFFFFF', '#A855F7', '∞', 'vfx_crd_infinity_singularity_foil', 'Lưng bài độc bản tối thượng với vòng hố đen ánh sáng vô cực'],
];

export const PHASE2_ARENAS_54: readonly Phase2ArenaItem[] = RAW_ARENAS_54.map((r) => ({
  id: r[0],
  nameVi: r[1],
  modeSupport: r[2],
  biomeTag: r[3],
  rarity: r[4],
  currency: r[5],
  price: r[6],
  gradientCss: r[7],
  accentHex: r[8],
  secondaryHex: r[9],
  tapVfxId: r[10],
  ambientShaderId: r[11],
  descVi: r[12],
  isFreeStarter: Boolean(r[13]),
}));

export const PHASE2_CARDBACKS_54: readonly Phase2CardBackItem[] = RAW_CARDBACKS_54.map((r) => ({
  id: r[0],
  nameVi: r[1],
  materialTag: r[2],
  rarity: r[3],
  currency: r[4],
  price: r[5],
  gradientCss: r[6],
  accentHex: r[7],
  secondaryHex: r[8],
  emblemSymbol: r[9],
  foilVfxId: r[10],
  descVi: r[11],
  isFreeStarter: Boolean(r[12]),
}));
