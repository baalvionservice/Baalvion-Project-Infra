import Link from 'next/link';

export function Logo() {
  return (
    <Link href="/" className="focus-ring flex items-center gap-2 rounded-md" aria-label="Baalvion AI home">
      <svg viewBox="0 0 32 32" className="h-7 w-7" aria-hidden>
        <defs>
          <linearGradient id="lg" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="hsl(var(--accent))" />
            <stop offset="1" stopColor="hsl(var(--iris))" />
          </linearGradient>
        </defs>
        <rect width="32" height="32" rx="9" fill="url(#lg)" />
        <path d="M10 8h7.5a4.5 4.5 0 0 1 2.4 8.3A4.8 4.8 0 0 1 17.8 25H10V8Zm3.4 3v4.2h3.7a2.1 2.1 0 1 0 0-4.2h-3.7Zm0 7v4h4.2a2 2 0 1 0 0-4h-4.2Z" fill="hsl(var(--on-accent))" />
      </svg>
      <span className="heading text-[1.05rem]">Baalvion <span className="text-accent">AI</span></span>
    </Link>
  );
}
