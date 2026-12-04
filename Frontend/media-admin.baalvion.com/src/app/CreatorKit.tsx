'use client';

import { useEffect, useState } from 'react';
import { fetchPage, openDocument, setFiguresChecked, when, type Creator, type Me } from '@/lib/api';
import { confirmAction, toast } from './ui/feedback';
import { Alert } from './ui/kit';

interface Doc { id: number; kind: string; filename: string }
const NAMES: Record<string, string> = { youtube: 'YouTube', instagram: 'Instagram', tiktok: 'TikTok', facebook: 'Facebook', x: 'X', linkedin: 'LinkedIn', threads: 'Threads', snapchat: 'Snapchat', twitch: 'Twitch', telegram: 'Telegram', whatsapp: 'WhatsApp', pinterest: 'Pinterest', sharechat: 'ShareChat', other: 'Other' };
const AGES: Record<string, string> = { '13_17': '13–17', '18_24': '18–24', '25_34': '25–34', '35_44': '35–44', '45_plus': '45+' };
const GENDERS: Record<string, string> = { female: 'Women', male: 'Men', other: 'Other' };
const number = (n: number) => n.toLocaleString('en-US');
// Only ever a real https link: the address came from the creator.
const safe = (url: string) => (/^https?:\/\//i.test(url) ? url : undefined);
const split = (values: Record<string, number | null> | undefined, names: Record<string, string>) => Object.entries(names).flatMap(([k, n]) => (values?.[k] ? [`${n} ${values[k]}%`] : [])).join(', ');

/** The creator's own figures, their screenshots, and our statement that we compared the two. */
export function CreatorKit({ creator, me, saved }: { creator: Creator; me: Me; saved: () => void }) {
  const [docs, setDocs] = useState<Doc[]>([]);
  const [error, setError] = useState('');
  const canSeeFiles = me.permissions.includes('documents.read');
  const canManage = me.permissions.includes('creator.manage');

  useEffect(() => {
    setDocs([]);
    if (canSeeFiles && creator.user_id) {
      fetchPage<Doc>(`documents?owner=${encodeURIComponent(creator.user_id)}&limit=50`).then((r) => setDocs(r.rows), () => setError('Could not load the screenshots.'));
    }
  }, [creator.user_id, canSeeFiles]);

  if (!creator.kit_updated_at) return <p className="muted">No media kit yet. The creator fills it in from their dashboard.</p>;
  const { audience = {}, commercial = {} } = creator;
  const proofs = docs.filter((d) => d.kind === 'insights');

  async function mark(checked: boolean) {
    if (checked && !(await confirmAction('Brands will see that Baalvion checked these figures. Have you compared them with the screenshots?', 'Mark as checked'))) return;
    try { await setFiguresChecked(creator.id, checked); toast(checked ? 'Marked as checked' : 'Check removed'); saved(); }
    catch (e) { setError(e instanceof Error ? e.message : 'Could not save.'); }
  }

  const facts = [
    ['Phone', creator.phone ?? ''],
    ['Audience countries', (audience.countries ?? []).map((c) => `${c.code} ${c.percent}%`).join(', ')],
    ['Languages', (audience.languages ?? []).join(', ')],
    ['Age', split(audience.ages, AGES)],
    ['Gender', split(audience.genders, GENDERS)],
    ['Prices', ([['rate_post', 'Post'], ['rate_video', 'Video'], ['rate_story', 'Story']] as const).flatMap(([k, n]) => (commercial[k] != null ? [`${n} ${commercial.currency ?? ''} ${number(commercial[k]!)}`] : [])).join(' · ')],
    ['Past brand work', commercial.brand_work ?? ''],
  ];

  return (
    <>
      <h3>Media kit: {number(creator.total_followers)} followers</h3>
      <p className="muted">{creator.kit_checked_at ? `Figures checked ${when({ created_at: creator.kit_checked_at })}` : 'Figures are the creator’s own and have not been checked.'}</p>
      <div className="tablecard"><table>
        <thead><tr><th>Platform</th><th>Followers</th><th>Engagement</th><th>Views, 30 days</th><th>Posts a month</th></tr></thead>
        <tbody>
          {creator.platforms.map((p) => (
            <tr key={p.url}>
              <td><a href={safe(p.url)} target="_blank" rel="noopener noreferrer nofollow">{NAMES[p.platform] ?? p.platform}{p.handle ? ` ${p.handle}` : ''}</a></td>
              <td>{number(p.followers)}</td>
              <td>{p.engagement_rate != null ? `${p.engagement_rate}%` : '—'}</td>
              <td>{p.monthly_views != null ? number(p.monthly_views) : '—'}</td>
              <td>{p.posts_per_month ?? '—'}</td>
            </tr>
          ))}
        </tbody>
      </table></div>
      <dl>{facts.filter(([, v]) => v).flatMap(([t, v]) => [<dt key={t}>{t}</dt>, <dd key={`${t}-v`}>{v}</dd>])}</dl>
      <h3>Screenshots</h3>
      {!canSeeFiles ? <p className="muted">Your role cannot open creators’ files.</p> : proofs.length === 0 ? <p className="muted">None uploaded yet.</p> : (
        <ul className="history">{proofs.map((d) => <li key={d.id}>{d.filename} <button type="button" onClick={() => openDocument(d.id, d.filename).catch((e) => setError(e.message))}>Open</button></li>)}</ul>
      )}
      {error && <Alert>{error}</Alert>}
      {canManage && (
        <div className="actions spaced">
          {creator.kit_checked_at ? <button type="button" onClick={() => mark(false)}>Remove the check</button> : <button type="button" className="primary" onClick={() => mark(true)}>Mark figures as checked</button>}
        </div>
      )}
    </>
  );
}
