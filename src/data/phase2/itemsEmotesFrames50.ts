// src/data/phase2/itemsEmotesFrames50.ts
// 54 Standalone Purchasable Shop VFX Packs (`PHASE2_SHOP_VFX_54`)
// + 54 Animated Emotes, Dynamic Avatar Frames & Glowing Titles/Kill Banners (`PHASE2_ITEMS_EMOTES_54`)
// Phase 2 — Parts 3.2 & 3.7 (100% unique handcrafted names, zero numbered clones)

import type { VfxRarityTier } from '../../vfx/vfxTypes500';
import type { ComboLoadout } from '../../vfx/loadoutPresets';

export type ShopVfxSlotCategory =
  | 'Hiệu Ứng Con Trỏ & Click'
  | 'Hiệu Ứng Nổ Phản Ứng'
  | 'Hiệu Ứng Biến Về (Recall)'
  | 'Hiệu Ứng Hạ Gục (Kill FX)'
  | 'Hiệu Ứng Triệu Hồi & Nộ'
  | 'Shader Môi Trường 3D';

export interface Phase2ShopVfxPack {
  id: string;
  nameVi: string;
  slotCategoryVi: ShopVfxSlotCategory;
  loadoutSlot: keyof ComboLoadout;
  vfxId: string;
  rarity: VfxRarityTier;
  currency: 'ELC' | 'ATM';
  price: number;
  accentHex: string;
  secondaryHex: string;
  inspirationTag: 'Genshin' | 'Liên Quân' | 'Bang Bang' | 'Minecraft' | 'Elementa';
  descVi: string;
}

type ShopVfxTuple = readonly [
  id: string,
  nameVi: string,
  slotCategoryVi: ShopVfxSlotCategory,
  loadoutSlot: keyof ComboLoadout,
  vfxId: string,
  rarity: VfxRarityTier,
  currency: 'ELC' | 'ATM',
  price: number,
  accentHex: string,
  secondaryHex: string,
  inspirationTag: Phase2ShopVfxPack['inspirationTag'],
  descVi: string,
];

const RAW_SHOP_VFX_54: readonly ShopVfxTuple[] = [
  // Cursor & Click (9)
  ['vfx_shop_genshin_star_cursor', 'Con Trỏ Dải Sao Băng Teyvat', 'Hiệu Ứng Con Trỏ & Click', 'cursorFxId', 'vfx_cur_genshin_star_ribbon', 'Legendary', 'ELC', 1150, '#FBBF24', '#38BDF8', 'Genshin', 'Vệt sao băng ánh kim lướt theo mọi chuyển động chuột'],
  ['vfx_shop_thaumcraft_rune_click', 'Vòng Cổ Ngữ Thaumcraft Khi Click', 'Hiệu Ứng Con Trỏ & Click', 'clickFxId', 'vfx_cur_thaumcraft_rune_click', 'Mythic', 'ATM', 160, '#A855F7', '#E879F9', 'Minecraft', 'Khắc vòng pháp trận xoay sáng mỗi lần bấm chuột'],
  ['vfx_shop_voxel_shatter_click', 'Vỡ Khối Voxel Kim Cương', 'Hiệu Ứng Con Trỏ & Click', 'clickFxId', 'vfx_cur_voxel_shatter_click', 'Epic', 'ELC', 820, '#22D3EE', '#0EA5E9', 'Minecraft', 'Các mảnh khối lập phương xanh văng theo trọng lực'],
  ['vfx_shop_botania_mana_cursor', 'Bụi Tiên Mana Botania', 'Hiệu Ứng Con Trỏ & Click', 'cursorFxId', 'vfx_cur_botania_mana_dust', 'Epic', 'ELC', 780, '#34D399', '#F472B6', 'Minecraft', 'Cánh hoa sáng và bụi mana trôi dịu theo con trỏ'],
  ['vfx_shop_create_brass_cursor', 'Bánh Răng Đồng Create', 'Hiệu Ứng Con Trỏ & Click', 'cursorFxId', 'vfx_cur_create_brass_cog', 'Rare', 'ELC', 520, '#D97706', '#FBBF24', 'Minecraft', 'Bánh răng cơ khí xoay nhịp theo tốc độ di chuột'],
  ['vfx_shop_celestial_wish_click', 'Ánh Sao Cầu Nguyện Ngũ Sắc', 'Hiệu Ứng Con Trỏ & Click', 'clickFxId', 'vfx_cur_celestial_wish_chime', 'Cosmic', 'ATM', 220, '#FDE047', '#F472B6', 'Genshin', 'Tụ năng lượng rồi bung tỏa vòng sao 5 sắc khi nhấn'],
  ['vfx_shop_electro_arc_click', 'Hồ Quang Sét Lôi Thần', 'Hiệu Ứng Con Trỏ & Click', 'clickFxId', 'vfx_cur_electro_arc_snap', 'Epic', 'ELC', 840, '#C084FC', '#38BDF8', 'Bang Bang', 'Tia hồ quang điện tím đánh tách tách tại điểm click'],
  ['vfx_shop_molten_alkali_cursor', 'Vệt Dung Nham Kim Loại Kiềm', 'Hiệu Ứng Con Trỏ & Click', 'cursorFxId', 'vfx_cur_molten_alkali_trail', 'Rare', 'ELC', 540, '#F97316', '#FACC15', 'Elementa', 'Bắn tia lửa nóng chảy cam vàng theo đuôi chuột'],
  ['vfx_shop_cryo_frost_click', 'Kết Tinh Hoa Tuyết 0 Kelvin', 'Hiệu Ứng Con Trỏ & Click', 'clickFxId', 'vfx_cur_cryo_frost_crystal', 'Rare', 'ELC', 560, '#7DD3FC', '#E0F2FE', 'Genshin', 'Đóng băng tức thì một bông tuyết pha lê tại vị trí nhấn'],

  // Chemistry Explosions (9)
  ['vfx_shop_thermite_2500_fx', 'Nổ Nhiệt Nhôm 2500°C Mưa Tia Lửa', 'Hiệu Ứng Nổ Phản Ứng', 'explosionFxId', 'vfx_rx_thermite_2500_rain', 'Legendary', 'ELC', 1320, '#F97316', '#FEF08A', 'Elementa', 'Mưa tia lửa sắt nóng chảy trắng lóa kèm rung chấn mặt bàn'],
  ['vfx_shop_nuclear_fission_fx', 'Nấm Plasma Phân Hạch U-235', 'Hiệu Ứng Nổ Phản Ứng', 'explosionFxId', 'vfx_rx_nuclear_fission_mushroom', 'Cosmic', 'ATM', 240, '#A855F7', '#F97316', 'Elementa', 'Sóng xung kích bẻ cong ánh sáng và cột nấm năng lượng tím'],
  ['vfx_shop_aqua_regia_nova_fx', 'Hào Quang Nước Cường Toan Au-79', 'Hiệu Ứng Nổ Phản Ứng', 'explosionFxId', 'vfx_rx_aqua_regia_gold_nova', 'Mythic', 'ATM', 195, '#FBBF24', '#EF4444', 'Genshin', 'Vòng xoáy hòa tan vàng nguyên chất phun mưa bụi hoàng kim'],
  ['vfx_shop_alkali_hydro_boom', 'Nổ Kiềm Trong Nước Sóng Xung Kích', 'Hiệu Ứng Nổ Phản Ứng', 'explosionFxId', 'vfx_rx_alkali_hydro_burst', 'Epic', 'ELC', 880, '#F97316', '#38BDF8', 'Elementa', 'Cột nước cao kết hợp cầu lửa cam nổ bung khi phản ứng'],
  ['vfx_shop_supernova_chain_fx', 'Vụ Nổ Siêu Tân Tinh Chuỗi x3', 'Hiệu Ứng Nổ Phản Ứng', 'explosionFxId', 'vfx_rx_supernova_chain_x3', 'Cosmic', 'ATM', 260, '#FDE047', '#A855F7', 'Genshin', 'Hội tụ thiên hà rồi phát nổ ánh sáng cầu vồng khắp sân'],
  ['vfx_shop_electrolysis_storm', 'Bão Tia Sét Điện Phân Nóng Chảy', 'Hiệu Ứng Nổ Phản Ứng', 'explosionFxId', 'vfx_rx_electrolysis_arc_storm', 'Legendary', 'ELC', 1240, '#38BDF8', '#C084FC', 'Bang Bang', 'Chuỗi tia sét cao áp tách ion rực sáng toàn bộ ô phản ứng'],
  ['vfx_shop_chlorine_cyclone', 'Cơn Lốc Khí Clo Độc Huỳnh Quang', 'Hiệu Ứng Nổ Phản Ứng', 'explosionFxId', 'vfx_rx_chlorine_toxic_cyclone', 'Epic', 'ELC', 860, '#84CC16', '#BEF264', 'Elementa', 'Vòng xoáy khói lục độc tố cuộn chặt mục tiêu phản ứng'],
  ['vfx_shop_precipitate_freeze', 'Đóng Băng Kết Tủa Tinh Thể Trắng', 'Hiệu Ứng Nổ Phản Ứng', 'explosionFxId', 'vfx_rx_agcl_frost_precipitate', 'Rare', 'ELC', 590, '#7DD3FC', '#FFFFFF', 'Genshin', 'Mảng tinh thể kết tủa mọc trồi khóa cứng ô bài đối thủ'],
  ['vfx_shop_acid_rain_sizzle', 'Mưa Axit Ăn Mòn Sủi Bọt', 'Hiệu Ứng Nổ Phản Ứng', 'explosionFxId', 'vfx_rx_acid_rain_boil', 'Rare', 'ELC', 580, '#A3E635', '#4D7C0F', 'Elementa', 'Cơn mưa dung dịch xanh neon bào mòn lớp giáp địch'],

  // Hero Recalls (9)
  ['recall_quantum_pillar_3d', 'Biến Về Trụ Sáng Lượng Tử 3D', 'Hiệu Ứng Biến Về (Recall)', 'recallFxId', 'vfx_aur_quantum_pillar_recall', 'Epic', 'ELC', 920, '#38BDF8', '#FFFFFF', 'Liên Quân', 'Trụ sáng lam và 3 vòng kết giới xoay đưa tướng về tế đàn'],
  ['recall_solar_flare_crown', 'Biến Về Cột Lửa Thái Dương', 'Hiệu Ứng Biến Về (Recall)', 'recallFxId', 'vfx_aur_solar_flare_recall', 'Legendary', 'ELC', 1350, '#F97316', '#FDE047', 'Liên Quân', 'Lốc lửa vàng cam xoáy quanh tướng mở cổng mặt trời'],
  ['recall_draconic_singularity', 'Biến Về Cổng Lò Draconic', 'Hiệu Ứng Biến Về (Recall)', 'recallFxId', 'vfx_aur_draconic_portal_recall', 'Mythic', 'ATM', 190, '#A855F7', '#F97316', 'Minecraft', 'Lõi lò phản ứng xoay mở hố dịch chuyển tím cam cực ngầu'],
  ['recall_celestial_archon_wings', 'Biến Về Đôi Cánh Thiên Thần SSS', 'Hiệu Ứng Biến Về (Recall)', 'recallFxId', 'vfx_aur_celestial_wings_recall', 'Cosmic', 'ATM', 250, '#FBBF24', '#38BDF8', 'Genshin', 'Giang rộng đôi cánh ánh sao khổng lồ bay vút lên thiên giới'],
  ['recall_create_brass_lift', 'Biến Về Thang Máy Bánh Răng', 'Hiệu Ứng Biến Về (Recall)', 'recallFxId', 'vfx_aur_clockwork_elevator_recall', 'Epic', 'ELC', 940, '#D97706', '#FBBF24', 'Minecraft', 'Sàn cơ khí bánh răng đồng xoay nâng tướng trong làn hơi'],
  ['recall_sss_imperial_halo', 'Hào Quang Đế Vương Bậc SSS', 'Hiệu Ứng Biến Về (Recall)', 'recallFxId', 'vfx_aur_sss_imperial_halo', 'Cosmic', 'ATM', 240, '#FBBF24', '#F472B6', 'Liên Quân', 'Vòng hào quang 3 tầng xoay sau lưng kèm mưa tinh tú'],
  ['recall_atomic_wings_pair', 'Đôi Cánh Quỹ Đạo Electron', 'Hiệu Ứng Biến Về (Recall)', 'recallFxId', 'vfx_aur_atomic_wings_pair', 'Mythic', 'ATM', 180, '#22D3EE', '#A855F7', 'Elementa', 'Cặp cánh quỹ đạo nguyên tử sáng rực ôm lấy tướng'],
  ['recall_thaumcraft_ward_ring', 'Kết Giới Cổ Ngữ Thaumcraft', 'Hiệu Ứng Biến Về (Recall)', 'recallFxId', 'vfx_aur_thaumcraft_ward_ring', 'Legendary', 'ELC', 1280, '#9333EA', '#FBBF24', 'Minecraft', 'Chuỗi ký tự giả kim quay nhanh kích hoạt dịch chuyển'],
  ['recall_end_void_cloak', 'Biến Về Áo Choàng Hư Không End', 'Hiệu Ứng Biến Về (Recall)', 'recallFxId', 'vfx_aur_end_void_cloak', 'Mythic', 'ATM', 185, '#10B981', '#A855F7', 'Minecraft', 'Tan biến vào hố đen sao xanh tím đặc trưng thế giới End'],

  // Kill FX & Banners (9)
  ['killfx_first_blood_gold', 'Biểu Ngữ Chiến Công Đầu Hoàng Kim', 'Hiệu Ứng Hạ Gục (Kill FX)', 'killBannerFxId', 'vfx_kil_first_blood_gold', 'Epic', 'ELC', 890, '#FBBF24', '#EF4444', 'Liên Quân', 'Biểu ngữ kim loại vàng đập xuống kèm tia lửa ăn mừng'],
  ['killfx_supernova_chain', 'Hạ Gục Siêu Tân Tinh Bùng Nổ', 'Hiệu Ứng Hạ Gục (Kill FX)', 'killBannerFxId', 'vfx_kil_supernova_chain', 'Cosmic', 'ATM', 235, '#F97316', '#FDE047', 'Genshin', 'Quầng nổ siêu tân tinh chói lọi mỗi khi tiễn đối thủ'],
  ['killfx_nuclear_annihilation', 'Hạ Gục Hủy Diệt Hạt Nhân', 'Hiệu Ứng Hạ Gục (Kill FX)', 'killBannerFxId', 'vfx_kil_nuclear_annihilation', 'Mythic', 'ATM', 195, '#A855F7', '#F97316', 'Elementa', 'Cột sáng phân hạch và huy hiệu phóng xạ khi kết liễu'],
  ['killfx_celestial_eclipse', 'Hạ Gục Nhật Thực Thiên Giới', 'Hiệu Ứng Hạ Gục (Kill FX)', 'killBannerFxId', 'vfx_kil_celestial_eclipse', 'Cosmic', 'ATM', 245, '#FBBF24', '#38BDF8', 'Genshin', 'Vòng nhật thực hoàng kim phủ lên mục tiêu vừa gục ngã'],
  ['killfx_kinetic_overdrive', 'Hạ Gục Cỗ Máy Create Quá Tải', 'Hiệu Ứng Hạ Gục (Kill FX)', 'killBannerFxId', 'vfx_kil_kinetic_overdrive', 'Legendary', 'ELC', 1260, '#D97706', '#FDE047', 'Minecraft', 'Cụm bánh răng đồng nổ tung kèm tiếng còi hơi chiến thắng'],
  ['killfx_plasma_vaporize', 'Hạ Gục Bốc Hơi Plasma Bang Bang', 'Hiệu Ứng Hạ Gục (Kill FX)', 'killBannerFxId', 'vfx_kil_bangbang_plasma_ko', 'Epic', 'ELC', 880, '#22D3EE', '#F43F5E', 'Bang Bang', 'Chùm tia laser quét tan mục tiêu thành bụi điện tử'],
  ['killfx_voxel_totem_pop', 'Hạ Gục Nổ Khối Voxel Cầu Vồng', 'Hiệu Ứng Hạ Gục (Kill FX)', 'killBannerFxId', 'vfx_kil_voxel_ko_shatter', 'Legendary', 'ELC', 1290, '#34D399', '#FACC15', 'Minecraft', 'Bùng hàng trăm khối lập phương đa sắc kiểu Totem'],
  ['killfx_blood_moon_seal', 'Hạ Gục Ấn Trăng Máu Liên Quân', 'Hiệu Ứng Hạ Gục (Kill FX)', 'killBannerFxId', 'vfx_kil_crimson_slash_ko', 'Mythic', 'ATM', 190, '#F43F5E', '#DC2626', 'Liên Quân', 'Trăng lưỡi liềm đỏ rực chém ngang màn hình khi hạ gục'],
  ['killfx_frost_shatter_crown', 'Hạ Gục Vỡ Tượng Băng Tuyệt Đối', 'Hiệu Ứng Hạ Gục (Kill FX)', 'killBannerFxId', 'vfx_kil_ice_shatter_ko', 'Rare', 'ELC', 620, '#7DD3FC', '#FFFFFF', 'Genshin', 'Đóng băng mục tiêu thành tượng pha lê rồi đập tan'],

  // Summon & Ultimate Cut-Ins (9)
  ['vfx_shop_genshin_burst_cutin', 'Cắt Cảnh Nộ Nguyên Tố Teyvat', 'Hiệu Ứng Triệu Hồi & Nộ', 'explosionFxId', 'vfx_sum_genshin_pyro_burst', 'Cosmic', 'ATM', 250, '#FBBF24', '#38BDF8', 'Genshin', 'Tối nền phóng cận biểu tượng nguyên tố khổng lồ khi triệu hồi'],
  ['vfx_shop_thaumcraft_3ring_sum', 'Vòng Triệu Hồi Giả Kim 3 Tầng', 'Hiệu Ứng Triệu Hồi & Nộ', 'explosionFxId', 'vfx_sum_thaumcraft_triple_circle', 'Mythic', 'ATM', 195, '#A855F7', '#FBBF24', 'Minecraft', 'Ba vòng cổ ngữ xoay ngược chiều nâng lá bài chủ lực'],
  ['vfx_shop_orbital_laser_sum', 'Tia Laser Quỹ Đạo Từ Vũ Trụ', 'Hiệu Ứng Triệu Hồi & Nộ', 'explosionFxId', 'vfx_sum_orbital_laser_drop', 'Legendary', 'ELC', 1390, '#22D3EE', '#FFFFFF', 'Bang Bang', 'Chùm tia quỹ đạo bắn thẳng từ không gian xuống bàn đấu'],
  ['vfx_shop_draconic_core_open', 'Mở Lõi Lò Draconic Triệu Hồi', 'Hiệu Ứng Triệu Hồi & Nộ', 'explosionFxId', 'vfx_sum_draconic_core_awakening', 'Cosmic', 'ATM', 240, '#A855F7', '#F97316', 'Minecraft', 'Vỏ bảo vệ mở tung giải phóng luồng plasma lò phản ứng'],
  ['vfx_shop_meteor_impact_sum', 'Thiên Thạch Nguyên Tố Giáng Thế', 'Hiệu Ứng Triệu Hồi & Nộ', 'explosionFxId', 'vfx_sum_genshin_geo_meteor', 'Legendary', 'ELC', 1360, '#F97316', '#FDE047', 'Genshin', 'Thiên thạch rực lửa lao xéo xuống sân làm rung bàn đấu'],
  ['vfx_shop_dragon_spiral_sum', 'Rồng Năng Lượng Cuộn Trời', 'Hiệu Ứng Triệu Hồi & Nộ', 'explosionFxId', 'vfx_sum_genshin_hydro_tide', 'Mythic', 'ATM', 210, '#FBBF24', '#EF4444', 'Liên Quân', 'Rồng ánh sáng bay vòng quanh lá bài chủ lực lúc ra sân'],
  ['vfx_shop_end_crystal_beam', 'Tia Tinh Thể End Hội Tụ', 'Hiệu Ứng Triệu Hồi & Nộ', 'explosionFxId', 'vfx_sum_ender_dragon_breath', 'Epic', 'ELC', 940, '#E879F9', '#10B981', 'Minecraft', 'Bốn tia sáng tinh thể hội tụ triệu hồi thực thể tối thượng'],
  ['vfx_shop_lightning_shogun_sum', 'Lôi Thần Giáng Kiếm Triệu Hồi', 'Hiệu Ứng Triệu Hồi & Nộ', 'explosionFxId', 'vfx_sum_genshin_electro_slash', 'Mythic', 'ATM', 200, '#C084FC', '#FFFFFF', 'Genshin', 'Một nhát kiếm xé không gian tím triệu hồi tướng chủ lực'],
  ['vfx_shop_superconductor_sum', 'Cổng Từ Trường Siêu Dẫn', 'Hiệu Ứng Triệu Hồi & Nộ', 'explosionFxId', 'vfx_rx_superconductor_levitate', 'Rare', 'ELC', 640, '#22D3EE', '#818CF8', 'Elementa', 'Nâng bổng thẻ bài giữa luồng sương nitơ lỏng xanh lam'],

  // World Shaders & Ambient (9)
  ['vfx_shop_shader_bsl_godrays', 'Shader Tia Nắng BSL God Rays', 'Shader Môi Trường 3D', 'backdropFxId', 'vfx_env_shader_bsl_godrays', 'Legendary', 'ELC', 1320, '#FDE047', '#38BDF8', 'Minecraft', 'Luồng ánh sáng thể tích chiếu xuyên nền lấy cảm hứng BSL'],
  ['vfx_shop_audio_quantum_grid', 'Lưới Lượng Tử Sóng Nhạc Audio-Reactive', 'Shader Môi Trường 3D', 'backdropFxId', 'vfx_env_audio_quantum_grid', 'Epic', 'ELC', 940, '#22D3EE', '#A855F7', 'Elementa', 'Lưới năng lượng nền đập nhịp theo âm lượng nhạc nền BGM'],
  ['vfx_shop_celestial_meteors', 'Mưa Sao Băng Thiên Hà Teyvat', 'Shader Môi Trường 3D', 'backdropFxId', 'vfx_env_celestial_meteor_shower', 'Cosmic', 'ATM', 230, '#FBBF24', '#38BDF8', 'Genshin', 'Sao băng đổi sắc liên tục lướt ngang bầu trời nền ứng dụng'],
  ['vfx_shop_draconic_sky_shader', 'Bầu Trời Lò Phản Ứng Draconic', 'Shader Môi Trường 3D', 'backdropFxId', 'vfx_env_draconic_reactor_sky', 'Cosmic', 'ATM', 245, '#A855F7', '#F97316', 'Minecraft', 'Vòng năng lượng lò phản ứng khổng lồ xoay ở hậu cảnh'],
  ['vfx_shop_aurora_borealis_bg', 'Màn Cực Quang Phương Bắc', 'Shader Môi Trường 3D', 'backdropFxId', 'vfx_env_northern_aurora_veil', 'Mythic', 'ATM', 185, '#34D399', '#A855F7', 'Elementa', 'Sóng ánh sáng cực quang uyển chuyển phủ khắp màn hình'],
  ['vfx_shop_volcanic_ash_bg', 'Bão Tro Tàn & Tia Lửa Núi Lửa', 'Shader Môi Trường 3D', 'backdropFxId', 'vfx_env_volcanic_ash_storm', 'Epic', 'ELC', 880, '#F97316', '#EF4444', 'Minecraft', 'Hạt than hồng bay lên nhẹ nhàng tạo bầu không khí rực lửa'],
  ['vfx_shop_physics_snowfall_bg', 'Tuyết Rơi Vật Lý Không Tuyệt Đối', 'Shader Môi Trường 3D', 'backdropFxId', 'vfx_env_zero_kelvin_snowfall', 'Rare', 'ELC', 580, '#BAE6FD', '#FFFFFF', 'Genshin', 'Bông tuyết lục giác rơi theo gió mượt mà 60–120 FPS'],
  ['vfx_shop_sakura_wind_bg', 'Gió Hoa Anh Đào Bay Khắp Sảnh', 'Shader Môi Trường 3D', 'backdropFxId', 'vfx_env_sakura_breeze_sky', 'Epic', 'ELC', 920, '#F472B6', '#FBCFE8', 'Genshin', 'Cánh hoa anh đào xoay nghiêng trong gió nhẹ đầy thơ mộng'],
  ['vfx_shop_nebula_cosmos_bg', 'Tinh Vân Vũ Trụ Sâu 3D', 'Shader Môi Trường 3D', 'backdropFxId', 'vfx_env_cosmic_nebula_spin', 'Legendary', 'ELC', 1380, '#818CF8', '#F472B6', 'Elementa', 'Cụm sao tinh vân chuyển động parallax theo con trỏ chuột'],
];

export const PHASE2_SHOP_VFX_54: readonly Phase2ShopVfxPack[] = RAW_SHOP_VFX_54.map((r) => ({
  id: r[0],
  nameVi: r[1],
  slotCategoryVi: r[2],
  loadoutSlot: r[3],
  vfxId: r[4],
  rarity: r[5],
  currency: r[6],
  price: r[7],
  accentHex: r[8],
  secondaryHex: r[9],
  inspirationTag: r[10],
  descVi: r[11],
}));

// ============================================================================
// 54 ANIMATED EMOTES, DYNAMIC AVATAR FRAMES & GLOWING TITLES (PART 3.7)
// 20 Animated Emotes + 18 Dynamic Avatar Frames + 16 Glowing Prestige Titles
// ============================================================================
export type MiscCosmeticKind = 'Biểu Cảm Động' | 'Khung Avatar Động' | 'Danh Hiệu Phát Sáng';

export interface Phase2MiscCosmeticItem {
  id: string;
  nameVi: string;
  kindVi: MiscCosmeticKind;
  glyph: string;
  badgeTextVi: string;
  rarity: VfxRarityTier;
  currency: 'ELC' | 'ATM';
  price: number;
  accentHex: string;
  secondaryHex: string;
  animationStyle: 'bounce' | 'pulse' | 'spin' | 'shimmer' | 'shake';
  previewVfxId: string;
  descVi: string;
  isFreeStarter?: boolean;
}

type MiscTuple = readonly [
  id: string,
  nameVi: string,
  kindVi: MiscCosmeticKind,
  glyph: string,
  badgeTextVi: string,
  rarity: VfxRarityTier,
  currency: 'ELC' | 'ATM',
  price: number,
  accentHex: string,
  secondaryHex: string,
  animationStyle: Phase2MiscCosmeticItem['animationStyle'],
  previewVfxId: string,
  descVi: string,
  isFreeStarter?: boolean,
];

const RAW_ITEMS_EMOTES_54: readonly MiscTuple[] = [
  // 20 Animated Emotes (emote_*)
  ['emote_big_brain_atom', 'Bùng Nổ Não Nguyên Tử', 'Biểu Cảm Động', '🧠', 'IQ 200', 'Epic', 'ELC', 480, '#38BDF8', '#A855F7', 'pulse', 'vfx_cur_electron_orbit', 'Biểu cảm khi vừa kích hoạt chuỗi phản ứng 3 bước siêu đỉnh'],
  ['emote_smug_alchemist', 'Cười Đểu Nhà Giả Kim', 'Biểu Cảm Động', '😏', 'Hê Hê', 'Rare', 'ELC', 360, '#FBBF24', '#F97316', 'bounce', 'vfx_cur_genshin_star_ribbon', 'Nháy mắt đầy tự tin trước khi thả thẻ bẫy ăn mòn'],
  ['emote_gg_golden_flask', 'Chúc Mừng GG Bình Vàng', 'Biểu Cảm Động', '🧪', 'GG WP!', 'Common', 'ELC', 0, '#34D399', '#38BDF8', 'bounce', 'vfx_cur_botania_mana_dust', 'Bình hóa chất lắc bọt ăn mừng trận đấu đẹp mắt', true],
  ['emote_toxic_warning_cl', 'Cảnh Báo Khí Độc Clo', 'Biểu Cảm Động', '☣️', 'ĐỘC HẠI', 'Rare', 'ELC', 380, '#84CC16', '#BEF264', 'shake', 'vfx_cur_acid_corrosion_drop', 'Phát còi cảnh báo khi bạn chuẩn bị rải khí độc toàn sân'],
  ['emote_mythic_shock_face', 'Sốc Toàn Tập Khi Nổ Mythic', 'Biểu Cảm Động', '🤩', 'MYTHIC!', 'Legendary', 'ELC', 760, '#FDE047', '#F472B6', 'pulse', 'vfx_cur_celestial_wish_chime', 'Đôi mắt lấp lánh sao vàng khi mở trúng thẻ cực hiếm'],
  ['emote_alkali_boom_panic', 'Hoảng Hốt Quăng Natri Vào Nước', 'Biểu Cảm Động', '💥', 'BÙM!!', 'Epic', 'ELC', 520, '#F97316', '#EF4444', 'shake', 'vfx_rx_alkali_hydro_burst', 'Cảnh báo phản ứng tỏa nhiệt sắp thổi bay bàn đấu'],
  ['emote_cryo_chill_ping', 'Bình Tĩnh Đóng Băng 0K', 'Biểu Cảm Động', '🥶', 'CHILL 0K', 'Rare', 'ELC', 350, '#7DD3FC', '#E0F2FE', 'pulse', 'vfx_cur_cryo_frost_crystal', 'Nhắn đối thủ hạ hỏa giữa lúc giao tranh căng thẳng'],
  ['emote_thermite_hot_fire', 'Nóng Bỏng 2500°C', 'Biểu Cảm Động', '🔥', '2500°C', 'Epic', 'ELC', 490, '#F97316', '#FEF08A', 'bounce', 'vfx_cur_magma_spark_burst', 'Nhiệt huyết sục sôi sẵn sàng phản công lập tức'],
  ['emote_noble_shield_nope', 'Bão Hòa 8e⁻ — Miễn Nhiễm!', 'Biểu Cảm Động', '🛡️', 'NOPE 8e⁻', 'Epic', 'ELC', 510, '#818CF8', '#22D3EE', 'pulse', 'vfx_cur_sonar_hydrogen_wave', 'Cười trừ khi chặn đứng sát thương nhờ lớp vỏ khí hiếm'],
  ['emote_draconic_meltdown', 'Báo Động Quá Tải Lò Draconic', 'Biểu Cảm Động', '☢️', 'QUÁ TẢI', 'Mythic', 'ATM', 95, '#A855F7', '#F97316', 'shake', 'vfx_rx_nuclear_fission_mushroom', 'Còi báo động lò phản ứng sắp nổ tung chiến trường'],
  ['emote_create_gear_think', 'Bánh Răng Trong Đầu Đang Xoay', 'Biểu Cảm Động', '⚙️', 'ĐANG TÍNH', 'Rare', 'ELC', 370, '#D97706', '#FBBF24', 'spin', 'vfx_cur_create_brass_cog', 'Đang tính toán cân bằng phương trình nước đi tiếp theo'],
  ['emote_voxel_diamond_flex', 'Khoe Khối Kim Cương Voxel', 'Biểu Cảm Động', '💎', 'SIÊU GIÀU', 'Legendary', 'ELC', 740, '#22D3EE', '#67E8F9', 'shimmer', 'vfx_cur_voxel_shatter_click', 'Lung linh khoe đội hình full lá bài Huyền Thoại'],
  ['emote_aqua_regia_crown', 'Hòa Tan Cả Vàng Au-79', 'Biểu Cảm Động', '👑', 'BÁ CHỦ', 'Mythic', 'ATM', 105, '#FBBF24', '#EF4444', 'shimmer', 'vfx_rx_aqua_regia_gold_nova', 'Tuyên bố tối thượng trước cú chốt hạ trận đấu'],
  ['emote_ph_neutral_zen', 'Cân Bằng pH = 7.0 Thiền Định', 'Biểu Cảm Động', '☯️', 'pH 7.0', 'Common', 'ELC', 280, '#22C55E', '#38BDF8', 'pulse', 'vfx_cur_botania_mana_dust', 'Giữ tâm bất biến giữa bão phản ứng axit-bazơ'],
  ['emote_catalyst_speedrun', 'Xúc Tác Tăng Tốc Thần Tốc', 'Biểu Cảm Động', '⚡', 'TỐC ĐỘ', 'Rare', 'ELC', 390, '#C084FC', '#38BDF8', 'bounce', 'vfx_cur_electro_arc_snap', 'Nhắc đối thủ đánh nhanh tay trước khi hết giờ'],
  ['emote_sakura_tea_sip', 'Nhấp Trà Hoa Anh Đào Thư Thái', 'Biểu Cảm Động', '🍵', 'THƯ THÁI', 'Epic', 'ELC', 500, '#F472B6', '#FBCFE8', 'bounce', 'vfx_cur_botania_mana_dust', 'Phong thái ung dung khi đã nắm chắc phần thắng'],
  ['emote_lab_safety_goggles', 'Đeo Kính Bảo Hộ Sẵn Sàng', 'Biểu Cảm Động', '🥽', 'AN TOÀN', 'Common', 'ELC', 260, '#38BDF8', '#94A3B8', 'bounce', 'vfx_cur_electron_orbit', 'Chuẩn bị bước vào thí nghiệm cực mạnh trên sân'],
  ['emote_salute_captain', 'Chào Nghiêm Kính Phục Đối Thủ', 'Biểu Cảm Động', '🫡', 'KÍNH PHỤC', 'Common', 'ELC', 280, '#FBBF24', '#94A3B8', 'pulse', 'vfx_cur_genshin_star_ribbon', 'Tôn trọng nước đi hóa học xuất sắc của đối thủ'],
  ['emote_meteor_wish_pray', 'Cầu Nguyện Nổ Sao Vàng', 'Biểu Cảm Động', '🌠', 'NỔ VÀNG!', 'Legendary', 'ELC', 780, '#FDE047', '#38BDF8', 'shimmer', 'vfx_cur_celestial_wish_chime', 'Dùng trước khi rút lá quyết định hoặc mở gói bài'],
  ['emote_infinity_gg_cosmic', 'Vô Cực Nguyên Tố GG Cosmic', 'Biểu Cảm Động', '✨', 'COSMIC GG', 'Cosmic', 'ATM', 135, '#FFFFFF', '#A855F7', 'shimmer', 'vfx_cur_celestial_wish_chime', 'Biểu cảm phát sáng cầu vồng tối thượng dành cho cao thủ'],

  // 18 Dynamic Avatar Frames (frame_*)
  ['frame_quantum_orbital', 'Khung Quỹ Đạo Lượng Tử', 'Khung Avatar Động', '⚛️', 'ORBITAL', 'Common', 'ELC', 0, '#38BDF8', '#22D3EE', 'spin', 'vfx_cur_electron_orbit', 'Vòng electron lam xoay đều quanh ảnh đại diện', true],
  ['frame_thermite_furnace', 'Khung Lò Luyện Nhiệt Nhôm', 'Khung Avatar Động', '🔥', '2500°C', 'Epic', 'ELC', 860, '#F97316', '#FEF08A', 'pulse', 'vfx_rx_thermite_2500_rain', 'Vành thép nóng chảy bắn tia lửa tràn nhẹ ra ngoài khung'],
  ['frame_draconic_containment', 'Khung Vòng Giam Lò Draconic', 'Khung Avatar Động', '☢️', 'DRACONIC', 'Cosmic', 'ATM', 190, '#A855F7', '#F97316', 'spin', 'vfx_aur_draconic_portal_recall', 'Vòng từ trường tím-cam xoay đa tầng tràn hạt plasma'],
  ['frame_celestial_archon_halo', 'Khung Vầng Sáng Vệ Thần Teyvat', 'Khung Avatar Động', '✦', 'ARCHON', 'Cosmic', 'ATM', 210, '#FBBF24', '#38BDF8', 'shimmer', 'vfx_aur_celestial_wings_recall', 'Vầng hào quang hoàng kim điểm sao trời xoay rực rỡ'],
  ['frame_create_brass_cogwheel', 'Khung Bánh Răng Đồng Create', 'Khung Avatar Động', '⚙️', 'CREATE', 'Legendary', 'ELC', 1180, '#D97706', '#FBBF24', 'spin', 'vfx_cur_create_brass_cog', 'Hai vòng bánh răng đồng thau ăn khớp xoay ngược chiều'],
  ['frame_thaumcraft_runes_ring', 'Khung Cổ Ngữ Thaumcraft', 'Khung Avatar Động', '✡', 'ARCANE', 'Mythic', 'ATM', 155, '#A855F7', '#FBBF24', 'spin', 'vfx_cur_thaumcraft_rune_click', 'Vòng ký tự cổ phát sáng huyền bí bao quanh chân dung'],
  ['frame_minecraft_enchant_voxel', 'Khung Voxel Phù Phép Tím', 'Khung Avatar Động', '❖', 'ENCHANT', 'Legendary', 'ELC', 1150, '#C084FC', '#22D3EE', 'shimmer', 'vfx_cur_voxel_shatter_click', 'Các khối vuông kim cương phát ánh phù phép lấp lánh'],
  ['frame_blood_moon_crescent', 'Khung Trăng Máu Chiến Thần', 'Khung Avatar Động', '☾', 'BLOOD MOON', 'Mythic', 'ATM', 165, '#F43F5E', '#DC2626', 'pulse', 'vfx_kil_crimson_slash_ko', 'Lưỡi liềm đỏ rực tỏa sương huyết đậm chất Liên Quân'],
  ['frame_cherenkov_blue_core', 'Khung Lõi Xanh Cherenkov', 'Khung Avatar Động', '⚡', 'CHERENKOV', 'Epic', 'ELC', 880, '#06B6D4', '#38BDF8', 'pulse', 'vfx_cur_cherenkov_pulse', 'Sóng bức xạ xanh lam tỏa đều từ viền ảnh đại diện'],
  ['frame_cryo_snowflake_crown', 'Khung Vương Miện Hoa Tuyết', 'Khung Avatar Động', '❄️', 'ZERO-K', 'Epic', 'ELC', 840, '#7DD3FC', '#FFFFFF', 'shimmer', 'vfx_cur_cryo_frost_crystal', 'Tinh thể băng sắc nét lấp lánh trên 4 góc khung avatar'],
  ['frame_sakura_blossom_wreath', 'Khung Vòng Hoa Anh Đào', 'Khung Avatar Động', '🌸', 'SAKURA', 'Epic', 'ELC', 850, '#F472B6', '#FBCFE8', 'pulse', 'vfx_cur_botania_mana_dust', 'Cánh hoa anh đào hồng nhẹ bay vương quanh khung ảnh'],
  ['frame_botania_livingwood', 'Khung Gỗ Sống Ngọc Mana', 'Khung Avatar Động', '🌿', 'MANA', 'Rare', 'ELC', 560, '#34D399', '#67E8F9', 'pulse', 'vfx_cur_botania_mana_dust', 'Dây leo phát sáng xanh lục gắn viên ngọc mana lung linh'],
  ['frame_graphene_hex_shield', 'Khung Khiên Lục Giác Graphene', 'Khung Avatar Động', '⬢', 'GRAPHENE', 'Rare', 'ELC', 580, '#22D3EE', '#94A3B8', 'pulse', 'vfx_cur_electron_orbit', 'Lưới tổ ong carbon siêu bền viền tia sáng công nghệ'],
  ['frame_aqua_regia_imperial', 'Khung Hoàng Kim Cường Toan', 'Khung Avatar Động', '👑', 'AU-79', 'Mythic', 'ATM', 175, '#FBBF24', '#EF4444', 'shimmer', 'vfx_rx_aqua_regia_gold_nova', 'Khung vàng ròng 24K điểm ngọc lửa đỏ quyền lực'],
  ['frame_end_portal_galaxy', 'Khung Cổng Không Gian End', 'Khung Avatar Động', '🌌', 'END VOID', 'Legendary', 'ELC', 1240, '#10B981', '#A855F7', 'spin', 'vfx_aur_end_void_cloak', 'Viền vũ trụ đen sâu điểm tinh tú xanh tím chuyển động'],
  ['frame_electro_shogun_arc', 'Khung Lôi Thần Hồ Quang', 'Khung Avatar Động', '⚡', 'SHOGUN', 'Legendary', 'ELC', 1220, '#C084FC', '#FFFFFF', 'pulse', 'vfx_cur_electro_arc_snap', 'Tia sét tím chạy vòng quanh viền khung liên tục'],
  ['frame_supernova_eclipse', 'Khung Nhật Thực Siêu Tân Tinh', 'Khung Avatar Động', '◉', 'ECLIPSE', 'Cosmic', 'ATM', 200, '#F97316', '#FDE047', 'spin', 'vfx_kil_supernova_chain', 'Vành nhật hoa bùng cháy quanh đĩa tối đầy ấn tượng'],
  ['frame_prismatic_118_spectrum', 'Khung Quang Phổ 118 Nguyên Tố', 'Khung Avatar Động', '🌈', '118 SPECTRUM', 'Cosmic', 'ATM', 230, '#F472B6', '#22D3EE', 'shimmer', 'vfx_cur_celestial_wish_chime', 'Khung đa sắc vạch quang phổ hiếm nhất toàn hệ thống'],

  // 16 Glowing Prestige Titles (title_*)
  ['title_alchemist_architect', 'Kiến Trúc Sư Giả Kim', 'Danh Hiệu Phát Sáng', '⚗️', 'KIẾN TRÚC SƯ GIẢ KIM', 'Common', 'ELC', 0, '#38BDF8', '#22D3EE', 'shimmer', 'vfx_cur_electron_orbit', 'Danh hiệu khởi đầu của nhà nghiên cứu nguyên tố ELEMENTA', true],
  ['title_nuclear_architect', 'Kiến Trúc Sư Hạt Nhân', 'Danh Hiệu Phát Sáng', '☢️', 'KIẾN TRÚC SƯ HẠT NHÂN', 'Cosmic', 'ATM', 180, '#A855F7', '#F97316', 'shimmer', 'vfx_rx_nuclear_fission_mushroom', 'Danh hiệu phát quang tím-cam cho bậc thầy năng lượng lò'],
  ['title_alchemy_grandmaster', 'Bậc Thầy Giả Kim Tối Thượng', 'Danh Hiệu Phát Sáng', '👑', 'BẬC THẦY GIẢ KIM', 'Cosmic', 'ATM', 195, '#FBBF24', '#38BDF8', 'shimmer', 'vfx_rx_aqua_regia_gold_nova', 'Danh hiệu chữ vàng hoàng kim lấp lánh mọi sảnh đấu'],
  ['title_periodic_destroyer', 'Kẻ Hủy Diệt Bảng Tuần Hoàn', 'Danh Hiệu Phát Sáng', '💥', 'HỦY DIỆT BẢNG TUẦN HOÀN', 'Mythic', 'ATM', 150, '#F97316', '#EF4444', 'pulse', 'vfx_rx_thermite_2500_rain', 'Danh hiệu rực lửa cho người thống trị chuỗi phản ứng'],
  ['title_kinetic_engineer', 'Tổng Công Trình Sư Create', 'Danh Hiệu Phát Sáng', '⚙️', 'CÔNG TRÌNH SƯ CREATE', 'Legendary', 'ELC', 1050, '#D97706', '#FBBF24', 'shimmer', 'vfx_cur_create_brass_cog', 'Danh hiệu ánh đồng thau của bậc thầy cơ khí động lực'],
  ['title_zero_kelvin_sovereign', 'Chúa Tể Không Tuyệt Đối 0K', 'Danh Hiệu Phát Sáng', '❄️', 'CHÚA TỂ 0 KELVIN', 'Legendary', 'ELC', 1020, '#7DD3FC', '#FFFFFF', 'shimmer', 'vfx_cur_cryo_frost_crystal', 'Danh hiệu phủ băng trắng phát quang lạnh giá'],
  ['title_aqua_regia_emperor', 'Hoàng Đế Nước Cường Toan', 'Danh Hiệu Phát Sáng', '🏆', 'HOÀNG ĐẾ CƯỜNG TOAN', 'Mythic', 'ATM', 160, '#FBBF24', '#EF4444', 'shimmer', 'vfx_rx_aqua_regia_gold_nova', 'Danh hiệu vinh danh người chinh phục phản ứng hòa tan Vàng'],
  ['title_supernova_duelist', 'Đấu Sĩ Siêu Tân Tinh', 'Danh Hiệu Phát Sáng', '🌠', 'ĐẤU SĨ SIÊU TÂN TINH', 'Epic', 'ELC', 740, '#FDE047', '#F97316', 'pulse', 'vfx_kil_supernova_chain', 'Danh hiệu tỏa tia sao dành cho cao thủ Đấu Bài TCG'],
  ['title_moba_elemental_god', 'Chiến Thần Đấu Trường MOBA', 'Danh Hiệu Phát Sáng', '⚔️', 'CHIẾN THẦN MOBA', 'Legendary', 'ELC', 1100, '#F43F5E', '#FBBF24', 'pulse', 'vfx_kil_crimson_slash_ko', 'Danh hiệu đỏ vàng uy dũng của người gánh đội MOBA'],
  ['title_draconic_keeper', 'Người Giữ Lõi Draconic', 'Danh Hiệu Phát Sáng', '🐉', 'NGƯỜI GIỮ LÕI DRACONIC', 'Mythic', 'ATM', 155, '#A855F7', '#F97316', 'shimmer', 'vfx_aur_draconic_portal_recall', 'Danh hiệu năng lượng rồng tối thượng'],
  ['title_thaumaturge_sage', 'Hiền Giả Cổ Ngữ Giả Kim', 'Danh Hiệu Phát Sáng', '📜', 'HIỀN GIẢ CỔ NGỮ', 'Epic', 'ELC', 760, '#C084FC', '#FBBF24', 'shimmer', 'vfx_cur_thaumcraft_rune_click', 'Danh hiệu cổ điển cho người sưu tầm trọn bộ phản ứng'],
  ['title_noble_immortal', 'Bất Tử Bát Tử 8 Electron', 'Danh Hiệu Phát Sáng', '🛡️', 'BẤT TỬ 8 ELECTRON', 'Rare', 'ELC', 480, '#818CF8', '#22D3EE', 'pulse', 'vfx_cur_sonar_hydrogen_wave', 'Danh hiệu dành cho bậc thầy phòng thủ nhóm VIIIA'],
  ['title_halogen_phantom', 'Bóng Ma Âm Điện Cực Đại', 'Danh Hiệu Phát Sáng', '☠️', 'BÓNG MA ÂM ĐIỆN', 'Rare', 'ELC', 490, '#84CC16', '#BEF264', 'pulse', 'vfx_cur_acid_corrosion_drop', 'Danh hiệu xanh phát quang của sát thủ nhóm VIIA'],
  ['title_organic_virtuoso', 'Nghệ Nhân Chuỗi Hữu Cơ', 'Danh Hiệu Phát Sáng', '⌬', 'NGHỆ NHÂN HỮU CƠ', 'Rare', 'ELC', 470, '#E879F9', '#C084FC', 'shimmer', 'vfx_cur_botania_mana_dust', 'Danh hiệu tím hồng dành cho chuyên gia hóa học Cacbon'],
  ['title_cern_antimatter_lord', 'Chỉ Huy Phản Vật Chất CERN', 'Danh Hiệu Phát Sáng', '🌌', 'CHỈ HUY PHẢN VẬT CHẤT', 'Cosmic', 'ATM', 210, '#F43F5E', '#22D3EE', 'shimmer', 'vfx_cur_celestial_wish_chime', 'Danh hiệu song sắc đỏ-lam hiếm bậc nhất hệ thống'],
  ['title_elementa_eternal_118', 'Huyền Thoại 118 Nguyên Tố', 'Danh Hiệu Phát Sáng', '✨', 'HUYỀN THOẠI 118 NGUYÊN TỐ', 'Cosmic', 'ATM', 240, '#FFFFFF', '#FBBF24', 'shimmer', 'vfx_cur_celestial_wish_chime', 'Danh hiệu đỉnh cao vĩnh cửu của thế giới ELEMENTA'],
];

export const PHASE2_ITEMS_EMOTES_54: readonly Phase2MiscCosmeticItem[] = RAW_ITEMS_EMOTES_54.map((r) => ({
  id: r[0],
  nameVi: r[1],
  kindVi: r[2],
  glyph: r[3],
  badgeTextVi: r[4],
  rarity: r[5],
  currency: r[6],
  price: r[7],
  accentHex: r[8],
  secondaryHex: r[9],
  animationStyle: r[10],
  previewVfxId: r[11],
  descVi: r[12],
  isFreeStarter: Boolean(r[13]),
}));
