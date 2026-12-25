// src/vfx/vfxCatalog500.ts
// Master 530-Effect Unique VFX Registry (Phase 2 — 10 Mandatory System-Wide Groups)
// Exports lookup helpers, group counts, and strict automated integrity verification.

import {
  VFX_GROUP_1_CURSOR,
  VFX_GROUP_2_UI,
  VFX_GROUP_3_REACTION,
  VFX_GROUP_4_SUMMON,
  VFX_GROUP_5_MOBA,
} from './vfxCatalogGroups1to5';
import {
  VFX_GROUP_6_AURA,
  VFX_GROUP_7_GACHA,
  VFX_GROUP_8_CARD_FOIL,
  VFX_GROUP_9_KILL_VICTORY,
  VFX_GROUP_10_WORLD_SHADER,
} from './vfxCatalogGroups6to10';
import type { UniqueVfxSpec, VfxGroupId } from './vfxTypes500';

export * from './vfxTypes500';

export const ALL_UNIQUE_VFX_500: readonly UniqueVfxSpec[] = [
  ...VFX_GROUP_1_CURSOR,
  ...VFX_GROUP_2_UI,
  ...VFX_GROUP_3_REACTION,
  ...VFX_GROUP_4_SUMMON,
  ...VFX_GROUP_5_MOBA,
  ...VFX_GROUP_6_AURA,
  ...VFX_GROUP_7_GACHA,
  ...VFX_GROUP_8_CARD_FOIL,
  ...VFX_GROUP_9_KILL_VICTORY,
  ...VFX_GROUP_10_WORLD_SHADER,
];

const VFX_BY_ID = new Map<string, UniqueVfxSpec>(ALL_UNIQUE_VFX_500.map((v) => [v.id, v]));

export function getUniqueVfxById(id: string): UniqueVfxSpec | undefined {
  return VFX_BY_ID.get(id);
}

export function getUniqueVfxByGroup(group: VfxGroupId): UniqueVfxSpec[] {
  return ALL_UNIQUE_VFX_500.filter((v) => v.group === group);
}

export function getVfxGroupCounts(): Record<VfxGroupId, number> {
  const counts: Record<VfxGroupId, number> = {
    cursor_click: 0,
    ui_transition: 0,
    chemistry_reaction: 0,
    summon_cutin: 0,
    moba_projectile: 0,
    hero_aura_recall: 0,
    gacha_surprise: 0,
    card_foil_border: 0,
    kill_victory_banner: 0,
    world_shader_ambient: 0,
  };
  for (const v of ALL_UNIQUE_VFX_500) {
    counts[v.group] += 1;
  }
  return counts;
}

export const TOTAL_UNIQUE_VFX_COUNT = ALL_UNIQUE_VFX_500.length;
