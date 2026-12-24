//! Deterministic, WASM-safe SplitMix64 + Xoshiro256++ PRNG.
//!
//! Zero OS entropy or I/O dependencies so identical seeds produce bit-identical
//! decks, booster packs, combat outcomes, and AI rolls across native server and WASM.

use serde::{Deserialize, Serialize};

/// Deterministic 256-bit PRNG (Xoshiro256++) seeded via SplitMix64.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct DeterministicRng {
    state: [u64; 4],
}

impl DeterministicRng {
    /// Create a new deterministic generator from a 64-bit seed.
    pub fn from_seed(seed: u64) -> Self {
        let mut sm = seed;
        let mut state = [0u64; 4];
        for slot in &mut state {
            sm = sm.wrapping_add(0x9E37_79B9_7F4A_7C15);
            let mut z = sm;
            z = (z ^ (z >> 30)).wrapping_mul(0xBF58_476D_1CE4_E5B9);
            z = (z ^ (z >> 27)).wrapping_mul(0x94D0_49BB_1331_11EB);
            *slot = z ^ (z >> 31);
        }
        if state == [0, 0, 0, 0] {
            state[0] = 0xDEAD_BEEF_CAFE_BABEu64;
        }
        Self { state }
    }

    /// Generate the next `u64` value.
    pub fn next_u64(&mut self) -> u64 {
        let result = self.state[0]
            .wrapping_add(self.state[3])
            .rotate_left(23)
            .wrapping_add(self.state[0]);

        let t = self.state[1] << 17;

        self.state[2] ^= self.state[0];
        self.state[3] ^= self.state[1];
        self.state[1] ^= self.state[2];
        self.state[0] ^= self.state[3];

        self.state[2] ^= t;
        self.state[3] = self.state[3].rotate_left(45);

        result
    }

    /// Generate a uniform value in `0..upper` (returns 0 if `upper == 0`).
    pub fn next_usize(&mut self, upper: usize) -> usize {
        if upper <= 1 {
            return 0;
        }
        let upper_u64 = upper as u64;
        let zone = u64::MAX - (u64::MAX % upper_u64);
        loop {
            let v = self.next_u64();
            if v < zone {
                return (v % upper_u64) as usize;
            }
        }
    }

    /// Generate a uniform `u32` in `low..=high`.
    pub fn range_u32(&mut self, low: u32, high: u32) -> u32 {
        if high <= low {
            return low;
        }
        let span = (high - low) as usize + 1;
        low + self.next_usize(span) as u32
    }

    /// Generate a uniform `f64` in `[0.0, 1.0)`.
    pub fn next_f64(&mut self) -> f64 {
        const SCALE: f64 = 1.0 / ((1u64 << 53) as f64);
        ((self.next_u64() >> 11) as f64) * SCALE
    }

    /// Deterministic Fisher-Yates shuffle.
    pub fn shuffle<T>(&mut self, slice: &mut [T]) {
        if slice.len() <= 1 {
            return;
        }
        for i in (1..slice.len()).rev() {
            let j = self.next_usize(i + 1);
            slice.swap(i, j);
        }
    }

    /// Choose one item from a weighted slice. Returns `None` only if empty or all weights are 0.
    pub fn choose_weighted<'a, T>(&mut self, items: &'a [(T, u32)]) -> Option<&'a T> {
        let total: u64 = items.iter().map(|(_, w)| u64::from(*w)).sum();
        if total == 0 {
            return None;
        }
        let mut roll = self.next_usize(total as usize) as u64;
        for (item, w) in items {
            let weight = u64::from(*w);
            if roll < weight {
                return Some(item);
            }
            roll -= weight;
        }
        items.last().map(|(item, _)| item)
    }
}
