'use client';

/** How old a stored public number is, in words. Null means we have never fetched it. */
export function age(at: string | Date | null | undefined, now = Date.now()): string {
  if (!at) return 'not checked yet';
  const mins = Math.max(0, Math.floor((now - new Date(at).getTime()) / 60_000));
  if (mins < 2) return 'just now';
  if (mins < 90) return `${mins} minutes ago`;
  if (mins < 36 * 60) return `${Math.round(mins / 60)} hours ago`;
  return `${Math.round(mins / 1440)} days ago`;
}

/** "Updated 3 hours ago" for numbers that come from YouTube's public data. Marks anything over 3 days old as out of date. */
export function Fresh({ at, label = 'Updated' }: { at: string | Date | null | undefined; label?: string }) {
  const stale = at ? Date.now() - new Date(at).getTime() > 3 * 86_400_000 : false;
  return (
    <small className={`fresh${stale ? ' stale' : ''}`} title={at ? `${new Date(at).toLocaleString()} (YouTube public numbers at that moment)` : 'No data fetched yet'}>
      {at ? `${label} ${age(at)}${stale ? ' · out of date' : ''}` : 'Not checked yet'}
    </small>
  );
}
