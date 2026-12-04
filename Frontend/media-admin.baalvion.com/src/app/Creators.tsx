'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { bulkCreators, listAudit, updateCreator, when, type AuditEvent, type Creator, type Me } from '@/lib/api';
import type { Focus } from '@/lib/nav';
import { Pager, usePaged } from '@/lib/usePaged';
import { CreatorKit } from './CreatorKit';
import { ExportButton } from './ExportButton';
import { query, SavedViews, SortSelect } from './ListTools';
import { confirmAction, toast } from './ui/feedback';
import { Alert, Avatar, Badge, Empty, label, Loading, PageHeader, RefreshButton, SearchField, Segmented } from './ui/kit';

const STATUSES = ['applied', 'screening', 'approved', 'onboarding', 'active', 'paused', 'offboarding', 'archived'] as const;
const JOURNEY = ['applied', 'screening', 'approved', 'onboarding', 'active'];
// The next step every creator at this status can take.
const NEXT: Record<string, string> = { applied: 'screening', screening: 'approved', approved: 'onboarding', onboarding: 'active' };

function Journey({ status }: { status: string }) {
  const reached = JOURNEY.indexOf(status);
  if (reached < 0) return null;
  return (
    <ol className="steps" aria-label="Progress">
      {JOURNEY.map((step, i) => (
        <li key={step} className={i < reached ? 'done' : i === reached ? 'now' : undefined} aria-current={i === reached ? 'step' : undefined}>{step}</li>
      ))}
    </ol>
  );
}

export function Creators({ me, focus }: { me: Me; focus?: Focus }) {
  const [status, setStatus] = useState(focus ? '' : 'applied');
  const [sort, setSort] = useState('');
  const { rows, total, page, setPage, search, setSearch, error, setError, run } = usePaged<Creator>(`/brand-bff/media-creators?${query({ status, sort })}`, focus?.q);
  const [selectedId, setSelectedId] = useState<number | null>(focus?.id ?? null);
  const [ticked, setTicked] = useState<number[]>([]);
  const [history, setHistory] = useState<AuditEvent[]>([]);
  const canManage = me.permissions.includes('creator.manage');
  const canSeeHistory = me.permissions.includes('audit.read');

  useEffect(() => setTicked([]), [status, page, sort, search]);

  useEffect(() => {
    setHistory([]);
    if (selectedId && canSeeHistory) listAudit({ type: 'creator', id: selectedId }).then(setHistory, () => setHistory([]));
  }, [selectedId, canSeeHistory, rows]);

  const visible = rows ?? [];
  const selected = visible.find((c) => c.id === selectedId) ?? null;
  const bulk = canManage && Boolean(NEXT[status]);

  async function moveTicked() {
    const next = NEXT[status];
    if (!(await confirmAction(`Move ${ticked.length} creators to ${next}?`, 'Move'))) return;
    await run(async () => {
      const result = await bulkCreators(ticked, next);
      toast(`${result.changed} moved to ${next}${result.skipped ? `, ${result.skipped} skipped` : ''}`);
    });
    setTicked([]);
  }

  async function save(id: number, changes: Record<string, string>) {
    try {
      await updateCreator(id, changes);
      toast('Saved');
      await run();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save');
    }
  }

  function onDetails(event: FormEvent<HTMLFormElement>, id: number) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    save(id, Object.fromEntries(['relationship', 'manager_user_id', 'user_id', 'note'].map((k) => [k, String(data.get(k) ?? '')])));
  }

  return (
    <>
      <PageHeader title="Creators" description="Review applications and move each creator through onboarding.">
        {canManage && <ExportButton kind="creators" filters={query({ status, q: search.trim() })} />}
        <RefreshButton onClick={() => run()} />
      </PageHeader>
      <Segmented value={status} options={STATUSES} onChange={setStatus} />
      <div className="toolbar">
        <SearchField value={search} onChange={setSearch} placeholder="Search name, email, channel, niche" />
        <SortSelect sort={sort} setSort={setSort} options={[['-total_followers', 'Most followers'], ['display_name', 'Name, A to Z'], ['-display_name', 'Name, Z to A'], ['country', 'Country'], ['niche', 'Niche'], ['status', 'Status']]} />
        <SavedViews screen="creators" userId={String(me.user_id)} current={{ status, sort, search }} apply={(v) => { setStatus(v.status ?? ''); setSort(v.sort ?? ''); setSearch(v.search ?? ''); }} />
      </div>
      {error && <Alert>{error}</Alert>}
      {!rows && !error && <Loading />}
      {rows?.length === 0 && <Empty icon="users" title="No creators here">Try another status or search.</Empty>}
      {rows && <Pager page={page} total={total} setPage={setPage} />}

      {bulk && visible.length > 0 && (
        <div className="bulk">
          <label className="check">
            <input type="checkbox" checked={ticked.length === visible.length} onChange={(e) => setTicked(e.target.checked ? visible.map((v) => v.id) : [])} />
            Select all on this page
          </label>
          <button className="primary" disabled={ticked.length === 0} onClick={moveTicked}>{ticked.length ? `Move ${ticked.length} to ${NEXT[status]}` : 'Tick creators to move'}</button>
        </div>
      )}

      {visible.length > 0 && (
        <div className="split">
          <ul className="list">
            {visible.map((c) => (
              <li key={c.id}>
                {bulk && (
                  <input type="checkbox" aria-label={`Select ${c.display_name}`} checked={ticked.includes(c.id)} onChange={(e) => setTicked(e.target.checked ? [...ticked, c.id] : ticked.filter((t) => t !== c.id))} />
                )}
                <button aria-pressed={c.id === selectedId} onClick={() => setSelectedId(c.id)}>
                  <Avatar name={c.display_name} />
                  <span className="who">
                    <b>{c.display_name}</b>
                    <small>{[c.relationship, c.niche, c.country].filter(Boolean).join(' · ')}</small>
                  </span>
                  <Badge value={c.status} />
                </button>
              </li>
            ))}
          </ul>

          {selected ? (
            <section className="card detail" aria-label="Creator" key={`${selected.id}-${selected.status}`}>
              <div className="detailhead">
                <Avatar name={selected.display_name} />
                <div>
                  <h2>{selected.display_name}</h2>
                  <a href={`mailto:${selected.email}`}>{selected.email}</a>
                </div>
                <Badge value={selected.status} />
              </div>
              <Journey status={selected.status} />
              {canManage && selected.next_statuses.length > 0 && (
                <div className="actions spaced">
                  {selected.next_statuses.map((next) => (
                    <button key={next} className={next === NEXT[selected.status] ? 'primary' : undefined} onClick={() => save(selected.id, { status: next })}>Move to {label(next)}</button>
                  ))}
                </div>
              )}
              <CreatorKit creator={selected} me={me} saved={() => run()} />
              <dl>
                <dt>Channel (not verified)</dt>
                <dd><a href={selected.channel_url} target="_blank" rel="noopener noreferrer">{selected.channel_url}</a></dd>
                <dt>About</dt>
                <dd className="message">{selected.bio || '—'}</dd>
                <dt>Agreed to be listed to brands</dt>
                <dd>{selected.listed_consent ? 'Yes' : 'No'}</dd>
              </dl>

              {canManage && (
                <form onSubmit={(e) => onDetails(e, selected.id)}>
                  <h3>Account and manager</h3>
                  <label>
                    Relationship
                    <select name="relationship" defaultValue={selected.relationship}>
                      <option value="independent">Independent (marketplace)</option>
                      <option value="managed">Managed by us</option>
                    </select>
                  </label>
                  <label>
                    Manager’s account ID
                    <input name="manager_user_id" defaultValue={selected.manager_user_id ?? ''} maxLength={64} />
                  </label>
                  <label>
                    Creator’s account ID (from their dashboard)
                    <input name="user_id" defaultValue={selected.user_id ?? ''} maxLength={64} />
                  </label>
                  <label>
                    Note for the record
                    <input name="note" maxLength={500} />
                  </label>
                  <button className="primary">Save</button>
                </form>
              )}

              {history.length > 0 && (
                <>
                  <h3>History</h3>
                  <ul className="history">
                    {history.map((e) => (
                      <li key={e.id}>
                        {Object.entries(e.after ?? {}).map(([k, v]) => `${k}: ${v ?? 'none'}`).join(', ') || e.action} · {e.actor_role} · {when(e)}
                        {e.note && <em>{e.note}</em>}
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </section>
          ) : (
            <section className="card placeholder">
              <Empty icon="users" title="Select a creator">Their profile and next step appear here.</Empty>
            </section>
          )}
        </div>
      )}
    </>
  );
}
