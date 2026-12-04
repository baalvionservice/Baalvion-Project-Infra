'use client';

import { ClinicHome } from '@/components/home/clinic';
import { PipelineHome } from '@/components/home/pipeline';
import { PropertyHome } from '@/components/home/property';
import { kindOf, type Kind } from '@/lib/sector';
import { useWorkspace } from '@/lib/workspace';

const HOME: Record<Kind, () => React.ReactNode> = { clinic: ClinicHome, property: PropertyHome, general: PipelineHome };

export default function Today() {
  const { workspace } = useWorkspace();
  const Home = HOME[kindOf(workspace)];
  return <Home />;
}
