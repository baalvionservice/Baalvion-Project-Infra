'use client';

import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AREAS, TOOLS, search, type Tool } from '@/lib/tools';

/** "Go to tool…": a keyboard-first jump list over every page in the app. Opens with / or Ctrl+K (Cmd+K on Mac). */
export function ToolSearch({ open, onClose, labelOf }: { open: boolean; onClose: () => void; labelOf: (t: Tool) => string }) {
  const router = useRouter();
  const [q, setQ] = useState('');
  const [at, setAt] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const id = useId();
  const all = useMemo(() => TOOLS.map((tool) => ({ tool, label: labelOf(tool) })), [labelOf]);
  const hits = useMemo(() => search(q, all), [q, all]);
  const areaName = (t: Tool) => AREAS.find((a) => a.id === t.area)?.label ?? '';

  useEffect(() => { if (open) { setQ(''); setAt(0); setTimeout(() => input.current?.focus(), 0); } }, [open]);
  useEffect(() => { setAt(0); }, [q]);
  useEffect(() => { list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' }); }, [at]);

  if (!open) return null;
  const go = (t: Tool) => { onClose(); router.push(t.href); };
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') { e.preventDefault(); onClose(); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); setAt((i) => Math.min(hits.length - 1, i + 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setAt((i) => Math.max(0, i - 1)); }
    else if (e.key === 'Home') { e.preventDefault(); setAt(0); }
    else if (e.key === 'End') { e.preventDefault(); setAt(Math.max(0, hits.length - 1)); }
    else if (e.key === 'Enter' && hits[at]) { e.preventDefault(); go(hits[at].tool); }
    else if (e.key === 'Tab') { e.preventDefault(); input.current?.focus(); } // keep focus inside the dialog
  };

  return (
    <div className="ts-back" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="ts-box" role="dialog" aria-modal="true" aria-label="Go to tool" onKeyDown={onKey}>
        <div className="ts-field">
          <span aria-hidden="true">⌕</span>
          <input ref={input} autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Go to tool…" role="combobox" aria-expanded="true" aria-controls={`${id}-list`}
            aria-activedescendant={hits[at] ? `${id}-${at}` : undefined} aria-autocomplete="list" autoComplete="off" spellCheck={false} maxLength={60} />
          <kbd>Esc</kbd>
        </div>
        <ul id={`${id}-list`} ref={list} role="listbox" aria-label="Tools">
          {hits.map((h, i) => (
            <li key={h.tool.href} id={`${id}-${i}`} role="option" aria-selected={i === at} className={i === at ? 'on' : undefined} onMouseMove={() => setAt(i)} onClick={() => go(h.tool)}>
              <span aria-hidden="true" className="ts-ico">{h.tool.icon}</span>
              <span className="ts-name">{h.label}</span>
              <small>{[areaName(h.tool), h.tool.group].filter(Boolean).join(' › ')}</small>
            </li>
          ))}
          {hits.length === 0 && <li className="ts-none" role="presentation">Nothing found for “{q}”. Tools that need data YouTube does not publish are explained on the “What YouTube data cannot show” page.</li>}
        </ul>
        <p className="ts-hint" aria-live="polite">{hits.length} tool{hits.length === 1 ? '' : 's'} · ↑ ↓ to move · Enter to open</p>
      </div>
    </div>
  );
}
