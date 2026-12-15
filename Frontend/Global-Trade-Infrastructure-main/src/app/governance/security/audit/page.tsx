import { redirect } from 'next/navigation';

export default function SecurityAuditPage() {
  redirect('/governance/audit-logs');
}
