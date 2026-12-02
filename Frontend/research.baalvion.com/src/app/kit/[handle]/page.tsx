import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { KitEnquiry } from '@/components/KitEnquiry';
import { kitOnServer } from '@/lib/api';
import { money, short } from '@/lib/format';

export const revalidate = 60;
type Params = { handle: string };

// Creator-written pages: not indexed, so the site cannot be used to push spam into search results.
export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const kit = await kitOnServer((await params).handle);
  return { title: kit ? `${kit.display_name}: media kit` : 'Media kit', robots: { index: false, follow: false } };
}

const AVAIL = { open: 'Open to collaborations', limited: 'Limited availability', closed: 'Not taking new work right now' } as const;

export default async function KitPage({ params }: { params: Promise<Params> }) {
  const handle = (await params).handle;
  const kit = await kitOnServer(handle);
  if (!kit) notFound();
  return (
    <div className="wrap page-top" style={{ paddingBottom: 96, maxWidth: 820 }}>
      <span className="kicker">Media kit</span>
      <h1 style={{ fontSize: 'clamp(30px, 5vw, 48px)', marginTop: 10, letterSpacing: '-0.04em' }}>{kit.display_name}</h1>
      {kit.tagline && <p className="lede" style={{ marginTop: 10, fontSize: 19, color: 'var(--muted)' }}>{kit.tagline}</p>}
      <p style={{ marginTop: 12 }}><b>{AVAIL[kit.availability]}</b>{kit.country ? ` · ${kit.country}` : ''}{kit.languages.length ? ` · ${kit.languages.join(', ')}` : ''}</p>
      {kit.categories.length > 0 && <p className="chips" style={{ marginTop: 10 }}>{kit.categories.map((c) => <span key={c} className="chip">{c}</span>)}</p>}
      {kit.bio && <p style={{ marginTop: 18, whiteSpace: 'pre-line' }}>{kit.bio}</p>}

      {kit.stats.length > 0 && (
        <section style={{ marginTop: 28 }} aria-labelledby="stats-h">
          <h2 id="stats-h" style={{ fontSize: 22 }}>Channel numbers</h2>
          <div className="tiles" style={{ marginTop: 10 }}>
            {kit.stats.map((s) => <div key={s.channel} className="tile"><small>{s.channel}, last 28 days</small><b>{short(s.views_last_28_days)} views</b></div>)}
          </div>
          <p className="note">From YouTube Analytics, connected by the creator{kit.stats[0].as_of ? `, last updated ${new Date(kit.stats[0].as_of).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}` : ''}.</p>
        </section>
      )}
      {kit.rates.length > 0 && (
        <section style={{ marginTop: 28 }} aria-labelledby="rates-h">
          <h2 id="rates-h" style={{ fontSize: 22 }}>Starting rates</h2>
          <ul style={{ paddingLeft: 18 }}>{kit.rates.map((r) => <li key={r.label}>{r.label}: {money(r.amount_minor, r.currency)}</li>)}</ul>
          <p className="note">Set by the creator. Final prices depend on the brief.</p>
        </section>
      )}
      {kit.past_work.length > 0 && (
        <section style={{ marginTop: 28 }} aria-labelledby="work-h">
          <h2 id="work-h" style={{ fontSize: 22 }}>Past work (listed by the creator)</h2>
          <ul style={{ paddingLeft: 18 }}>{kit.past_work.map((w, i) => <li key={i}><b>{w.brand}</b>{w.note ? `: ${w.note}` : ''}{w.url && <> (<a href={w.url} target="_blank" rel="nofollow ugc noopener noreferrer">link</a>)</>}</li>)}</ul>
        </section>
      )}
      {kit.links.length > 0 && <p style={{ marginTop: 24 }}>{kit.links.map((l, i) => <span key={i}>{i > 0 && ' · '}<a href={l.url} target="_blank" rel="nofollow ugc noopener noreferrer">{l.label}</a></span>)}</p>}

      <section style={{ marginTop: 32 }} aria-labelledby="contact-h">
        <h2 id="contact-h" style={{ fontSize: 22 }}>Work with {kit.display_name}</h2>
        {kit.availability === 'closed' ? <p className="note">This creator is not taking new enquiries right now.</p> : <KitEnquiry handle={kit.handle} />}
      </section>
      <p className="note" style={{ marginTop: 28 }}>{kit.notes.join(' ')}</p>
    </div>
  );
}
