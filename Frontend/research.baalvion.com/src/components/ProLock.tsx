import Link from 'next/link';

const TOOLS = ['Title ideas and checks for your next video', 'A 30-day content plan', 'A coach for your channel', 'Thumbnail review', 'Finding the best moments for clips'];

/** Shown where an AI tool would be, for accounts whose plan has no AI credits (Free plan and free days). The server refuses the call as well.
    It lists what the Pro plans add; no sample output is shown, because nothing here was made for this person. */
export function ProLock({ what }: { what: string }) {
  return (
    <section className="dcard ch-prolock" role="status" aria-label="Pro feature" style={{ marginTop: 18 }}>
      <p><span aria-hidden="true">🔒 </span><b>{what} is part of the Pro plans.</b> It is locked on the Free plan and during free days. Nothing is charged to look at the plans.</p>
      <p className="muted">Pro adds:</p>
      <ul>{TOOLS.map((t) => <li key={t}>{t}</li>)}</ul>
      <p><Link className="btn btn-primary btn-sm" href="/plan">See the Pro plans</Link></p>
    </section>
  );
}
