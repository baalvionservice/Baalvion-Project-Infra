import Link from 'next/link';

/** Shown where an AI tool would be, for accounts whose plan has no AI credits (Free plan and free days). The server refuses the call as well. */
export function ProLock({ what }: { what: string }) {
  return (
    <p className="alert" role="status" style={{ marginTop: 18 }}>
      <b>Pro feature.</b> {what} is part of the Pro plans, so it is locked on the Free plan and during free days. <Link href="/plan">See plans</Link>
    </p>
  );
}
