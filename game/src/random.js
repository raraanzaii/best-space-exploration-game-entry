// Seeded randomness (mulberry32) and the name foundry. A seed builds one galaxy and the
// same galaxy on every machine, which is what lets the screenshot scenes and the Node
// simulation replay a run exactly.

/** mulberry32: a small, fast, seedable PRNG. Returns a function giving floats in [0, 1). */
export function mulberry32(seed) {
  let state = seed >>> 0;
  return function nextRandom() {
    state = (state + 0x6d2b79f5) | 0;
    let z = state;
    z = Math.imul(z ^ (z >>> 15), z | 1);
    z = (z + Math.imul(z ^ (z >>> 7), z | 61)) ^ z;
    return ((z ^ (z >>> 14)) >>> 0) / 4294967296;
  };
}

/** A float somewhere in [lo, hi). */
export function range(rng, lo, hi) {
  return lo + rng() * (hi - lo);
}

/** A whole number somewhere in [lo, hi], both ends included. */
export function intRange(rng, lo, hi) {
  return lo + Math.floor(rng() * (hi - lo + 1));
}

/** One element of a list, chosen by the stream. */
export function pick(rng, list) {
  return list[Math.floor(rng() * list.length)];
}

/** True with probability p. */
export function chance(rng, p) {
  return rng() < p;
}

const HEAD_PARTS = ['Vey', 'Ost', 'Kel', 'Mir', 'Tha', 'Zor', 'An', 'Bel', 'Cor', 'Dra', 'Es', 'Fal', 'Gor', 'Hal', 'Is', 'Jor', 'Kas', 'Lyr', 'Mor', 'Nym', 'Or', 'Pel', 'Quel', 'Ryn', 'Sel', 'Tor', 'Ul', 'Ves', 'Wyn', 'Xan', 'Yor', 'Zel'];
const TAIL_PARTS = ['ara', 'ion', 'essa', 'une', 'ath', 'ore', 'is', 'ane', 'ora', 'um', 'ek', 'ira', 'os', 'une', 'ax', 'eth', 'ia', 'on', 'ur', 'ys'];

/**
 * Mint a star name — "Veyara", "Kellion" — that this galaxy has not used yet. After sixty
 * collisions (in practice: never) a Major/Minor/Prime suffix settles the matter instead.
 */
export function starName(rng, usedNames) {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    const candidate = pick(rng, HEAD_PARTS) + pick(rng, TAIL_PARTS);
    if (!usedNames.has(candidate)) {
      usedNames.add(candidate);
      return candidate;
    }
  }
  const fallback = pick(rng, HEAD_PARTS) + pick(rng, TAIL_PARTS) + ' ' + pick(rng, ['Major', 'Minor', 'Prime']);
  usedNames.add(fallback);
  return fallback;
}

const ROMAN_NUMERALS = ['I', 'II', 'III', 'IV', 'V', 'VI'];

/** Worlds are numbered after their star: Meridian I, Meridian II, and so on. */
export function planetName(star, index) {
  return star + ' ' + ROMAN_NUMERALS[index % ROMAN_NUMERALS.length];
}
