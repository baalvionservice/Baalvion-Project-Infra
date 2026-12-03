'use client';

import { useEffect, useState } from 'react';
import { api } from '@/lib/api/client';
import type { Brand, Snippet } from '@/lib/studio-types';
import { useWorkspaces } from '@/lib/workspaces';
import { Button, Dialog, Select, useToast } from '@/components/ui';
import { AiWriter } from '@/components/writing/ai-writer';

// Saved prompts and brand style for the current workspace. The result lands in the prompt box,
// where it can be read and changed before anything is generated.
export function BrandAssist({ prompt, onPrompt }: { prompt: string; onPrompt: (next: string) => void }) {
  const toast = useToast();
  const { current } = useWorkspaces();
  const [brands, setBrands] = useState<Brand[]>([]);
  const [prompts, setPrompts] = useState<Snippet[]>([]);
  const [helping, setHelping] = useState(false);

  useEffect(() => {
    if (!current) return;
    api.get<Brand[]>(`/workspaces/${current.id}/brands`).then((r) => r.ok && setBrands(r.data));
    api.get<Snippet[]>(`/workspaces/${current.id}/snippets?kind=prompt`).then((r) => r.ok && setPrompts(r.data));
  }, [current]);

  if (!current) return null;

  async function apply(brandId: string) {
    if (!prompt.trim()) return toast('error', 'Write a prompt first, then apply the brand.');
    const r = await api.post<{ prompt: string; added: string }>(`/workspaces/${current!.id}/brands/${brandId}/apply`, { prompt });
    if (!r.ok) return toast('error', r.error.message);
    if (!r.data.added) return toast('error', 'That brand has no visual style or colours saved yet.');
    onPrompt(r.data.prompt);
  }

  return (
    <div className="flex flex-wrap gap-2">
      {prompts.length > 0 && (
        <Select aria-label="Insert a saved prompt" value="" className="h-9 w-44" onChange={(e) => { const s = prompts.find((x) => x.id === e.target.value); if (s) onPrompt(s.body); }}>
          <option value="">Saved prompts…</option>{prompts.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </Select>
      )}
      {brands.length > 0 && (
        <Select aria-label="Apply a brand style" value="" className="h-9 w-44" onChange={(e) => e.target.value && void apply(e.target.value)}>
          <option value="">Apply brand style…</option>{brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
        </Select>
      )}
      <Button type="button" size="sm" variant="ghost" onClick={() => setHelping(true)}>Improve prompt</Button>
      <Dialog open={helping} onClose={() => setHelping(false)} title="Improve this prompt">
        {helping && <AiWriter ws={current} actions={['prompt']} initialText={prompt} onUse={(_, option) => { onPrompt(option.text); setHelping(false); }} />}
      </Dialog>
    </div>
  );
}
