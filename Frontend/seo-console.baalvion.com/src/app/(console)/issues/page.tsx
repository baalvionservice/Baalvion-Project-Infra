'use client';

import { IssueList } from '@/components/issueList';
import { PageHeader } from '@/components/ui';

export default function IssuesPage() {
  return (
    <>
      <PageHeader title="Issues" note="Across all websites, most serious first." />
      <IssueList />
    </>
  );
}
