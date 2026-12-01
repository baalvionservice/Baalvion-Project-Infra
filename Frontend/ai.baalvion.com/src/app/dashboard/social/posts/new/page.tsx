'use client';

import { useSearchParams } from 'next/navigation';
import { PostEditor } from '@/components/content/post-editor';
import { WorkspaceGate } from '@/components/content/workspace-gate';

export default function NewPostPage() {
  const search = useSearchParams();
  return <WorkspaceGate>{(ws) => <PostEditor ws={ws} postId={null} startMedia={search.get('media')} startAt={search.get('at')} />}</WorkspaceGate>;
}
