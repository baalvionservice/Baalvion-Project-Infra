import Link from 'next/link';

export interface SetupStep { done: boolean; label: string; action?: React.ReactNode }

// How much of the channel setup is finished. Each step is a real fact about the account (a connected channel, a saved keyword), never a guess.
export function SetupScore({ steps }: { steps: SetupStep[] }) {
  const done = steps.filter((s) => s.done).length;
  const percent = Math.round((done / steps.length) * 100);
  return (
    <section className="dcard ch-setup" aria-label="Setup progress">
      <header><h2>Your setup: {done} of {steps.length} done</h2></header>
      <div className="ch-bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} aria-label={`${percent} percent set up`}><span style={{ width: `${percent}%` }} /></div>
      <ul className="ch-steps">
        {steps.map((s) => (
          <li key={s.label} className={s.done ? 'is-done' : ''}>
            <span aria-hidden="true">{s.done ? '✓' : '○'}</span> <span>{s.label}</span>{!s.done && s.action ? <> {s.action}</> : null}
            {s.done && <span className="sr-only"> (done)</span>}
          </li>
        ))}
      </ul>
      {done === steps.length && <p className="note">Everything is set up. <Link href="/audit">Run the channel audit</Link> for your next step.</p>}
    </section>
  );
}
