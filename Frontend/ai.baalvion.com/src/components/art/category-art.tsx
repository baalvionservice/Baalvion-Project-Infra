import { PALETTES, hash, rng } from './seed';

type Kind = 'image' | 'video' | 'audio' | '3d' | 'text';

// Server and browser can disagree in the last float digits, which breaks hydration.
const n = (v: number) => Math.round(v * 100) / 100;

// Drawn, not generated: each medium has its own visual family so a card reads as "video" or
// "3D" at a glance, and the seed varies the composition so no two cards repeat.
export function CategoryArt({ kind, seed, palette, className }: { kind: Kind; seed: string; palette?: number; className?: string }) {
  const r = rng(hash(`${kind}:${seed}`));
  const p = PALETTES[palette ?? hash(seed) % PALETTES.length]!;
  const W = 400;
  const H = 260;
  const shapes: React.ReactNode[] = [];

  if (kind === 'text') {
    // Ragged lines of copy, with one word picked out per paragraph.
    for (let row = 0; row < 11; row++) {
      let x = 28;
      const y = 26 + row * 20;
      const picked = Math.floor(r() * 5);
      for (let word = 0; x < W - 60; word++) {
        const w = 18 + r() * 46;
        shapes.push(<rect key={`${row}-${word}`} x={n(x)} y={y} width={n(Math.min(w, W - 28 - x))} height={7} fill={word === picked && row % 3 === 0 ? p.a : p.c} opacity={word === picked && row % 3 === 0 ? 1 : 0.35} />);
        x += w + 8;
        if (row % 4 === 3 && x > W / 2) break;
      }
    }
  } else if (kind === 'image') {
    // Halftone: dot size follows a soft radial field around two random centres.
    const c1 = [r() * W, r() * H];
    const c2 = [r() * W, r() * H];
    const step = 14;
    for (let x = step / 2; x < W; x += step) {
      for (let y = step / 2; y < H; y += step) {
        const d1 = Math.hypot(x - c1[0]!, y - c1[1]!) / 220;
        const d2 = Math.hypot(x - c2[0]!, y - c2[1]!) / 180;
        const v = Math.max(0, 1 - Math.min(d1, d2));
        if (v < 0.05) continue;
        shapes.push(<circle key={`${x}-${y}`} cx={x} cy={y} r={n((step / 2) * v)} fill={d1 < d2 ? p.a : p.b} />);
      }
    }
  } else if (kind === 'video') {
    // A strip of frames, each a step further through the same motion.
    const frames = 5;
    const fw = W / frames;
    const start = r() * 0.4;
    for (let i = 0; i < frames; i++) {
      const t = start + i * 0.14;
      shapes.push(<rect key={`f${i}`} x={n(i * fw + 6)} y={40} width={n(fw - 12)} height={H - 80} fill={p.c} opacity={n(0.08 + i * 0.03)} />);
      shapes.push(<rect key={`o${i}`} x={n(i * fw + 6 + (fw - 12) * t * 0.6)} y={n(70 + 60 * Math.sin(t * 6))} width={n((fw - 12) * 0.38)} height={n((fw - 12) * 0.38)} fill={p.a} />);
      shapes.push(<circle key={`c${i}`} cx={n(i * fw + fw / 2)} cy={n(H - 60 - 40 * t)} r={n(10 + 6 * t)} fill={p.b} />);
      for (let h = 0; h < 6; h++) shapes.push(<rect key={`s${i}${h}`} x={n(i * fw + 10 + h * ((fw - 20) / 6))} y={18} width={6} height={10} fill={p.c} opacity={0.5} />);
      for (let h = 0; h < 6; h++) shapes.push(<rect key={`b${i}${h}`} x={n(i * fw + 10 + h * ((fw - 20) / 6))} y={H - 28} width={6} height={10} fill={p.c} opacity={0.5} />);
    }
  } else if (kind === 'audio') {
    const bars = 48;
    const bw = W / bars;
    const f1 = 2 + r() * 4;
    const f2 = 7 + r() * 9;
    for (let i = 0; i < bars; i++) {
      const t = i / bars;
      const amp = Math.abs(Math.sin(t * f1 * Math.PI) * 0.7 + Math.sin(t * f2 * Math.PI + r()) * 0.3) * (0.35 + r() * 0.65);
      const h = Math.max(4, amp * (H - 60));
      shapes.push(<rect key={i} x={n(i * bw + 1.5)} y={n((H - h) / 2)} width={n(bw - 3)} height={n(h)} fill={i % 7 === 0 ? p.b : p.a} />);
    }
  } else {
    // Wireframe mesh: a deformed grid projected isometrically.
    const g = 9;
    const pts: [number, number][][] = [];
    const k = 0.6 + r() * 0.8;
    for (let i = 0; i <= g; i++) {
      pts.push([]);
      for (let j = 0; j <= g; j++) {
        const u = i / g - 0.5;
        const v = j / g - 0.5;
        const z = Math.cos(Math.hypot(u, v) * Math.PI * 2 * k) * 0.25;
        pts[i]!.push([n(W / 2 + (u - v) * 230), n(H / 2 + 20 + (u + v) * 120 - z * 140)]);
      }
    }
    for (let i = 0; i <= g; i++) {
      shapes.push(<polyline key={`r${i}`} points={pts[i]!.map((q) => q.join(',')).join(' ')} fill="none" stroke={p.a} strokeWidth={1.4} />);
      shapes.push(<polyline key={`c${i}`} points={pts.map((row) => row[i]!.join(',')).join(' ')} fill="none" stroke={i === Math.floor(g / 2) ? p.b : p.a} strokeWidth={1.4} />);
    }
  }

  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid slice" className={className} aria-hidden role="presentation">
      <rect width={W} height={H} fill={p.bg} />
      {shapes}
    </svg>
  );
}
