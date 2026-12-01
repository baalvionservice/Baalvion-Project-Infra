'use client';

import { useEffect, useState } from 'react';
import { api } from '@/lib/api/client';
import { MODE_LABEL, type Mode } from '@/lib/tasks';
import type { Model } from '@/lib/types';
import { Button, Field, Input, LoadingState, Select, useToast } from '@/components/ui';

interface Prefs { mode: Mode; maxCredits: number | null; excludedProviders: string[] }

export function ModelPreferences() {
  const toast = useToast();
  const [prefs, setPrefs] = useState<Prefs | null>(null);
  const [providers, setProviders] = useState<{ id: string; name: string }[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api.get<Prefs>('/preferences').then((r) => r.ok && setPrefs(r.data));
    api.get<Model[]>('/catalog/models').then((r) => r.ok && setProviders([...new Map(r.data.map((m) => [m.provider.id, m.provider])).values()]));
  }, []);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!prefs) return;
    setSaving(true);
    const r = await api.put<Prefs>('/preferences', prefs);
    setSaving(false);
    if (!r.ok) return toast('error', r.error.message);
    setPrefs(r.data);
    toast('ok', 'Preferences saved');
  }

  return (
    <section id="preferences" className="card p-6">
      <h2 className="heading text-base">Model selection</h2>
      <p className="mt-1 text-sm text-muted">Used when you, or your code, let Baalvion choose the model.</p>
      {!prefs ? <div className="mt-4"><LoadingState rows={2} /></div> : (
        <form onSubmit={save} className="mt-4 space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Default mode" htmlFor="pref-mode">
              <Select id="pref-mode" value={prefs.mode} onChange={(e) => setPrefs({ ...prefs, mode: e.target.value as Mode })}>
                {(Object.keys(MODE_LABEL) as Mode[]).map((m) => <option key={m} value={m}>{MODE_LABEL[m]}</option>)}
              </Select>
            </Field>
            <Field label="Most to spend per generation (credits)" htmlFor="pref-max" hint="Empty means no limit.">
              <Input id="pref-max" type="number" min={1} value={prefs.maxCredits ?? ''} onChange={(e) => setPrefs({ ...prefs, maxCredits: e.target.value ? Number(e.target.value) : null })} />
            </Field>
          </div>
          {providers.length > 0 && (
            <fieldset>
              <legend className="mb-1 text-sm font-medium">Never use these providers</legend>
              <div className="flex flex-wrap gap-4 text-sm">
                {providers.map((p) => (
                  <label key={p.id} className="flex items-center gap-2">
                    <input type="checkbox" className="h-4 w-4 accent-[hsl(var(--accent))]" checked={prefs.excludedProviders.includes(p.id)}
                      onChange={(e) => setPrefs({ ...prefs, excludedProviders: e.target.checked ? [...prefs.excludedProviders, p.id] : prefs.excludedProviders.filter((x) => x !== p.id) })} />
                    {p.name}
                  </label>
                ))}
              </div>
            </fieldset>
          )}
          <Button type="submit" size="sm" loading={saving}>Save preferences</Button>
        </form>
      )}
    </section>
  );
}
