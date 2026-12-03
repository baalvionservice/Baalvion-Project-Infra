'use client';

import { useCallback, useEffect, useState } from 'react';
import { Palette, Plus, Trash2, X } from 'lucide-react';
import { api } from '@/lib/api/client';
import type { Account, Brand, Snippet } from '@/lib/studio-types';
import { canWrite, type Workspace } from '@/lib/workspaces';
import { WorkspaceGate } from '@/components/content/workspace-gate';
import { LibraryPicker } from '@/components/content/library-picker';
import { Button, EmptyState, ErrorState, Field, Input, LoadingState, Notice, PageHeader, Select, Textarea, cn, useToast } from '@/components/ui';

function BrandForm({ ws, brand, onSaved, onDeleted }: { ws: Workspace; brand: Brand | null; onSaved: (b: Brand) => void; onDeleted: () => void }) {
  const toast = useToast();
  const base = `/workspaces/${ws.id}`;
  const writer = canWrite(ws);
  const [colors, setColors] = useState(brand?.colors ?? []);
  const [descriptions, setDescriptions] = useState(brand?.descriptions ?? []);
  const [logo, setLogo] = useState({ id: brand?.logoUploadId ?? null, url: brand?.logoUrl ?? null });
  const [picking, setPicking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [chosen, setChosen] = useState<string[]>(brand?.preferences.accounts ?? []);
  useEffect(() => { api.get<Account[]>(`${base}/social-accounts`).then((r) => r.ok && setAccounts(r.data)); }, [base]);
  const [error, setError] = useState<string | null>(null);

  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const s = (k: string) => String(f.get(k) ?? '').trim();
    const body = {
      name: s('name'), tagline: s('tagline') || null, description: s('description') || null, voice: s('voice') || null, visualStyle: s('visualStyle') || null,
      language: s('language') || 'en', defaultHashtags: s('hashtags').split(/[\s,]+/).filter(Boolean), colors,
      descriptions: descriptions.filter((d) => d.label.trim() && d.text.trim()),
      preferences: { callToAction: s('callToAction'), avoid: s('avoid'), accounts: chosen.filter((id) => accounts.some((a) => a.id === id)) }, logoUploadId: logo.id,
    };
    setBusy(true);
    setError(null);
    const r = brand ? await api.patch<Brand>(`${base}/brands/${brand.id}`, body) : await api.post<Brand>(`${base}/brands`, body);
    setBusy(false);
    if (!r.ok) return setError(Object.values(r.error.details).flat().join(' ') || r.error.message);
    toast('ok', 'Brand saved');
    onSaved(r.data);
  }
  async function remove() {
    if (!confirm(`Delete the brand ${brand!.name}? Its saved prompts and templates are deleted. Posts and files stay.`)) return;
    const r = await api.delete(`${base}/brands/${brand!.id}`);
    if (!r.ok) return toast('error', r.error.message);
    onDeleted();
  }

  return (
    <form onSubmit={save} className="card space-y-5 p-5">
      <fieldset disabled={!writer} className="space-y-5">
        <div className="flex flex-wrap items-start gap-4">
          <button type="button" onClick={() => setPicking(true)} className="focus-ring grid h-24 w-24 shrink-0 place-items-center overflow-hidden border border-dashed border-line-strong text-xs text-muted">
            {logo.url ? <img src={logo.url} alt="Brand logo" className="h-full w-full object-contain" /> : 'Add logo'}
          </button>
          <div className="grid min-w-0 flex-1 gap-3 sm:grid-cols-2">
            <Field label="Brand name" htmlFor="b-name"><Input id="b-name" name="name" required maxLength={80} defaultValue={brand?.name ?? ''} /></Field>
            <Field label="Tagline" htmlFor="b-tag"><Input id="b-tag" name="tagline" maxLength={200} defaultValue={brand?.tagline ?? ''} /></Field>
            <Field label="Preferred language" htmlFor="b-lang"><Input id="b-lang" name="language" maxLength={40} defaultValue={brand?.language ?? 'en'} /></Field>
            <Field label="Standard hashtags" htmlFor="b-hash" hint="Separate with spaces."><Input id="b-hash" name="hashtags" defaultValue={brand?.defaultHashtags.join(' ') ?? ''} /></Field>
          </div>
        </div>
        <Field label="What the business does" htmlFor="b-desc"><Textarea id="b-desc" name="description" rows={3} maxLength={2000} defaultValue={brand?.description ?? ''} /></Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Voice" htmlFor="b-voice" hint="How you write. Shown beside the post editor."><Textarea id="b-voice" name="voice" rows={3} maxLength={1000} defaultValue={brand?.voice ?? ''} /></Field>
          <Field label="Visual style" htmlFor="b-style" hint="Added to image prompts when you apply this brand."><Textarea id="b-style" name="visualStyle" rows={3} maxLength={500} defaultValue={brand?.visualStyle ?? ''} /></Field>
          <Field label="Usual call to action" htmlFor="b-cta"><Input id="b-cta" name="callToAction" maxLength={200} defaultValue={brand?.preferences.callToAction ?? ''} /></Field>
          <Field label="Words and topics to avoid" htmlFor="b-avoid"><Input id="b-avoid" name="avoid" maxLength={500} defaultValue={brand?.preferences.avoid ?? ''} /></Field>
        </div>
        {accounts.length > 0 && (
          <fieldset>
            <legend className="mb-1 text-sm font-medium">This brand posts to</legend>
            <div className="flex flex-wrap gap-x-4 gap-y-1">
              {accounts.map((a) => (
                <label key={a.id} className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={chosen.includes(a.id)} onChange={(e) => setChosen((c) => (e.target.checked ? [...c, a.id] : c.filter((x) => x !== a.id)))} /> <span className="capitalize">{a.platform}</span> @{a.handle}
                </label>
              ))}
            </div>
            <p className="mt-1 text-xs text-muted">Choosing this brand on a new post selects these accounts.</p>
          </fieldset>
        )}
        <div>
          <p className="mb-2 text-sm font-medium">Colours</p>
          <div className="flex flex-wrap gap-2">
            {colors.map((c, i) => (
              <span key={i} className="flex items-center gap-1.5 border border-line p-1.5">
                <input type="color" aria-label={`Colour ${i + 1}`} value={c.hex} onChange={(e) => setColors(colors.map((x, j) => (j === i ? { ...x, hex: e.target.value } : x)))} className="h-8 w-8 cursor-pointer" />
                <input aria-label={`Name of colour ${i + 1}`} value={c.name} maxLength={40} onChange={(e) => setColors(colors.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} className="focus-ring w-24 bg-transparent text-sm" />
                <button type="button" aria-label="Remove colour" onClick={() => setColors(colors.filter((_, j) => j !== i))} className="focus-ring p-1 text-muted hover:text-foreground"><X className="h-3.5 w-3.5" /></button>
              </span>
            ))}
            {colors.length < 12 && <Button type="button" variant="ghost" size="sm" onClick={() => setColors([...colors, { name: `Colour ${colors.length + 1}`, hex: '#ff5a1f' }])}><Plus className="h-4 w-4" /> Add colour</Button>}
          </div>
        </div>
        <div>
          <p className="mb-2 text-sm font-medium">Standard descriptions</p>
          <div className="space-y-2">
            {descriptions.map((d, i) => (
              <div key={i} className="flex flex-col gap-2 sm:flex-row">
                <Input aria-label="Label" placeholder="Label, e.g. About us" value={d.label} maxLength={60} className="sm:w-48" onChange={(e) => setDescriptions(descriptions.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} />
                <Input aria-label="Text" placeholder="Text" value={d.text} maxLength={2000} onChange={(e) => setDescriptions(descriptions.map((x, j) => (j === i ? { ...x, text: e.target.value } : x)))} />
                <Button type="button" variant="ghost" size="sm" aria-label="Remove description" onClick={() => setDescriptions(descriptions.filter((_, j) => j !== i))}><X className="h-4 w-4" /></Button>
              </div>
            ))}
            {descriptions.length < 10 && <Button type="button" variant="ghost" size="sm" onClick={() => setDescriptions([...descriptions, { label: '', text: '' }])}><Plus className="h-4 w-4" /> Add description</Button>}
          </div>
        </div>
        {error && <ErrorState title="Not saved" message={error} />}
        {writer && (
          <div className="flex gap-2">
            <Button type="submit" loading={busy}>{brand ? 'Save brand' : 'Create brand'}</Button>
            {brand && <Button type="button" variant="danger" onClick={remove}><Trash2 className="h-4 w-4" /> Delete</Button>}
          </div>
        )}
      </fieldset>
      <LibraryPicker workspaceId={ws.id} open={picking} onClose={() => setPicking(false)} kinds={['image']} onPick={([f]) => f && setLogo({ id: f.id, url: f.url })} />
    </form>
  );
}

function Snippets({ ws, brandId }: { ws: Workspace; brandId: string }) {
  const toast = useToast();
  const base = `/workspaces/${ws.id}`;
  const [items, setItems] = useState<Snippet[] | null>(null);
  const load = useCallback(() => api.get<Snippet[]>(`${base}/snippets?brandId=${brandId}`).then((r) => r.ok && setItems(r.data)), [base, brandId]);
  useEffect(() => { void load(); }, [load]);

  async function add(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    const r = await api.post(`${base}/snippets`, { kind: String(f.get('kind')), name: String(f.get('name')), body: String(f.get('body')), brandId });
    if (!r.ok) return toast('error', r.error.message);
    form.reset();
    void load();
  }

  return (
    <section className="card p-5">
      <h2 className="heading text-lg">Saved prompts and caption templates</h2>
      <p className="mt-1 text-sm text-muted">Use [square brackets] for the parts you change each time.</p>
      <ul className="mt-4 divide-y divide-line border-y border-line">
        {items?.length === 0 && <li className="py-3 text-sm text-muted">Nothing saved yet.</li>}
        {items?.map((s) => (
          <li key={s.id} className="flex items-start gap-3 py-3 text-sm">
            <span className="min-w-0 flex-1"><span className="font-medium">{s.name}</span> <span className="eyebrow">{s.kind}</span><span className="block whitespace-pre-wrap text-muted">{s.body}</span></span>
            {canWrite(ws) && <Button variant="ghost" size="sm" aria-label={`Delete ${s.name}`} onClick={() => api.delete(`${base}/snippets/${s.id}`).then(() => load())}><Trash2 className="h-4 w-4" /></Button>}
          </li>
        ))}
      </ul>
      {canWrite(ws) && (
        <form onSubmit={add} className="mt-4 grid gap-2 sm:grid-cols-[9rem_1fr]">
          <Select name="kind" aria-label="Kind"><option value="prompt">Prompt</option><option value="caption">Caption</option></Select>
          <Input name="name" aria-label="Name" placeholder="Name" required maxLength={80} />
          <Textarea name="body" aria-label="Text" placeholder="Text" required maxLength={5000} rows={3} className="sm:col-span-2" />
          <div><Button type="submit" variant="secondary" size="sm">Save</Button></div>
        </form>
      )}
    </section>
  );
}

function Brands({ ws }: { ws: Workspace }) {
  const [brands, setBrands] = useState<Brand[] | null>(null);
  const [selected, setSelected] = useState<string | 'new' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async (select?: string) => {
    const r = await api.get<Brand[]>(`/workspaces/${ws.id}/brands`);
    if (!r.ok) return setError(r.error.message);
    setBrands(r.data);
    setSelected(select ?? r.data[0]?.id ?? null);
  }, [ws.id]);
  useEffect(() => { void load(); }, [load]);

  if (error) return <ErrorState message={error} />;
  const current = brands?.find((b) => b.id === selected) ?? null;
  return (
    <>
      <PageHeader eyebrow="Brand workspace" title="Brands" description="Save how each business looks and sounds, then apply it when you create and publish."
        actions={canWrite(ws) ? <Button onClick={() => setSelected('new')}><Plus className="h-4 w-4" /> New brand</Button> : undefined} />
      <Notice>Applying a brand adds your saved style and hashtags as written. No AI rewrites your text.</Notice>
      <div className="mt-6 space-y-6">
        {!brands ? <LoadingState rows={3} /> : brands.length === 0 && selected !== 'new' ? (
          <EmptyState icon={<Palette className="h-5 w-5" />} title="No brands yet" body="Create one to keep colours, voice, logo and standard text together." action={canWrite(ws) ? <Button size="sm" onClick={() => setSelected('new')}>Create a brand</Button> : undefined} />
        ) : (
          <>
            {brands.length > 0 && (
              <div className="flex flex-wrap gap-2" role="tablist">
                {brands.map((b) => <button key={b.id} type="button" role="tab" aria-selected={b.id === selected} onClick={() => setSelected(b.id)} className={cn('focus-ring border px-3 py-2 text-sm font-medium', b.id === selected ? 'border-foreground bg-foreground text-ground' : 'border-line-strong hover:bg-surface-2')}>{b.name}</button>)}
              </div>
            )}
            {(current || selected === 'new') && <BrandForm key={selected} ws={ws} brand={current} onSaved={(b) => void load(b.id)} onDeleted={() => void load()} />}
            {current && <Snippets key={`s-${current.id}`} ws={ws} brandId={current.id} />}
          </>
        )}
      </div>
    </>
  );
}

export default function BrandsPage() {
  return <WorkspaceGate>{(ws) => <Brands ws={ws} />}</WorkspaceGate>;
}
