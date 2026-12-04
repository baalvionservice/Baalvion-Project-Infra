'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useCallback } from 'react';
import { Loading } from '@/components/gate';
import { Button, Notice, PageHeader, StageTag } from '@/components/ui';
import { api } from '@/lib/api';
import { leadName, PIPELINE, STAGE_LABEL } from '@/lib/text';
import type { Lead, Project } from '@/lib/types';
import { useLoad } from '@/lib/useLoad';
import { useWorkspace } from '@/lib/workspace';

interface Page {
  items: Lead[];
  total: number;
  page: number;
  pageSize: number;
}

function Leads() {
  const { base, path } = useWorkspace();
  const router = useRouter();
  const params = useSearchParams();
  const query = params.toString();

  const load = useCallback(async () => {
    const [leads, projects] = await Promise.all([api<Page>(`${base}/leads${query ? `?${query}` : ''}`), api<Project[]>(`${base}/projects`)]);
    return { leads, projects };
  }, [base, query]);
  const { data, error } = useLoad(load);

  function show(changes: Record<string, string>) {
    const next = new URLSearchParams(query);
    next.delete('page');
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    router.push(`${path}/leads${next.size ? `?${next}` : ''}`);
  }

  const page = data?.leads.page ?? 1;
  const pages = data ? Math.max(1, Math.ceil(data.leads.total / data.leads.pageSize)) : 1;

  return (
    <>
      <PageHeader title="Leads" note={data ? `${data.leads.total} matching` : undefined} />
      <form
        key={query}
        onSubmit={(e) => {
          e.preventDefault();
          show({ search: String(new FormData(e.currentTarget).get('search') ?? '').trim() });
        }}
        className="mb-4 flex flex-wrap gap-2"
      >
        <input name="search" defaultValue={params.get('search') ?? ''} placeholder="Name, phone or email" aria-label="Search leads" className="control max-w-xs" />
        <Button type="submit">Search</Button>
        <select aria-label="Stage" className="control max-w-[13rem]" value={params.get('stage') ?? ''} onChange={(e) => show({ stage: e.target.value })}>
          <option value="">All stages</option>
          {PIPELINE.map((s) => <option key={s} value={s}>{STAGE_LABEL[s]}</option>)}
        </select>
        {data && data.projects.length > 0 && (
          <select aria-label="Project" className="control max-w-[16rem]" value={params.get('projectId') ?? ''} onChange={(e) => show({ projectId: e.target.value })}>
            <option value="">All projects</option>
            {data.projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        )}
        {query && <Button onClick={() => router.push(`${path}/leads`)}>Clear</Button>}
      </form>
      {params.get('review') === 'pending' && <div className="mb-4"><Notice tone="warn">Showing possible duplicates that need a decision.</Notice></div>}
      {error && <Notice tone="error">{error}</Notice>}
      {!data && !error && <Loading />}
      {data && data.leads.items.length === 0 && <Notice>No leads match.</Notice>}
      {data && data.leads.items.length > 0 && (
        <div className="panel overflow-x-auto">
          <table className="sheet">
            <thead><tr><th>Name</th><th>Phone</th><th>Email</th><th>Source</th><th>Stage</th></tr></thead>
            <tbody>
              {data.leads.items.map((lead) => (
                <tr key={lead.id} className="hover:bg-ground">
                  <td><Link href={`${path}/leads/${lead.id}`} className="link">{leadName(lead)}</Link></td>
                  <td className="whitespace-nowrap font-mono text-[13px]">{lead.phone ?? '—'}</td>
                  <td className="break-all">{lead.email ?? '—'}</td>
                  <td>{lead.source ?? '—'}</td>
                  <td><StageTag stage={lead.stage} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {pages > 1 && (
        <nav aria-label="Pages" className="mt-4 flex items-center gap-3">
          <Button disabled={page <= 1} onClick={() => show({ page: String(page - 1) })}>Previous</Button>
          <span className="text-muted">Page {page} of {pages}</span>
          <Button disabled={page >= pages} onClick={() => show({ page: String(page + 1) })}>Next</Button>
        </nav>
      )}
    </>
  );
}

export default function LeadsPage() {
  return (
    <Suspense fallback={<Loading />}>
      <Leads />
    </Suspense>
  );
}
