'use client';

import { useSearchParams } from 'next/navigation';
import { WorkflowEditor } from '@/components/workflows/editor';
import { WorkspaceGate } from '@/components/content/workspace-gate';

export default function NewWorkflowPage() {
  const template = useSearchParams().get('template');
  return <WorkspaceGate>{(ws) => <WorkflowEditor key={template ?? 'blank'} ws={ws} workflowId={null} templateId={template} />}</WorkspaceGate>;
}
