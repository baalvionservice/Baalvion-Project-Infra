'use client';

import { Button, Notice, Panel } from './ui';
import { api } from '@/lib/api';
import type { Site } from '@/lib/types';
import { useAction } from '@/lib/useLoad';

export function VerifySite({ site, canCheck, onVerified }: { site: Site; canCheck: boolean; onVerified: () => void }) {
  const { busy, error, run } = useAction();
  const host = new URL(site.url).hostname.replace(/^www\./, '');
  return (
    <Panel title="Confirm this website is yours" note="Audits and speed tests start after this.">
      <div className="space-y-4 p-5">
        <p>At the company that manages your domain, add a DNS record:</p>
        <dl className="grid gap-x-4 gap-y-1 sm:grid-cols-[90px_1fr]">
          <dt className="text-muted">Type</dt><dd>TXT</dd>
          <dt className="text-muted">Name</dt><dd>{host}</dd>
          <dt className="text-muted">Value</dt><dd><code className="break-all">rankdesk-verify={site.verifyToken}</code></dd>
        </dl>
        {error && <Notice tone="error">{error}</Notice>}
        {canCheck
          ? <Button tone="primary" busy={busy} onClick={() => void run(async () => { await api(`/sites/${site.id}/verify`, { method: 'POST' }); onVerified(); })}>Check now</Button>
          : <p className="text-muted">An admin of this workspace has to run the check.</p>}
      </div>
    </Panel>
  );
}
