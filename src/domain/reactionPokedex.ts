// src/domain/reactionPokedex.ts
// Sổ Tay Phản Ứng Đã Khám Phá (Reaction Pokédex — Part E Value-Add)
// Automatically unlocks every newly triggered chemical equation across TCG & MOBA
// and awards a first-discovery ELC bonus once per unique equation.

const POKEDEX_STORAGE_KEY = 'elementa_reaction_pokedex_v1';

export interface DiscoveredReactionEntry {
  reactionId: string;
  equation: string;
  titleVi: string;
  sourceMode: 'TCG' | 'MOBA' | 'SANDBOX';
  firstDiscoveredAt: string;
  timesTriggered: number;
}

export interface ReactionDiscoveryResult {
  isFirstDiscovery: boolean;
  bonusElc: number;
  entry: DiscoveredReactionEntry;
  totalDiscovered: number;
}

export function loadDiscoveredReactions(): Record<string, DiscoveredReactionEntry> {
  if (typeof window === 'undefined' || typeof window.localStorage === 'undefined') {
    return {};
  }
  try {
    const raw = window.localStorage.getItem(POKEDEX_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, DiscoveredReactionEntry>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function recordDiscoveredReaction(params: {
  reactionId: string;
  equation: string;
  titleVi: string;
  sourceMode: 'TCG' | 'MOBA' | 'SANDBOX';
}): ReactionDiscoveryResult {
  const store = loadDiscoveredReactions();
  const existing = store[params.reactionId];

  if (existing) {
    const updated: DiscoveredReactionEntry = {
      ...existing,
      timesTriggered: existing.timesTriggered + 1,
    };
    store[params.reactionId] = updated;
    persistPokedex(store);
    return {
      isFirstDiscovery: false,
      bonusElc: 0,
      entry: updated,
      totalDiscovered: Object.keys(store).length,
    };
  }

  const created: DiscoveredReactionEntry = {
    reactionId: params.reactionId,
    equation: params.equation,
    titleVi: params.titleVi,
    sourceMode: params.sourceMode,
    firstDiscoveredAt: new Date().toISOString(),
    timesTriggered: 1,
  };
  store[params.reactionId] = created;
  persistPokedex(store);

  // Award 35 ELC on first live-battle discovery (TCG / MOBA); Sandbox previews record without farming ELC
  const bonusElc = params.sourceMode === 'SANDBOX' ? 0 : 35;
  return {
    isFirstDiscovery: true,
    bonusElc,
    entry: created,
    totalDiscovered: Object.keys(store).length,
  };
}

function persistPokedex(data: Record<string, DiscoveredReactionEntry>): void {
  if (typeof window === 'undefined' || typeof window.localStorage === 'undefined') return;
  try {
    window.localStorage.setItem(POKEDEX_STORAGE_KEY, JSON.stringify(data));
  } catch {
    // ignore storage quota errors
  }
}
