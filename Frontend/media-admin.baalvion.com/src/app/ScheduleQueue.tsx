'use client';

import { useCallback, useEffect, useState } from 'react';
import { fetchData, type Me } from '@/lib/api';
import type { Focus } from '@/lib/nav';
import { isLate, shortDate, type Production } from '@/lib/production';
import { ProductionDrawer } from './ProductionDrawer';
import { Alert, Empty, Loading, PageHeader, RefreshButton } from './ui/kit';

export interface ScheduleChannel {
  id: number;
  name: string;
  next_publish_at: string | null;
  booked_this_week: number;
  waiting: number;
}

export interface ScheduleData {
  ready: Production[];
  awaiting_approval: Production[];
  upcoming: Production[];
  channels: ScheduleChannel[];
}

const DAY_MS = 86_400_000;

/** How long a video has sat in its current stage, in plain words. */
export function waited(since: string | undefined, now = Date.now()) {
  if (!since) return '';
  const days = Math.floor((now - new Date(since).getTime()) / DAY_MS);
  return days <= 0 ? 'today' : days === 1 ? '1 day' : `${days} days`;
}

const when = (value: string) => new Date(value).toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

function Rows({ items, empty, open, columns }: { items: Production[]; empty: string; open: (id: number) => void; columns: 'ready' | 'approval' | 'booked' }) {
  if (items.length === 0) return <Empty icon="check" title={empty} />;
  return (
    <div className="tablecard">
      <table>
        <thead>
          <tr>
            <th>Title</th>
            <th>Our channel</th>
            <th>{columns === 'booked' ? 'Publishes' : 'Deadline'}</th>
            <th>Owner</th>
            <th>{columns === 'approval' ? 'Waiting for approval' : columns === 'ready' ? 'In review for' : 'Approved by'}</th>
          </tr>
        </thead>
        <tbody>
          {items.map((p) => (
            <tr key={p.id}>
              <td>
                <button className="link" onClick={() => open(p.id)}>{p.title}</button>
                {p.priority === 'high' && <small className="muted"> · high priority</small>}
              </td>
              <td>{p.channel_name ?? p.creator_name ?? '—'}</td>
              <td className={columns !== 'booked' && isLate(p) ? 'late' : undefined}>
                {columns === 'booked' ? (p.publish_at ? when(p.publish_at) : '—') : p.due_date ? `${isLate(p) ? 'Late · ' : ''}${shortDate(p.due_date)}` : '—'}
              </td>
              <td>{p.owner_name ?? 'Unassigned'}</td>
              <td>{columns === 'booked' ? p.approved_by_name ?? '—' : waited(p.updatedAt ?? p.updated_at)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Channels({ channels }: { channels: ScheduleChannel[] }) {
  if (channels.length === 0) return null;
  return (
    <section className="block">
      <h3>Our channels this week</h3>
      <ul className="channelweek">
        {channels.map((c) => (
          <li key={c.id} className={c.booked_this_week === 0 ? 'gap' : undefined}>
            <b>{c.name}</b>
            <span>
              {c.booked_this_week === 0 ? 'Nothing booked in the next 7 days' : `${c.booked_this_week} booked in the next 7 days`}
              {c.next_publish_at && ` · next ${when(c.next_publish_at)}`}
            </span>
            {c.waiting > 0 && c.booked_this_week === 0 && <small>{c.waiting} ready to book</small>}
          </li>
        ))}
      </ul>
    </section>
  );
}

export function ScheduleQueue({ me, focus }: { me: Me; focus?: Focus }) {
  const [data, setData] = useState<ScheduleData | null>(null);
  const [error, setError] = useState('');
  const [openId, setOpenId] = useState<number | undefined>(focus?.id);
  const canManage = me.permissions.includes('production.manage');

  const load = useCallback(() => {
    fetchData<ScheduleData>('productions/to-schedule').then(
      (next) => { setData(next); setError(''); },
      () => setError('Could not load the schedule.'),
    );
  }, []);
  useEffect(() => { load(); }, [load]);

  return (
    <>
      <PageHeader title="To schedule" description="Videos that are ready to be booked, what is waiting for approval, and what is already booked.">
        <RefreshButton onClick={load} />
      </PageHeader>
      {error && <Alert>{error}</Alert>}
      {!data && !error && <Loading />}
      {data && (
        <>
          <section className="block">
            <h3>Ready to schedule <span className="badge">{data.ready.length}</span></h3>
            <Rows items={data.ready} empty="Nothing is waiting to be scheduled" open={setOpenId} columns="ready" />
          </section>
          <section className="block">
            <h3>Waiting for approval <span className="badge warn">{data.awaiting_approval.length}</span></h3>
            <Rows items={data.awaiting_approval} empty="No company video is waiting for approval" open={setOpenId} columns="approval" />
          </section>
          <section className="block">
            <h3>Booked in the next 14 days <span className="badge">{data.upcoming.length}</span></h3>
            <Rows items={data.upcoming} empty="Nothing is booked in the next 14 days" open={setOpenId} columns="booked" />
          </section>
          <Channels channels={data.channels} />
        </>
      )}
      {!canManage && data && <p className="muted">You can see this list but not change it. Ask a producer to book a video.</p>}
      {openId !== undefined && (
        <ProductionDrawer
          id={openId}
          canManage={canManage}
          canLinkCreators={me.permissions.includes('directory.read')}
          canApprove={me.permissions.includes('production.approve')}
          userId={String(me.user_id)}
          close={() => setOpenId(undefined)}
          changed={load}
        />
      )}
    </>
  );
}

