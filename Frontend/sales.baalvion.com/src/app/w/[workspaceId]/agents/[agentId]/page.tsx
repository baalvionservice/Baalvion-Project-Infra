'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useCallback, useState } from 'react';
import { Loading } from '@/components/gate';
import { Rows } from '@/components/rows';
import { Button, Field, Notice, PageHeader, Panel } from '@/components/ui';
import { api } from '@/lib/api';
import { AGENT_STATUS_LABEL, DAYS, DIRECTION_LABEL, formatWhen, fromClock, SCRIPT_LANGUAGE_LABEL, toClock, USE_CASE_LABEL } from '@/lib/text';
import type { Agent, AgentConfig, Direction, ScriptLanguage, UseCase } from '@/lib/types';
import { useAction, useLoad } from '@/lib/useLoad';
import { useWorkspace } from '@/lib/workspace';

const LANGUAGES = Object.keys(SCRIPT_LANGUAGE_LABEL) as ScriptLanguage[];

function Editor({ agent, message, onSaved }: { agent: Agent; message: string; onSaved: (next: Agent, message: string) => void }) {
  const { workspace, base, path } = useWorkspace();
  const { busy, error, run } = useAction();
  const [name, setName] = useState(agent.name);
  const [config, setConfig] = useState<AgentConfig>(agent.config);
  const [archiving, setArchiving] = useState(false);
  const archived = agent.status === 'archived';
  const dirty = name !== agent.name || JSON.stringify(config) !== JSON.stringify(agent.config);
  const url = `${base}/agents/${agent.id}`;

  const set = <K extends keyof AgentConfig>(key: K, value: AgentConfig[K]) => setConfig((c) => ({ ...c, [key]: value }));
  const area = (key: 'personality' | 'businessInfo' | 'instructions' | 'bookingRules' | 'escalationRules' | 'afterHoursMessage', label: string, maxLength: number, rows = 3, hint?: string) => (
    <Field label={label} hint={hint}>
      <textarea rows={rows} maxLength={maxLength} value={config[key]} onChange={(e) => set(key, e.target.value)} className="control py-2" />
    </Field>
  );

  const act = (action: string, body: unknown, message: string) =>
    run(async () => onSaved(await api<Agent>(`${url}/${action}`, { method: 'POST', body }), message));

  function save(event: React.FormEvent) {
    event.preventDefault();
    void run(async () => onSaved(await api<Agent>(url, { method: 'PUT', body: { revision: agent.revision, name, config } }), 'Saved.'));
  }

  return (
    <form onSubmit={save} className="space-y-6">
      <fieldset disabled={archived} className="space-y-6">
        <Panel title="Basics">
          <div className="grid gap-4 p-4 sm:grid-cols-3">
            <Field label="Agent name"><input required minLength={2} maxLength={80} value={name} onChange={(e) => setName(e.target.value)} className="control" /></Field>
            <Field label="Kind of call">
              <select value={config.useCase} onChange={(e) => set('useCase', e.target.value as UseCase)} className="control">
                {Object.entries(USE_CASE_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </Field>
            <Field label="Direction">
              <select value={config.direction} onChange={(e) => set('direction', e.target.value as Direction)} className="control">
                {Object.entries(DIRECTION_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </Field>
          </div>
        </Panel>

        <Panel title="Languages and greetings">
          <div className="space-y-4 p-4">
            <Field label="Assistant’s name" hint="Callers hear this name. If you change it, change the greetings too.">
              <input required maxLength={40} value={config.assistantName} onChange={(e) => set('assistantName', e.target.value)} className="control sm:max-w-xs" />
            </Field>
            <div className="flex flex-wrap gap-5">
              {LANGUAGES.map((l) => (
                <label key={l} className="flex items-center gap-2">
                  <input type="checkbox" checked={config.languages.includes(l)} onChange={(e) => set('languages', e.target.checked ? LANGUAGES.filter((x) => x === l || config.languages.includes(x)) : config.languages.filter((x) => x !== l))} />
                  {SCRIPT_LANGUAGE_LABEL[l]}
                </label>
              ))}
            </div>
            {config.languages.some((l) => l !== 'en') && <p className="text-[13px] text-warn">Spoken quality in Hindi, Marathi and Hinglish has not yet been tested with native speakers.</p>}
            {config.languages.map((l) => (
              <Field key={l} label={`Greeting in ${SCRIPT_LANGUAGE_LABEL[l]}`}>
                <textarea rows={2} maxLength={500} lang={l === 'hinglish' ? 'hi-Latn' : l} value={config.greetings[l] ?? ''} onChange={(e) => set('greetings', { ...config.greetings, [l]: e.target.value })} className="control py-2" />
              </Field>
            ))}
          </div>
        </Panel>

        <Panel title="Voice and manner">
          <div className="grid gap-4 p-4">
            <Field label="How the voice should sound" hint="The voice itself is set by Baalvion for now.">
              <input maxLength={200} value={config.voiceStyle} onChange={(e) => set('voiceStyle', e.target.value)} className="control" />
            </Field>
            {area('personality', 'Personality', 1000, 2)}
          </div>
        </Panel>

        <Panel title="Business">
          <div className="border-b border-line p-4">{area('businessInfo', 'Information about the business', 4000, 5, 'The agent uses only what is written here and below.')}</div>
          <Rows
            items={config.products} onChange={(v) => set('products', v)} blank={{ name: '', details: '', price: '' }} add="Add a product or service" max={30}
            columns={[{ key: 'name', label: 'Product or service', maxLength: 120, required: true }, { key: 'details', label: 'Details', maxLength: 1000, long: true }, { key: 'price', label: 'Price, as it may be said', maxLength: 200 }]}
          />
        </Panel>

        <Panel title="What to do on a call">
          <div className="p-4">{area('instructions', 'Instructions', 4000, 6)}</div>
        </Panel>

        <Panel title="Questions to ask">
          {config.qualification.map((q, index) => (
            <div key={index} className="grid items-end gap-3 border-b border-line p-4 sm:grid-cols-[1fr_auto_auto]">
              <Field label={`Question to ask ${index + 1}`}>
                <input required maxLength={300} value={q.question} onChange={(e) => set('qualification', config.qualification.map((x, i) => (i === index ? { ...x, question: e.target.value } : x)))} className="control" />
              </Field>
              <label className="flex min-h-10 items-center gap-2">
                <input type="checkbox" checked={q.required} onChange={(e) => set('qualification', config.qualification.map((x, i) => (i === index ? { ...x, required: e.target.checked } : x)))} />
                Must ask
              </label>
              <Button tone="danger" onClick={() => set('qualification', config.qualification.filter((_, i) => i !== index))}>Remove</Button>
            </div>
          ))}
          <div className="p-4"><Button disabled={config.qualification.length >= 20} onClick={() => set('qualification', [...config.qualification, { question: '', required: true }])}>Add a question to ask</Button></div>
        </Panel>

        <Panel title="Questions callers ask">
          <Rows
            items={config.faqs} onChange={(v) => set('faqs', v)} blank={{ question: '', answer: '' }} add="Add a question and answer" max={40}
            columns={[{ key: 'question', label: 'Caller’s question', maxLength: 300, required: true }, { key: 'answer', label: 'Answer', maxLength: 1000, required: true, long: true }]}
          />
        </Panel>

        <Panel title="Objections">
          <Rows
            items={config.objections} onChange={(v) => set('objections', v)} blank={{ objection: '', response: '' }} add="Add an objection" max={30}
            columns={[{ key: 'objection', label: 'If they say', maxLength: 300, required: true }, { key: 'response', label: 'Respond by', maxLength: 1000, required: true, long: true }]}
          />
        </Panel>

        <Panel title="Booking and handover">
          <div className="grid gap-4 p-4">
            {area('bookingRules', 'Booking rules', 2000)}
            {area('escalationRules', 'When to hand over to a person', 2000)}
            <Field label="Number to transfer to" hint="Optional">
              <input type="tel" maxLength={30} value={config.transferNumber} onChange={(e) => set('transferNumber', e.target.value)} className="control sm:max-w-xs" />
            </Field>
          </div>
        </Panel>

        <Panel title="Working hours">
          <div className="space-y-4 p-4">
            <div className="flex flex-wrap gap-4">
              <Field label="Opens"><input type="time" required value={toClock(config.hours.startMinute)} onChange={(e) => set('hours', { ...config.hours, startMinute: fromClock(e.target.value) })} className="control w-36" /></Field>
              <Field label="Closes" hint="00:00 means midnight">
                <input type="time" required value={toClock(config.hours.endMinute % 1440)} onChange={(e) => set('hours', { ...config.hours, endMinute: fromClock(e.target.value) || 1440 })} className="control w-36" />
              </Field>
            </div>
            <div className="flex flex-wrap gap-4">
              {DAYS.map((day, i) => (
                <label key={day} className="flex items-center gap-2">
                  <input type="checkbox" checked={config.hours.days.includes(i)} onChange={(e) => set('hours', { ...config.hours, days: e.target.checked ? [...config.hours.days, i].sort() : config.hours.days.filter((d) => d !== i) })} />
                  {day}
                </label>
              ))}
            </div>
            {area('afterHoursMessage', 'What to say outside these hours', 500, 2)}
            <p className="text-[13px] text-muted">Calls you make are still limited to the calling hours in Settings.</p>
          </div>
        </Panel>

        <Panel title="Things the agent must not do">
          <Rows
            items={config.restrictions.map((rule) => ({ rule }))} onChange={(v) => set('restrictions', v.map((r) => r.rule))} blank={{ rule: '' }} add="Add a restriction" max={30}
            columns={[{ key: 'rule', label: 'Restriction', maxLength: 300, required: true }]}
          />
        </Panel>
      </fieldset>

      {agent.safetyRules.length > 0 && (
        <Panel title="Medical safety rules" note="Given to the assistant on every call of a medical business. They cannot be changed or switched off.">
          <ul className="list-disc space-y-1.5 py-4 pl-9 pr-5">{agent.safetyRules.map((rule) => <li key={rule}>{rule}</li>)}</ul>
        </Panel>
      )}

      <Panel title="Instructions the agent will be given">
        <p className="px-4 pt-3 text-[13px] text-muted">Put together from the last save. The rules at the end are added to every agent and cannot be edited.</p>
        <pre className="max-h-[28rem] overflow-auto whitespace-pre-wrap break-words p-4 font-mono text-[13px] text-ink" tabIndex={0}>{agent.brief}</pre>
      </Panel>

      {agent.versions.length > 0 && (
        <Panel title="Published versions">
          <ol>
            {agent.versions.map((v) => (
              <li key={v.version} className="flex flex-wrap gap-x-4 border-b border-line px-4 py-2.5 last:border-b-0">
                <span className="font-medium text-ink">Version {v.version}</span>
                <span>{v.name}</span>
                <span className="font-mono text-[13px] text-muted">{formatWhen(v.publishedAt, workspace.timezone)}</span>
              </li>
            ))}
          </ol>
        </Panel>
      )}

      <div className="sticky bottom-0 space-y-3 border-t border-line bg-ground py-3">
        {error && <Notice tone="error">{error}</Notice>}
        {message && !dirty && !error && <Notice>{message}</Notice>}
        <div className="flex flex-wrap items-center gap-2">
          {archived ? (
            <Button tone="primary" busy={busy} onClick={() => void act('restore', undefined, 'Restored.')}>Restore</Button>
          ) : (
            <>
              <Button type="submit" tone="primary" busy={busy} disabled={!dirty}>Save</Button>
              <Button busy={busy} disabled={dirty || agent.missing.length > 0 || agent.status === 'published'} onClick={() => void act('publish', { revision: agent.revision }, 'Published.')}>
                Publish version {(agent.publishedVersion ?? 0) + 1}
              </Button>
              {dirty && <span className="text-[13px] text-muted">Unsaved changes</span>}
              {archiving ? (
                <span className="ml-auto flex flex-wrap gap-2">
                  <Button tone="danger" busy={busy} onClick={() => void act('archive', undefined, 'Archived.')}>Confirm archive</Button>
                  <Button onClick={() => setArchiving(false)}>Cancel</Button>
                </span>
              ) : <Button tone="danger" className="ml-auto" onClick={() => setArchiving(true)}>Archive…</Button>}
            </>
          )}
          <Link href={`${path}/agents`} className="link ml-2">All agents</Link>
        </div>
      </div>
    </form>
  );
}

export default function AgentPage() {
  const { base, path, canManage } = useWorkspace();
  const { agentId } = useParams<{ agentId: string }>();
  const load = useCallback(() => (canManage ? api<Agent>(`${base}/agents/${agentId}`) : Promise.resolve(null)), [base, agentId, canManage]);
  const { data, error } = useLoad(load);
  const [saved, setSaved] = useState<{ agent: Agent; message: string } | null>(null);

  if (!canManage) return <Notice>Only owners and managers can set up agents.</Notice>;
  if (error) return <Notice tone="error">{error}</Notice>;
  // The newest answer wins: saving returns the whole agent, so there is no need to load it again.
  const fresh = saved?.agent.id === agentId ? saved : null;
  const agent = fresh?.agent ?? data;
  if (!agent) return <Loading />;

  return (
    <>
      <PageHeader title={agent.name} note={`${AGENT_STATUS_LABEL[agent.status]}${agent.publishedVersion ? ` · version ${agent.publishedVersion}` : ''}`} />
      <div className="mb-6 space-y-3">
        {agent.status !== 'archived' && agent.missing.length > 0 && <Notice>Still needed before publishing: {agent.missing.join(', ')}.</Notice>}
        {!agent.useCaseApproved && (
          <Notice tone="warn">
            This kind of call is not approved yet. You can set up and publish the agent now. <Link href={`${path}/compliance`} className="underline underline-offset-4">Open compliance</Link>
          </Notice>
        )}
      </div>
      <Editor key={`${agent.id}-${agent.revision}-${agent.status}-${agent.publishedVersion}`} agent={agent} message={fresh?.message ?? ''} onSaved={(next, message) => setSaved({ agent: next, message })} />
    </>
  );
}
