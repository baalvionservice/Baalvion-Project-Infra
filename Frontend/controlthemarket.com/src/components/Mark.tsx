// The Control The Market logo mark: a rising line inside a dark rounded square.
export const Mark = ({ size = 28 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" className="mark">
    <defs><linearGradient id="mk" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stopColor="#0ea45e" /><stop offset="1" stopColor="#38d9a0" /></linearGradient></defs>
    <rect width="32" height="32" rx="9" fill="#0b1210" />
    <path d="M7 21.5l5.5-6 4.5 3.5L25 9.5" fill="none" stroke="url(#mk)" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
    <circle cx="25" cy="9.5" r="2.4" fill="#38d9a0" />
  </svg>
);

const P: Record<string, string> = {
  check: 'M5 12.5l4.2 4.2L19 7',
  shield: 'M12 3l7 3v5.5c0 4.4-2.9 7.6-7 9.5-4.1-1.900-7-5.100-7-9.500V6l7-3zm-3 8.500l2.200 2.200L15.500 9.500',
  eye: 'M2 12s3.600-6.500 10-6.500S22 12 22 12s-3.600 6.500-10 6.500S2 12 2 12zm10 3a3 3 0 100-6 3 3 0 000 6z',
  people: 'M16 20v-1.500a3.500 3.500 0 00-3.500-3.500h-5A3.500 3.500 0 004 18.500V20M10 11.500a3.500 3.500 0 100-7 3.500 3.500 0 000 7zm10 8.500v-1.500a3.500 3.500 0 00-2.500-3.300M15.500 4.700a3.500 3.500 0 010 6.600',
  label: 'M3 12V5a2 2 0 012-2h7l9 9-9 9-9-9zm5-4.500h.01',
  layers: 'M12 3l9 5-9 5-9-5 9-5zm-9 9l9 5 9-5M3 16l9 5 9-5',
  bolt: 'M13 3L5 13.500h6L10 21l8-10.500h-6L13 3z',
  globe: 'M12 21a9 9 0 100-18 9 9 0 000 18zM3 12h18M12 3c2.500 2.500 3.800 5.500 3.800 9S14.500 18.500 12 21c-2.500-2.500-3.800-5.500-3.800-9S9.500 5.500 12 3z',
};
export const Ico = ({ name, size = 22 }: { name: keyof typeof P; size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={P[name]} /></svg>
);
