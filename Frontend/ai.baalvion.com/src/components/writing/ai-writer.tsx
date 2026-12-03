'use client';

import { useEffect, useRef, useState } from 'react';
import { Copy, PenLine } from 'lucide-react';
import { api } from '@/lib/api/client';
import type { Brand, Platform } from '@/lib/studio-types';
import { canWrite, type Workspace } from '@/lib/workspaces';
import { Button, Field, Input, Notice, Select, Textarea, useToast } from '@/components/ui';

export type WritingAction = 'caption' | 'title' | 'description' | 'hashtags' | 'variations' | 'translate' | 'adapt' | 'thumbnail_text' | 'prompt';

const ACTIONS: { id: WritingAction; label: string; needs: 'brief' | 'text'; placeholder: string }[] = [
  { id: 'caption', label: 'Captions', needs: 'brief', placeholder: 'What is the post about? Give the facts you want mentioned.' },
  { id: 'title', label: 'Titles', needs: 'brief', placeholder: 'What is it about?' },
  { id: 'description', label: 'Descriptions', needs: 'brief', placeholder: 'What should it describe?' },
  { id: 'hashtags', label: 'Hashtags', needs: 'brief', placeholder: 'What is the post about?' },
  { id: 'thumbnail_text', label: 'Thumbnail headlines', needs: 'brief', placeholder: 'What is the video about?' },
  { id: 'variations', label: 'Other versions', needs: 'text', placeholder: 'Paste the text to rewrite.' },
  { id: 'translate', label: 'Translate', needs: 'text', placeholder: 'Paste the text to translate.' },
  { id: 'adapt', label: 'Versions for each platform', needs: 'text', placeholder: 'Paste the text to adapt.' },
  { id: 'prompt', label: 'Improve a prompt', needs: 'text', placeholder: 'Paste your image or video prompt.' },
];
const LANGUAGES = ['English', 'Hindi', 'Bengali', 'Tamil', 'Telugu', 'Marathi', 'Gujarati', 'Kannada', 'Malayalam', 'Punjabi', 'Urdu', 'Spanish', 'French', 'German', 'Portuguese', 'Italian', 'Arabic', 'Japanese', 'Korean', 'Chinese', 'Indonesian'];

export interface WritingOption { text: string; platform?: string }
interface Result { id: string; status: string; credits: number; error: string | null; options: WritingOption[]; structured: boolean }
interface Estimate { canGenerate: boolean; credits: number | null; model: { id: string; name: string } | null }

interface Props {
  ws: Workspace;
  /** Which tools to offer, first is selected. */
  actions?: WritingAction[];
  initialText?: string;
  brandId?: string;
  /** Platforms chosen on the post, for "adapt". */
  platforms?: Platform[];
  chosen?: string[];
  onUse?: (action: WritingAction, option: WritingOption) => void;
}

const FINISHED = ['succeeded', 'failed', 'canceled'];

export function AiWriter({ ws, actions, initialText = '', brandId, platforms = [], chosen = [], onUse }: Props) {
  const toast = useToast();
  const base = `/workspaces/${ws.id}`;
  const offered = actions ? actions.map((id) => ACTIONS.find((a) => a.id === id)!) : ACTIONS;
  const [action, setAction] = useState<WritingAction>(offered[0]!.id);
  const [input, setInput] = useState(initialText);
  const [language, setLanguage] = useState('');
  const [tone, setTone] = useState('');
  const [mode, setMode] = useState('auto');
  const [brand, setBrand] = useState(brandId ?? '');
  const [brands, setBrands] = useState<Brand[]>([]);
  const [allPlatforms, setAllPlatforms] = useState<Platform[]>(platforms);
  const [targets, setTargets] = useState<string[]>(chosen);
  const [estimate, setEstimate] = useState<Estimate | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const alive = useRef(true);

  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  useEffect(() => { setBrand(brandId ?? ''); }, [brandId]);
  const chosenKey = chosen.join(',');
  useEffect(() => { if (chosenKey) setTargets(chosenKey.split(',')); }, [chosenKey]);
  useEffect(() => {
    api.get<Brand[]>(`${base}/brands`).then((r) => r.ok && setBrands(r.data));
    api.get<Platform[]>(`${base}/platforms`).then((r) => r.ok && setAllPlatforms(r.data));
  }, [base]);

  const spec = ACTIONS.find((a) => a.id === action)!;
  const missing = !input.trim() || (action === 'translate' && !language) || (action === 'adapt' && !targets.length);
  const payload = () => ({
    action,
    [spec.needs]: input.trim(),
    ...(language ? { language } : {}),
    ...(tone.trim() ? { tone: tone.trim() } : {}),
    ...(brand ? { brandId: brand } : {}),
    ...(action === 'adapt' ? { platforms: targets } : {}),
    mode,
  });
  const key = JSON.stringify([action, input.trim(), language, tone, brand, targets, mode]);

  // The price is shown before anything is charged, and refreshed when the request changes.
  useEffect(() => {
    setEstimate(null);
    if (missing || !canWrite(ws)) return;
    const timer = setTimeout(() => {
      api.post<Estimate>(`${base}/copy/estimate`, payload()).then((r) => { if (alive.current && r.ok) setEstimate(r.data); });
    }, 700);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `key` stands for everything payload() reads
  }, [key, base]);

  async function run() {
    setBusy(true);
    setError(null);
    setResult(null);
    const started = await api.post<Result>(`${base}/copy`, payload(), { headers: { 'Idempotency-Key': crypto.randomUUID() } });
    if (!started.ok) { setBusy(false); return setError(started.error.message); }
    let current = started.data;
    for (let i = 0; alive.current && !FINISHED.includes(current.status) && i < 150; i += 1) {
      await new Promise((r) => { setTimeout(r, 1500); });
      const next = await api.get<Result>(`${base}/copy/${current.id}`);
      if (next.ok) current = next.data;
    }
    if (!alive.current) return;
    setBusy(false);
    if (current.status === 'failed') return setError(current.error ?? 'That did not work. Your credits have been returned.');
    if (!FINISHED.includes(current.status)) return setError('Still working. The result will appear in your history.');
    setResult(current);
  }

  const copy = (text: string) => navigator.clipboard.writeText(text).then(() => toast('ok', 'Copied'), () => toast('error', 'Select the text and copy it by hand.'));
  const platformName = (id?: string) => allPlatforms.find((p) => p.id === id)?.name ?? id;

  if (!canWrite(ws)) return <Notice>Viewers cannot generate text in this workspace.</Notice>;

  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="What do you need?" htmlFor="w-action">
          <Select id="w-action" value={action} onChange={(e) => { setAction(e.target.value as WritingAction); setResult(null); setError(null); }}>
            {offered.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}
          </Select>
        </Field>
        <Field label={action === 'translate' ? 'Translate into' : 'Language'} htmlFor="w-language">
          <Select id="w-language" value={language} onChange={(e) => setLanguage(e.target.value)}>
            <option value="">{action === 'translate' ? 'Choose a language…' : 'Brand’s language, or the same as yours'}</option>
            {LANGUAGES.map((l) => <option key={l} value={l}>{l}</option>)}
          </Select>
        </Field>
      </div>
      <Field label={spec.needs === 'brief' ? 'Brief' : 'Text'} htmlFor="w-input">
        <Textarea id="w-input" rows={4} maxLength={spec.needs === 'brief' ? 4000 : 8000} value={input} placeholder={spec.placeholder} onChange={(e) => setInput(e.target.value)} />
      </Field>
      {action === 'adapt' && (
        <fieldset>
          <legend className="mb-1 text-sm font-medium">Platforms</legend>
          <div className="flex flex-wrap gap-x-4 gap-y-1">
            {allPlatforms.map((p) => (
              <label key={p.id} className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={targets.includes(p.id)} onChange={(e) => setTargets((t) => (e.target.checked ? [...t, p.id] : t.filter((x) => x !== p.id)))} /> {p.name}
              </label>
            ))}
          </div>
        </fieldset>
      )}
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Tone (optional)" htmlFor="w-tone"><Input id="w-tone" value={tone} maxLength={120} onChange={(e) => setTone(e.target.value)} /></Field>
        <Field label="Brand" htmlFor="w-brand">
          <Select id="w-brand" value={brand} onChange={(e) => setBrand(e.target.value)}>
            <option value="">None</option>{brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </Select>
        </Field>
        <Field label="Model choice" htmlFor="w-mode">
          <Select id="w-mode" value={mode} onChange={(e) => setMode(e.target.value)}>
            <option value="auto">Automatic</option><option value="best_quality">Best quality</option><option value="lowest_cost">Lowest cost</option>
          </Select>
        </Field>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="button" onClick={run} loading={busy} disabled={missing || estimate?.canGenerate === false}><PenLine className="h-4 w-4" /> Write</Button>
        <p className="text-xs text-muted" aria-live="polite">
          {estimate?.canGenerate === false ? 'No writing model is connected yet, so nothing can be generated.'
            : estimate?.credits ? `At most ${estimate.credits} credits with ${estimate.model?.name}. You are charged for what is actually written.` : 'Facts only come from what you type. Check names, prices and claims before posting.'}
        </p>
      </div>
      {error && <Notice tone="warn">{error}</Notice>}
      {result && (
        <div>
          <p className="eyebrow mb-2">Results · {result.credits} credits</p>
          {!result.options.length && <Notice tone="warn">The model returned nothing usable.</Notice>}
          <ul className="divide-y divide-line border-y border-line">
            {result.options.map((o, i) => (
              <li key={i} className="space-y-2 py-3">
                {o.platform && <p className="text-xs font-semibold">{platformName(o.platform)}</p>}
                <p className="whitespace-pre-wrap break-words text-sm">{o.text}</p>
                <div className="flex gap-2">
                  {onUse && <Button type="button" size="sm" variant="secondary" onClick={() => { onUse(action, o); toast('ok', 'Added. Nothing is saved until you save.'); }}>Use this</Button>}
                  <Button type="button" size="sm" variant="ghost" onClick={() => copy(o.text)}><Copy className="h-4 w-4" /> Copy</Button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
