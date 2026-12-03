'use client';

import { useParams } from 'next/navigation';
import { PostEditor } from '@/components/content/post-editor';
import { WorkspaceGate } from '@/components/content/workspace-gate';

export default function PostPage() {
  const { id } = useParams<{ id: string }>();
  return <WorkspaceGate>{(ws) => <PostEditor key={id} ws={ws} postId={id} />}</WorkspaceGate>;
}
