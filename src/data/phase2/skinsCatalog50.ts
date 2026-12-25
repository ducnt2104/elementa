// src/data/phase2/skinsCatalog50.ts
// 54 Handcrafted Unique MOBA Hero & TCG Card Skins (Phase 2 — Part 3.1)
// Tiers: Thường -> Hiếm -> S+ (Sử Thi) -> SS (Huyền Thoại) -> SSS (Thần Thoại) -> Hữu Hạn Cosmic
// High-tier skins automatically bundle custom Skill VFX, Recall VFX & 3D Card Border VFX!

import type { VfxRarityTier } from '../../vfx/vfxTypes500';

export type SkinLineTag =
  | 'Giả Kim Tối Thượng'
  | 'Lò Phản Ứng Draconic'
  | 'Siêu Tân Tinh Cosmic'
  | 'Cơ Khí Create'
  | 'Chiến Giáp Plasma'
  | 'Vệ Thần Teyvat'
  | 'Khối Lập Phương Voxel'
  | 'Huyết Nguyệt & Băng Hạt';

export interface Phase2SkinItem {
  id: string;
  heroSymbol: string;
  heroNameVi: string;
  nameVi: string;
  kind: 'Skin Tướng MOBA' | 'Skin Lá Bài TCG 3D' | 'Combo Tướng + Thẻ 3D';
  skinLine: SkinLineTag;
  tierBadge: 'A' | 'S' | 'S+' | 'SS' | 'SSS' | 'Hữu Hạn';
  rarity: VfxRarityTier;
  currency: 'ELC' | 'ATM';
  price: number;
  accentHex: string;
  secondaryHex: string;
  skillVfxId: string;
  recallVfxId: string;
  cardBorderVfxId: string;
  descVi: string;
}

type SkinTuple = readonly [
  id: string,
  heroSymbol: string,
  heroNameVi: string,
  nameVi: string,
  kind: Phase2SkinItem['kind'],
  skinLine: SkinLineTag,
  tierBadge: Phase2SkinItem['tierBadge'],
  rarity: VfxRarityTier,
  currency: 'ELC' | 'ATM',
  price: number,
  accentHex: string,
  secondaryHex: string,
  skillVfxId: string,
  recallVfxId: string,
  cardBorderVfxId: string,
  descVi: string,
];

const RAW_SKINS_54: readonly SkinTuple[] = [
  ['skin_na_supernova_sss', 'Na', 'Natri', 'Natri Siêu Tân Tinh Bậc SSS', 'Combo Tướng + Thẻ 3D', 'Siêu Tân Tinh Cosmic', 'SSS', 'Mythic', 'ATM', 320, '#F97316', '#FDE047', 'vfx_rx_alkali_hydro_burst', 'vfx_aur_solar_flare_recall', 'vfx_crd_burning_ember_edge', 'Toàn bộ chiêu thức hóa thành vụ nổ sao lửa kèm hiệu ứng biến về mặt trời'],
  ['skin_au_celestial_archon', 'Au', 'Vàng Au-79', 'Hoàng Đế Giả Kim Teyvat', 'Combo Tướng + Thẻ 3D', 'Vệ Thần Teyvat', 'Hữu Hạn', 'Cosmic', 'ATM', 480, '#FBBF24', '#38BDF8', 'vfx_rx_aqua_regia_gold_nova', 'vfx_aur_celestial_wings_recall', 'vfx_crd_dragon_energy_border', 'Vương miện hoàng kim, cánh thiên thần và mưa bụi vàng 24K độc quyền'],
  ['skin_u235_draconic_overlord', 'U', 'Uranium-235', 'Chúa Tể Lò Draconic', 'Combo Tướng + Thẻ 3D', 'Lò Phản Ứng Draconic', 'Hữu Hạn', 'Cosmic', 'ATM', 460, '#A855F7', '#F97316', 'vfx_rx_nuclear_fission_mushroom', 'vfx_aur_draconic_portal_recall', 'vfx_crd_draconic_reactor_rim', 'Mang lõi lò phản ứng Draconic xoay 3D sau lưng và nấm plasma phân hạch'],
  ['skin_fe_create_clockwork_knight', 'Fe', 'Sắt Fe-26', 'Kỵ Sĩ Bánh Răng Create', 'Combo Tướng + Thẻ 3D', 'Cơ Khí Create', 'SS', 'Legendary', 'ELC', 1950, '#D97706', '#94A3B8', 'vfx_moba_create_sawblade_throw', 'vfx_aur_clockwork_elevator_recall', 'vfx_crd_create_brass_bevel', 'Chiến giáp đồng thau chạy động cơ hơi nước và lưỡi cưa bánh răng'],
  ['skin_na_plasma_vanguard', 'Na', 'Natri', 'Chiến Binh Pháo Plasma', 'Skin Tướng MOBA', 'Chiến Giáp Plasma', 'S+', 'Epic', 'ELC', 1400, '#22D3EE', '#F97316', 'vfx_moba_bangbang_plasma_cannon', 'vfx_aur_cyber_holo_recall', 'vfx_crd_neon_circuit_frame', 'Trang bị đại bác plasma tụ lực phong cách Bang Bang siêu ngầu'],
  ['skin_cl_phantom_acid', 'Cl', 'Clo Cl-17', 'Bóng Ma Khí Độc Huyết Nguyệt', 'Skin Tướng MOBA', 'Huyết Nguyệt & Băng Hạt', 'SS', 'Legendary', 'ELC', 1850, '#84CC16', '#A855F7', 'vfx_rx_chlorine_toxic_cyclone', 'vfx_aur_halogen_mist_shroud', 'vfx_crd_chlorine_vapor_rim', 'Mặt nạ phòng độc phát quang lục kèm cơn lốc khí Clo bào mòn'],
  ['skin_c_diamond_voxel_king', 'C', 'Carbon C-6', 'Vua Kim Cương Enchanted Voxel', 'Combo Tướng + Thẻ 3D', 'Khối Lập Phương Voxel', 'SSS', 'Mythic', 'ATM', 310, '#67E8F9', '#C084FC', 'vfx_moba_carbon_diamond_cage', 'vfx_aur_diamond_enchant_coat', 'vfx_crd_minecraft_enchant_foil', 'Giáp khối kim cương phủ ánh phù phép tím Minecraft lấp lánh'],
  ['skin_h_starlight_scout', 'H', 'Hiđro H-1', 'Sứ Giả Ánh Sao Nguyên Thủy', 'Skin Tướng MOBA', 'Vệ Thần Teyvat', 'S+', 'Epic', 'ELC', 1250, '#38BDF8', '#FEF08A', 'vfx_rx_hydrogen_oxygen_detonate', 'vfx_aur_star_constellation_ring', 'vfx_crd_starlight_constellation', 'Áo choàng chòm sao kéo dải ngân hà mini theo từng bước di chuyển'],
  ['skin_o_glacier_seraph', 'O', 'Oxi O-8', 'Thiên Sứ Dưỡng Khí Băng Tuyết', 'Skin Tướng MOBA', 'Huyết Nguyệt & Băng Hạt', 'SS', 'Legendary', 'ELC', 1750, '#7DD3FC', '#FFFFFF', 'vfx_moba_cryo_spire_erupt', 'vfx_aur_glacier_throne_recall', 'vfx_crd_frost_rime_edge', 'Đôi cánh tinh thể băng trong suốt cùng hào quang hồi sinh tuyết trắng'],
  ['skin_k_violet_thunder_archon', 'K', 'Kali K-19', 'Lôi Thần Ngọn Lửa Tím', 'Combo Tướng + Thẻ 3D', 'Vệ Thần Teyvat', 'SSS', 'Mythic', 'ATM', 340, '#C084FC', '#F97316', 'vfx_sum_genshin_electro_slash', 'vfx_aur_lightning_bolt_recall', 'vfx_crd_lightning_arc_frame', 'Tung nhất đao lôi điện tím rạch đôi không gian kèm nổ kiềm Kali'],
  ['skin_ag_blood_moon_assassin', 'Ag', 'Bạc Ag-47', 'Ảnh Sát Gương Bạc Huyết Nguyệt', 'Skin Tướng MOBA', 'Huyết Nguyệt & Băng Hạt', 'SS', 'Legendary', 'ELC', 1900, '#F43F5E', '#E2E8F0', 'vfx_moba_silver_reflect_parry', 'vfx_aur_crimson_moon_recall', 'vfx_crd_crimson_blood_border', 'Song đoản kiếm bạc phản chiếu ánh trăng đỏ và kết tủa AgCl'],
  ['skin_al_thermite_titan', 'Al', 'Nhôm Al-13', 'Cự Nhân Lò Luyện Nhiệt Nhôm', 'Combo Tướng + Thẻ 3D', 'Lò Phản Ứng Draconic', 'SS', 'Legendary', 'ELC', 2100, '#F97316', '#FFFFFF', 'vfx_rx_thermite_2500_rain', 'vfx_aur_thermite_ember_cloak', 'vfx_crd_lava_crack_glow', 'Thân giáp rực trắng 2500°C phun mưa tia lửa nung chảy giáp địch'],
  ['skin_cu_tesla_artillery', 'Cu', 'Đồng Cu-29', 'Pháo Đài Điện Từ Tesla', 'Skin Tướng MOBA', 'Chiến Giáp Plasma', 'S+', 'Epic', 'ELC', 1450, '#F97316', '#38BDF8', 'vfx_moba_copper_tesla_coil', 'vfx_aur_rocket_thruster_trail', 'vfx_crd_copper_oxidized_foil', 'Hai cuộn dây đồng phóng sét xanh dương mỗi lần đánh thường'],
  ['skin_he_celestial_sage', 'He', 'Heli He-2', 'Hiền Triết Khí Hiếm Bất Diệt', 'Skin Tướng MOBA', 'Giả Kim Tối Thượng', 'S+', 'Epic', 'ELC', 1350, '#818CF8', '#22D3EE', 'vfx_sum_noble_crystal_descent', 'vfx_aur_noble_octet_orbit', 'vfx_crd_noble_void_halo', 'Vòng 8 electron hoàn hảo chặn mọi hiệu ứng ăn mòn hóa học'],
  ['skin_ne_cyber_2099_runner', 'Ne', 'Neon Ne-10', 'Chiến Binh Neon Đô Thị 2099', 'Skin Tướng MOBA', 'Chiến Giáp Plasma', 'SS', 'Legendary', 'ELC', 1800, '#F43F5E', '#22D3EE', 'vfx_moba_neon_laser_prism', 'vfx_aur_neon_cyber_wings', 'vfx_crd_neon_circuit_frame', 'Đôi cánh ống đèn Neon hồng-lam rực sáng kèm tia khúc xạ laser'],
  ['skin_f_emerald_reaper', 'F', 'Flo F-9', 'Tử Thần Đoạt Electron', 'Combo Tướng + Thẻ 3D', 'Huyết Nguyệt & Băng Hạt', 'SSS', 'Mythic', 'ATM', 290, '#A3E635', '#10B981', 'vfx_rx_fluorine_water_ignition', 'vfx_aur_emerald_dragon_orbit', 'vfx_crd_emerald_jade_carving', 'Lưỡi hái năng lượng xanh lục có thể đốt cháy cả phân tử nước'],
  ['skin_hg_liquid_chrome_wraith', 'Hg', 'Thủy Ngân Hg-80', 'Ảo Ảnh Thủy Ngân Lỏng', 'Skin Tướng MOBA', 'Giả Kim Tối Thượng', 'SS', 'Legendary', 'ELC', 1950, '#E2E8F0', '#38BDF8', 'vfx_moba_mercury_mirror_clone', 'vfx_aur_mercury_liquid_orbit', 'vfx_crd_mercury_chrome_foil', 'Cơ thể kim loại lỏng bóng gương phân thân đánh lừa đối thủ'],
  ['skin_pt_imperial_catalyst', 'Pt', 'Bạch Kim Pt-78', 'Nữ Hoàng Xúc Tác Bạch Kim', 'Combo Tướng + Thẻ 3D', 'Giả Kim Tối Thượng', 'SSS', 'Mythic', 'ATM', 330, '#F8FAFC', '#38BDF8', 'vfx_sum_platinum_catalyst_halo', 'vfx_aur_sss_imperial_halo', 'vfx_crd_platinum_star_emboss', 'Áo giáp bạch kim khảm tinh thể giảm năng lượng kích hoạt chuỗi'],
  ['skin_s_volcano_archmage', 'S', 'Lưu Huỳnh S-16', 'Đại Pháp Sư Dung Nham Lưu Huỳnh', 'Skin Tướng MOBA', 'Khối Lập Phương Voxel', 'S+', 'Epic', 'ELC', 1380, '#EAB308', '#3B82F6', 'vfx_rx_sulfur_blue_inferno', 'vfx_aur_molten_footprint', 'vfx_crd_sulfur_golden_crystal', 'Vương miện S₈ rực ngọn lửa xanh lam kỳ dị của lưu huỳnh cháy'],
  ['skin_ca_marble_colossus', 'Ca', 'Canxi Ca-20', 'Cự Tượng Đá Vôi Thần Điện', 'Skin Tướng MOBA', 'Vệ Thần Teyvat', 'S', 'Rare', 'ELC', 980, '#F8FAFC', '#FBBF24', 'vfx_sum_genshin_geo_meteor', 'vfx_aur_beacon_haste_ring', 'vfx_crd_gold_leaf_emboss', 'Bộ giáp đá cẩm thạch trắng viền vàng cổ đại chống chịu cực cao'],
  ['skin_mg_solar_flash_valkyrie', 'Mg', 'Magiê Mg-12', 'Nữ Chiến Thần Ánh Chớp Magiê', 'Skin Tướng MOBA', 'Siêu Tân Tinh Cosmic', 'S+', 'Epic', 'ELC', 1420, '#FEF08A', '#F59E0B', 'vfx_rx_magnesium_flashbang', 'vfx_aur_solar_flare_recall', 'vfx_crd_solar_flare_crown', 'Đòn đánh phát ánh sáng trắng cực đại làm lóa mắt toàn đội hình địch'],
  ['skin_zn_galvani_engineer', 'Zn', 'Kẽm Zn-30', 'Kỹ Sư Điện Cực Galvani', 'Skin Tướng MOBA', 'Cơ Khí Create', 'S', 'Rare', 'ELC', 960, '#38BDF8', '#D97706', 'vfx_rx_galvani_zinc_copper', 'vfx_aur_clockwork_elevator_recall', 'vfx_crd_create_brass_bevel', 'Đeo bộ pin điện hóa sau lưng phóng dòng electron liên tục'],
  ['skin_ti_mecha_interceptor', 'Ti', 'Titan Ti-22', 'Chiến Cơ Đánh Chặn Titan', 'Combo Tướng + Thẻ 3D', 'Chiến Giáp Plasma', 'SS', 'Legendary', 'ELC', 2050, '#CBD5E1', '#38BDF8', 'vfx_sum_titanium_wing_unfold', 'vfx_aur_titanium_jet_recall', 'vfx_crd_titanium_brushed_metal', 'Đôi cánh hợp kim Titan mở rộng kèm động cơ phản lực siêu thanh'],
  ['skin_co_magnetic_paladin', 'Co', 'Coban Co-27', 'Thánh Kỵ Sĩ Lam Ngọc Coban', 'Skin Tướng MOBA', 'Giả Kim Tối Thượng', 'S+', 'Epic', 'ELC', 1480, '#2563EB', '#60A5FA', 'vfx_sum_cobalt_magnet_storm', 'vfx_aur_cobalt_magnetic_halo', 'vfx_crd_cobalt_sapphire_gloss', 'Giáp xanh Coban phát từ trường kéo hút mục tiêu vào tầm công kích'],
  ['skin_cs_quantum_emperor', 'Cs', 'Xesi Cs-55', 'Đế Vương Đồng Hồ Nguyên Tử', 'Combo Tướng + Thẻ 3D', 'Siêu Tân Tinh Cosmic', 'Hữu Hạn', 'Cosmic', 'ATM', 450, '#A855F7', '#38BDF8', 'vfx_rx_cesium_glass_shatter', 'vfx_aur_blackhole_fold_recall', 'vfx_crd_infinity_singularity_foil', 'Điều khiển nhịp dao động 9 tỷ Hz của nguyên tử Xesi ngừng đọng thời gian'],
  ['skin_ra_luminous_oracle', 'Ra', 'Rađi Ra-88', 'Tiên Tri Lân Quang Phòng Lab', 'Skin Tướng MOBA', 'Lò Phản Ứng Draconic', 'S+', 'Epic', 'ELC', 1520, '#A3E635', '#4ADE80', 'vfx_moba_radiation_pierce_beam', 'vfx_aur_radium_glow_trail', 'vfx_crd_uranium_geiger_rim', 'Áo choàng phát sáng dạ quang cổ điển bắn tia bức xạ xuyên giáp'],
  ['skin_pu_singularity_warden', 'Pu', 'Plutonium Pu-94', 'Giám Ngục Hạt Nhân Plutonium', 'Combo Tướng + Thẻ 3D', 'Lò Phản Ứng Draconic', 'SSS', 'Mythic', 'ATM', 350, '#F43F5E', '#A855F7', 'vfx_rx_plasma_tokamak_ring', 'vfx_aur_draconic_portal_recall', 'vfx_crd_draconic_reactor_rim', 'Mang hai vòng lò Tokamak quay ngược chiều giải phóng sát thương chuẩn'],
  ['skin_li_ion_cyber_striker', 'Li', 'Liti Li-3', 'Sát Thủ Pin Ion Siêu Tốc', 'Skin Tướng MOBA', 'Chiến Giáp Plasma', 'S', 'Rare', 'ELC', 920, '#22D3EE', '#FACC15', 'vfx_moba_nitro_boost_dash', 'vfx_aur_electro_trail_boots', 'vfx_crd_cyber_holo_grid', 'Bộ giáp siêu nhẹ tích tụ điện thế chuẩn -3.04V lướt chớp nhoáng'],
  ['skin_n_triple_bond_shogun', 'N', 'Nitơ N-7', 'Tướng Quân Liên Kết Ba N≡N', 'Skin Tướng MOBA', 'Vệ Thần Teyvat', 'SS', 'Legendary', 'ELC', 1880, '#14B8A6', '#BAE6FD', 'vfx_rx_liquid_nitrogen_freeze', 'vfx_aur_sakura_portal_recall', 'vfx_crd_frost_rime_edge', 'Thanh trường đao băng Nitơ Lỏng -196°C chém đông cứng mặt đất'],
  ['skin_cr_prism_sentinel', 'Cr', 'Crom Cr-24', 'Vệ Binh Đa Sắc Crom', 'Skin Tướng MOBA', 'Giả Kim Tối Thượng', 'S+', 'Epic', 'ELC', 1360, '#F472B6', '#38BDF8', 'vfx_rx_dichromate_volcano', 'vfx_aur_rainbow_prism_step', 'vfx_crd_quantum_prism_rainbow', 'Bộ giáp đổi màu liên hoàn theo số oxi hóa từ +2, +3 tới +6'],
  ['skin_mn_catalyst_alchemist', 'Mn', 'Mangan Mn-25', 'Đại Giả Kim Thuốc Tím KMnO₄', 'Skin Tướng MOBA', 'Giả Kim Tối Thượng', 'S+', 'Epic', 'ELC', 1420, '#9333EA', '#E879F9', 'vfx_rx_kmno4_violet_oxidation', 'vfx_aur_thaumcraft_ward_ring', 'vfx_crd_thaumcraft_rune_border', 'Vung gậy tinh thể tím tạo xoáy oxi hóa xóa sạch giáp mục tiêu'],
  ['skin_si_silicon_architect', 'Si', 'Silic Si-14', 'Kiến Trúc Sư Vi Mạch Bán Dẫn', 'Skin Tướng MOBA', 'Chiến Giáp Plasma', 'S', 'Rare', 'ELC', 990, '#38BDF8', '#0EA5E9', 'vfx_rx_silicon_wafer_laser', 'vfx_aur_cyber_holo_recall', 'vfx_crd_plasma_scan_foil', 'Áo giáp làm từ đĩa đơn tinh thể Silic phản chiếu tia laser mạch'],
  ['skin_p_white_flame_phantom', 'P', 'Phốt Pho P-15', 'U Linh Lửa Ma Trơi', 'Skin Tướng MOBA', 'Huyết Nguyệt & Băng Hạt', 'S', 'Rare', 'ELC', 1020, '#ECFCCB', '#84CC16', 'vfx_rx_phosphorus_white_flare', 'vfx_aur_acid_dripping_aura', 'vfx_crd_sculk_vein_pulse', 'Tỏa làn lửa lập lòe tự cháy bao quanh tạo vẻ bí ẩn rợn ngợp'],
  ['skin_i_amethyst_mystic', 'I', 'Iot I-53', 'Pháp Sư Thăng Hoa Thạch Anh', 'Skin Tướng MOBA', 'Khối Lập Phương Voxel', 'S+', 'Epic', 'ELC', 1340, '#C084FC', '#D946EF', 'vfx_rx_iodine_violet_sublime', 'vfx_aur_amethyst_chime_orbit', 'vfx_crd_amethyst_crystal_corners', 'Tinh thể thạch anh tím bay xoay kèm làn khói thăng hoa huyền ảo'],
  ['skin_br_crimson_alchemist', 'Br', 'Brom Br-35', 'Huyết Giả Kim Halogen', 'Skin Tướng MOBA', 'Huyết Nguyệt & Băng Hạt', 'S', 'Rare', 'ELC', 980, '#B91C1C', '#FB923C', 'vfx_rx_copper_nitric_brown_fume', 'vfx_aur_crimson_moon_recall', 'vfx_crd_crimson_blood_border', 'Dung dịch Brom đỏ nâu đậm đặc hóa thành luồng sóng ăn mòn'],
  ['skin_ba_emerald_firework', 'Ba', 'Bari Ba-56', 'Nghệ Nhân Pháo Hoa Lục Bảo', 'Skin Tướng MOBA', 'Vệ Thần Teyvat', 'S', 'Rare', 'ELC', 950, '#10B981', '#6EE7B7', 'vfx_rx_baso4_white_fortress', 'vfx_aur_botania_flower_step', 'vfx_crd_botania_livingwood_trim', 'Chiêu thức nở pháo hoa xanh lục bảo kết hợp tường kết tủa BaSO₄'],
  ['skin_sr_ruby_pyromancer', 'Sr', 'Stronti Sr-38', 'Hỏa Sư Pháo Sáng Hồng Ngọc', 'Skin Tướng MOBA', 'Vệ Thần Teyvat', 'S', 'Rare', 'ELC', 950, '#F43F5E', '#FB7185', 'vfx_moba_genshin_pyro_wheel', 'vfx_aur_phoenix_ash_recall', 'vfx_crd_phoenix_flame_foil', 'Vòng lửa đỏ thẫm Stronti quay rực rỡ quanh pháp trượng'],
  ['skin_xe_ion_thruster_ace', 'Xe', 'Xenon Xe-54', 'Phi Công Động Cơ Ion Vũ Trụ', 'Skin Tướng MOBA', 'Siêu Tân Tinh Cosmic', 'SS', 'Legendary', 'ELC', 1920, '#38BDF8', '#E0F2FE', 'vfx_moba_bangbang_rail_pierce', 'vfx_aur_quantum_pillar_recall', 'vfx_crd_galaxy_depth_window', 'Trang bị động cơ ion khí Xenon phát sáng lam như tàu vũ trụ thật'],
  ['skin_ar_violet_aegis', 'Ar', 'Argon Ar-18', 'Hộ Vệ Hồ Quang Argon', 'Skin Tướng MOBA', 'Chiến Giáp Plasma', 'S', 'Rare', 'ELC', 890, '#818CF8', '#C084FC', 'vfx_moba_hex_shield_shatter', 'vfx_aur_plasma_shield_halo', 'vfx_crd_noble_void_halo', 'Khiên khí trơ Argon bảo vệ đồng đội khỏi mọi phản ứng oxi hóa'],
  ['skin_kr_krypton_laser', 'Kr', 'Krypton Kr-36', 'Xạ Thủ Laser Krypton', 'Skin Tướng MOBA', 'Chiến Giáp Plasma', 'S+', 'Epic', 'ELC', 1460, '#22D3EE', '#A855F7', 'vfx_sum_laser_cage_protocol', 'vfx_aur_cyber_holo_recall', 'vfx_crd_cyber_holo_grid', 'Khẩu súng quang phổ bắn chùm tia bước sóng chuẩn đo mét'],
  // 14 Dedicated 3D Card Alternate Art & Full-Foil Skins (TCG Showcase)
  ['skin_card_h2o_celestial_dragon', 'H₂O', 'Thủy Long H₂O', 'Thủy Long Thiên Hà (3D Pop-Out)', 'Skin Lá Bài TCG 3D', 'Vệ Thần Teyvat', 'SSS', 'Mythic', 'ATM', 260, '#38BDF8', '#FFFFFF', 'vfx_sum_genshin_hydro_tide', 'vfx_aur_quantum_pillar_recall', 'vfx_crd_3d_popout_projection', 'Rồng nước 104.5° nổi bật khỏi khung thẻ 3D cùng bọt ánh sao'],
  ['skin_card_nacl_diamond_lattice', 'NaCl', 'Tinh Thể NaCl', 'Pháo Đài Muối Pha Lê (Royal Foil)', 'Skin Lá Bài TCG 3D', 'Khối Lập Phương Voxel', 'SS', 'Legendary', 'ELC', 1550, '#22D3EE', '#FBBF24', 'vfx_rx_electrolysis_arc_storm', 'vfx_aur_voxel_footprint', 'vfx_crd_royal_gold_finish', 'Mạng lập phương tâm diện phát sáng lấp lánh dưới lớp phủ Royal Foil'],
  ['skin_card_h2so4_obsidian_king', 'H₂SO₄', 'Axit Sunfuric', 'Vua Axit Hắc Diện Thạch', 'Skin Lá Bài TCG 3D', 'Lò Phản Ứng Draconic', 'SSS', 'Mythic', 'ATM', 280, '#9333EA', '#EAB308', 'vfx_sum_sulfuric_throne_boil', 'vfx_aur_draconic_portal_recall', 'vfx_crd_obsidian_rune_gloss', 'Bình axit hắc diện khắc cổ ngữ sôi trào năng lượng ăn mòn'],
  ['skin_card_hno3_crimson_empress', 'HNO₃', 'Axit Nitric', 'Nữ Hoàng Oxi Hóa Huyết Nguyệt', 'Skin Lá Bài TCG 3D', 'Huyết Nguyệt & Băng Hạt', 'SS', 'Legendary', 'ELC', 1680, '#F43F5E', '#A855F7', 'vfx_rx_copper_nitric_brown_fume', 'vfx_aur_crimson_moon_recall', 'vfx_crd_crimson_blood_border', 'Khung đỏ hoàng gia rực ánh oxi hóa số +5'],
  ['skin_card_nh3_botania_bloom', 'NH₃', 'Amoniac NH₃', 'Đóa Hoa Haber-Bosch Botania', 'Skin Lá Bài TCG 3D', 'Khối Lập Phương Voxel', 'S+', 'Epic', 'ELC', 1240, '#2DD4BF', '#34D399', 'vfx_rx_haber_bosch_pressure', 'vfx_aur_botania_flower_step', 'vfx_crd_botania_livingwood_trim', 'Kim tự tháp phân tử NH₃ nở sáng trên nền hoa mana Botania'],
  ['skin_card_c6h6_astral_ring', 'C₆H₆', 'Vòng Benzen', 'Ấn Tinh Tú Benzen Vũ Trụ', 'Skin Lá Bài TCG 3D', 'Siêu Tân Tinh Cosmic', 'SS', 'Legendary', 'ELC', 1620, '#E879F9', '#FDE047', 'vfx_sum_benzene_astral_seal', 'vfx_aur_benzene_halo_crown', 'vfx_crd_galaxy_depth_window', 'Liên kết π cộng hưởng xoay trong cửa sổ thiên hà sâu thẳm'],
  ['skin_card_fe2o3_nether_behemoth', 'Fe₂O₃', 'Oxit Sắt III', 'Cự Thần Rỉ Sét Nham Thạch Nether', 'Skin Lá Bài TCG 3D', 'Khối Lập Phương Voxel', 'S+', 'Epic', 'ELC', 1280, '#EA580C', '#FACC15', 'vfx_sum_nether_pillar_rise', 'vfx_aur_molten_footprint', 'vfx_crd_lava_crack_glow', 'Lớp giáp oxit nứt rực dung nham sẵn sàng kích hoạt Nhiệt Nhôm'],
  ['skin_card_agcl_glacier_seal', 'AgCl', 'Kết Tủa AgCl↓', 'Phong Ấn Băng Hà Vĩnh Cửu', 'Skin Lá Bài TCG 3D', 'Huyết Nguyệt & Băng Hạt', 'S+', 'Epic', 'ELC', 1220, '#BAE6FD', '#0284C7', 'vfx_rx_agcl_frost_precipitate', 'vfx_aur_frost_footprint', 'vfx_crd_frost_rime_edge', 'Mảnh tinh thể băng khóa cứng ô bài đối thủ với ánh sáng lạnh'],
  ['skin_card_diamond_link4_cosmic', 'C-Link4', 'Kim Cương Tứ Diện', 'Trái Tim Kim Cương Vũ Trụ', 'Skin Lá Bài TCG 3D', 'Siêu Tân Tinh Cosmic', 'Hữu Hạn', 'Cosmic', 'ATM', 420, '#67E8F9', '#F472B6', 'vfx_sum_diamond_lattice_forge', 'vfx_aur_bifrost_archon_recall', 'vfx_crd_prismatic_holo_foil', 'Tứ diện kim cương phản xạ cầu vồng với 4 mũi tên Link phát quang'],
  ['skin_card_thermite_phoenix', '2500°C', 'Lò Nhiệt 2500°C', 'Hỏa Phượng Hoàng Nhiệt Nhôm', 'Skin Lá Bài TCG 3D', 'Giả Kim Tối Thượng', 'SSS', 'Mythic', 'ATM', 270, '#F97316', '#FEF08A', 'vfx_rx_thermite_2500_rain', 'vfx_aur_phoenix_ash_recall', 'vfx_crd_phoenix_flame_foil', 'Thẻ điều kiện 2500°C phiên bản Phượng Hoàng cháy rực viền vàng'],
  ['skin_card_electrolysis_create', '⚡ĐP', 'Điện Phân Nóng Chảy', 'Máy Phát Điện Bánh Răng Create', 'Skin Lá Bài TCG 3D', 'Cơ Khí Create', 'S+', 'Epic', 'ELC', 1320, '#38BDF8', '#D97706', 'vfx_rx_electrolysis_arc_storm', 'vfx_aur_clockwork_elevator_recall', 'vfx_crd_create_brass_bevel', 'Minh họa cơ khí đồng phóng hồ quang điện cực tách muối NaCl'],
  ['skin_card_uv_solar_prism', '☀️UV', 'Chiếu Tia UV', 'Lăng Kính Nhật Quang Teyvat', 'Skin Lá Bài TCG 3D', 'Vệ Thần Teyvat', 'S+', 'Epic', 'ELC', 1280, '#C084FC', '#FDE047', 'vfx_sum_solar_prism_symphony', 'vfx_aur_celestial_wings_recall', 'vfx_crd_celestial_gold_filigree', 'Chùm tia tử ngoại tách quang phổ hoàng kim kích hoạt phản ứng thế'],
  ['skin_card_catalyst_thaumcraft', '🧪XT', 'Xúc Tác Fe/MnO₂', 'Vòng Cổ Ngữ Xúc Tác Thaumcraft', 'Skin Lá Bài TCG 3D', 'Khối Lập Phương Voxel', 'SS', 'Legendary', 'ELC', 1640, '#10B981', '#A855F7', 'vfx_sum_thaumcraft_triple_circle', 'vfx_aur_thaumcraft_ward_ring', 'vfx_crd_thaumcraft_rune_border', 'Ba tầng cổ ngữ xoay rực sáng hạ thấp năng lượng hoạt hóa'],
  ['skin_card_antimatter_genesis', 'e⁺/e⁻', 'Phản Vật Chất', 'Kỳ Dị Khởi Nguyên (Cosmic 1/1)', 'Combo Tướng + Thẻ 3D', 'Siêu Tân Tinh Cosmic', 'Hữu Hạn', 'Cosmic', 'ATM', 520, '#FFFFFF', '#F43F5E', 'vfx_rx_antimatter_annihilation', 'vfx_aur_blackhole_fold_recall', 'vfx_crd_infinity_singularity_foil', 'Tuyệt phẩm bậc Hữu Hạn tối thượng với hiệu ứng hủy diệt tia Gamma'],
];

export const PHASE2_SKINS_54: readonly Phase2SkinItem[] = RAW_SKINS_54.map((r) => ({
  id: r[0],
  heroSymbol: r[1],
  heroNameVi: r[2],
  nameVi: r[3],
  kind: r[4],
  skinLine: r[5],
  tierBadge: r[6],
  rarity: r[7],
  currency: r[8],
  price: r[9],
  accentHex: r[10],
  secondaryHex: r[11],
  skillVfxId: r[12],
  recallVfxId: r[13],
  cardBorderVfxId: r[14],
  descVi: r[15],
}));
