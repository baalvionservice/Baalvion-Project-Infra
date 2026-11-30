'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { FolderPlus, Loader2, Trash2, Upload } from 'lucide-react';
import { api, qs } from '@/lib/api/client';
import { uploadFile } from '@/lib/upload';
import { bytes, type Brand, type Folder, type LibraryFile } from '@/lib/studio-types';
import { canWrite, type Workspace } from '@/lib/workspaces';
import { date } from '@/lib/format';
import { WorkspaceGate } from '@/components/content/workspace-gate';
import { FilePreview } from '@/components/content/file-preview';
import { VideoTools } from '@/components/content/video-tools';
import { ReportButton } from '@/components/studio/report-button';
import { Badge, Button, Dialog, EmptyState, ErrorState, Field, Input, LoadingState, PageHeader, Select, cn, useToast } from '@/components/ui';

function Library({ ws }: { ws: Workspace }) {
  const toast = useToast();
  const base = `/workspaces/${ws.id}`;
  const writer = canWrite(ws);
  const [files, setFiles] = useState<LibraryFile[] | null>(null);
  const [cursor, setCursor] = useState<string | null>(null);
  const [folders, setFolders] = useState<Folder[]>([]);
  const [brands, setBrands] = useState<Brand[]>([]);
  const [folder, setFolder] = useState('');
  const [kind, setKind] = useState('');
  const [q, setQ] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(0);
  const [open, setOpen] = useState<LibraryFile | null>(null);
  const [cutting, setCutting] = useState<LibraryFile | null>(null);
  const input = useRef<HTMLInputElement>(null);

  const load = useCallback(async (before?: string) => {
    const r = await api.get<{ items: LibraryFile[]; nextCursor: string | null }>(`${base}/files${qs({ folderId: folder, kind, q, before })}`);
    if (!r.ok) return setError(r.error.message);
    setError(null);
    setFiles((old) => (before ? [...(old ?? []), ...r.data.items] : r.data.items));
    setCursor(r.data.nextCursor);
  }, [base, folder, kind, q]);
  const loadFolders = useCallback(() => api.get<Folder[]>(`${base}/folders`).then((r) => r.ok && setFolders(r.data)), [base]);

  useEffect(() => { const t = setTimeout(() => void load(), q ? 300 : 0); return () => clearTimeout(t); }, [load, q]);
  useEffect(() => { void loadFolders(); api.get<Brand[]>(`${base}/brands`).then((r) => r.ok && setBrands(r.data)); }, [base, loadFolders]);

  async function add(list: FileList | File[] | null) {
    if (!list || !writer) return;
    const all = Array.from(list);
    setUploading(all.length);
    for (const file of all) {
      const r = await uploadFile<LibraryFile>(`${base}/files${qs({ folderId: folder })}`, file);
      if (!r.ok) toast('error', `${file.name}: ${r.message}`);
      setUploading((n) => n - 1);
    }
    await load();
    void loadFolders();
  }

  async function newFolder() {
    const name = prompt('Folder name')?.trim();
    if (!name) return;
    const r = await api.post<Folder>(`${base}/folders`, { name });
    if (!r.ok) return toast('error', r.error.message);
    await loadFolders();
    setFolder(r.data.id);
  }
  async function dropFolder() {
    if (!confirm('Delete this folder? Its files stay in the library.')) return;
    const r = await api.delete(`${base}/folders/${folder}`);
    if (!r.ok) return toast('error', r.error.message);
    setFolder('');
    void loadFolders();
  }

  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const r = await api.patch(`${base}/files/${open!.id}`, { title: String(f.get('title')) || null, folderId: String(f.get('folder')) || null, brandId: String(f.get('brand')) || null });
    if (!r.ok) return toast('error', r.error.message);
    setOpen(null);
    toast('ok', 'Saved');
    await load();
    void loadFolders();
  }
  async function remove() {
    if (!confirm('Delete this file? Posts using it will lose it.')) return;
    const r = await api.delete(`${base}/files/${open!.id}`);
    if (!r.ok) return toast('error', r.error.message);
    setOpen(null);
    await load();
    void loadFolders();
  }

  return (
    <div onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); void add(e.dataTransfer.files); }}>
      <PageHeader eyebrow="Library" title="Content library" description="Your images, video and audio, private to this workspace. Drop files anywhere on this page."
        actions={writer ? <Button onClick={() => input.current?.click()} disabled={uploading > 0}>{uploading > 0 ? <><Loader2 className="h-4 w-4 animate-spin" /> {uploading} left</> : <><Upload className="h-4 w-4" /> Upload</>}</Button> : undefined} />
      <input ref={input} type="file" hidden multiple accept="image/png,image/jpeg,image/webp,video/mp4,video/quicktime,video/webm,audio/*" onChange={(e) => { void add(e.target.files); e.target.value = ''; }} />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Select aria-label="Folder" value={folder} onChange={(e) => setFolder(e.target.value)} className="h-10 w-48">
          <option value="">All files</option>
          {folders.map((f) => <option key={f.id} value={f.id}>{f.name} ({f.files})</option>)}
        </Select>
        <Select aria-label="Type" value={kind} onChange={(e) => setKind(e.target.value)} className="h-10 w-36">
          <option value="">Any type</option><option value="image">Images</option><option value="video">Video</option><option value="audio">Audio</option>
        </Select>
        <Input aria-label="Search by name" placeholder="Search by name" value={q} onChange={(e) => setQ(e.target.value)} className="h-10 w-full sm:w-56" />
        {writer && <Button variant="ghost" size="sm" onClick={newFolder}><FolderPlus className="h-4 w-4" /> New folder</Button>}
        {writer && folder && <Button variant="ghost" size="sm" onClick={dropFolder}><Trash2 className="h-4 w-4" /> Delete folder</Button>}
      </div>
      {error ? <ErrorState message={error} /> : !files ? <LoadingState rows={3} /> : files.length === 0 ? (
        <EmptyState title={q || kind || folder ? 'Nothing matches' : 'Your library is empty'} body={q || kind || folder ? 'Try another filter.' : 'Upload content you already have, or save a generation result here from your history.'}
          action={writer && !q ? <Button size="sm" onClick={() => input.current?.click()}>Upload files</Button> : undefined} />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
            {files.map((f) => (
              <button key={f.id} type="button" onClick={() => setOpen(f)} className="focus-ring card overflow-hidden text-left transition-colors hover:border-line-strong">
                <div className="aspect-square bg-surface-2"><FilePreview file={f} /></div>
                <div className="p-2.5">
                  <p className="truncate text-sm font-medium">{f.title ?? f.name ?? `${f.kind} file`}</p>
                  <p className="text-xs text-muted">{bytes(f.bytes)} · {date(f.createdAt)}{f.source === 'generated' ? ' · generated' : ''}</p>
                </div>
              </button>
            ))}
          </div>
          {cursor && <div className="mt-4 text-center"><Button variant="secondary" size="sm" onClick={() => load(cursor)}>Show more</Button></div>}
        </>
      )}
      <Dialog open={Boolean(open)} onClose={() => setOpen(null)} title={open?.title ?? open?.name ?? 'File'} wide>
        {open && (
          <div className="grid gap-5 sm:grid-cols-2">
            <div className="space-y-2">
              <div className={cn('bg-surface-2', open.kind === 'audio' ? 'h-32' : 'aspect-square')}><FilePreview file={open} controls className="object-contain" /></div>
              <p className="text-xs text-muted">{open.contentType} · {bytes(open.bytes)}{open.width ? ` · ${open.width}×${open.height}` : ''}</p>
              <div className="flex items-center gap-2">
                <a href={open.url} download className="text-sm text-accent underline-offset-4 hover:underline">Download</a>
                {ws.kind === 'team' && <ReportButton targetType="upload" targetId={open.id} className="ml-auto inline-flex items-center" text />}
              </div>
            </div>
            <form onSubmit={save} className="space-y-3">
              <Field label="Title" htmlFor="f-title"><Input id="f-title" name="title" maxLength={160} defaultValue={open.title ?? ''} disabled={!writer} /></Field>
              <Field label="Folder" htmlFor="f-folder"><Select id="f-folder" name="folder" defaultValue={open.folderId ?? ''} disabled={!writer}><option value="">None</option>{folders.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}</Select></Field>
              <Field label="Brand" htmlFor="f-brand"><Select id="f-brand" name="brand" defaultValue={open.brandId ?? ''} disabled={!writer}><option value="">None</option>{brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</Select></Field>
              {open.brandId && <Badge>Brand asset</Badge>}
              {writer && (
                <div className="flex flex-wrap gap-2 pt-2">
                  <Button type="submit" size="sm">Save</Button>
                  {open.kind === 'video' && <Button type="button" size="sm" variant="secondary" onClick={() => { setCutting(open); setOpen(null); }}>Cut clips</Button>}
                  {open.kind !== 'audio' && <Link href={`/dashboard/social/posts/new?media=${open.id}`} className="focus-ring inline-flex h-8 items-center border border-line-strong px-3 text-sm font-semibold hover:bg-surface-2">Use in a post</Link>}
                  <Button type="button" size="sm" variant="danger" onClick={remove}>Delete</Button>
                </div>
              )}
            </form>
          </div>
        )}
      </Dialog>
      <Dialog open={Boolean(cutting)} onClose={() => setCutting(null)} title={`Cut clips from ${cutting?.title ?? cutting?.name ?? 'video'}`} wide>
        {cutting && <VideoTools ws={ws} file={cutting} onDone={() => { void load(); void loadFolders(); }} />}
      </Dialog>
    </div>
  );
}

export default function LibraryPage() {
  return <WorkspaceGate>{(ws) => <Library ws={ws} />}</WorkspaceGate>;
}
