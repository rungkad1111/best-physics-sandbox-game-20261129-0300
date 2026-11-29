// A small seeded random number generator (mulberry32): the same seed gives the
// same game, which is what makes the screenshot scenes repeatable. The hash below
// lets a test prove two staged scenes are byte-for-byte the same simulation.

// Mulberry32: a 32-bit state, a few integer multiplies, a float in [0, 1).
export function createRandom(seed) {
  let a = seed | 0;
  return function random() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * A deterministic fingerprint of a particle cloud: FNV-1a over the positions
 * rounded to a thousandth of a pixel. Two runs of the same staged scene hash
 * identically; any difference in the simulation shows up here.
 */
export function stateHash(particles) {
  let h = 0x811c9dc5;
  for (let i = 0; i < particles.length; i += 1) {
    const p = particles[i];
    if (p.dead) continue;
    const x = Math.round(p.x * 1000);
    const y = Math.round(p.y * 1000);
    h ^= x & 0xffff;
    h = Math.imul(h, 0x01000193);
    h ^= (x >>> 16) & 0xffff;
    h = Math.imul(h, 0x01000193);
    h ^= y & 0xffff;
    h = Math.imul(h, 0x01000193);
    h ^= (y >>> 16) & 0xffff;
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}
