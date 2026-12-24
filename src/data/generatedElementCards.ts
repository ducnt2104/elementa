// src/data/generatedElementCards.ts
// Complete 118-Element Playable TCG Cards + Signature Field Environments,
// Reaction Spells, Neutralization Traps & Fusion Compounds with Balanced Equations.

import { ALL_ELEMENTS } from './elementsData';
import { ElementData, ElementCategory } from '../domain/types';
import {
  PlayableCardDef,
  ChemicalAttribute,
  CardRarity,
} from '../domain/cardGameTypes';

function mapCategoryToAttribute(category: ElementCategory, z: number): ChemicalAttribute {
  if (z >= 84 || category === 'ACTINIDE') return 'ACID_DARK';
  switch (category) {
    case 'ALKALI_METAL':
      return 'PYRO';
    case 'ALKALINE_EARTH':
      return 'TERRA';
    case 'HALOGEN':
      return 'AERO';
    case 'NOBLE_GAS':
      return 'NOBLE_VOID';
    case 'TRANSITION_METAL':
      return z % 2 === 0 ? 'TERRA' : 'ELECTRO';
    case 'POST_TRANSITION':
      return 'TERRA';
    case 'METALLOID':
      return 'ELECTRO';
    case 'NONMETAL':
      return z === 8 || z === 1 ? 'AQUA' : 'AERO';
    case 'LANTHANIDE':
      return 'ELECTRO';
    default:
      return 'TERRA';
  }
}

function mapCategoryToArchetype(category: ElementCategory, z: number): string {
  if (z >= 84 || category === 'ACTINIDE') return 'NUCLEAR_RADIOACTIVE';
  switch (category) {
    case 'ALKALI_METAL':
      return 'ALKALI_BURST';
    case 'HALOGEN':
      return 'HALOGEN_CONTROL';
    case 'NOBLE_GAS':
      return 'NOBLE_IMMORTAL';
    case 'TRANSITION_METAL':
      return 'TRANSITION_METAL';
    case 'ALKALINE_EARTH':
    case 'POST_TRANSITION':
    case 'METALLOID':
      return 'CRYSTAL_ALLOY';
    case 'LANTHANIDE':
      return 'ELECTROCHEMISTRY';
    case 'NONMETAL':
      return z === 6 || z === 1 || z === 8 || z === 7 ? 'ORGANIC_COMBO' : 'ACID_BASE';
    default:
      return 'ELEMENTAL_CORE';
  }
}

function mapRarity(elem: ElementData): CardRarity {
  if (elem.z === 79 || elem.z === 78 || elem.z === 92 || elem.z === 94 || elem.z === 118) {
    return 'SECRET_RARE';
  }
  if (
    elem.category === 'ACTINIDE' ||
    elem.category === 'NOBLE_GAS' && elem.z >= 54 ||
    elem.z === 22 ||
    elem.z === 24 ||
    elem.z === 28 ||
    elem.z === 30 ||
    elem.z === 46 ||
    elem.z === 53 ||
    elem.z === 55 ||
    elem.z === 74 ||
    elem.z === 80
  ) {
    return 'ULTRA_RARE';
  }
  if (
    elem.category === 'LANTHANIDE' ||
    elem.category === 'HALOGEN' ||
    elem.category === 'ALKALI_METAL' ||
    elem.z >= 50
  ) {
    return 'SUPER_RARE';
  }
  if (elem.z >= 21) return 'RARE';
  return 'COMMON';
}

function getTitleSuffix(category: ElementCategory, z: number): { vi: string; en: string } {
  if (z >= 84 || category === 'ACTINIDE') {
    return { vi: 'Lõi Phân Rã Hạt Nhân', en: 'Nuclear Decay Core' };
  }
  switch (category) {
    case 'ALKALI_METAL':
      return { vi: 'Chiến Binh Kiềm Tác', en: 'Alkali Striker' };
    case 'ALKALINE_EARTH':
      return { vi: 'Hộ Vệ Kiềm Thổ', en: 'Alkaline Earth Guardian' };
    case 'TRANSITION_METAL':
      return { vi: 'Kỵ Sĩ Chuyển Tiếp', en: 'Transition Paladin' };
    case 'POST_TRANSITION':
      return { vi: 'Thiết Giáp Kim Loại', en: 'Metallic Vanguard' };
    case 'METALLOID':
      return { vi: 'Bán Dẫn Tinh Thể', en: 'Semiconductor Sage' };
    case 'NONMETAL':
      return { vi: 'Nguyên Tố Cộng Hóa Trị', en: 'Covalent Weaver' };
    case 'HALOGEN':
      return { vi: 'Sát Thủ Halogen', en: 'Halogen Stalker' };
    case 'NOBLE_GAS':
      return { vi: 'Khiên Khí Hiếm Trơ', en: 'Noble Gas Aegis' };
    case 'LANTHANIDE':
      return { vi: 'Quang Phổ Đất Hiếm', en: 'Lanthanide Luminary' };
    default:
      return { vi: 'Nguyên Tố Chiến Đấu', en: 'Elemental Fighter' };
  }
}

function buildBalancedEquation(elem: ElementData): string {
  const s = elem.symbol;
  if (elem.z >= 84 || elem.category === 'ACTINIDE') {
    const mass = Math.round(elem.atomic_weight);
    return `${mass}${s} → ${mass - 4}X + ⁴He (Phân rã Alpha + γ)`;
  }
  switch (elem.category) {
    case 'ALKALI_METAL':
      return `2${s} + 2H₂O → 2${s}OH + H₂↑`;
    case 'ALKALINE_EARTH':
      return `${s} + 2HCl → ${s}Cl₂ + H₂↑`;
    case 'HALOGEN':
      return `${s}₂ + 2Na → 2Na${s}`;
    case 'NOBLE_GAS':
      return `${s} (${elem.electron_config}) — Cấu hình bền vững trơ hóa học`;
    case 'TRANSITION_METAL':
      return `2${s} + O₂ → 2${s}O (Xúc tác đa hóa trị)`;
    case 'POST_TRANSITION':
      return `${s} + 2H⁺ → ${s}²⁺ + H₂↑`;
    case 'METALLOID':
      return `${s} + O₂ → ${s}O₂ (Mạng tinh thể bán dẫn)`;
    case 'LANTHANIDE':
      return `4${s} + 3O₂ → 2${s}₂O₃`;
    case 'NONMETAL':
      return `${s} + O₂ → ${s}O₂`;
    default:
      return `${s} → ${s}⁺ + e⁻`;
  }
}

function buildEffectForElement(elem: ElementData): { code: string; text: string } {
  const s = elem.symbol;
  if (elem.z >= 84 || elem.category === 'ACTINIDE') {
    return {
      code: 'ELEM_NUCLEAR_RADIATION',
      text: `Phân rã phóng xạ (${s}): Khi triệu hồi hoặc bị tiêu diệt, gây 400 LP sát thương bức xạ lên đối thủ và giảm 300 ATK của 1 quái thú địch.`,
    };
  }
  switch (elem.category) {
    case 'ALKALI_METAL':
      return {
        code: 'ELEM_NA_BURST',
        text: `Phản ứng tỏa nhiệt (${s}): Khi triệu hồi, gây 350 LP sát thương bùng nổ trực tiếp; tăng thêm 300 ATK nếu trên sân có môi trường Nước hoặc Phòng Thí Nghiệm.`,
      };
    case 'ALKALINE_EARTH':
      return {
        code: 'ELEM_ALLOY_FORTIFY',
        text: `Cấu trúc kiềm thổ (${s}): Tăng 250 DEF cho bản thân và các quái thú Địa/Hợp Kim đồng minh khi ở tư thế phòng thủ.`,
      };
    case 'HALOGEN':
      return {
        code: 'ELEM_CL_OXIDIZE',
        text: `Chiếm đoạt electron (${s}): Khi tấn công hoặc tiêu diệt quái thú địch, giảm 400 ATK của mục tiêu và làm suy yếu hàng thủ đối phương.`,
      };
    case 'NOBLE_GAS':
      return {
        code: 'ELEM_NOBLE_SHIELD',
        text: `Vỏ Octet bất diệt (${s}): Không thể bị tiêu diệt bởi hiệu ứng Phép/Bẫy trong lượt đầu triệu hồi; khi ở tư thế phòng thủ hồi 300 LP.`,
      };
    case 'TRANSITION_METAL':
      return {
        code: 'ELEM_FE_REDOX_VALENCE',
        text: `Đa hóa trị xúc tác (${s}): Linh hoạt chuyển đổi trạng thái oxi hóa; tăng 250 ATK khi có ít nhất 1 quái thú Kim Loại Chuyển Tiếp khác trên sân.`,
      };
    case 'METALLOID':
      return {
        code: 'ELEM_ELECTRO_CHARGE',
        text: `Cầu nối bán dẫn (${s}): Khi xuất hiện trên sân, tích tụ điện tích hồi 1 Mana hoặc tăng 200 ATK cho quái thú hệ Điện Hóa.`,
      };
    case 'LANTHANIDE':
      return {
        code: 'ELEM_ELECTRO_CHARGE',
        text: `Phát quang đất hiếm (${s}): Khi triệu hồi, rút thêm 1 lá bài nếu bạn đang kiểm soát Phép Môi Trường hoặc giảm 300 DEF toàn sân địch.`,
      };
    default:
      return {
        code: 'ELEM_COVALENT_BOND',
        text: `Liên kết nguyên tố (${s}): Tăng 200 ATK cho mỗi thẻ Phép Môi Trường hoặc Hợp Chất đang hiện diện trên chiến trường.`,
      };
  }
}

/**
 * Generates authentic playable TCG Monster cards for every element Z=1..118
 * that does not already have a dedicated canonical `card_elem_<z>_<sym>` in CORE_PLAYABLE_CARDS.
 */
export function buildMissingElementCards(existingCards: PlayableCardDef[]): PlayableCardDef[] {
  const existingAtomicNumbers = new Set<number>();
  const existingIds = new Set<string>();
  for (const c of existingCards) {
    existingIds.add(c.id);
    if (c.cardType === 'ELEMENT_MONSTER' && typeof c.atomicNumber === 'number') {
      existingAtomicNumbers.add(c.atomicNumber);
    }
  }

  const generated: PlayableCardDef[] = [];

  for (const elem of ALL_ELEMENTS) {
    const canonicalId = `card_elem_${elem.z}_${elem.symbol.toLowerCase()}`;
    if (existingAtomicNumbers.has(elem.z) || existingIds.has(canonicalId)) {
      continue;
    }

    const attribute = mapCategoryToAttribute(elem.category, elem.z);
    const rarity = mapRarity(elem);
    const suffix = getTitleSuffix(elem.category, elem.z);
    const effect = buildEffectForElement(elem);

    const rawPower = Math.max(elem.stats.atk_ox, elem.stats.atk_red);
    const rawDef = elem.stats.def_stab;

    // Level 1..8 calibrated cleanly for Yu-Gi-Oh! tribute curve (most Z playable without tribute)
    let level = 4;
    if (elem.z >= 90 || elem.z === 74 || elem.z === 76 || elem.z === 118) {
      level = 7;
    } else if (elem.z >= 55 && elem.z <= 89 && (rarity === 'ULTRA_RARE' || rarity === 'SECRET_RARE')) {
      level = 6;
    } else if (elem.z <= 14) {
      level = 3;
    }

    const levelBonus = level >= 7 ? 750 : level >= 5 ? 450 : 0;
    const atk = Math.min(3100, Math.max(900, Math.round((1050 + rawPower * 10 + levelBonus) / 50) * 50));
    const def = Math.min(3000, Math.max(800, Math.round((950 + rawDef * 11 + levelBonus * 0.7) / 50) * 50));
    const manaCost = Math.min(7, Math.max(2, level >= 7 ? 6 : level >= 5 ? 5 : Math.max(2, elem.stats.mana_cost)));

    generated.push({
      id: canonicalId,
      name: `${elem.name_vi} — ${suffix.vi}`,
      name_en: `${elem.name_iupac} — ${suffix.en}`,
      cardType: 'ELEMENT_MONSTER',
      rarity,
      attribute,
      manaCost,
      level,
      atk,
      def,
      chemicalFormula: elem.symbol,
      atomicNumber: elem.z,
      archetype: mapCategoryToArchetype(elem.category, elem.z),
      effectCode: effect.code,
      effectText: effect.text,
      scientificLore: `${elem.name_vi} (${elem.symbol}, Z=${elem.z}, khối lượng nguyên tử ${elem.atomic_weight} u, cấu hình ${elem.electron_config}). ${elem.apps_vi} ${elem.facts_vi[0] || ''}`,
      relatedEquation: buildBalancedEquation(elem),
      iupacName: elem.name_iupac,
      cannotBeDestroyedByCardEffects: elem.category === 'NOBLE_GAS' && elem.z >= 36,
    });
  }

  return generated;
}

/**
 * Curated Signature Field Environments, Reaction Spells, Neutralization Traps,
 * and Fusion Compounds with balanced chemical equations for all 10 Archetype Decks.
 */
export const SIGNATURE_ARCHETYPE_SUPPORT_CARDS: PlayableCardDef[] = [
  // ==========================================
  // FIELD ENVIRONMENTS (MÔI TRƯỜNG ĐỊA BÀN)
  // ==========================================
  {
    id: 'card_field_chemistry_lab',
    name: 'Phòng Thí Nghiệm Chuẩn Hóa',
    name_en: 'Standardized Chemistry Laboratory',
    cardType: 'FIELD_ENVIRONMENT',
    rarity: 'SUPER_RARE',
    attribute: 'ELECTRO',
    manaCost: 2,
    spellTrapSubtype: 'FIELD_SPELL',
    spellSpeed: 1,
    archetype: 'STARTER_BALANCED',
    effectCode: 'FIELD_CHEMISTRY_LAB',
    effectText: 'Môi trường chuẩn 25°C, 1 atm, pH 7.0: Toàn bộ quái thú Nguyên Tố nhận +250 ATK và +250 DEF. Mỗi lượt, khi kích hoạt phản ứng hóa học, hồi 300 LP.',
    scientificLore: 'Điều kiện chuẩn phòng thí nghiệm (STP/SATP: 298 K, 1 bar) giúp đo lường chuẩn xác biến thiên enthalpy ΔH° và thế điện cực chuẩn E°.',
    relatedEquation: 'T = 298 K, P = 1 bar, pH = 7.00',
    iupacName: 'Standard Ambient Laboratory',
  },
  {
    id: 'card_field_nuclear_reactor',
    name: 'Lò Phản Ứng Hạt Nhân',
    name_en: 'Nuclear Fission Reactor Core',
    cardType: 'FIELD_ENVIRONMENT',
    rarity: 'ULTRA_RARE',
    attribute: 'ACID_DARK',
    manaCost: 3,
    spellTrapSubtype: 'FIELD_SPELL',
    spellSpeed: 1,
    archetype: 'NUCLEAR_RADIOACTIVE',
    effectCode: 'FIELD_NUCLEAR_REACTOR',
    effectText: 'Toàn bộ quái thú Phóng Xạ (Z ≥ 84) tăng +500 ATK. Cuối mỗi lượt của bạn, gây 300 LP sát thương bức xạ lên đối thủ nếu bạn điều khiển quái thú Actinide.',
    scientificLore: 'Lò phản ứng hạt nhân điều khiển phản ứng phân hạch dây chuyền của ²³⁵U bằng thanh điều khiển Bo (B) và nước nặng D₂O.',
    relatedEquation: '²³⁵U + ¹n → ¹⁴¹Ba + ⁹²Kr + 3¹n + 200 MeV',
    iupacName: 'Controlled Nuclear Fission Reactor',
  },
  {
    id: 'card_field_acid_sea',
    name: 'Biển Axit Ăn Mòn',
    name_en: 'Corrosive Acid Sea',
    cardType: 'FIELD_ENVIRONMENT',
    rarity: 'SUPER_RARE',
    attribute: 'ACID_DARK',
    manaCost: 3,
    spellTrapSubtype: 'FIELD_SPELL',
    spellSpeed: 1,
    archetype: 'ACID_BASE',
    effectCode: 'FIELD_ACID_SEA',
    effectText: 'Hạ pH chiến trường xuống 1.5! Quái thú Axit/Halogen nhận +400 ATK; quái thú Kim Loại hoạt động mạnh của đối thủ mất 350 DEF.',
    scientificLore: 'Môi trường nồng độ ion H⁺ cao (pH < 2) hòa tan mạnh các kim loại đứng trước Hiđro trong dãy hoạt động hóa học.',
    relatedEquation: 'Fe + 2HCl → FeCl₂ + H₂↑ (pH ≈ 1.5)',
    iupacName: 'Concentrated Acidic Ocean',
  },
  {
    id: 'card_field_polar_ice',
    name: 'Băng Cực Cryo',
    name_en: 'Polar Cryogenic Tundra',
    cardType: 'FIELD_ENVIRONMENT',
    rarity: 'SUPER_RARE',
    attribute: 'AQUA',
    manaCost: 2,
    spellTrapSubtype: 'FIELD_SPELL',
    spellSpeed: 1,
    archetype: 'NOBLE_IMMORTAL',
    effectCode: 'FIELD_POLAR_ICE',
    effectText: 'Hạ nhiệt độ xuống 77 K (-196°C): Quái thú Khí Hiếm & Thủy tăng +400 DEF; làm chậm tốc độ phản ứng tỏa nhiệt, giảm 300 ATK quái thú hệ Hỏa đối thủ.',
    scientificLore: 'Ở nhiệt độ Nitơ lỏng (77 K) và Heli lỏng (4.2 K), năng lượng nhiệt giảm sâu làm đóng băng động học phản ứng và kích hoạt tính siêu dẫn.',
    relatedEquation: 'N₂(g) → N₂(l) (77 K) • He(g) → He(l) (4.2 K)',
    iupacName: 'Cryogenic Polar Field',
  },
  {
    id: 'card_field_electrochemical_grid',
    name: 'Trạm Điện Hóa Cao Áp',
    name_en: 'High-Voltage Electrochemical Grid',
    cardType: 'FIELD_ENVIRONMENT',
    rarity: 'SUPER_RARE',
    attribute: 'ELECTRO',
    manaCost: 2,
    spellTrapSubtype: 'FIELD_SPELL',
    spellSpeed: 1,
    archetype: 'ELECTROCHEMISTRY',
    effectCode: 'FIELD_ELECTRO_GRID',
    effectText: 'Tăng +350 ATK cho toàn bộ quái thú hệ Điện (ELECTRO) và Kim Loại Chuyển Tiếp. Khi kích hoạt Phép Điện Phân, nhận thêm +1 Mana.',
    scientificLore: 'Pin điện hóa chuyển hóa trực tiếp năng lượng phản ứng oxi hóa - khử thành dòng điện dựa trên chênh lệch thế điện cực chuẩn ΔE° = E°(cathode) - E°(anode).',
    relatedEquation: 'Zn + Cu²⁺ → Zn²⁺ + Cu (E°cell = +1.10 V)',
    iupacName: 'Galvanic High-Voltage Grid',
  },
  {
    id: 'card_field_alloy_foundry',
    name: 'Lò Hợp Kim Tinh Thể',
    name_en: 'Crystalline Alloy Foundry',
    cardType: 'FIELD_ENVIRONMENT',
    rarity: 'SUPER_RARE',
    attribute: 'TERRA',
    manaCost: 2,
    spellTrapSubtype: 'FIELD_SPELL',
    spellSpeed: 1,
    archetype: 'CRYSTAL_ALLOY',
    effectCode: 'FIELD_ALLOY_FOUNDRY',
    effectText: 'Mạng tinh thể siêu bền: Toàn bộ quái thú hệ Địa & Hợp Kim nhận +300 ATK và +400 DEF; giảm 300 sát thương chiến đấu đầu tiên mỗi lượt.',
    scientificLore: 'Hợp kim thay thế và xen kẽ như Thép không gỉ (Fe-Cr-Ni) hay Duralumin (Al-Cu-Mg) gia cường mạng tinh thể vượt trội kim loại nguyên chất.',
    relatedEquation: 'Fe + Cr + Ni + C → Thép Không Gỉ (Inox 304)',
    iupacName: 'Crystalline Metallurgy Foundry',
  },

  // ==========================================
  // REACTION SPELLS & NEUTRALIZATION TRAPS
  // ==========================================
  {
    id: 'card_spell_alkali_water_detonation',
    name: 'Phản Ứng Kiềm – Nước Bùng Nổ',
    name_en: 'Alkali-Water Exothermic Detonation',
    cardType: 'REACTION_SPELL',
    rarity: 'SUPER_RARE',
    attribute: 'PYRO',
    manaCost: 3,
    spellTrapSubtype: 'QUICK_PLAY_SPELL',
    spellSpeed: 2,
    archetype: 'ALKALI_BURST',
    effectCode: 'SPELL_BURN_700',
    effectText: 'Kích hoạt khi có Kim Loại Kiềm trên sân: Gây 700 LP sát thương nhiệt bùng nổ cho đối thủ và cộng +400 ATK cho 1 quái thú hệ Hỏa của bạn đến hết lượt.',
    scientificLore: 'Kim loại kiềm nhóm IA (Li, Na, K, Rb, Cs) phản ứng cực nhanh với nước giải phóng khí H₂ bốc cháy dữ dội.',
    relatedEquation: '2K + 2H₂O → 2KOH + H₂↑ (ΔH = -393 kJ/mol)',
    iupacName: 'Alkali Hydrolysis Burst',
  },
  {
    id: 'card_spell_halogen_lockdown',
    name: 'Bão Khí Halogen Khống Chế',
    name_en: 'Halogen Oxidative Lockdown',
    cardType: 'REACTION_SPELL',
    rarity: 'SUPER_RARE',
    attribute: 'AERO',
    manaCost: 3,
    spellTrapSubtype: 'NORMAL_SPELL',
    spellSpeed: 1,
    archetype: 'HALOGEN_CONTROL',
    effectCode: 'SPELL_WEAKEN_ENEMY_500',
    effectText: 'Giảm 500 ATK và 500 DEF của toàn bộ quái thú đối thủ đến hết lượt sau. Nếu bạn điều khiển quái thú Halogen, rút thêm 1 lá bài.',
    scientificLore: 'Các đơn chất Halogen (F₂, Cl₂, Br₂, I₂) là chất oxi hóa cực mạnh, thu electron trực tiếp từ kim loại tạo muối halide.',
    relatedEquation: '2Fe + 3Cl₂ → 2FeCl₃',
    iupacName: 'Halogenation Control Wave',
  },
  {
    id: 'card_spell_chain_fission_pulse',
    name: 'Xung Phân Hạch Dây Chuyền',
    name_en: 'Chain Fission Impulse',
    cardType: 'REACTION_SPELL',
    rarity: 'ULTRA_RARE',
    attribute: 'ACID_DARK',
    manaCost: 4,
    spellTrapSubtype: 'NORMAL_SPELL',
    spellSpeed: 1,
    archetype: 'NUCLEAR_RADIOACTIVE',
    effectCode: 'SPELL_NUCLEAR_BLAST',
    effectText: 'Giải phóng dòng neutron nhiệt: Gây 800 LP sát thương trực tiếp lên đối thủ và giảm 400 ATK quái thú mạnh nhất của đối phương.',
    scientificLore: 'Mỗi phân hạch hạt nhân ²³⁵U giải phóng năng lượng gấp hàng triệu lần phản ứng hóa học thông thường theo hệ thức E = Δmc².',
    relatedEquation: '²³⁵U + ¹n → ¹⁴⁴Ba + ⁸⁹Kr + 3¹n + ΔE',
    iupacName: 'Neutron Chain Fission',
  },
  {
    id: 'card_trap_buffer_neutralization',
    name: 'Bẫy Trung Hòa Hệ Đệm pH',
    name_en: 'pH Buffer Neutralization Trap',
    cardType: 'TRAP',
    rarity: 'SUPER_RARE',
    attribute: 'AQUA',
    manaCost: 2,
    spellTrapSubtype: 'COUNTER_TRAP',
    spellSpeed: 3,
    activationWindow: 'ON_SPELL_CAST',
    archetype: 'ACID_BASE',
    effectCode: 'TRAP_NEUTRALIZE_HEAL',
    effectText: 'Bẫy Phản Công: Khi đối thủ kích hoạt Phép tấn công hoặc giảm chỉ số, trung hòa phản ứng, hồi 600 LP cho bản thân và bảo vệ quái thú khỏi bị phá hủy lượt này.',
    scientificLore: 'Dung dịch đệm chứa axit yếu và bazơ liên hợp (CH₃COOH / CH₃COONa) chống lại sự thay đổi đột ngột của pH.',
    relatedEquation: 'H⁺ + OH⁻ → H₂O (ΔH° = -57.3 kJ/mol)',
    iupacName: 'Acid-Base Buffer Counter',
  },
  {
    id: 'card_trap_faraday_cage',
    name: 'Bẫy Lồng Faraday Cao Áp',
    name_en: 'High-Voltage Faraday Cage Trap',
    cardType: 'TRAP',
    rarity: 'RARE',
    attribute: 'ELECTRO',
    manaCost: 2,
    spellTrapSubtype: 'NORMAL_TRAP',
    spellSpeed: 2,
    activationWindow: 'ON_ATTACK_DECLARE',
    archetype: 'ELECTROCHEMISTRY',
    effectCode: 'TRAP_REFLECT_500',
    effectText: 'Khi đối thủ tuyên bố tấn công: Triệt tiêu điện trường, vô hiệu hóa đòn đánh và phản ngược 500 LP sát thương điện giật vào đối thủ.',
    scientificLore: 'Lồng dẫn điện kín phân bố lại điện tích tự do trên bề mặt ngoài, triệt tiêu hoàn toàn điện trường bên trong lồng.',
    relatedEquation: 'E_inside = 0 • Q_surface = ∫σ dA',
    iupacName: 'Electrostatic Faraday Shield',
  },

  // ==========================================
  // FUSION COMPOUNDS WITH BALANCED EQUATIONS
  // ==========================================
  {
    id: 'card_comp_stainless_steel',
    name: 'Hợp Kim Thép Không Gỉ Inox 304',
    name_en: 'Austenitic Stainless Steel — Alloy Fusion',
    cardType: 'COMPOUND_MONSTER',
    rarity: 'ULTRA_RARE',
    attribute: 'TERRA',
    manaCost: 6,
    level: 8,
    atk: 2800,
    def: 3100,
    chemicalFormula: 'Fe-Cr-Ni',
    archetype: 'CRYSTAL_ALLOY',
    synthesisRecipe: {
      reactantFormulas: [
        { formula: 'Fe', count: 1 },
        { formula: 'Cr', count: 1 },
      ],
      pedagogicalEquation: 'Fe (72%) + Cr (18%) + Ni (10%) → Hợp Kim Inox 304 Chống Ăn Mòn',
    },
    effectCode: 'COMP_STAINLESS_IMMUNE',
    effectText: 'Dung hợp [Fe + Cr]: Màng oxit Cr₂O₃ tự liền vết xước! Miễn nhiễm ăn mòn Axit và nhận +300 DEF cho mỗi quái thú Kim Loại trong Mộ Bài.',
    scientificLore: 'Tối thiểu 10.5% Crom trong hợp kim sắt tạo lớp màng thụ động Cr₂O₃ dày vài nanomet ngăn chặn hoàn toàn quá trình gỉ sét.',
    relatedEquation: '4Cr + 3O₂ → 2Cr₂O₃ (Lớp thụ động bề mặt)',
    iupacName: 'Chromium-Nickel Austenitic Steel',
    cannotBeDestroyedByCardEffects: true,
  },
  {
    id: 'card_comp_aqua_regia_titan',
    name: 'Nước Cường Toan — H[AuCl₄] Phá Giáp',
    name_en: 'Aqua Regia Sovereign — Nitro-Hydrochloric Fusion',
    cardType: 'COMPOUND_MONSTER',
    rarity: 'SECRET_RARE',
    attribute: 'ACID_DARK',
    manaCost: 6,
    level: 8,
    atk: 3150,
    def: 2100,
    chemicalFormula: 'HNO₃·3HCl',
    archetype: 'ACID_BASE',
    synthesisRecipe: {
      reactantFormulas: [
        { formula: 'N', count: 1 },
        { formula: 'Cl', count: 1 },
      ],
      pedagogicalEquation: 'Au + HNO₃ + 4HCl → H[AuCl₄] + NO↑ + 2H₂O',
    },
    effectCode: 'COMP_AQUA_REGIA_PIERCE',
    effectText: 'Dung hợp [N + Cl]: Xuyên thấu phòng thủ! Khi tấn công quái thú ở tư thế phòng thủ, gây sát thương xuyên giáp trực tiếp lên LP đối thủ.',
    scientificLore: 'Hỗn hợp thể tích 1:3 giữa HNO₃ đặc và HCl đặc tạo clo nguyên tử và NOCl có khả năng hòa tan cả Vàng (Au) và Bạch Kim (Pt).',
    relatedEquation: 'Au + HNO₃ + 4HCl → H[AuCl₄] + NO↑ + 2H₂O',
    iupacName: 'Nitrohydrochloric Acid Complex',
    piercingDamage: true,
  },
  {
    id: 'card_comp_li_ion_overdrive',
    name: 'Siêu Pin Lithium-Cobalt LiCoO₂',
    name_en: 'Lithium-Cobalt Oxide Overdrive Cell',
    cardType: 'COMPOUND_MONSTER',
    rarity: 'ULTRA_RARE',
    attribute: 'ELECTRO',
    manaCost: 5,
    level: 7,
    atk: 2650,
    def: 2400,
    chemicalFormula: 'LiCoO₂',
    archetype: 'ELECTROCHEMISTRY',
    synthesisRecipe: {
      reactantFormulas: [
        { formula: 'Li', count: 1 },
        { formula: 'O', count: 1 },
      ],
      pedagogicalEquation: 'LiCoO₂ + C₆ ⇄ Li₁₋ₓCoO₂ + LiₓC₆ (3.7 V)',
    },
    effectCode: 'COMP_BATTERY_SURGE',
    effectText: 'Dung hợp [Li + O]: Mỗi lượt một lần, phóng điện gây 450 LP sát thương trực tiếp và hồi +1 Mana cho lượt kế tiếp.',
    scientificLore: 'Công nghệ pin xen kẽ ion Liti đạt giải Nobel Hóa học 2019 (Goodenough, Whittingham, Yoshino), cung cấp mật độ năng lượng cao.',
    relatedEquation: 'LiCoO₂ + C₆ ⇄ Li₁₋ₓCoO₂ + LiₓC₆',
    iupacName: 'Lithium Cobalt(III) Oxide',
  },
  {
    id: 'card_comp_xenon_tetrafluoride',
    name: 'Tinh Thể Xenon Tetraflorua — XeF₄',
    name_en: 'Xenon Tetrafluoride — Paradox Noble Fusion',
    cardType: 'COMPOUND_MONSTER',
    rarity: 'SECRET_RARE',
    attribute: 'NOBLE_VOID',
    manaCost: 6,
    level: 8,
    atk: 2700,
    def: 3200,
    chemicalFormula: 'XeF₄',
    archetype: 'NOBLE_IMMORTAL',
    synthesisRecipe: {
      reactantFormulas: [
        { formula: 'Xe', count: 1 },
        { formula: 'F', count: 1 },
      ],
      pedagogicalEquation: 'Xe + 2F₂ → XeF₄ (400°C, 6 atm, xúc tác Ni)',
    },
    effectCode: 'COMP_NOBLE_PARADOX',
    effectText: 'Dung hợp [Xe + F]: Phá vỡ định kiến khí hiếm hoàn toàn trơ! Miễn nhiễm hiệu ứng Bẫy và giảm 500 ATK của mọi quái thú tấn công vào nó.',
    scientificLore: 'Hợp chất nhị nguyên đầu tiên của khí hiếm (1962), sở hữu hình học phân tử vuông phẳng (sp³d²) theo thuyết VSEPR.',
    relatedEquation: 'Xe + 2F₂ → XeF₄ (Vuông phẳng)',
    iupacName: 'Xenon Tetrafluoride',
    cannotBeDestroyedByCardEffects: true,
  },
];
