'use client';

import { ClinicHome } from '@/components/home/clinic';
import { PipelineHome } from '@/components/home/pipeline';
import { isClinic } from '@/lib/sector';
import { useWorkspace } from '@/lib/workspace';

export default function Today() {
  const { workspace } = useWorkspace();
  return isClinic(workspace) ? <ClinicHome /> : <PipelineHome />;
}
