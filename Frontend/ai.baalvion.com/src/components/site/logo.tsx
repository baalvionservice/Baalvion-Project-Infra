import Link from 'next/link';

export function Mark({ className = 'h-7 w-7', inverted = false }: { className?: string; inverted?: boolean }) {
  const frame = inverted ? 'hsl(var(--paper))' : 'currentColor';
  const hole = inverted ? 'hsl(var(--ink))' : 'hsl(var(--ground))';
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden>
      <rect width="32" height="32" fill={frame} />
      <rect x="7" y="7" width="8" height="8" fill="hsl(var(--accent))" />
      <rect x="17" y="7" width="8" height="8" fill={hole} />
      <rect x="7" y="17" width="8" height="8" fill={hole} />
      <rect x="17" y="17" width="8" height="8" fill="hsl(var(--iris))" />
    </svg>
  );
}

export function Logo() {
  return (
    <Link href="/" className="focus-ring flex items-center gap-2.5 rounded-[2px] text-foreground" aria-label="Baalvion AI home">
      <Mark />
      <span className="font-display text-[1.15rem] font-bold tracking-[-0.04em]">Baalvion<span className="text-accent">AI</span></span>
    </Link>
  );
}
