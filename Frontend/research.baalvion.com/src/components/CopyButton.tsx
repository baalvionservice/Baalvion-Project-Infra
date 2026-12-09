'use client';

import { useState } from 'react';
import { Icon } from './Icon';

export function CopyButton({ text, label, icon = 'copy' }: { text: string; label: string; icon?: 'copy' | 'link' }) {
  const [done, setDone] = useState(false);
  async function copy() {
    const value = text || (typeof window !== 'undefined' ? window.location.href : '');
    try {
      await navigator.clipboard.writeText(value);
      setDone(true);
      setTimeout(() => setDone(false), 2000);
    } catch { /* clipboard blocked: nothing to do */ }
  }
  return (
    <button type="button" className="btn" onClick={copy} aria-live="polite">
      <Icon name={done ? 'check' : icon} size={17} /> {done ? 'Copied' : label}
    </button>
  );
}
