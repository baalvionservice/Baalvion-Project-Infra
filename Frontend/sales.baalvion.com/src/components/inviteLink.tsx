'use client';

import { useState } from 'react';
import { Button, Notice } from '@/components/ui';
import { formatDate } from '@/lib/text';
import type { NewInvite } from '@/lib/types';

/** The token sits after the #, which browsers never send to a server, so it stays out of access logs. */
export function InviteLink({ invite, who }: { invite: NewInvite; who: string }) {
  const [copied, setCopied] = useState(false);
  const link = `${window.location.origin}/join#${invite.token}`;

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return (
    <Notice>
      <p className="font-medium text-ink">Send this link to {who} only. Whoever opens it first can use it.</p>
      <div className="mt-2 flex flex-wrap gap-2">
        <input readOnly aria-label="Invitation link" value={link} onFocus={(e) => e.target.select()} className="control min-w-0 flex-1 font-mono text-[13px]" />
        <Button onClick={() => void copy()}>{copied ? 'Copied' : 'Copy'}</Button>
      </div>
      <p className="mt-2 text-[13px] text-muted">It works once, until {formatDate(invite.expiresAt)}. It is shown only now.</p>
    </Notice>
  );
}
