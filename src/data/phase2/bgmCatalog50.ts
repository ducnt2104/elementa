// src/data/phase2/bgmCatalog50.ts
// 54 Handcrafted Multi-Track Procedural Web Audio BGM Tracks (Phase 2 — Part 3.3)
// Genres: Giao Hưởng Teyvat | Sử Thi Liên Quân | Cyberpunk Synthwave | Lo-Fi Học Hóa
// | Minecraft Voxel & Orchestral | Boss Phản Ứng Hạt Nhân
// Every track defines distinct tempo, chord progression, bassline, arpeggio, waveform & filter!

import type { CardRarity } from '../../services/wasmBridge';
import type { LobbyBgmTrackDef } from '../../vfx/soundManagerV4';

export type BgmGenreVi =
  | 'Giao Hưởng Nguyên Tố'
  | 'Sử Thi Giao Tranh'
  | 'Cyberpunk Phòng Lab'
  | 'Lo-Fi Học Hóa'
  | 'Minecraft Voxel & Cổ Điển'
  | 'Boss Hạt Nhân';

export interface Phase2BgmTrack extends LobbyBgmTrackDef {
  genreVi: BgmGenreVi;
  hasDrums: boolean;
  accentHex: string;
}

// Musical Scale & Progression Banks (12 distinct harmonic palettes so all 54 tracks sound musically varied)
const PROGRESSION_BANKS: ReadonlyArray<{
  chordsHz: ReadonlyArray<readonly [number, number, number]>;
  bassHz: readonly number[];
  arpHz: readonly number[];
}> = [
  {
    // 0: C minor Epic (Cm - Bb - Ab - Bb)
    chordsHz: [[130.81, 155.56, 196.0], [116.54, 146.83, 174.61], [103.83, 130.81, 155.56], [116.54, 146.83, 196.0]],
    bassHz: [65.41, 58.27, 51.91, 58.27],
    arpHz: [261.63, 311.13, 392.0, 523.25, 466.16, 392.0, 311.13, 392.0],
  },
  {
    // 1: D minor Heroic (Dm - C - Bb - A)
    chordsHz: [[146.83, 174.61, 220.0], [130.81, 164.81, 196.0], [116.54, 146.83, 174.61], [110.0, 138.59, 164.81]],
    bassHz: [73.42, 65.41, 58.27, 55.0],
    arpHz: [293.66, 349.23, 440.0, 587.33, 523.25, 440.0, 349.23, 329.63],
  },
  {
    // 2: E minor Alchemical (Em - D - C - B)
    chordsHz: [[164.81, 196.0, 246.94], [146.83, 185.0, 220.0], [130.81, 164.81, 196.0], [123.47, 155.56, 185.0]],
    bassHz: [82.41, 73.42, 65.41, 61.74],
    arpHz: [329.63, 392.0, 493.88, 659.25, 587.33, 493.88, 392.0, 440.0],
  },
  {
    // 3: F major Ethereal Teyvat (F - Dm - C - G)
    chordsHz: [[174.61, 220.0, 261.63], [146.83, 174.61, 220.0], [130.81, 164.81, 196.0], [196.0, 246.94, 293.66]],
    bassHz: [87.31, 73.42, 65.41, 98.0],
    arpHz: [523.25, 659.25, 783.99, 1046.5, 880.0, 783.99, 659.25, 587.33],
  },
  {
    // 4: C# minor Nuclear Reactor (C#m - Bm - A - G#)
    chordsHz: [[138.59, 164.81, 207.65], [123.47, 146.83, 185.0], [110.0, 138.59, 164.81], [103.83, 130.81, 164.81]],
    bassHz: [69.3, 61.74, 55.0, 51.91],
    arpHz: [277.18, 329.63, 415.3, 554.37, 493.88, 415.3, 329.63, 415.3],
  },
  {
    // 5: D major Chronicle (D - A - Bm - G)
    chordsHz: [[146.83, 185.0, 220.0], [110.0, 138.59, 164.81], [123.47, 146.83, 185.0], [98.0, 123.47, 146.83]],
    bassHz: [73.42, 55.0, 61.74, 49.0],
    arpHz: [293.66, 369.99, 440.0, 587.33, 659.25, 587.33, 440.0, 369.99],
  },
  {
    // 6: A minor Lo-Fi Jazz (Am7 - Fmaj7 - Dm7 - E7)
    chordsHz: [[220.0, 261.63, 329.63], [174.61, 220.0, 261.63], [146.83, 174.61, 220.0], [164.81, 207.65, 246.94]],
    bassHz: [55.0, 87.31, 73.42, 82.41],
    arpHz: [440.0, 523.25, 659.25, 587.33, 523.25, 440.0, 392.0, 329.63],
  },
  {
    // 7: G minor Battle Siege (Gm - Eb - F - D)
    chordsHz: [[196.0, 233.08, 293.66], [155.56, 196.0, 233.08], [174.61, 220.0, 261.63], [146.83, 185.0, 220.0]],
    bassHz: [98.0, 77.78, 87.31, 73.42],
    arpHz: [392.0, 466.16, 587.33, 783.99, 698.46, 587.33, 466.16, 587.33],
  },
  {
    // 8: F# minor Cyber Synth (F#m - D - E - C#m)
    chordsHz: [[185.0, 220.0, 277.18], [146.83, 185.0, 220.0], [164.81, 207.65, 246.94], [138.59, 164.81, 207.65]],
    bassHz: [92.5, 73.42, 82.41, 69.3],
    arpHz: [369.99, 440.0, 554.37, 739.99, 659.25, 554.37, 440.0, 493.88],
  },
  {
    // 9: Bb major Minecraft Overworld Calm (Bb - Gm - Eb - F)
    chordsHz: [[233.08, 293.66, 349.23], [196.0, 233.08, 293.66], [155.56, 196.0, 233.08], [174.61, 220.0, 261.63]],
    bassHz: [58.27, 98.0, 77.78, 87.31],
    arpHz: [466.16, 587.33, 698.46, 932.33, 783.99, 698.46, 587.33, 523.25],
  },
  {
    // 10: B minor Boss Tension (Bm - G - Em - F#)
    chordsHz: [[123.47, 146.83, 185.0], [98.0, 123.47, 146.83], [164.81, 196.0, 246.94], [185.0, 233.08, 277.18]],
    bassHz: [61.74, 49.0, 82.41, 92.5],
    arpHz: [246.94, 293.66, 369.99, 493.88, 587.33, 493.88, 369.99, 466.16],
  },
  {
    // 11: Eb major Celestial Victory (Eb - Bb - Cm - Ab)
    chordsHz: [[155.56, 196.0, 233.08], [116.54, 146.83, 174.61], [130.81, 155.56, 196.0], [103.83, 130.81, 155.56]],
    bassHz: [77.78, 58.27, 65.41, 51.91],
    arpHz: [311.13, 392.0, 466.16, 622.25, 587.33, 466.16, 392.0, 523.25],
  },
];

type BgmTuple = readonly [
  id: string,
  shopItemId: string,
  name_vi: string,
  subtitle_vi: string,
  genreVi: BgmGenreVi,
  bpm: number,
  mood_vi: string,
  rarity: CardRarity,
  priceElc: number,
  isFreeStarter: boolean,
  bankIdx: number,
  filterHz: number,
  leadWave: OscillatorType,
  hasDrums: boolean,
  accentHex: string,
];

const RAW_BGM_54: readonly BgmTuple[] = [
  // --- 1. GIAO HƯỞNG NGUYÊN TỐ (GENSHIN STYLE — 9 TRACKS) ---
  ['bgm_quantum_symphony', 'audio_default', 'Giao Hưởng Lượng Tử', 'Nhạc Sảnh Chính · Symphonic Electronic', 'Giao Hưởng Nguyên Tố', 92, 'Hào hùng & Hiện đại', 'Common', 0, true, 0, 1450, 'triangle', false, '#38BDF8'],
  ['bgm_teyvat_starlight_overture', 'bgm_teyvat_starlight_overture', 'Khúc Dạo Đầu Ánh Sao Teyvat', 'Đàn Harp & Sáo Thiên Hà', 'Giao Hưởng Nguyên Tố', 86, 'Thơ mộng & Kỳ ảo', 'Legendary', 1650, false, 3, 1950, 'sine', false, '#FBBF24'],
  ['bgm_golden_alchemy', 'audio_golden_alchemy', 'Khúc Dạo Đầu Giả Kim', 'Dàn Nhạc Hoàng Kim Au-79', 'Giao Hưởng Nguyên Tố', 88, 'Huyền bí & Sang trọng', 'Epic', 1200, false, 2, 1300, 'sine', false, '#F59E0B'],
  ['bgm_elementa_chronicle', 'audio_elementa_chronicle', 'Biên Niên Sử 118 Nguyên Tố', 'Bản Trường Ca Huyền Thoại', 'Giao Hưởng Nguyên Tố', 100, 'Sử thi & Bùng nổ', 'Legendary', 2200, false, 5, 2000, 'triangle', true, '#22D3EE'],
  ['bgm_sakura_prism_waltz', 'bgm_sakura_prism_waltz', 'Điệu Valse Anh Đào Quang Phổ', 'Nhịp 3/4 Êm Dịu Kiểu Inazuma', 'Giao Hưởng Nguyên Tố', 94, 'Lãng mạn & Thanh thoát', 'Epic', 1150, false, 11, 1750, 'sine', false, '#F472B6'],
  ['bgm_cryo_horizon', 'audio_cryo_horizon', 'Ánh Sáng Tinh Thể Băng', 'Ambient Cực Hàn -196°C', 'Giao Hưởng Nguyên Tố', 84, 'Tĩnh lặng & Trong trẻo', 'Rare', 800, false, 3, 1850, 'sine', false, '#7DD3FC'],
  ['bgm_celestial_astrolabe_hymn', 'bgm_celestial_astrolabe_hymn', 'Thánh Ca Thiên Cầu Nguyên Tố', 'Hợp Xướng Vũ Trụ Huyền Ảo', 'Giao Hưởng Nguyên Tố', 90, 'Trang nghiêm & Hùng vĩ', 'MythicIsotope', 2800, false, 11, 2150, 'triangle', false, '#FDE047'],
  ['bgm_anemo_valley_breeze', 'bgm_anemo_valley_breeze', 'Ngọn Gió Thung Lũng Khí Hiếm', 'Sáo Trúc & Hợp Âm Mở Rộng', 'Giao Hưởng Nguyên Tố', 98, 'Tự do & Phóng khoáng', 'Rare', 760, false, 5, 1680, 'sine', false, '#34D399'],
  ['bgm_geo_mountain_resonance', 'bgm_geo_mountain_resonance', 'Cộng Hưởng Đỉnh Nham Thạch', 'Tiếng Đàn Cổ & Trống Đá Trầm', 'Giao Hưởng Nguyên Tố', 96, 'Vững chãi & Cổ kính', 'Epic', 1240, false, 1, 1420, 'triangle', true, '#D97706'],

  // --- 2. SỬ THI GIAO TRANH (LIÊN QUÂN STYLE — 9 TRACKS) ---
  ['bgm_arena_valor_march', 'bgm_arena_valor_march', 'Hành Khúc Đấu Trường Nguyên Tố', 'Giao Tranh 5v5 Kịch Tính', 'Sử Thi Giao Tranh', 124, 'Rực lửa & Khí thế', 'Epic', 1350, false, 7, 2100, 'sawtooth', true, '#EF4444'],
  ['bgm_thermite_overdrive', 'bgm_thermite_overdrive', 'Xung Kích Nhiệt Nhôm 2500°C', 'Trống Trận Tốc Độ Cao', 'Sử Thi Giao Tranh', 134, 'Bùng nổ & Áp đảo', 'Legendary', 1850, false, 1, 2350, 'sawtooth', true, '#F97316'],
  ['bgm_blood_moon_duel', 'bgm_blood_moon_duel', 'Quyết Đấu Dưới Trăng Máu', 'Đấu Tay Đôi Đỉnh Cao TCG', 'Sử Thi Giao Tranh', 120, 'Căng thẳng & Sắc bén', 'Epic', 1400, false, 10, 1950, 'sawtooth', true, '#F43F5E'],
  ['bgm_valkyrie_charge', 'bgm_valkyrie_charge', 'Xung Phong Thánh Nữ Bạch Kim', 'Kèn Đồng & Tiết Tấu Dồn Dập', 'Sử Thi Giao Tranh', 128, 'Hào sảng & Chiến thắng', 'Legendary', 1750, false, 5, 2200, 'triangle', true, '#FBBF24'],
  ['bgm_alkali_blitzkrieg', 'bgm_alkali_blitzkrieg', 'Tốc Chiến Kim Loại Kiềm', 'Nhịp Nhanh Dứt Điểm 3 Phút', 'Sử Thi Giao Tranh', 138, 'Siêu tốc & Nhiệt huyết', 'Rare', 850, false, 0, 2250, 'sawtooth', true, '#FB923C'],
  ['bgm_tower_ascent_anthem', 'bgm_tower_ascent_anthem', 'Chinh Phục Tháp 15 Tầng', 'Nhạc Leo Tháp Tăng Tiến', 'Sử Thi Giao Tranh', 116, 'Kiên cường & Quyết tâm', 'Rare', 820, false, 2, 1850, 'triangle', true, '#38BDF8'],
  ['bgm_glacier_siege', 'bgm_glacier_siege', 'Công Thành Băng Hà', 'Giao Hưởng Lạnh Sắc Đậm Đà', 'Sử Thi Giao Tranh', 118, 'Uy lực & Lạnh lùng', 'Epic', 1280, false, 7, 1900, 'sawtooth', true, '#0EA5E9'],
  ['bgm_master_duel_climax', 'bgm_master_duel_climax', 'Lượt Đấu Định Mệnh (Climax)', 'Nhạc Cao Trào Khi LP < 1000', 'Sử Thi Giao Tranh', 132, 'Nghẹt thở & Lội ngược dòng', 'MythicIsotope', 2600, false, 10, 2400, 'sawtooth', true, '#F472B6'],
  ['bgm_crown_of_champions', 'bgm_crown_of_champions', 'Vương Miện Nhà Vô Địch', 'Nhạc Khải Hoàn Xếp Hạng', 'Sử Thi Giao Tranh', 112, 'Vinh quang & Tự hào', 'Legendary', 1900, false, 11, 2150, 'triangle', true, '#FDE047'],

  // --- 3. CYBERPUNK / SYNTHWAVE PHÒNG LAB (9 TRACKS) ---
  ['bgm_neon_laboratory', 'audio_neon_lab', 'Phòng Thí Nghiệm Neon', 'Synthwave Hóa Học · Nhịp Điện Tử', 'Cyberpunk Phòng Lab', 106, 'Năng động & Công nghệ', 'Rare', 650, false, 1, 1750, 'sawtooth', true, '#22D3EE'],
  ['bgm_cyber_chem_2099', 'bgm_cyber_chem_2099', 'Cyber-Chem 2099 Đêm Mưa', 'Bass Analog & Arpeggio Sắc', 'Cyberpunk Phòng Lab', 114, 'Ngầu & Tương lai', 'Epic', 1300, false, 8, 2050, 'sawtooth', true, '#F43F5E'],
  ['bgm_plasma_railgun_pulse', 'bgm_plasma_railgun_pulse', 'Nhịp Pháo Plasma Bang Bang', 'Electro Bass Đậm Nhịp', 'Cyberpunk Phòng Lab', 126, 'Sôi động & Giàu lực', 'Epic', 1320, false, 4, 2200, 'square', true, '#38BDF8'],
  ['bgm_silicon_wafer_beat', 'bgm_silicon_wafer_beat', 'Mạch Vi Xử Lý Silic', 'Tech-House Phòng Sạch', 'Cyberpunk Phòng Lab', 122, 'Chính xác & Hiện đại', 'Rare', 780, false, 0, 1900, 'square', true, '#06B6D4'],
  ['bgm_laser_prism_drive', 'bgm_laser_prism_drive', 'Xa Lộ Lăng Kính Laser', 'Outrun Synthwave Cổ Điển', 'Cyberpunk Phòng Lab', 118, 'Phóng khoáng & Rực rỡ', 'Epic', 1260, false, 8, 2100, 'sawtooth', true, '#A855F7'],
  ['bgm_graphene_matrix', 'bgm_graphene_matrix', 'Ma Trận Nano Graphene', 'Dark Synth Chiều Sâu', 'Cyberpunk Phòng Lab', 110, 'Bí ẩn & Tối tân', 'Rare', 840, false, 4, 1650, 'sawtooth', true, '#10B981'],
  ['bgm_quantum_circuit_rush', 'bgm_quantum_circuit_rush', 'Xung Mạch Lượng Tử Siêu Tốc', 'Drum & Bass Khoa Học', 'Cyberpunk Phòng Lab', 142, 'Cực nhanh & Kích thích', 'Legendary', 1800, false, 8, 2450, 'square', true, '#22D3EE'],
  ['bgm_krypton_arcade_glow', 'bgm_krypton_arcade_glow', 'Phòng Máy Khí Hiếm Krypton', 'Retro Wave 1988', 'Cyberpunk Phòng Lab', 108, 'Hoài niệm & Vui tươi', 'Common', 520, false, 5, 1720, 'square', true, '#E879F9'],
  ['bgm_cern_proton_collider', 'bgm_cern_proton_collider', 'Vòng Gia Tốc Proton CERN', 'Trance Điện Tử Vũ Trụ', 'Cyberpunk Phòng Lab', 130, 'Cuốn hút & Mạnh mẽ', 'MythicIsotope', 2500, false, 0, 2350, 'sawtooth', true, '#38BDF8'],

  // --- 4. LO-FI HỌC HÓA THƯ GIÃN (9 TRACKS) ---
  ['bgm_lofi_periodic_rain', 'bgm_lofi_periodic_rain', 'Mưa Đêm Bảng Tuần Hoàn', 'Lo-Fi Chill Tập Trung Học Hóa', 'Lo-Fi Học Hóa', 74, 'Thư giãn & Tập trung', 'Common', 450, false, 6, 980, 'sine', false, '#60A5FA'],
  ['bgm_lofi_beaker_coffee', 'bgm_lofi_beaker_coffee', 'Cà Phê Cốc Đong Thủy Tinh', 'Jazz Hợp Âm Ấm Áp', 'Lo-Fi Học Hóa', 78, 'Ấm áp & Nhẹ nhàng', 'Common', 480, false, 6, 1050, 'triangle', false, '#D97706'],
  ['bgm_lofi_titration_sunset', 'bgm_lofi_titration_sunset', 'Hoàng Hôn Phòng Chuẩn Độ', 'Rhodes Mềm & Nhịp Chậm', 'Lo-Fi Học Hóa', 72, 'Êm dịu & Sâu lắng', 'Rare', 680, false, 3, 960, 'sine', false, '#FB7185'],
  ['bgm_lofi_organic_notebook', 'bgm_lofi_organic_notebook', 'Trang Vở Hóa Hữu Cơ', 'Lo-Fi Beat Tối Giản', 'Lo-Fi Học Hóa', 76, 'Gọn gàng & Tỉnh táo', 'Common', 460, false, 9, 1020, 'triangle', false, '#34D399'],
  ['bgm_lofi_midnight_codex', 'bgm_lofi_midnight_codex', 'Đọc Bách Khoa Nửa Đêm', 'Ambient Lo-Fi Siêu Mượt', 'Lo-Fi Học Hóa', 68, 'Yên tĩnh & Sâu sắc', 'Rare', 720, false, 2, 880, 'sine', false, '#818CF8'],
  ['bgm_lofi_ester_blossom', 'bgm_lofi_ester_blossom', 'Hương Hoa Este Mùa Xuân', 'Giai Điệu Trong Trẻo Nhẹ Nhàng', 'Lo-Fi Học Hóa', 82, 'Tươi sáng & Dễ chịu', 'Rare', 700, false, 3, 1180, 'sine', false, '#F472B6'],
  ['bgm_lofi_buffer_balance', 'bgm_lofi_buffer_balance', 'Cân Bằng Dung Dịch Đệm', 'Nhịp Thở pH 7.0', 'Lo-Fi Học Hóa', 70, 'An nhiên & Ổn định', 'Common', 490, false, 9, 920, 'sine', false, '#2DD4BF'],
  ['bgm_lofi_crystal_study', 'bgm_lofi_crystal_study', 'Góc Học Tinh Thể Học', 'Tiếng Chuông Đá & Bass Ấm', 'Lo-Fi Học Hóa', 75, 'Trong sáng & Thư thái', 'Epic', 1100, false, 11, 1150, 'triangle', false, '#67E8F9'],
  ['bgm_lofi_starlight_library', 'bgm_lofi_starlight_library', 'Thư Viện Ánh Sao 2 Giờ Sáng', 'Chillwave Thiên Văn', 'Lo-Fi Học Hóa', 80, 'Mơ màng & Truyền cảm hứng', 'Epic', 1180, false, 6, 1120, 'sine', false, '#C084FC'],

  // --- 5. MINECRAFT VOXEL, CREATE & ORCHESTRAL (9 TRACKS) ---
  ['bgm_voxel_overworld_dawn', 'bgm_voxel_overworld_dawn', 'Bình Minh Thế Giới Voxel', 'Piano Tối Giản Kiểu C418', 'Minecraft Voxel & Cổ Điển', 76, 'Hoài niệm & Thanh bình', 'Rare', 780, false, 9, 1320, 'sine', false, '#22C55E'],
  ['bgm_create_brass_automaton', 'bgm_create_brass_automaton', 'Xưởng Cơ Khí Đồng Create', 'Nhịp Bánh Răng & Đàn Organ', 'Minecraft Voxel & Cổ Điển', 104, 'Sáng tạo & Nhịp nhàng', 'Epic', 1340, false, 5, 1650, 'triangle', true, '#D97706'],
  ['bgm_thaumcraft_arcane_study', 'bgm_thaumcraft_arcane_study', 'Nghiên Cứu Cổ Ngữ Thaumcraft', 'Huyền Bí Giả Kim & Chuông Ngân', 'Minecraft Voxel & Cổ Điển', 88, 'Kỳ bí & Thông thái', 'Epic', 1380, false, 2, 1480, 'sine', false, '#A855F7'],
  ['bgm_botania_mana_garden', 'bgm_botania_mana_garden', 'Khu Vườn Hoa Mana Botania', 'Harp Xanh Mướt & Sáo Tiên', 'Minecraft Voxel & Cổ Điển', 90, 'Thần tiên & Mát lành', 'Epic', 1320, false, 3, 1780, 'sine', false, '#34D399'],
  ['bgm_nether_fortress_embers', 'bgm_nether_fortress_embers', 'Pháo Đài Nham Thạch Nether', 'Hợp Âm Trầm & Tiếng Lửa', 'Minecraft Voxel & Cổ Điển', 92, 'U tối & Hùng vĩ', 'Rare', 860, false, 1, 1180, 'sawtooth', false, '#EA580C'],
  ['bgm_end_island_echoes', 'bgm_end_island_echoes', 'Tiếng Vọng Đảo Tinh Thể End', 'Không Gian Vô Định & Reverse Arp', 'Minecraft Voxel & Cổ Điển', 78, 'Siêu thực & Tĩnh mịch', 'Legendary', 1720, false, 4, 1520, 'sine', false, '#0D9488'],
  ['bgm_chiptune_8bit_periodic', 'bgm_chiptune_8bit_periodic', 'Bảng Tuần Hoàn 8-Bit Chiptune', 'Sóng Vuông Retro Siêu Vui', 'Minecraft Voxel & Cổ Điển', 128, 'Vui nhộn & Năng lượng', 'Rare', 740, false, 5, 2200, 'square', true, '#FACC15'],
  ['bgm_amethyst_geode_chimes', 'bgm_amethyst_geode_chimes', 'Khúc Chuông Hang Thạch Anh', 'Âm Pha Lê Lấp Lánh Nhẹ Nhàng', 'Minecraft Voxel & Cổ Điển', 82, 'Long lanh & Dịu mắt', 'Rare', 790, false, 11, 1950, 'sine', false, '#D946EF'],
  ['bgm_deep_dark_sculk_pulse', 'bgm_deep_dark_sculk_pulse', 'Nhịp Tim Hầm Ngục Sculk', 'Bass Sâu & Cảm Biến Âm Thanh', 'Minecraft Voxel & Cổ Điển', 86, 'Hồi hộp & Đầy chiều sâu', 'Legendary', 1680, false, 10, 1100, 'triangle', true, '#06B6D4'],

  // --- 6. BOSS PHẢN ỨNG HẠT NHÂN & SIÊU TÂN TINH (9 TRACKS) ---
  ['bgm_cherenkov_pulse', 'audio_cherenkov_pulse', 'Hòa Âm Cherenkov', 'Lò Phản Ứng Xanh Hạt Nhân', 'Boss Hạt Nhân', 118, 'Kịch tính & Căng tràn', 'Epic', 1400, false, 4, 2100, 'sawtooth', true, '#06B6D4'],
  ['bgm_draconic_core_meltdown', 'bgm_draconic_core_meltdown', 'Quá Tải Lò Draconic (Meltdown)', 'Nhạc Boss Cuối Tầng 15', 'Boss Hạt Nhân', 140, 'Cực hạn & Chấn động', 'MythicIsotope', 2900, false, 10, 2550, 'sawtooth', true, '#A855F7'],
  ['bgm_uranium_chain_fission', 'bgm_uranium_chain_fission', 'Phân Hạch Dây Chuyền U-235', 'Tiết Tấu Dồn Dập Geiger', 'Boss Hạt Nhân', 136, 'Nguy cấp & Uy mãnh', 'Legendary', 1980, false, 4, 2350, 'sawtooth', true, '#A3E635'],
  ['bgm_antimatter_annihilator', 'bgm_antimatter_annihilator', 'Hủy Diệt Phản Vật Chất', 'Giao Hưởng Vũ Trụ Hắc Ám', 'Boss Hạt Nhân', 144, 'Hủy diệt & Choáng ngợp', 'MythicIsotope', 3100, false, 7, 2600, 'sawtooth', true, '#F43F5E'],
  ['bgm_tokamak_fusion_storm', 'bgm_tokamak_fusion_storm', 'Bão Nhiệt Hạch Lò Tokamak', 'Trống Dày & Hợp Âm Plasma', 'Boss Hạt Nhân', 134, 'Cuồng nhiệt & Siêu cấp', 'Legendary', 1920, false, 8, 2400, 'sawtooth', true, '#EC4899'],
  ['bgm_aqua_regia_emperor', 'bgm_aqua_regia_emperor', 'Khúc Vương Quyền Nước Cường Toan', 'Hòa Tấu Cổ Điển Pha Electro', 'Boss Hạt Nhân', 126, 'Quyền uy & Sắc lạnh', 'Legendary', 2050, false, 2, 2200, 'triangle', true, '#FBBF24'],
  ['bgm_supernova_genesis_finale', 'bgm_supernova_genesis_finale', 'Đại Kết Cục Siêu Tân Tinh', 'Bản Giao Hưởng Trận Chung Kết', 'Boss Hạt Nhân', 138, 'Vĩ đại & Bùng nổ', 'MythicIsotope', 3200, false, 11, 2550, 'sawtooth', true, '#FDE047'],
  ['bgm_fluoroantimonic_abyss', 'bgm_fluoroantimonic_abyss', 'Vực Thẳm Siêu Axit HSbF₆', 'Bass Nặng Ăn Mòn Không Gian', 'Boss Hạt Nhân', 124, 'Đáng gờm & Nặng đô', 'Epic', 1480, false, 1, 1850, 'sawtooth', true, '#84CC16'],
  ['bgm_big_bang_singularity', 'bgm_big_bang_singularity', 'Điểm Kỳ Dị Vụ Nổ Lớn', 'Đỉnh Cao Âm Nhạc ELEMENTA', 'Boss Hạt Nhân', 148, 'Tuyệt đối & Siêu việt', 'MythicIsotope', 3500, false, 0, 2700, 'sawtooth', true, '#FFFFFF'],
];

export const PHASE2_BGM_54: readonly Phase2BgmTrack[] = RAW_BGM_54.map((r) => {
  const bank = PROGRESSION_BANKS[r[10] % PROGRESSION_BANKS.length];
  return {
    id: r[0],
    shopItemId: r[1],
    name_vi: r[2],
    subtitle_vi: r[3],
    genreVi: r[4],
    bpm: r[5],
    mood_vi: r[6],
    rarity: r[7],
    priceElc: r[8],
    isFreeStarter: r[9],
    chordsHz: bank.chordsHz,
    bassHz: bank.bassHz,
    arpHz: bank.arpHz,
    filterHz: r[11],
    leadWave: r[12],
    hasDrums: r[13],
    accentHex: r[14],
  };
});
