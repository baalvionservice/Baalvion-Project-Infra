'use client';

import { useCallback, useState } from 'react';
import { Loading } from '@/components/gate';
import { Button, Field, Notice, PageHeader, Panel } from '@/components/ui';
import { api } from '@/lib/api';
import { useDesk } from '@/lib/desk';
import { COMPLIANCE_LABEL, DECIDED_LABEL, DECISION_LABEL, formatWhen, SCRIPT_LANGUAGE_LABEL, USE_CASE_LABEL } from '@/lib/text';
import type { ComplianceStatus, QueueEntry, Submission, UseCase } from '@/lib/types';
import { useAction, useLoad } from '@/lib/useLoad';

const ZONE = 'Asia/Kolkata';

const POSSIBLE: Record<ComplianceStatus, string[]> = {
  under_review: ['approve', 'request_documents', 'reject', 'suspend'],
  approved: ['suspend'],
  suspended: ['lift_suspension'],
  not_submitted: ['suspend'],
  documents_pending: ['suspend'],
  rejected: ['suspend'],
};

const LABELS: Record<string, string> = {
  legalName: 'Legal name',
  brandName: 'Brand',
  companyRegistrationNumber: 'Registration number',
  registeredAddress: 'Registered address',
  officialEmail: 'Official email',
  website: 'Website',
  businessDescription: 'Business',
  representativeName: 'Representative',
  representativeDesignation: 'Designation',
  representativeEmail: 'Representative email',
  representativePhone: 'Representative phone',
  principalEntityId: 'Principal Entity ID',
  telecomProvider: 'Telecom provider',
  requestedNumbers: 'Numbers requested',
  registrationNotes: 'Registration notes',
  consentProcess: 'Consent process',
  preferenceCheckProcess: 'Register checks',
  complaintContact: 'Complaints',
};

function Decide({ submission, onDone }: { submission: Submission; onDone: () => Promise<void> }) {
  const { busy, error, run } = useAction();
  const options = POSSIBLE[submission.status];
  const [decision, setDecision] = useState(options[0]!);
  const declared = submission.details.useCases ?? [];

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const checks = form.get('requiresCheck') === 'on';
    const validUntil = String(form.get('validUntil') ?? '');
    void run(async () => {
      await api(`/platform/compliance/${submission.workspaceId}/decisions`, {
        method: 'POST',
        body: {
          decision,
          revision: submission.revision,
          note: String(form.get('note')),
          ...(decision === 'approve'
            ? {
                approvedUseCases: form.getAll('useCase') as UseCase[],
                approvedNumbers: String(form.get('numbers')),
                requiresPreferenceCheck: checks,
                ...(checks ? { preferenceCheckDays: Number(form.get('days')) } : {}),
                ...(validUntil ? { validUntil } : {}),
              }
            : {}),
        },
      });
      await onDone();
    });
  }

  return (
    <Panel title="Record a decision">
      <form onSubmit={submit} className="grid gap-4 p-5 sm:grid-cols-2">
        <Field label="Decision">
          <select value={decision} onChange={(e) => setDecision(e.target.value)} className="control">
            {options.map((o) => <option key={o} value={o}>{DECISION_LABEL[o]}</option>)}
          </select>
        </Field>
        <div className="sm:col-span-2"><Field label="Reason and what you checked"><textarea name="note" required minLength={10} maxLength={2000} rows={3} className="control py-2" /></Field></div>
        {decision === 'approve' && (
          <>
            <fieldset className="sm:col-span-2">
              <legend className="mb-1 text-[13px] font-medium text-ink">Kinds of call approved</legend>
              {declared.map((u) => <label key={u} className="flex items-center gap-2"><input type="checkbox" name="useCase" value={u} />{USE_CASE_LABEL[u]}</label>)}
            </fieldset>
            <Field label="Permitted caller numbers or series"><input name="numbers" required minLength={3} maxLength={500} className="control" /></Field>
            <Field label="Valid until" hint="Leave blank for no end date"><input name="validUntil" type="date" className="control" /></Field>
            <label className="flex items-center gap-2"><input type="checkbox" name="requiresCheck" defaultChecked /> Require a do-not-disturb check per number</label>
            <Field label="A check is good for (days)"><input name="days" type="number" min={1} max={365} defaultValue={7} className="control" /></Field>
            <p className="text-[13px] text-muted sm:col-span-2">Confirm the current rules and your telecom provider’s requirements for each kind of call before approving.</p>
          </>
        )}
        {error && <div className="sm:col-span-2"><Notice tone="error">{error}</Notice></div>}
        <div className="sm:col-span-2"><Button type="submit" tone={decision === 'approve' ? 'primary' : 'danger'} busy={busy}>{DECISION_LABEL[decision]}</Button></div>
      </form>
    </Panel>
  );
}

function Detail({ id, onDecided }: { id: string; onDecided: () => Promise<void> }) {
  const load = useCallback(() => api<Submission>(`/platform/compliance/${id}`), [id]);
  const { data, error, reload } = useLoad(load);
  if (error) return <Notice tone="error">{error}</Notice>;
  if (!data) return <Loading />;

  return (
    <div className="space-y-6">
      <Panel title={`${data.name} · ${COMPLIANCE_LABEL[data.status]}${data.expired ? ' (expired)' : ''}`}>
        {data.isDemo && <p className="px-5 pt-3 text-warn">Demo account.</p>}
        <dl className="grid gap-x-4 gap-y-2 p-5 sm:grid-cols-[12rem_1fr]">
          <dt className="text-muted">PAN</dt><dd className="font-mono">{data.pan ?? '—'}</dd>
          {Object.entries(LABELS).map(([key, label]) => (
            <div key={key} className="contents">
              <dt className="text-muted">{label}</dt>
              <dd className="whitespace-pre-wrap break-words">{String(data.details[key] ?? '—')}</dd>
            </div>
          ))}
          <dt className="text-muted">Documents</dt>
          <dd>{data.details.documents?.length ? data.details.documents.map((d) => `${d.title}: ${d.reference}`).join('; ') : '—'}</dd>
        </dl>
        {data.details.scripts?.map((s, i) => (
          <div key={i} className="border-t border-line p-5">
            <p className="font-medium text-ink">{s.title} · {USE_CASE_LABEL[s.useCase]} · {SCRIPT_LANGUAGE_LABEL[s.language]}</p>
            <p className="mt-1 whitespace-pre-wrap break-words">{s.text}</p>
          </div>
        ))}
      </Panel>
      {data.missing.length > 0 && <Notice tone="warn">Missing: {data.missing.join(', ')}.</Notice>}
      <Decide key={`${data.revision}-${data.status}`} submission={data} onDone={async () => { await Promise.all([reload(), onDecided()]); }} />
      {data.decisions.length > 0 && (
        <Panel title="History">
          <ol>
            {data.decisions.map((d, i) => (
              <li key={`${d.at}-${i}`} className="border-b border-line px-5 py-2.5 last:border-b-0">
                <span className="mr-3 font-mono text-[13px] text-muted">{formatWhen(d.at, ZONE)}</span>
                <span className="mr-3 font-medium text-ink">{DECIDED_LABEL[d.decision] ?? d.decision}</span>{d.note}
              </li>
            ))}
          </ol>
        </Panel>
      )}
    </div>
  );
}

export default function ComplianceQueue() {
  const [status, setStatus] = useState('under_review');
  const [open, setOpen] = useState<string | null>(() => new URLSearchParams(window.location.search).get('open'));
  const desk = useDesk();
  const load = useCallback(() => api<QueueEntry[]>(`/platform/compliance${status ? `?status=${status}` : ''}`), [status]);
  const { data, error, reload } = useLoad(load);

  return (
    <>
      <PageHeader
        title="Calling approvals"
        note="A customer can make phone calls only after an approval is recorded here."
        actions={
          <select aria-label="Status" value={status} onChange={(e) => { setStatus(e.target.value); setOpen(null); }} className="control w-52">
            <option value="">All statuses</option>
            {Object.entries(COMPLIANCE_LABEL).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        }
      />
      <div className="space-y-6">
        {error && <Notice tone="error">{error}</Notice>}
        {!data && !error && <Loading />}
        {data && data.length === 0 && <Notice>Nothing with this status.</Notice>}
        {data && data.length > 0 && (
          <div className="panel relative overflow-x-auto">
            <table className="sheet">
              <thead><tr><th>Customer</th><th>Status</th><th>Submitted</th><th><span className="sr-only">Open</span></th></tr></thead>
              <tbody>
                {data.map((row) => (
                  <tr key={row.workspaceId}>
                    <td className="font-medium text-ink">{row.name}</td>
                    <td>{COMPLIANCE_LABEL[row.status]}</td>
                    <td>{row.submittedAt ? formatWhen(row.submittedAt, ZONE) : '—'}</td>
                    <td className="text-right"><Button onClick={() => setOpen(row.workspaceId)}>Read</Button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {open && <Detail key={open} id={open} onDecided={async () => { await Promise.all([reload(), desk.reload()]); }} />}
      </div>
    </>
  );
}
