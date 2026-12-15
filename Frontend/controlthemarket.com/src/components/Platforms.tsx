// The four platforms we run campaigns on, drawn as small logos.
const LOGOS: Record<string, React.ReactNode> = {
  YouTube: (
    <svg viewBox="0 0 28 20" width="28" height="20" aria-hidden="true"><rect width="28" height="20" rx="5.5" fill="#ff0033" /><path d="M11.200 5.800v8.400L18.800 10z" fill="#fff" /></svg>
  ),
  Instagram: (
    <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
      <defs><linearGradient id="ig" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stopColor="#fdc830" /><stop offset=".45" stopColor="#f5365c" /><stop offset="1" stopColor="#7b3fe4" /></linearGradient></defs>
      <rect width="24" height="24" rx="7" fill="url(#ig)" /><rect x="5" y="5" width="14" height="14" rx="4.200" fill="none" stroke="#fff" strokeWidth="1.800" /><circle cx="12" cy="12" r="3.300" fill="none" stroke="#fff" strokeWidth="1.800" /><circle cx="16.200" cy="7.800" r="1.100" fill="#fff" />
    </svg>
  ),
  Facebook: (
    <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><circle cx="12" cy="12" r="12" fill="#1877f2" /><path d="M13.300 20v-6.800h2.300l.4-2.700h-2.700V8.800c0-.8.2-1.300 1.400-1.300H16V5.100c-.3 0-1.100-.1-2.100-.1-2.100 0-3.500 1.300-3.500 3.600v1.900H8v2.700h2.400V20z" fill="#fff" /></svg>
  ),
  TikTok: (
    <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><rect width="24" height="24" rx="7" fill="#0b0b0f" /><path d="M13.200 5h2.300c.2 1.600 1.200 2.700 2.800 2.900v2.300c-1 0-2-.3-2.800-.9v4.600a4.100 4.100 0 11-4.100-4.100c.3 0 .5 0 .8.100v2.400a1.800 1.800 0 101.100 1.700z" fill="#fff" /></svg>
  ),
};

export function PlatformLogo({ name }: { name: string }) {
  return <>{LOGOS[name] ?? null}</>;
}
