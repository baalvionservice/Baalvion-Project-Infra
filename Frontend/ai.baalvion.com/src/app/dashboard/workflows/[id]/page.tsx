'use client';

import { useParams } from 'next/navigation';
import { WorkflowEditor } from '@/components/workflows/editor';
import { WorkspaceGate } from '@/components/content/workspace-gate';

export default function WorkflowPage() {
  const { id } = useParams<{ id: string }>();
  return <WorkspaceGate>{(ws) => <WorkflowEditor key={id} ws={ws} workflowId={id} templateId={null} />}</WorkspaceGate>;
}
