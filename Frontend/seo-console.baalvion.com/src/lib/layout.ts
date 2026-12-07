// Places pages on a plane: linked pages are pulled together, all pages push each other apart. It
// runs a fixed number of steps from a fixed start, so the same site always looks the same.
export interface Placed { x: number; y: number }

export function layout(count: number, edges: [number, number][], groups: number[], steps = 220): Placed[] {
  const size = 1000;
  const spots = Array.from({ length: count }, (_, i) => {
    const turn = (groups[i]! + 1) * 2.4 + i * 0.35;
    const radius = 120 + (i % 17) * 18;
    return { x: size / 2 + Math.cos(turn) * radius, y: size / 2 + Math.sin(turn) * radius };
  });
  for (let step = 0; step < steps; step += 1) {
    const cool = 1 - step / steps;
    const push = spots.map(() => ({ x: 0, y: 0 }));
    for (let a = 0; a < count; a += 1) {
      for (let b = a + 1; b < count; b += 1) {
        const dx = spots[a]!.x - spots[b]!.x;
        const dy = spots[a]!.y - spots[b]!.y;
        const d2 = dx * dx + dy * dy + 0.01;
        const f = 300 / d2;
        push[a]!.x += dx * f; push[a]!.y += dy * f; push[b]!.x -= dx * f; push[b]!.y -= dy * f;
      }
    }
    for (const [a, b] of edges) {
      // A link inside a group pulls harder than one across groups, so groups gather.
      const pull = groups[a] === groups[b] && groups[a]! >= 0 ? 0.012 : 0.0015;
      const dx = spots[b]!.x - spots[a]!.x;
      const dy = spots[b]!.y - spots[a]!.y;
      push[a]!.x += dx * pull; push[a]!.y += dy * pull; push[b]!.x -= dx * pull; push[b]!.y -= dy * pull;
    }
    spots.forEach((s, i) => {
      const gx = (size / 2 - s.x) * 0.002;
      const gy = (size / 2 - s.y) * 0.002;
      s.x += Math.max(-12, Math.min(12, (push[i]!.x + gx) * 4)) * cool;
      s.y += Math.max(-12, Math.min(12, (push[i]!.y + gy) * 4)) * cool;
    });
  }
  return spots;
}
