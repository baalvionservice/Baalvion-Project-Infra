import type { Metadata } from 'next';
import { changelog } from '@/content/visibility';

export const metadata: Metadata = {
  title: 'What is new',
  description: 'Dated list of what we have added to Baalvion Research.',
  alternates: { canonical: '/changelog' },
};

export default function Changelog() {
  return (
    <div className="wrap narrow prose section">
      <h1>What is new</h1>
      {changelog.map((c) => (
        <section key={c.date + c.title}>
          <h2>{c.title}</h2>
          <p className="muted">{c.date}</p>
          <ul>{c.items.map((i) => <li key={i}>{i}</li>)}</ul>
        </section>
      ))}
    </div>
  );
}
