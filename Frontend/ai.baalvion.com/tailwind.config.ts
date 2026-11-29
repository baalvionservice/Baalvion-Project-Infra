import type { Config } from 'tailwindcss';
import baalvionDesign from '@baalvion/design/tailwind';

const config: Config = {
  presets: [baalvionDesign],
  darkMode: ['class'],
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ground: 'hsl(var(--ground))',
        surface: 'hsl(var(--surface))',
        'surface-2': 'hsl(var(--surface-2))',
        line: 'hsl(var(--line))',
        'line-strong': 'hsl(var(--line-strong))',
        foreground: 'hsl(var(--foreground))',
        muted: 'hsl(var(--muted))',
        accent: 'hsl(var(--accent))',
        'accent-strong': 'hsl(var(--accent-strong))',
        'accent-soft': 'hsl(var(--accent-soft))',
        'on-accent': 'hsl(var(--on-accent))',
        iris: 'hsl(var(--iris))',
        ok: 'hsl(var(--ok))',
        warn: 'hsl(var(--warn))',
        danger: 'hsl(var(--danger))',
      },
      fontFamily: {
        display: ['var(--font-display)', 'system-ui', 'sans-serif'],
        sans: ['var(--font-text)', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['var(--font-mono)', 'ui-monospace', 'monospace'],
      },
      maxWidth: { site: '80rem', prose: '44rem' },
      borderRadius: { card: '1rem' },
      boxShadow: {
        card: '0 1px 0 hsl(var(--foreground) / 0.04) inset, 0 1px 2px hsl(0 0% 0% / 0.2)',
        glow: '0 0 0 1px hsl(var(--accent) / 0.35), 0 8px 40px -8px hsl(var(--accent) / 0.35)',
      },
      keyframes: {
        shimmer: { '0%': { backgroundPosition: '-200% 0' }, '100%': { backgroundPosition: '200% 0' } },
        rise: { '0%': { opacity: '0', transform: 'translateY(8px)' }, '100%': { opacity: '1', transform: 'none' } },
      },
      animation: {
        shimmer: 'shimmer 2.2s linear infinite',
        rise: 'rise 0.5s cubic-bezier(0.2, 0.7, 0.2, 1) both',
      },
    },
  },
  plugins: [],
};

export default config;
