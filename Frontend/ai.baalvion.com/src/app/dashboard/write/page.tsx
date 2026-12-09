'use client';

import { WorkspaceGate } from '@/components/content/workspace-gate';
import { PageHeader } from '@/components/ui';
import { AiWriter } from '@/components/writing/ai-writer';

export default function WritePage() {
  return (
    <>
      <PageHeader eyebrow="Create" title="Writing" description="Captions, titles, descriptions, hashtags, translations and prompt help, in your brand's voice." />
      <WorkspaceGate>{(ws) => <div className="card p-5"><AiWriter ws={ws} /></div>}</WorkspaceGate>
    </>
  );
}
