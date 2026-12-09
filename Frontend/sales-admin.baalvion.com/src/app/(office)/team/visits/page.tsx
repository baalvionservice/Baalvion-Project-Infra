import { Visits } from '@/components/visits';
import { salesSite } from '@/lib/site';

export const dynamic = 'force-dynamic';

export default function BusinessesVisited() {
  return <Visits site={salesSite()} />;
}
