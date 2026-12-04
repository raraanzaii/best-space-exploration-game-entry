// Seeded randomness (mulberry32) plus the name foundry. One seed builds one galaxy,
// identically on every machine — that is what lets the screenshot scenes and the Node
// simulation replay a run exactly, frame for frame.

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function range(rng, lo, hi) {
  return lo + rng() * (hi - lo);
}

export function intRange(rng, lo, hi) {
  return Math.floor(range(rng, lo, hi + 1));
}

export function pick(rng, list) {
  return list[Math.floor(rng() * list.length)];
}

export function chance(rng, p) {
  return rng() < p;
}

const NAME_HEAD = ['Vey', 'Ost', 'Kel', 'Mir', 'Tha', 'Zor', 'An', 'Bel', 'Cor', 'Dra', 'Es', 'Fal', 'Gor', 'Hal', 'Is', 'Jor', 'Kas', 'Lyr', 'Mor', 'Nym', 'Or', 'Pel', 'Quel', 'Ryn', 'Sel', 'Tor', 'Ul', 'Ves', 'Wyn', 'Xan', 'Yor', 'Zel'];
const NAME_TAIL = ['ara', 'ion', 'essa', 'une', 'ath', 'ore', 'is', 'ane', 'ora', 'um', 'ek', 'ira', 'os', 'une', 'ax', 'eth', 'ia', 'on', 'ur', 'ys'];

/** A fresh star name in the "Veyara" / "Kellion" shape, never repeated within one galaxy. */
export function starName(rng, used) {
  for (let tries = 0; tries < 60; tries += 1) {
    const name = pick(rng, NAME_HEAD) + pick(rng, NAME_TAIL);
    if (!used.has(name)) {
      used.add(name);
      return name;
    }
  }
  // Sixty collisions is beyond unlikely; a suffix settles it rather than looping forever.
  const name = pick(rng, NAME_HEAD) + pick(rng, NAME_TAIL) + ' ' + pick(rng, ['Major', 'Minor', 'Prime']);
  used.add(name);
  return name;
}

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI'];

export function planetName(star, index) {
  return star + ' ' + ROMAN[index % ROMAN.length];
}
