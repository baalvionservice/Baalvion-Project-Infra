'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { action, apiMessage, card, field } from '@/components/media/dashboard';
import { baalvion } from '@/lib/baalvion';

interface Doc { id: number; kind: string; filename: string }

export function DocumentUpload({ kinds, title = 'Verification documents', note = 'PDF, JPG or PNG up to 5 MB. Send only what we ask for.' }: { kinds: string[]; title?: string; note?: string }) {
  const [rows, setRows] = useState<Doc[]>([]);
  const [message, setMessage] = useState('');

  const load = useCallback(
    () => baalvion.get('/media/documents').then((res) => setRows(res.data.data), (err) => setMessage(apiMessage(err))),
    [],
  );

  useEffect(() => {
    load();
  }, [load]);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const file = data.get('file') as File;
    if (file.size > 5 * 1024 * 1024) return setMessage('The file must be under 5 MB.');
    try {
      await baalvion.post('/media/documents', file, {
        params: { kind: data.get('kind'), name: file.name },
        headers: { 'Content-Type': file.type },
      });
      form.reset();
      setMessage('Uploaded.');
      await load();
    } catch (err) {
      setMessage(apiMessage(err));
    }
  }

  return (
    <section className={card}>
      <h2 className="text-2xl">{title}</h2>
      <p className="mt-1 text-sm text-slate-500">{note}</p>
      <ul className="mt-3 text-sm">
        {rows.filter((d) => kinds.includes(d.kind)).map((d) => <li key={d.id}>{d.kind}: {d.filename}</li>)}
      </ul>
      <form onSubmit={onSubmit} className="mt-3 space-y-2">
        <select name="kind" aria-label="Document type" className={field}>
          {kinds.map((k) => <option key={k}>{k}</option>)}
        </select>
        <input name="file" type="file" required accept="application/pdf,image/png,image/jpeg" aria-label="File" className={field} />
        <button className={action}>Upload</button>
        <p role="status" className="text-sm">{message}</p>
      </form>
    </section>
  );
}
