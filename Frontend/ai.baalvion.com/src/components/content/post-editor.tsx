'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Copy, Download, ImagePlus, X } from 'lucide-react';
import { api } from '@/lib/api/client';
import { STATUS_LABEL, STATUS_TONE, type Account, type Brand, type HashtagSet, type LibraryFile, type Platform, type Post, type Queue, type Snippet, type Target } from '@/lib/studio-types';
import { canWrite, type Workspace } from '@/lib/workspaces';
import { Badge, Button, ErrorState, Field, Input, LoadingState, Notice, PageHeader, Select, Textarea, cn, useToast } from '@/components/ui';
import { AiWriter, type WritingAction, type WritingOption } from '@/components/writing/ai-writer';
import { FilePreview } from './file-preview';
import { LibraryPicker } from './library-picker';

interface Override { title: string | null; body: string | null; hashtags: string | null; profileId: string | null; options: Target['options'] }
interface Draft { title: string; body: string; hashtags: string; brandId: string; media: Post['media']; targets: Record<string, Override> }

const splitTags = (v: string) => v.split(/[\s,]+/).map((t) => t.replace(/^#+/, '')).filter(Boolean);
const blank = (): Override => ({ title: null, body: null, hashtags: null, profileId: null, options: {} });

const PRIVACY_LABEL: Record<string, string> = { PUBLIC_TO_EVERYONE: 'Everyone', MUTUAL_FOLLOW_FRIENDS: 'Friends (you follow each other)', FOLLOWER_OF_CREATOR: 'Your followers', SELF_ONLY: 'Only you' };

const toDraft = (p: Post | null): Draft => ({
  title: p?.title ?? '', body: p?.body ?? '', hashtags: p?.hashtags.join(' ') ?? '', brandId: p?.brandId ?? '', media: p?.media ?? [],
  targets: Object.fromEntries((p?.targets ?? []).map((t) => [t.platform, { title: t.override.title, body: t.override.body, hashtags: t.override.hashtags?.join(' ') ?? null, profileId: t.profileId, options: t.options ?? {} }])),
});

const localInput = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);

function PublishPanel({ ws, post, platforms, onChange }: { ws: Workspace; post: Post; platforms: Platform[]; onChange: (p: Post) => void }) {
  const toast = useToast();
  const name = (id: string) => platforms.find((p) => p.id === id)?.name ?? id;
  const copy = (text: string) => navigator.clipboard.writeText(text).then(() => toast('ok', 'Copied'), () => toast('error', 'Select the text and copy it by hand.'));
  async function mark(t: Target, outcome: 'published' | 'failed') {
    const url = outcome === 'published' ? prompt('Link to the published post (optional, starting https://)') : null;
    if (outcome === 'published' && url === null) return;
    if (url && !url.trim().startsWith('https://')) return toast('error', 'The link should start with https://. Leave it empty if you do not have one.');
    const r = await api.post<Post>(`/workspaces/${ws.id}/posts/${post.id}/targets/${t.id}/outcome`, { outcome, ...(url?.trim() ? { url: url.trim() } : {}) });
    if (!r.ok) return toast('error', r.error.message);
    onChange(r.data);
  }
  async function again(t: Target) {
    if (!confirm(`${t.error ?? 'This did not publish.'}\n\nSend it to ${name(t.platform)} again?`)) return;
    const r = await api.post<Post>(`/workspaces/${ws.id}/posts/${post.id}/targets/${t.id}/retry`, {});
    if (!r.ok) return toast('error', r.error.message);
    onChange(r.data);
  }
  const sending = post.targets.some((t) => t.status === 'publishing');
  useEffect(() => {
    if (!sending) return;
    const timer = setInterval(() => { api.get<Post>(`/workspaces/${ws.id}/posts/${post.id}`).then((r) => r.ok && onChange(r.data)); }, 5000);
    return () => clearInterval(timer);
  }, [sending, ws.id, post.id, onChange]);
  return (
    <section className="card p-5">
      <h2 className="heading text-lg">Publish</h2>
      <p className="mt-1 text-sm text-muted">Connected accounts are sent automatically. For the others, copy the text, download the files, post it, then mark it done.</p>
      {post.media.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-3 text-sm">
          {post.media.map((m, i) => <a key={m.id} href={m.url} download className="inline-flex items-center gap-1.5 text-accent underline-offset-4 hover:underline"><Download className="h-4 w-4" /> {m.name ?? `File ${i + 1}`}</a>)}
        </div>
      )}
      <ul className="mt-4 divide-y divide-line border-y border-line">
        {post.targets.map((t) => (
          <li key={t.id} className="flex flex-wrap items-center gap-2 py-3 text-sm">
            <span className="min-w-0 flex-1 font-medium">{name(t.platform)}
              {t.publishedUrl && <a href={t.publishedUrl} target="_blank" rel="noreferrer" className="ml-2 font-normal text-accent underline">View</a>}
              {(t.error || t.note) && <span className="block break-words text-xs font-normal text-muted">{t.error ?? t.note}</span>}
            </span>
            <Badge tone={t.status === 'published' ? 'ok' : t.status === 'failed' ? 'danger' : t.status === 'due' || t.status === 'publishing' ? 'warn' : 'neutral'}>{t.status === 'due' ? 'Ready' : t.status === 'publishing' ? 'Sending…' : t.status}</Badge>
            {t.status === 'failed' && t.automatic && canWrite(ws) && <Button size="sm" variant="secondary" onClick={() => again(t)}>Try again</Button>}
            {t.title && <Button size="sm" variant="ghost" onClick={() => copy(t.title!)}><Copy className="h-4 w-4" /> Title</Button>}
            <Button size="sm" variant="secondary" onClick={() => copy(t.text)}><Copy className="h-4 w-4" /> Text</Button>
            {t.status !== 'published' && t.status !== 'publishing' && canWrite(ws) && (
              <>
                <Button size="sm" onClick={() => mark(t, 'published')}>Mark published</Button>
                <Button size="sm" variant="ghost" onClick={() => mark(t, 'failed')}>Did not publish</Button>
              </>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

export function PostEditor({ ws, postId, startMedia, startAt }: { ws: Workspace; postId: string | null; startMedia?: string | null; startAt?: string | null }) {
  const router = useRouter();
  const toast = useToast();
  const base = `/workspaces/${ws.id}`;
  const writer = canWrite(ws);
  const [post, setPost] = useState<Post | null>(null);
  const [draft, setDraft] = useState<Draft | null>(postId ? null : toDraft(null));
  const [dirty, setDirty] = useState(!postId);
  const [platforms, setPlatforms] = useState<Platform[]>([]);
  const [brands, setBrands] = useState<Brand[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [sets, setSets] = useState<HashtagSet[]>([]);
  const [templates, setTemplates] = useState<Snippet[]>([]);
  const [queues, setQueues] = useState<Queue[]>([]);
  const [open, setOpen] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const [writing, setWriting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [when, setWhen] = useState(() => localInput(startAt ? new Date(startAt) : new Date(Date.now() + 86_400_000)));
  const [queueId, setQueueId] = useState('');

  useEffect(() => {
    api.get<Platform[]>(`${base}/platforms`).then((r) => r.ok && setPlatforms(r.data));
    api.get<Brand[]>(`${base}/brands`).then((r) => r.ok && setBrands(r.data));
    api.get<Account[]>(`${base}/social-accounts`).then((r) => r.ok && setAccounts(r.data));
    api.get<HashtagSet[]>(`${base}/hashtag-sets`).then((r) => r.ok && setSets(r.data));
    api.get<Snippet[]>(`${base}/snippets?kind=caption`).then((r) => r.ok && setTemplates(r.data));
    api.get<Queue[]>(`${base}/queues`).then((r) => { if (r.ok) { setQueues(r.data); setQueueId(r.data[0]?.id ?? ''); } });
  }, [base]);

  const take = useCallback((p: Post) => { setPost(p); setDraft(toDraft(p)); setDirty(false); }, []);
  useEffect(() => { if (postId) api.get<Post>(`${base}/posts/${postId}`).then((r) => (r.ok ? take(r.data) : setError(r.error.message))); }, [base, postId, take]);
  useEffect(() => {
    if (postId || !startMedia) return;
    api.get<{ items: LibraryFile[] }>(`${base}/files?limit=100`).then((r) => {
      const f = r.ok ? r.data.items.find((x) => x.id === startMedia) : null;
      if (f) setDraft((d) => d && { ...d, media: [{ id: f.id, kind: f.kind, url: f.url, name: f.title ?? f.name }] });
    });
  }, [base, postId, startMedia]);

  const edit = (patch: Partial<Draft>) => { setDraft((d) => d && { ...d, ...patch }); setDirty(true); };
  const brand = useMemo(() => brands.find((b) => b.id === draft?.brandId) ?? null, [brands, draft?.brandId]);

  if (error && !draft) return <ErrorState message={error} />;
  if (!draft) return <LoadingState rows={5} />;
  const published = post?.status === 'published';
  const locked = !writer || published;

  const body = () => ({
    title: draft.title.trim(), body: draft.body, hashtags: splitTags(draft.hashtags), brandId: draft.brandId || null, mediaIds: draft.media.map((m) => m.id),
    targets: Object.entries(draft.targets).map(([platform, o]) => ({ platform, profileId: o.profileId, title: o.title, body: o.body, hashtags: o.hashtags === null ? null : splitTags(o.hashtags), options: o.options })),
  });

  async function save(): Promise<Post | null> {
    if (!draft!.title.trim()) { setError('Give the post a title so you can find it again.'); return null; }
    setBusy(true);
    setError(null);
    const r = post ? await api.patch<Post>(`${base}/posts/${post.id}`, { ...body(), revision: post.revision }) : await api.post<Post>(`${base}/posts`, body());
    setBusy(false);
    if (!r.ok) { setError(r.error.message); return null; }
    take(r.data);
    if (!post) router.replace(`/dashboard/social/posts/${r.data.id}`);
    return r.data;
  }

  // Scheduling always uses what is on screen, so unsaved edits are saved first.
  async function act(path: string, payload: unknown, done: string) {
    const saved = dirty ? await save() : post;
    if (!saved) return;
    const r = await api.post<Post>(`${base}/posts/${saved.id}/${path}`, payload);
    if (!r.ok) return setError([r.error.message, ...(Object.values(r.error.details).flat() as string[])].join(' '));
    setError(null);
    take(r.data);
    toast('ok', done);
  }

  async function remove() {
    if (!confirm('Delete this post?')) return;
    const r = await api.delete(`${base}/posts/${post!.id}`);
    if (!r.ok) return toast('error', r.error.message);
    router.push('/dashboard/social');
  }

  const togglePlatform = (id: string) => {
    const next = { ...draft.targets };
    if (next[id]) delete next[id]; else next[id] = blank();
    edit({ targets: next });
  };
  const setOverride = (id: string, patch: Partial<Override>) => edit({ targets: { ...draft.targets, [id]: { ...(draft.targets[id] ?? blank()), ...patch } } });

  // A brand's own accounts are selected with it; platforms already chosen are left as they are.
  const chooseBrand = (id: string) => {
    const targets = { ...draft.targets };
    for (const accountId of brands.find((b) => b.id === id)?.preferences.accounts ?? []) {
      const account = accounts.find((a) => a.id === accountId);
      if (account && !targets[account.platform]) targets[account.platform] = { ...blank(), profileId: account.id };
    }
    edit({ brandId: id, targets });
  };

  // Puts a written option where it belongs. Nothing is saved until the person saves.
  const useWritten = (action: WritingAction, option: WritingOption) => {
    if (action === 'title') return edit({ title: option.text.slice(0, 200) });
    if (action === 'hashtags') return edit({ hashtags: [...new Set([...splitTags(draft.hashtags), ...splitTags(option.text)])].join(' ') });
    if (action === 'adapt' && option.platform && platforms.some((p) => p.id === option.platform)) return setOverride(option.platform, { body: option.text });
    return edit({ body: option.text });
  };

  return (
    <>
      <Link href="/dashboard/social" className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted hover:text-foreground"><ArrowLeft className="h-4 w-4" /> All posts</Link>
      <PageHeader eyebrow="Social studio" title={post ? post.title : 'New post'}
        description={post?.scheduledAt ? `${post.status === 'scheduled' ? 'Scheduled for' : 'Was due'} ${new Date(post.scheduledAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}` : undefined}
        actions={post ? <Badge tone={STATUS_TONE[post.status]}>{STATUS_LABEL[post.status]}</Badge> : undefined} />

      <div className="space-y-5">
        {post && (['due', 'failed', 'published'].includes(post.status) || post.targets.some((t) => t.status === 'publishing')) && <PublishPanel ws={ws} post={post} platforms={platforms} onChange={take} />}

        <section className="card space-y-4 p-5">
          <fieldset disabled={locked} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-[1fr_14rem]">
              <Field label="Title" htmlFor="p-title" hint="For your reference, and the video or pin title where one is needed."><Input id="p-title" value={draft.title} maxLength={200} onChange={(e) => edit({ title: e.target.value })} /></Field>
              <Field label="Brand" htmlFor="p-brand">
                <Select id="p-brand" value={draft.brandId} onChange={(e) => chooseBrand(e.target.value)}>
                  <option value="">None</option>{brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                </Select>
              </Field>
            </div>
            {brand && (brand.voice || brand.preferences.avoid || brand.preferences.callToAction) && (
              <Notice>{brand.voice && <span className="block"><strong>Voice:</strong> {brand.voice}</span>}{brand.preferences.callToAction && <span className="block"><strong>Call to action:</strong> {brand.preferences.callToAction}</span>}{brand.preferences.avoid && <span className="block"><strong>Avoid:</strong> {brand.preferences.avoid}</span>}</Notice>
            )}
            <Field label="Caption" htmlFor="p-body"><Textarea id="p-body" rows={6} value={draft.body} onChange={(e) => edit({ body: e.target.value })} /></Field>
            <div className="flex flex-wrap gap-2">
              {templates.length > 0 && (
                <Select aria-label="Insert a caption template" value="" className="h-9 w-52" onChange={(e) => { const t = templates.find((x) => x.id === e.target.value); if (t) edit({ body: [draft.body, t.body].filter(Boolean).join('\n\n') }); }}>
                  <option value="">Insert a template…</option>{templates.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                </Select>
              )}
              {brand && brand.descriptions.length > 0 && (
                <Select aria-label="Insert a standard description" value="" className="h-9 w-52" onChange={(e) => { const d = brand.descriptions[Number(e.target.value)]; if (d) edit({ body: [draft.body, d.text].filter(Boolean).join('\n\n') }); }}>
                  <option value="">Insert a description…</option>{brand.descriptions.map((d, i) => <option key={d.label} value={i}>{d.label}</option>)}
                </Select>
              )}
            </div>
            <Field label="Hashtags" htmlFor="p-tags" hint={`${splitTags(draft.hashtags).length} tags, separated by spaces.`}><Input id="p-tags" value={draft.hashtags} onChange={(e) => edit({ hashtags: e.target.value })} /></Field>
            <div className="flex flex-wrap gap-2">
              {sets.length > 0 && (
                <Select aria-label="Add a hashtag set" value="" className="h-9 w-52" onChange={(e) => { const s = sets.find((x) => x.id === e.target.value); if (s) edit({ hashtags: [...new Set([...splitTags(draft.hashtags), ...s.tags])].join(' ') }); }}>
                  <option value="">Add a hashtag set…</option>{sets.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </Select>
              )}
              {brand && brand.defaultHashtags.length > 0 && <Button type="button" size="sm" variant="ghost" onClick={() => edit({ hashtags: [...new Set([...splitTags(draft.hashtags), ...brand.defaultHashtags])].join(' ') })}>Add {brand.name} hashtags</Button>}
            </div>
            <div>
              <p className="mb-2 text-sm font-medium">Media</p>
              <div className="flex flex-wrap gap-2">
                {draft.media.map((m) => (
                  <div key={m.id} className="relative h-24 w-24 overflow-hidden border border-line">
                    <FilePreview file={m} />
                    {!locked && <button type="button" aria-label="Remove file" onClick={() => edit({ media: draft.media.filter((x) => x.id !== m.id) })} className="focus-ring absolute right-1 top-1 bg-surface p-1"><X className="h-3.5 w-3.5" /></button>}
                  </div>
                ))}
                {!locked && <button type="button" onClick={() => setPicking(true)} className="focus-ring grid h-24 w-24 place-items-center border border-dashed border-line-strong text-muted hover:border-accent" aria-label="Add media"><ImagePlus className="h-5 w-5" /></button>}
              </div>
            </div>
          </fieldset>
        </section>

        {writer && !published && (
          <section className="card p-5">
            <button type="button" className="focus-ring flex w-full items-center justify-between text-left" aria-expanded={writing} onClick={() => setWriting(!writing)}>
              <span className="heading text-lg">Write with AI</span>
              <span className="text-xs text-muted">{writing ? 'Hide' : 'Captions, hashtags, translations'}</span>
            </button>
            {writing && (
              <div className="mt-4">
                <AiWriter ws={ws} actions={['caption', 'title', 'description', 'hashtags', 'variations', 'translate', 'adapt']} initialText={draft.body} brandId={draft.brandId}
                  platforms={platforms} chosen={Object.keys(draft.targets)} onUse={useWritten} />
              </div>
            )}
          </section>
        )}

        <section className="card p-5">
          <h2 className="heading text-lg">Platforms</h2>
          <p className="mt-1 text-sm text-muted">Each starts with the caption above. Change it where a platform needs something different.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {platforms.map((p) => (
              <button key={p.id} type="button" disabled={locked} aria-pressed={Boolean(draft.targets[p.id])} onClick={() => togglePlatform(p.id)}
                className={cn('focus-ring border px-3 py-2 text-sm font-medium disabled:opacity-60', draft.targets[p.id] ? 'border-foreground bg-foreground text-ground' : 'border-line-strong hover:bg-surface-2')}>{p.name}</button>
            ))}
          </div>
          <div className="mt-4 space-y-3">
            {platforms.filter((p) => draft.targets[p.id]).map((p) => {
              const o = draft.targets[p.id]!;
              const saved = post?.targets.find((t) => t.platform === p.id);
              const mine = accounts.filter((a) => a.platform === p.id);
              return (
                <div key={p.id} className="border border-line p-4">
                  <button type="button" className="focus-ring flex w-full flex-wrap items-center justify-between gap-2 text-left" aria-expanded={open === p.id} onClick={() => setOpen(open === p.id ? null : p.id)}>
                    <span className="font-medium">{p.name}</span>
                    <span className="text-xs">{dirty ? <span className="text-muted">Save to check</span> : saved?.problems.length ? <span className="text-danger">{saved.problems.join(' ')}</span> : <span className="text-ok">Ready</span>}</span>
                  </button>
                  {open === p.id && (
                    <fieldset disabled={locked} className="mt-3 space-y-3">
                      <p className="text-xs text-muted">Up to {p.bodyMax.toLocaleString('en-IN')} {p.id === 'youtube' ? 'bytes' : 'characters'}{p.hashtagMax !== null ? ` and ${p.hashtagMax} hashtags` : ''}. {p.basis === 'official' ? 'From the platform’s documentation' : 'Not confirmed in the platform’s own documentation'}, checked {p.checkedAt}.{p.note ? ` ${p.note}` : ''}</p>
                      {mine.length > 0 && <Field label="Account" htmlFor={`acc-${p.id}`} hint="A connected account is published to automatically."><Select id={`acc-${p.id}`} value={o.profileId ?? ''} onChange={(e) => setOverride(p.id, { profileId: e.target.value || null })}><option value="">Not chosen</option>{mine.map((a) => <option key={a.id} value={a.id}>@{a.handle}{a.connected ? ' (connected)' : ''}</option>)}</Select></Field>}
                      {p.privacyOptions && <Field label="Who can see it" htmlFor={`pr-${p.id}`} hint="TikTok requires you to choose this for each video."><Select id={`pr-${p.id}`} value={o.options.privacy ?? ''} onChange={(e) => setOverride(p.id, { options: { ...o.options, privacy: e.target.value || undefined } })}><option value="">Choose…</option>{p.privacyOptions.map((v) => <option key={v} value={v}>{PRIVACY_LABEL[v] ?? v}</option>)}</Select></Field>}
                      {p.id === 'youtube' && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={Boolean(o.options.madeForKids)} onChange={(e) => setOverride(p.id, { options: { ...o.options, madeForKids: e.target.checked } })} /> This video is made for children</label>}
                      {p.titleMax && <Field label="Title for this platform" htmlFor={`ti-${p.id}`}><Input id={`ti-${p.id}`} value={o.title ?? ''} placeholder={draft.title} maxLength={500} onChange={(e) => setOverride(p.id, { title: e.target.value || null })} /></Field>}
                      <Field label="Caption for this platform" htmlFor={`bo-${p.id}`} hint="Empty uses the main caption."><Textarea id={`bo-${p.id}`} rows={3} value={o.body ?? ''} placeholder={draft.body} onChange={(e) => setOverride(p.id, { body: e.target.value || null })} /></Field>
                      <Field label="Hashtags for this platform" htmlFor={`ha-${p.id}`} hint="Empty uses the main hashtags."><Input id={`ha-${p.id}`} value={o.hashtags ?? ''} onChange={(e) => setOverride(p.id, { hashtags: e.target.value === '' ? null : e.target.value })} /></Field>
                      {saved && !dirty && <div><p className="eyebrow mb-1">Preview of the text</p><pre className="max-h-48 overflow-auto whitespace-pre-wrap break-words bg-surface-2 p-3 font-sans text-sm">{saved.text || '(no text)'}</pre></div>}
                    </fieldset>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {error && <ErrorState title="Not done" message={error} />}

        {writer && !published && (
          <section className="card space-y-4 p-5">
            <div className="flex flex-wrap gap-2">
              <Button onClick={() => void save().then((p) => p && toast('ok', 'Saved'))} loading={busy} disabled={!dirty}>{post ? 'Save changes' : 'Save draft'}</Button>
              {post && <Button variant="secondary" onClick={() => api.post<Post>(`${base}/posts/${post.id}/duplicate`).then((r) => (r.ok ? router.push(`/dashboard/social/posts/${r.data.id}`) : toast('error', r.error.message)))}>Duplicate</Button>}
              {post && post.status !== 'draft' && <Button variant="secondary" onClick={() => act('unschedule', {}, 'Back to draft')}>Back to draft</Button>}
              {post && <Button variant="danger" onClick={remove}>Delete</Button>}
            </div>
            <div className="flex flex-wrap items-end gap-3 border-t border-line pt-4">
              <Field label="Publish time (your time)" htmlFor="p-when"><Input id="p-when" type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} /></Field>
              <Button variant="outline" onClick={() => act('schedule', { at: new Date(when).toISOString() }, 'Scheduled')}>Schedule</Button>
              <Button variant="ghost" onClick={() => act('schedule', { at: new Date(Date.now() + 5000).toISOString() }, 'Ready to publish within a minute')}>Publish now</Button>
              {queues.length > 0 ? (
                <>
                  <Field label="Or a queue" htmlFor="p-queue"><Select id="p-queue" value={queueId} onChange={(e) => setQueueId(e.target.value)} className="w-48">{queues.map((q) => <option key={q.id} value={q.id}>{q.name}</option>)}</Select></Field>
                  <Button variant="outline" onClick={() => act('queue', { queueId }, 'Added to the queue')}>Add to queue</Button>
                </>
              ) : <Link href="/dashboard/social/accounts#queues" className="text-sm text-muted underline">Set up a queue</Link>}
            </div>
            <p className="text-xs text-muted">At the scheduled time, connected accounts are published to automatically; for the rest we notify you.</p>
          </section>
        )}
      </div>
      <LibraryPicker workspaceId={ws.id} open={picking} onClose={() => setPicking(false)} kinds={['image', 'video']} multiple selected={draft.media.map((m) => m.id)}
        onPick={(files) => edit({ media: [...draft.media, ...files.filter((f) => !draft.media.some((m) => m.id === f.id)).map((f) => ({ id: f.id, kind: f.kind, url: f.url, name: f.title ?? f.name }))] })} />
    </>
  );
}
