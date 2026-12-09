export function cryptoRandom() {
  const buf = new Uint32Array(1);
  globalThis.crypto.getRandomValues(buf);
  return buf[0] / 4294967296;
}

export function randomInt(n, rng = cryptoRandom) {
  if (!Number.isInteger(n) || n < 1) throw new Error('randomInt needs a positive count');
  const value = Math.floor(rng() * n);
  return Math.min(Math.max(value, 0), n - 1);
}

export function pick(list, rng = cryptoRandom) {
  return list[randomInt(list.length, rng)];
}

export function shuffle(list, rng = cryptoRandom) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = randomInt(i + 1, rng);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** Deterministic generator for tests and replays (mulberry32). */
export function seededRandom(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
