'use client';

import Link from 'next/link';

export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="center-page">
      <p className="kicker">Something went wrong</p>
      <h1>We hit a problem</h1>
      <p style={{ color: 'var(--muted)', maxWidth: 460, margin: '0 auto' }}>It is on our side, and it is not you. Please try again, and if it keeps happening, come back in a little while.</p>
      <p style={{ display: 'flex', gap: 10, justifyContent: 'center' }}>
        <button className="btn btn-primary" onClick={reset}>Try again</button>
        <Link href="/" className="btn">Home</Link>
      </p>
    </div>
  );
}
