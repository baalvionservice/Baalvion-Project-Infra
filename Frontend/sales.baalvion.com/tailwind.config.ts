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
        line: token('line'),
        ink: token('ink'),
        body: token('body'),
        muted: token('muted'),
        navy: token('navy'),
        teal: token('teal'),
        bright: token('bright'),
        warn: token('warn'),
        danger: token('danger'),
      },
      fontFamily: {
        display: ['"Inter Tight Variable"', 'system-ui', 'sans-serif'],
        sans: ['"Inter Variable"', 'system-ui', 'sans-serif'],
        mono: ['"IBM Plex Mono"', 'ui-monospace', 'monospace'],
      },
    },
  },
};

export default config;
