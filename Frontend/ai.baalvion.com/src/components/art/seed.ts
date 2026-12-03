// Small deterministic PRNG so server and client draw the same picture for the same seed.
export function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

export function rng(seed: number) {
  let a = seed || 1;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const PALETTES = [
  { bg: '#0B0B0D', a: '#FF5A1F', b: '#3A2BFF', c: '#F4F2EC' },
  { bg: '#3A2BFF', a: '#F4F2EC', b: '#FF5A1F', c: '#0B0B0D' },
  { bg: '#FF5A1F', a: '#0B0B0D', b: '#F4F2EC', c: '#3A2BFF' },
  { bg: '#F4F2EC', a: '#0B0B0D', b: '#3A2BFF', c: '#FF5A1F' },
  { bg: '#16161A', a: '#C9C3FF', b: '#FF8A5C', c: '#F4F2EC' },
] as const;
