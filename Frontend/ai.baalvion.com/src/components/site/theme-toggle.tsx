'use client';

import { Moon, Sun } from 'lucide-react';
import { useEffect, useState } from 'react';

export function ThemeToggle() {
  const [light, setLight] = useState(false);
  useEffect(() => setLight(document.documentElement.classList.contains('light')), []);
  const toggle = () => {
    const next = !light;
    setLight(next);
    document.documentElement.classList.toggle('light', next);
    try { localStorage.setItem('theme', next ? 'light' : 'dark'); } catch { /* private mode */ }
  };
  return (
    <button type="button" onClick={toggle} className="focus-ring grid h-9 w-9 place-items-center rounded-full text-muted hover:bg-surface-2 hover:text-foreground" aria-label={light ? 'Switch to dark theme' : 'Switch to light theme'}>
      {light ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
    </button>
  );
}
