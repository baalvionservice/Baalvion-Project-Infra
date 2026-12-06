import { Salespeople } from '@/components/salespeople';
import { salesSite } from '@/lib/site';

export const dynamic = 'force-dynamic';

export default function Team() {
  return <Salespeople site={salesSite()} />;
}
