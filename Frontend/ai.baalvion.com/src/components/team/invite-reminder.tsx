'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { pendingInvite } from '@/lib/pending-invite';
import { Notice } from '@/components/ui';

export function InviteReminder() {
  const [token, setToken] = useState<string | null>(null);
  useEffect(() => { setToken(pendingInvite()); }, []);
  if (!token) return null;
  return <Notice tone="ok">You have a team invitation waiting. <Link href={`/team/join?token=${encodeURIComponent(token)}`} className="font-medium underline">Accept it</Link></Notice>;
}
