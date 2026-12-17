// The Control The Market logo mark: a genie rising from a magic lamp, inside a dark rounded square (same drawing as app/icon.svg).
export const Mark = ({ size = 28 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" className="mark">
    <rect width="32" height="32" rx="7" fill="#07090d"/>
    <path fill="#22d36b" d="M5.800 20.200C3.800 17.6 7.400 16.8 9.600 15.6C11.2 14.6 10.600 13.4 9.800 12.2C9 11 7.600 10.2 7.400 9.4C8.200 7.800 11 7.6 13.600 7.8C16.400 7.6 20 7.8 21.2 9.2C21 10.8 19.400 11.4 18.600 12.4C18 15 16 16.4 13.800 17.2C10.800 18.200 7.800 18.400 5.800 20.200Z"/>
    <g fill="#22d36b">
    <circle cx="14.2" cy="5.200" r="2.900"/>
    <circle cx="15" cy="1.900" r="1.100"/>
    </g>
    <g fill="none" stroke="#07090d" strokeLinecap="round">
    <path strokeWidth=".9" d="M8.400 10C11 10.400 14 11.200 17.400 13M20.200 10C17.600 10.400 14.6 11.200 11.200 13"/>
    <path strokeWidth=".7" d="M13 5.800C13.800 6.600 15 6.600 15.800 5.800"/>
    </g>
    <g fill="#07090d">
    <circle cx="13.200" cy="4.600" r=".5"/>
    <circle cx="15.600" cy="4.600" r=".5"/>
    </g>
    <g fill="#f5c542">
    <path d="M5.5 20.200C8.200 20 10 22.400 13 22.800C14.4 21.400 16.6 20.800 19 20.800C22.600 20.800 25 22.200 25.400 24.400C24.400 26.800 22 28 19 28C15.800 28 13.600 27 12.400 25.300C9.400 24.800 6.800 22.800 5.500 20.200Z"/>
    <path d="M16 21C16.400 19.700 17.600 19.100 19 19.100S21.600 19.700 22 21ZM17.2 27.600H20.800L23.200 30.200H14.800Z"/>
    </g>
    <path d="M24.600 22.800C27 20.800 29.800 21.400 29.4 23.600C29 25.400 27 26.400 24.200 26" fill="none" stroke="#f5c542" strokeWidth="1.700" strokeLinecap="round"/>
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
