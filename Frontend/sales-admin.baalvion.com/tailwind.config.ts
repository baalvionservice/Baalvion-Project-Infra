import type { Config } from 'tailwindcss';
import baalvionDesign from '@baalvion/design/tailwind';

const token = (name: string) => `rgb(var(--${name}) / <alpha-value>)`;

const config: Config = {
  presets: [baalvionDesign],
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ground: token('ground'),
        surface: token('surface'),
        sand: token('sand'),
        line: token('line'),
        ink: token('ink'),
        body: token('body'),
        muted: token('muted'),
        accent: token('accent'),
        deep: token('deep'),
        soft: token('soft'),
        gold: token('gold'),
        warn: token('warn'),
        danger: token('danger'),
      },
      fontFamily: {
        display: ['"Iowan Old Style"', '"Palatino Linotype"', 'Palatino', '"Book Antiqua"', 'Georgia', 'serif'],
        sans: ['"Inter Variable"', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        card: '0 1px 2px rgb(var(--bv-shadow-rgb) / 0.05), 0 6px 20px -12px rgb(var(--bv-shadow-rgb) / 0.18)',
      },
    },
  },
};

export default config;
