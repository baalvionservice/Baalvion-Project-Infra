'use client';

/**
 * @file order-documents.tsx
 * @description The documents on one order, and the proof of the goods' quality. The server decides
 * what this organisation may see and add; this screen shows that list, lets the owner upload the file,
 * and lets the other side download it, accept it or send it back with a reason.
 */
import { useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Download, FileText, Loader2, ShieldAlert, Upload } from 'lucide-react';
import { journeyService, type OrderDocument } from '@/services/journey-service';
import { QUALITY_DOCUMENT_TYPES, documentLabel, documentStatusText, fileSizeText, roleLabel } from '@/lib/journey-labels';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import { EmptyState, InlineError, Panel, PanelSkeleton } from '@/components/dashboard/dashboard-kit';

const MAX_FILE = 25 * 1024 * 1024;

function qualitySummary(docs: OrderDocument[]): { text: string; tone: 'good' | 'warn' | 'none' } {
  const q = docs.filter((d) => QUALITY_DOCUMENT_TYPES.includes(d.docType));
  if (q.some((d) => d.status === 'verified')) return { text: 'Quality proof accepted by the other side.', tone: 'good' };
  if (q.some((d) => d.status === 'available')) return { text: 'Quality proof uploaded. Waiting for review.', tone: 'none' };
  if (q.some((d) => d.status === 'rejected' || d.status === 'quarantined')) return { text: 'A quality document was sent back or blocked. Upload a new one.', tone: 'warn' };
  return { text: 'No quality proof yet. An inspection report or quality certificate from an independent inspector shows the buyer what the goods are.', tone: 'none' };
}

function saveBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function DocumentRow({ doc, journeyId, onChanged }: { doc: OrderDocument; journeyId: string; onChanged: () => void }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);

  const upload = useMutation({
    mutationFn: (file: File) => journeyService.uploadFile(doc.id, file),
    onSuccess: onChanged,
    onError: (e: Error) => setError(e.message),
  });
  const download = useMutation({
    mutationFn: async () => { const f = await journeyService.downloadDocument(journeyId, doc.id); saveBlob(f.blob, f.fileName); },
    onError: (e: Error) => setError(e.message),
  });
  const review = useMutation({
    mutationFn: (v: { decision: 'verified' | 'rejected'; reason?: string }) => journeyService.reviewDocument(journeyId, doc.id, v.decision, v.reason),
    onSuccess: () => { setRejecting(false); setReason(''); onChanged(); },
    onError: (e: Error) => setError(e.message),
  });

  const pick = (files: FileList | null) => {
    const file = files?.[0];
    setError(null);
    if (!file) return;
    if (file.size > MAX_FILE) { setError('This file is larger than 25 MB.'); return; }
    upload.mutate(file);
  };

  const canDownload = !!doc.file && doc.file.scan === 'clean';
  const canUpload = doc.mine && doc.status !== 'verified' && doc.status !== 'quarantined';
  const bad = doc.status === 'rejected' || doc.status === 'quarantined';

  return (
    <li className={cn('rounded-lg border p-4', bad && 'border-destructive/40')}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="flex items-center gap-2 text-base font-semibold"><FileText aria-hidden className="h-4 w-4 shrink-0 text-muted-foreground" /> <span className="break-words">{doc.title || documentLabel(doc.docType)}</span></h3>
          <p className="text-sm text-muted-foreground">{documentLabel(doc.docType)} · {doc.mine ? 'Added by you' : `Added by the ${roleLabel(doc.ownerRole).toLowerCase()}`}</p>
        </div>
        <span className={cn('text-sm font-medium', doc.status === 'verified' && 'text-emerald-700 dark:text-emerald-300', bad && 'text-destructive')}>
          {documentStatusText(doc.status, doc.mine, !!doc.file)}
        </span>
      </div>
      {doc.file && <p className="mt-1 text-sm text-muted-foreground break-all">{doc.file.name} · {fileSizeText(doc.file.size)}</p>}
      {doc.status === 'rejected' && doc.reviewNote && <p className="mt-2 rounded-md bg-destructive/10 px-3 py-2 text-sm"><strong>Why it was sent back:</strong> {doc.reviewNote}</p>}

      <div className="mt-3 flex flex-wrap items-center gap-2">
        {canDownload && (
          <Button type="button" variant="outline" size="sm" className="min-h-11" disabled={download.isPending} onClick={() => { setError(null); download.mutate(); }}>
            {download.isPending ? <Loader2 aria-hidden className="mr-2 h-4 w-4 animate-spin" /> : <Download aria-hidden className="mr-2 h-4 w-4" />} Download
          </Button>
        )}
        {canUpload && (
          <>
            <input ref={fileRef} type="file" className="sr-only" aria-label={`Choose a file for ${doc.title || documentLabel(doc.docType)}`} accept=".pdf,.png,.jpg,.jpeg,.tif,.tiff,.webp,.doc,.docx,.xls,.xlsx,.csv" onChange={(e) => { pick(e.target.files); e.target.value = ''; }} />
            <Button type="button" variant={doc.file ? 'ghost' : 'default'} size="sm" className="min-h-11" disabled={upload.isPending} onClick={() => fileRef.current?.click()}>
              {upload.isPending ? <Loader2 aria-hidden className="mr-2 h-4 w-4 animate-spin" /> : <Upload aria-hidden className="mr-2 h-4 w-4" />}
              {doc.file ? 'Upload a new version' : 'Upload the file'}
            </Button>
          </>
        )}
        {doc.canReview && !rejecting && (
          <>
            <Button type="button" size="sm" className="min-h-11" disabled={review.isPending || doc.status === 'verified'} onClick={() => { setError(null); review.mutate({ decision: 'verified' }); }}>
              <CheckCircle2 aria-hidden className="mr-2 h-4 w-4" /> {doc.status === 'verified' ? 'Accepted' : 'Accept'}
            </Button>
            <Button type="button" variant="outline" size="sm" className="min-h-11" disabled={review.isPending} onClick={() => setRejecting(true)}>
              <ShieldAlert aria-hidden className="mr-2 h-4 w-4" /> Send back
            </Button>
          </>
        )}
      </div>

      {rejecting && (
        <form className="mt-3 space-y-2" onSubmit={(e) => { e.preventDefault(); if (reason.trim().length >= 3) review.mutate({ decision: 'rejected', reason: reason.trim() }); }}>
          <label htmlFor={`reason-${doc.id}`} className="text-sm font-medium">Why are you sending it back?</label>
          <Textarea id={`reason-${doc.id}`} rows={2} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="For example: the quantity does not match the order" />
          <div className="flex gap-2">
            <Button type="submit" size="sm" className="min-h-11" disabled={reason.trim().length < 3 || review.isPending}>Send back</Button>
            <Button type="button" variant="ghost" size="sm" className="min-h-11" onClick={() => { setRejecting(false); setReason(''); }}>Cancel</Button>
          </div>
        </form>
      )}
      {error && <p role="alert" className="mt-2 text-sm text-destructive">{error}</p>}
    </li>
  );
}

function AddDocument({ journeyId, types, onAdded }: { journeyId: string; types: string[]; onAdded: () => void }) {
  const [docType, setDocType] = useState('');
  const [title, setTitle] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const add = useMutation({
    mutationFn: async () => {
      const created = await journeyService.addDocument(journeyId, { docType, title: title.trim() || undefined });
      if (file) {
        try { await journeyService.uploadFile(created.id, file); } catch (e) { return { uploadFailed: (e as Error).message }; }
      }
      return { uploadFailed: null };
    },
    onSuccess: (r) => {
      setNote(r.uploadFailed ? `The document was added, but the file did not upload: ${r.uploadFailed}. Use "Upload the file" on it.` : null);
      setDocType(''); setTitle(''); setFile(null);
      if (fileRef.current) fileRef.current.value = '';
      onAdded();
    },
    onError: (e: Error) => setNote(e.message),
  });

  const tooBig = !!file && file.size > MAX_FILE;
  return (
    <form className="space-y-3 rounded-lg border bg-muted/30 p-4" onSubmit={(e) => { e.preventDefault(); if (docType && !tooBig) { setNote(null); add.mutate(); } }}>
      <h3 className="text-base font-semibold">Add a document</h3>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1">
          <label htmlFor="doc-type" className="text-sm font-medium">What is it?</label>
          <select id="doc-type" required value={docType} onChange={(e) => setDocType(e.target.value)} className="flex min-h-11 w-full rounded-md border border-input bg-background px-3 py-2 text-base md:text-sm">
            <option value="">Choose a document</option>
            {types.map((t) => <option key={t} value={t}>{documentLabel(t)}</option>)}
          </select>
        </div>
        <div className="space-y-1">
          <label htmlFor="doc-title" className="text-sm font-medium">Name (optional)</label>
          <Input id="doc-title" value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} placeholder="For example: Invoice 2026-001" className="min-h-11" />
        </div>
      </div>
      <div className="space-y-1">
        <label htmlFor="doc-file" className="text-sm font-medium">File (PDF, image, Word or Excel, up to 25 MB)</label>
        <input id="doc-file" ref={fileRef} type="file" accept=".pdf,.png,.jpg,.jpeg,.tif,.tiff,.webp,.doc,.docx,.xls,.xlsx,.csv" onChange={(e) => setFile(e.target.files?.[0] ?? null)} className="block w-full text-sm" />
        {tooBig && <p role="alert" className="text-sm text-destructive">This file is larger than 25 MB.</p>}
      </div>
      {note && <p role="alert" className="text-sm text-destructive">{note}</p>}
      <Button type="submit" className="min-h-11" disabled={!docType || tooBig || add.isPending}>
        {add.isPending && <Loader2 aria-hidden className="mr-2 h-4 w-4 animate-spin" />} Add document
      </Button>
    </form>
  );
}

export function OrderDocuments({ journeyId }: { journeyId: string }) {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['journeys', journeyId, 'documents'], queryFn: () => journeyService.documents(journeyId), retry: 1, staleTime: 10_000, refetchInterval: 20_000, enabled: !!journeyId });
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ['journeys', journeyId, 'documents'] });
    void qc.invalidateQueries({ queryKey: ['journeys', journeyId, 'steps'] });
  };
  const quality = qualitySummary(q.data?.documents ?? []);

  return (
    <Panel title="Documents and product quality" description="Everything the buyer, the seller and the partners need for this order. Each file is checked for viruses and stored encrypted.">
      {q.isLoading && <PanelSkeleton rows={2} />}
      {q.isError && <InlineError message="We couldn't load the documents." onRetry={() => void q.refetch()} />}
      {q.data && (
        <div className="space-y-4">
          <p className={cn('rounded-md border px-3 py-2 text-sm', quality.tone === 'good' && 'border-emerald-600/40 bg-emerald-50 dark:bg-emerald-950/30', quality.tone === 'warn' && 'border-destructive/40 bg-destructive/5')}>
            <strong>Product quality:</strong> {quality.text}
          </p>
          {q.data.documents.length === 0
            ? <EmptyState icon={FileText} title="No documents yet" description={q.data.canAdd ? 'Add the first document below.' : 'Documents you are allowed to see will show here.'} />
            : <ul className="space-y-3">{q.data.documents.map((d) => <DocumentRow key={d.id} doc={d} journeyId={journeyId} onChanged={refresh} />)}</ul>}
          {q.data.canAdd && <AddDocument journeyId={journeyId} types={q.data.allowedTypes} onAdded={refresh} />}
        </div>
      )}
    </Panel>
  );
}
