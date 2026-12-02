'use client';

import { useCallback, useEffect, useState, type DragEvent } from 'react';
import { fetchData, sendData, type Me } from '@/lib/api';
import type { Focus } from '@/lib/nav';
import { dayOf, isLate, KINDS, OPEN_STAGES, shortDate, STAGES, type CompanyChannel, type Person, type Production as Item } from '@/lib/production';
import { Pager, usePaged } from '@/lib/usePaged';
import { ExportButton } from './ExportButton';
import { query, SavedViews, SortHeader } from './ListTools';
import { ProductionDrawer } from './ProductionDrawer';
import { confirmAction, toast } from './ui/feedback';
import { Icon } from './ui/icons';
import { Alert, Badge, Empty, label, Loading, PageHeader, SearchField, Segmented } from './ui/kit';

type Mode = 'board' | 'calendar' | 'list';
const MODES: [Mode, string][] = [['board', 'Board'], ['calendar', 'Calendar'], ['list', 'Everything']];

function Card({ item, draggable, open }: { item: Item; draggable: boolean; open: () => void }) {
  return (
    <li>
      <button
        className="prodcard"
        draggable={draggable}
        onDragStart={(e: DragEvent) => e.dataTransfer.setData('text/plain', String(item.id))}
        onClick={open}
      >
        <span className="kind">{item.kind}{item.priority === 'high' && <em> · high</em>}</span>
        <b>{item.title}</b>
        <small>{[item.channel_name ?? item.creator_name, item.owner_name ?? 'Unassigned'].filter(Boolean).join(' · ')}</small>
        {item.company_channel_id && !item.approved_at && ['review', 'editing'].includes(item.status) && <small>Needs approval</small>}
        {(item.due_date || item.tasks_total > 0) && (
          <small className="meta">
            {item.due_date && <span className={isLate(item) ? 'late' : undefined}>{isLate(item) ? 'Late · ' : 'Due '}{shortDate(item.due_date)}</span>}
            {item.tasks_total > 0 && <span>{item.tasks_done}/{item.tasks_total} tasks</span>}
          </small>
        )}
      </button>
    </li>
  );
}

function Board({ version, canManage, open, changed }: { version: number; canManage: boolean; open: (id: number) => void; changed: () => void }) {
  const [rows, setRows] = useState<Item[] | null>(null);
  const [error, setError] = useState('');
  const [over, setOver] = useState('');

  const load = useCallback(() => fetchData<Item[]>('productions/board').then(setRows, () => setError('Could not load the board.')), []);
  useEffect(() => { load(); }, [load, version]);

  async function drop(event: DragEvent, stage: string) {
    event.preventDefault();
    setOver('');
    const id = Number(event.dataTransfer.getData('text/plain'));
    const item = rows?.find((r) => r.id === id);
    if (!item || item.status === stage) return;
    try {
      await sendData('PATCH', `productions/${id}`, { status: stage });
      setError('');
      toast(`Moved to ${label(stage)}`);
      changed();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not move it');
    }
  }

  if (!rows) return error ? <Alert>{error}</Alert> : <Loading />;
  return (
    <>
      {error && <Alert>{error}</Alert>}
      {rows.length === 0 && <Empty icon="film" title="Nothing in production">Create the first piece of content to see it here.</Empty>}
      <div className="board">
        {OPEN_STAGES.map((stage) => {
          const column = rows.filter((r) => r.status === stage);
          return (
            <section
              key={stage}
              className={over === stage ? 'column over' : 'column'}
              aria-label={label(stage)}
              onDragOver={(e) => { if (canManage) { e.preventDefault(); setOver(stage); } }}
              onDragLeave={() => setOver('')}
              onDrop={(e) => canManage && drop(e, stage)}
            >
              <h3>{label(stage)} <span>{column.length}</span></h3>
              <ul>
                {column.map((item) => <Card key={item.id} item={item} draggable={canManage} open={() => open(item.id)} />)}
              </ul>
            </section>
          );
        })}
      </div>
    </>
  );
}

function Calendar({ version, open }: { version: number; open: (id: number) => void }) {
  const [month, setMonth] = useState(() => dayOf(new Date()).slice(0, 7));
  const [rows, setRows] = useState<Item[] | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let stale = false;
    setRows(null);
    fetchData<Item[]>(`productions/calendar?month=${month}`).then(
      (data) => { if (!stale) { setRows(data); setError(''); } },
      () => { if (!stale) setError('Could not load the calendar.'); },
    );
    return () => { stale = true; };
  }, [month, version]);

  const [year, number] = month.split('-').map(Number);
  const first = new Date(year, number - 1, 1);
  const blanks = (first.getDay() + 6) % 7;
  const days = new Date(year, number, 0).getDate();
  const today = dayOf(new Date());
  const shift = (by: number) => setMonth(dayOf(new Date(year, number - 1 + by, 1)).slice(0, 7));

  const entries = (day: string) => [
    ...(rows ?? []).filter((r) => r.publish_at && dayOf(new Date(r.publish_at)) === day).map((r) => ({ item: r, publishes: true })),
    ...(rows ?? []).filter((r) => r.due_date === day && r.status !== 'published').map((r) => ({ item: r, publishes: false })),
  ];

  return (
    <>
      {error && <Alert>{error}</Alert>}
      <div className="calendarbar">
        <button onClick={() => shift(-1)}>Previous</button>
        <h2>{first.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</h2>
        <button onClick={() => shift(1)}>Next</button>
        <span className="legend"><i className="publish" /> Publishes <i className="due" /> Deadline</span>
      </div>
      <div className="calendar">
        {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => <div key={d} className="weekday">{d}</div>)}
        {Array.from({ length: blanks }, (_, i) => <div key={`b${i}`} className="day blank" />)}
        {Array.from({ length: days }, (_, i) => {
          const day = `${month}-${String(i + 1).padStart(2, '0')}`;
          const list = entries(day);
          return (
            <div key={day} className={`day${day === today ? ' today' : ''}${list.length ? '' : ' free'}`}>
              <span className="number">{i + 1}</span>
              {list.map(({ item, publishes }) => (
                <button key={`${item.id}-${publishes}`} className={publishes ? 'entry publish' : 'entry due'} title={`${publishes ? 'Publishes' : 'Deadline'}: ${item.title}`} onClick={() => open(item.id)}>
                  {item.title}
                </button>
              ))}
            </div>
          );
        })}
      </div>
    </>
  );
}

function Everything({ version, open, me, changed }: { version: number; open: (id: number) => void; me: Me; changed: () => void }) {
  const [status, setStatus] = useState('');
  const [kind, setKind] = useState('');
  const [channel, setChannel] = useState('');
  const [sort, setSort] = useState('');
  const [channels, setChannels] = useState<CompanyChannel[]>([]);
  const [people, setPeople] = useState<Person[]>([]);
  const [ticked, setTicked] = useState<number[]>([]);
  const { rows, total, page, setPage, search, setSearch, error, run } = usePaged<Item>(`productions?${query({ status, kind, company_channel_id: channel, sort })}`);
  const canManage = me.permissions.includes('production.manage');

  useEffect(() => { if (version) run(); }, [version, run]);
  useEffect(() => setTicked([]), [status, kind, channel, sort, search, page]);
  useEffect(() => {
    fetchData<CompanyChannel[]>('company-channels').then(setChannels, () => setChannels([]));
    fetchData<Person[]>('productions/people').then(setPeople, () => setPeople([]));
  }, []);

  const movable = (rows ?? []).filter((r) => !['published', 'cancelled'].includes(r.status));

  async function change(changes: Record<string, string>, what: string) {
    if (!(await confirmAction(`${what} for ${ticked.length} productions?`, 'Change'))) return;
    const done = await run(async () => {
      const result = await sendData<{ changed: number; skipped: number }>('POST', 'productions/bulk', { ids: ticked, ...changes });
      toast(`${result.changed} changed${result.skipped ? `, ${result.skipped} skipped` : ''}`);
    });
    if (done) {
      setTicked([]);
      changed();
    }
  }

  return (
    <>
      <Segmented value={status} options={STAGES} onChange={setStatus} />
      <div className="toolbar">
        <select aria-label="Type" value={kind} onChange={(e) => setKind(e.target.value)}>
          <option value="">Every type</option>
          {KINDS.map((k) => <option key={k} value={k}>{label(k)}</option>)}
        </select>
        <select aria-label="Our channel" value={channel} onChange={(e) => setChannel(e.target.value)}>
          <option value="">Every channel</option>
          {channels.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <SearchField value={search} onChange={setSearch} placeholder="Search titles" />
        <SavedViews
          screen="productions"
          userId={String(me.user_id)}
          current={{ status, kind, channel, sort, search }}
          apply={(v) => { setStatus(v.status ?? ''); setKind(v.kind ?? ''); setChannel(v.channel ?? ''); setSort(v.sort ?? ''); setSearch(v.search ?? ''); }}
        />
        {canManage && <ExportButton kind="productions" filters={query({ status, kind, company_channel_id: channel, q: search.trim() })} />}
      </div>
      {canManage && ticked.length > 0 && (
        <div className="bulk">
          <b>{ticked.length} selected</b>
          <select aria-label="Assign owner" value="" onChange={(e) => e.target.value && change({ owner_staff_id: e.target.value }, 'Change the owner')}>
            <option value="">Assign owner…</option>
            {people.map((p) => <option key={p.id} value={p.id}>{p.display_name}</option>)}
          </select>
          <select aria-label="Set priority" value="" onChange={(e) => e.target.value && change({ priority: e.target.value }, `Set priority to ${e.target.value}`)}>
            <option value="">Set priority…</option>
            {['low', 'normal', 'high'].map((p) => <option key={p} value={p}>{label(p)}</option>)}
          </select>
          <label className="check">
            Deadline
            <input type="date" value="" onChange={(e) => e.target.value && change({ due_date: e.target.value }, `Set the deadline to ${e.target.value}`)} />
          </label>
          <button type="button" onClick={() => setTicked([])}>Clear</button>
        </div>
      )}
      {error && <Alert>{error}</Alert>}
      {!rows && !error && <Loading />}
      {rows?.length === 0 && <Empty icon="film" title="Nothing matches" />}
      {rows && <Pager page={page} total={total} setPage={setPage} />}
      {rows && rows.length > 0 && (
        <div className="tablecard">
          <table>
            <thead>
              <tr>
                {canManage && (
                  <th className="tick">
                    <input type="checkbox" aria-label="Select all on this page" checked={movable.length > 0 && ticked.length === movable.length} onChange={(e) => setTicked(e.target.checked ? movable.map((r) => r.id) : [])} />
                  </th>
                )}
                <SortHeader field="title" sort={sort} setSort={setSort}>Title</SortHeader>
                <th>Our channel</th>
                <SortHeader field="kind" sort={sort} setSort={setSort}>Type</SortHeader>
                <SortHeader field="status" sort={sort} setSort={setSort}>Stage</SortHeader>
                <th>Owner</th>
                <SortHeader field="due_date" sort={sort} setSort={setSort}>Deadline</SortHeader>
                <SortHeader field="publish_at" sort={sort} setSort={setSort}>Publishes</SortHeader>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  {canManage && (
                    <td className="tick">
                      {movable.includes(r) && (
                        <input type="checkbox" aria-label={`Select ${r.title}`} checked={ticked.includes(r.id)} onChange={(e) => setTicked(e.target.checked ? [...ticked, r.id] : ticked.filter((t) => t !== r.id))} />
                      )}
                    </td>
                  )}
                  <td><button className="link" onClick={() => open(r.id)}>{r.title}</button></td>
                  <td>{r.channel_name ?? '—'}</td>
                  <td>{label(r.kind)}</td>
                  <td><Badge value={r.status} /></td>
                  <td>{r.owner_name ?? '—'}</td>
                  <td className={isLate(r) ? 'late' : undefined}>{r.due_date ? shortDate(r.due_date) : '—'}</td>
                  <td>{r.published_url ? <a href={r.published_url} target="_blank" rel="noopener noreferrer">Published</a> : r.publish_at ? new Date(r.publish_at).toLocaleString() : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

export function Production({ me, focus }: { me: Me; focus?: Focus }) {
  const [mode, setMode] = useState<Mode>('board');
  const [openId, setOpenId] = useState<number | null | undefined>(focus?.id);
  const [version, setVersion] = useState(0);
  const canManage = me.permissions.includes('production.manage');
  const changed = useCallback(() => setVersion((v) => v + 1), []);

  return (
    <>
      <PageHeader title="Production" description="Every piece of content, from first idea to published.">
        {canManage && mode !== 'list' && <ExportButton kind="productions" />}
        {canManage && (
          <button className="primary" onClick={() => setOpenId(null)}><Icon name="plus" /> New production</button>
        )}
      </PageHeader>
      <div className="segmented" role="group" aria-label="View">
        {MODES.map(([value, text]) => <button key={value} aria-pressed={mode === value} onClick={() => setMode(value)}>{text}</button>)}
      </div>
      {mode === 'board' && <Board version={version} canManage={canManage} open={setOpenId} changed={changed} />}
      {mode === 'calendar' && <Calendar version={version} open={setOpenId} />}
      {mode === 'list' && <Everything version={version} open={setOpenId} me={me} changed={changed} />}
      {openId !== undefined && (
        <ProductionDrawer
          id={openId}
          canManage={canManage}
          canLinkCreators={me.permissions.includes('directory.read')}
          canApprove={me.permissions.includes('production.approve')}
          userId={String(me.user_id)}
          close={() => setOpenId(undefined)}
          changed={changed}
        />
      )}
    </>
  );
}
