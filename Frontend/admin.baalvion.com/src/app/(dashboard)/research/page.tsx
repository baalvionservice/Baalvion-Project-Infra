'use client';

import { useEffect } from 'react';
import PageHeader from '@/components/common/PageHeader';
import ResearchSummaryCard from '@/components/research/ResearchSummaryCard';
import { useUIStore } from '@/lib/store/uiStore';

export default function ResearchPage() {
  const { setBreadcrumbs } = useUIStore();
  useEffect(() => { setBreadcrumbs([{ label: 'Baalvion Research' }]); }, [setBreadcrumbs]);

  return (
    <div className="max-w-3xl">
      <PageHeader
        title="Baalvion Research"
        description="New accounts wait until you approve them. Applicants list their social profiles and follower counts."
      />
      <ResearchSummaryCard />
    </div>
  );
}
