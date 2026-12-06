'use client';

import { useRouter } from 'next/navigation';
import { useId, useRef, useState, type FormEvent } from 'react';
import { COUNTRIES, languageFor } from '@/lib/countries';
import { Icon } from './Icon';

export function SearchForm({ initialQ = '', initialCountry = 'US', compact = false, autoFocus = false, to = '/explore', button = 'Explore' }: { initialQ?: string; initialCountry?: string; compact?: boolean; autoFocus?: boolean; to?: string; button?: string }) {
  const router = useRouter();
  const [q, setQ] = useState(initialQ);
  const [country, setCountry] = useState(initialCountry);
  const id = useId();
  const input = useRef<HTMLInputElement>(null);

  function submit(event: FormEvent) {
    event.preventDefault();
    const text = q.replace(/\s+/g, ' ').trim();
    // Nothing to search yet: put the cursor in the box instead of showing a dead button.
    if (text.length < 2) { input.current?.focus(); return; }
    router.push(`${to}?${new URLSearchParams({ q: text, country, lang: languageFor(country) })}`);
  }

  return (
    <form className={`search${compact ? ' compact' : ''}`} onSubmit={submit} role="search">
      <label className="field" htmlFor={`${id}-q`}>
        <Icon name="search" />
        <span className="sr-only">Keyword</span>
        <input
          ref={input} id={`${id}-q`} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Keyword or topic, e.g. budget tips"
          maxLength={80} autoComplete="off" autoFocus={autoFocus} enterKeyHint="search"
        />
      </label>
      <span className="divider" aria-hidden="true" />
      <label className="field country" htmlFor={`${id}-c`}>
        <Icon name="globe" />
        <span className="sr-only">Country</span>
        <select id={`${id}-c`} value={country} onChange={(e) => setCountry(e.target.value)}>
          {COUNTRIES.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
        </select>
      </label>
      <button className="btn btn-primary btn-lg" type="submit" >{button} <Icon name="arrow" size={18} /></button>
    </form>
  );
}
