'use client';

import { useCallback, useState } from 'react';
import { Loading } from '@/components/gate';
import { Button, Field, Notice, PageHeader, Panel } from '@/components/ui';
import { api } from '@/lib/api';
import { COMPLIANCE_LABEL, DECIDED_LABEL, formatDay, formatWhen, SCRIPT_LANGUAGE_LABEL, USE_CASE_LABEL } from '@/lib/text';
import type { Compliance, ComplianceDetails, PreferenceCheck, Script, ScriptLanguage, UseCase } from '@/lib/types';
import { useAction, useLoad } from '@/lib/useLoad';
import { useWorkspace } from '@/lib/workspace';

const USE_CASES = Object.keys(USE_CASE_LABEL) as UseCase[];
const LANGUAGES = Object.keys(SCRIPT_LANGUAGE_LABEL) as ScriptLanguage[];

interface Input {
  name: string;
  label: string;
  type?: 'email' | 'url' | 'long';
  hint?: string;
}

const SECTIONS: { title: string; inputs: Input[] }[] = [
  {
    title: 'Company',
    inputs: [
      { name: 'legalName', label: 'Legal company name' },
      { name: 'brandName', label: 'Brand name' },
      { name: 'companyRegistrationNumber', label: 'Company registration number' },
      { name: 'officialEmail', label: 'Official email', type: 'email' },
      { name: 'website', label: 'Website', type: 'url', hint: 'Starting with https://' },
      { name: 'registeredAddress', label: 'Registered address', type: 'long' },
      { name: 'businessDescription', label: 'What the business does', type: 'long' },
    ],
  },
  {
    title: 'Authorised representative',
    inputs: [
      { name: 'representativeName', label: 'Name' },
      { name: 'representativeDesignation', label: 'Designation' },
      { name: 'representativeEmail', label: 'Email', type: 'email' },
      { name: 'representativePhone', label: 'Phone' },
    ],
  },
  {
    title: 'Telecom registration',
    inputs: [
      { name: 'principalEntityId', label: 'Principal Entity registration ID', hint: 'If your kind of calling needs one' },
      { name: 'telecomProvider', label: 'Telecom provider' },
      { name: 'requestedNumbers', label: 'Caller numbers or number series' },
      { name: 'registrationNotes', label: 'Registration notes', type: 'long' },
    ],
  },
  {
    title: 'Consent and complaints',
    inputs: [
      { name: 'consentProcess', label: 'How you collect consent', type: 'long' },
      { name: 'preferenceCheckProcess', label: 'How you check the do-not-disturb register', type: 'long' },
      { name: 'complaintContact', label: 'Who handles complaints' },
    ],
  },
];

function DeclarationForm({ data, onSaved }: { data: Compliance; onSaved: (message: string) => Promise<void> }) {
  const { workspace, base } = useWorkspace();
  const { busy, error, run } = useAction();
  const details = data.details ?? {};
  const [useCases, setUseCases] = useState<UseCase[]>(details.useCases ?? []);
  const [scripts, setScripts] = useState<Script[]>(details.scripts ?? []);
  const [documents, setDocuments] = useState(details.documents ?? []);
  const [dirty, setDirty] = useState(false);
  const locked = workspace.role !== 'owner';
  const approved = data.status === 'approved';
  const submittable = ['not_submitted', 'documents_pending', 'rejected'].includes(data.status);

  const editScript = (index: number, change: Partial<Script>) => {
    setDirty(true);
    setScripts((all) => all.map((s, i) => (i === index ? { ...s, ...change } : s)));
  };

  function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const next: ComplianceDetails = { useCases, scripts, documents };
    for (const { inputs } of SECTIONS) {
      for (const { name } of inputs) {
        const value = String(form.get(name) ?? '').trim();
        if (value) next[name] = value;
      }
    }
    const pan = String(form.get('pan') ?? '').trim();
    void run(async () => {
      await api(`${base}/compliance`, {
        method: 'PUT',
        body: { details: next, ...(pan ? { pan } : {}), ...(form.get('confirm') ? { confirmReapproval: true } : {}) },
      });
      await onSaved('Saved. Send it for review when everything is filled in.');
    });
  }

  const send = () =>
    run(async () => {
      await api(`${base}/compliance/submit`, { method: 'POST' });
      await onSaved('Sent for review.');
    });

  return (
    <form onSubmit={save} onChange={() => setDirty(true)} className="space-y-6">
      <fieldset disabled={locked} className="space-y-6">
        {SECTIONS.map((section) => (
          <Panel key={section.title} title={section.title}>
            <div className="grid gap-4 p-4 sm:grid-cols-2">
              {section.inputs.map((input) => (
                <div key={input.name} className={input.type === 'long' ? 'sm:col-span-2' : undefined}>
                  <Field label={input.label} hint={input.hint}>
                    {input.type === 'long' ? (
                      <textarea name={input.name} rows={3} maxLength={2000} defaultValue={String(details[input.name] ?? '')} className="control py-2" />
                    ) : (
                      <input name={input.name} type={input.type ?? 'text'} defaultValue={String(details[input.name] ?? '')} className="control" />
                    )}
                  </Field>
                </div>
              ))}
              {section.title === 'Company' && (
                <Field label="PAN" hint={data.panLast4 ? `Saved, ending ${data.panLast4}. Leave blank to keep it.` : 'Stored encrypted'}>
                  <input name="pan" maxLength={10} autoComplete="off" className="control font-mono uppercase" />
                </Field>
              )}
            </div>
          </Panel>
        ))}

        <Panel title="Kinds of call and their scripts">
          <div className="space-y-2 p-4">
            {USE_CASES.map((useCase) => (
              <label key={useCase} className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={useCases.includes(useCase)}
                  onChange={(e) => setUseCases((all) => (e.target.checked ? [...all, useCase] : all.filter((u) => u !== useCase)))}
                />
                {USE_CASE_LABEL[useCase]}
              </label>
            ))}
          </div>
          {scripts.map((script, index) => (
            <div key={index} className="grid gap-3 border-t border-line p-4 sm:grid-cols-3">
              <Field label="Script title"><input required minLength={2} maxLength={120} value={script.title} onChange={(e) => editScript(index, { title: e.target.value })} className="control" /></Field>
              <Field label="Kind of call">
                <select value={script.useCase} onChange={(e) => editScript(index, { useCase: e.target.value as UseCase })} className="control">
                  {USE_CASES.map((u) => <option key={u} value={u}>{USE_CASE_LABEL[u]}</option>)}
                </select>
              </Field>
              <Field label="Language">
                <select value={script.language} onChange={(e) => editScript(index, { language: e.target.value as ScriptLanguage })} className="control">
                  {LANGUAGES.map((l) => <option key={l} value={l}>{SCRIPT_LANGUAGE_LABEL[l]}</option>)}
                </select>
              </Field>
              <div className="sm:col-span-3">
                <Field label="What the caller says"><textarea required minLength={10} maxLength={4000} rows={4} value={script.text} onChange={(e) => editScript(index, { text: e.target.value })} className="control py-2" /></Field>
              </div>
              <div><Button tone="danger" onClick={() => { setDirty(true); setScripts((all) => all.filter((_, i) => i !== index)); }}>Remove script</Button></div>
            </div>
          ))}
          <div className="border-t border-line p-4">
            <Button onClick={() => { setDirty(true); setScripts((all) => [...all, { title: '', useCase: useCases[0] ?? 'promotional', language: 'en', text: '' }]); }}>Add a script</Button>
          </div>
        </Panel>

        <Panel title="Supporting documents">
          <p className="px-4 pt-4 text-[13px] text-muted">Files are not uploaded here. Note what each document is and its reference or where it is kept.</p>
          {documents.map((doc, index) => (
            <div key={index} className="grid items-end gap-3 px-4 pt-3 sm:grid-cols-[1fr_1fr_auto]">
              {(['title', 'reference'] as const).map((key) => (
                <Field key={key} label={key === 'title' ? 'Document' : 'Reference or location'}>
                  <input required minLength={key === 'title' ? 2 : 1} maxLength={160} value={doc[key]} onChange={(e) => setDocuments((all) => all.map((d, i) => (i === index ? { ...d, [key]: e.target.value } : d)))} className="control" />
                </Field>
              ))}
              <Button tone="danger" onClick={() => { setDirty(true); setDocuments((all) => all.filter((_, i) => i !== index)); }}>Remove</Button>
            </div>
          ))}
          <div className="p-4"><Button onClick={() => { setDirty(true); setDocuments((all) => [...all, { title: '', reference: '' }]); }}>Add a document</Button></div>
        </Panel>
      </fieldset>

      {error && <Notice tone="error">{error}</Notice>}
      {locked ? (
        <p className="text-muted">Only the owner can change or submit these details.</p>
      ) : (
        <div className="space-y-3">
          {approved && (
            <label className="flex items-start gap-2">
              <input type="checkbox" name="confirm" required className="mt-1" />
              I understand that saving a change switches phone calls off until it is approved again.
            </label>
          )}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" tone="primary" busy={busy}>Save</Button>
            {submittable && (
              <Button busy={busy} disabled={dirty || !data.revision || Boolean(data.missing?.length)} onClick={() => void send()}>Send for review</Button>
            )}
          </div>
          {submittable && dirty && <p className="text-[13px] text-muted">Save your changes before sending.</p>}
        </div>
      )}
    </form>
  );
}

function RegisterChecks() {
  const { workspace, base } = useWorkspace();
  const load = useCallback(() => api<PreferenceCheck[]>(`${base}/preference-checks`), [base]);
  const { data, error, reload } = useLoad(load);
  const action = useAction();
  const [outcome, setOutcome] = useState('');

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const element = event.currentTarget;
    const form = new FormData(element);
    const numbers = String(form.get('numbers')).split(/[\n,;]+/).map((n) => n.trim()).filter(Boolean);
    setOutcome('');
    void action.run(async () => {
      if (!numbers.length || numbers.length > 500) throw new Error('Enter between 1 and 500 numbers.');
      const result = await api<{ recorded: number; invalid: string[] }>(`${base}/preference-checks`, {
        method: 'POST',
        body: { numbers, result: form.get('result'), source: String(form.get('source')) },
      });
      setOutcome(`Recorded ${result.recorded}.${result.invalid.length ? ` Not usable: ${result.invalid.join(', ')}` : ''}`);
      element.reset();
      await reload();
    });
  }

  return (
    <Panel title="Do-not-disturb register checks">
      <form onSubmit={submit} className="grid gap-3 p-4 sm:grid-cols-2">
        <div className="sm:col-span-2"><Field label="Numbers" hint="One per line, up to 500"><textarea name="numbers" rows={3} required className="control py-2 font-mono" /></Field></div>
        <Field label="Result">
          <select name="result" required defaultValue="" className="control">
            <option value="" disabled>Choose the result</option>
            <option value="blocked">Blocked: do not call</option>
            <option value="clear">Clear</option>
          </select>
        </Field>
        <Field label="Checked through"><input name="source" required minLength={2} maxLength={200} className="control" /></Field>
        <div className="sm:col-span-2"><Button type="submit" busy={action.busy}>Record checks made now</Button></div>
      </form>
      {outcome && <div className="px-4 pb-4"><Notice>{outcome}</Notice></div>}
      {(error || action.error) && <div className="px-4 pb-4"><Notice tone="error">{error ?? action.error}</Notice></div>}
      {data && data.length > 0 && (
        <div className="overflow-x-auto border-t border-line">
          <table className="sheet">
            <thead><tr><th>Number</th><th>Result</th><th>Checked</th><th>Through</th></tr></thead>
            <tbody>
              {data.map((c) => (
                <tr key={c.id}>
                  <td className="font-mono text-[13px]">{c.phone}</td>
                  <td className={c.result === 'blocked' ? 'text-danger' : undefined}>{c.result === 'blocked' ? 'Blocked' : 'Clear'}</td>
                  <td>{formatWhen(c.checkedAt, workspace.timezone)}</td>
                  <td>{c.source}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  );
}

export default function CompliancePage() {
  const { workspace, base, canManage } = useWorkspace();
  const load = useCallback(() => api<Compliance>(`${base}/compliance`), [base]);
  const { data, error, reload } = useLoad(load);
  const [message, setMessage] = useState('');

  if (!canManage) return <Notice>Only owners and managers can open compliance.</Notice>;
  if (error) return <Notice tone="error">{error}</Notice>;
  if (!data) return <Loading />;

  return (
    <>
      <PageHeader title="Compliance" note="Phone calls stay off until Baalvion records an approval." />
      <div className="space-y-6">
        <Notice tone={data.callingAllowed ? 'info' : 'warn'}>
          <strong>{COMPLIANCE_LABEL[data.status]}{data.expired ? ' (expired)' : ''}.</strong>{' '}
          {data.callingAllowed ? 'Phone calls are on.' : 'Phone calls are off.'}
          {data.approval && (
            <span className="mt-1 block">
              {data.approval.useCases.map((u) => USE_CASE_LABEL[u]).join('; ')}. Numbers: {data.approval.numbers}.
              {data.approval.validUntil ? ` Valid until ${formatDay(data.approval.validUntil, workspace.timezone)}.` : ''}
              {data.approval.requiresPreferenceCheck ? ` Each number needs a register check from the last ${data.approval.preferenceCheckDays} days.` : ''}
            </span>
          )}
          {data.decisions?.[0] && <span className="mt-1 block">Latest note: {data.decisions[0].note}</span>}
        </Notice>
        {data.status !== 'approved' && Boolean(data.missing?.length) && (
          <Notice>Still needed before review: {data.missing!.join(', ')}.</Notice>
        )}
        {message && <Notice>{message}</Notice>}
        <DeclarationForm
          key={`${data.revision}-${data.status}`}
          data={data}
          onSaved={async (text) => {
            await reload();
            setMessage(text);
          }}
        />
        <RegisterChecks />
        {Boolean(data.decisions?.length) && (
          <Panel title="Review history">
            <ol>
              {data.decisions!.map((d, i) => (
                <li key={`${d.at}-${i}`} className="grid gap-x-4 border-b border-line px-4 py-2.5 last:border-b-0 sm:grid-cols-[10rem_14rem_1fr]">
                  <span className="font-mono text-[13px] text-muted">{formatWhen(d.at, workspace.timezone)}</span>
                  <span className="text-ink">{DECIDED_LABEL[d.decision] ?? d.decision}</span>
                  <span>{d.note}</span>
                </li>
              ))}
            </ol>
          </Panel>
        )}
      </div>
    </>
  );
}
