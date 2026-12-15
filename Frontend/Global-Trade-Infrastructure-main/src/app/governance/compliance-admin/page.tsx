'use client';

/** Compliance reviewers' starting page: the real queue counts and where to work through them. */
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { apiClient } from '@/lib/api-client';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

interface Dashboard {
  pending_verifications?: { total: number };
  expired_items?: number;
  fraud_alerts?: { open: number; reviewing: number };
}

const QUEUES = [
  { href: '/governance/onboarding', title: 'Company onboarding', text: 'Check identity and company documents, then approve or reject.' },
  { href: '/governance/disputes', title: 'Disputes', text: 'Read both sides and record a decision.' },
  { href: '/sanctions-screening', title: 'Sanctions screening', text: 'Check a company or person against the sanctions lists.' },
  { href: '/governance/audit-logs', title: 'Audit trail', text: 'See who did what, and when.' },
];

export default function ComplianceAdminPage() {
  const [data, setData] = useState<Dashboard | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    void apiClient.get<Dashboard>('/compliance_dashboard').then((res) => {
      if (res.success && res.data) setData(res.data);
      else setError(res.error?.message || 'The counts could not be loaded.');
    });
  }, []);

  const value = (n: number | undefined) => (n === undefined ? '—' : String(n));
  const counts = [
    { title: 'Checks waiting for review', value: value(data?.pending_verifications?.total) },
    { title: 'Expired checks', value: value(data?.expired_items) },
    { title: 'Open fraud alerts', value: value(data?.fraud_alerts?.open) },
  ];

  return (
    <main className="w-full space-y-6 p-4 md:p-6">
      <h1 className="text-2xl font-bold">Compliance</h1>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <div className="grid gap-4 sm:grid-cols-3">
        {counts.map((c) => (
          <Card key={c.title}>
            <CardHeader className="pb-2"><CardTitle className="text-sm font-medium text-muted-foreground">{c.title}</CardTitle></CardHeader>
            <CardContent className="text-3xl font-bold">{c.value}</CardContent>
          </Card>
        ))}
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        {QUEUES.map((q) => (
          <Card key={q.href}>
            <CardHeader className="pb-2"><CardTitle className="text-base">{q.title}</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <p className="text-sm text-muted-foreground">{q.text}</p>
              <Button asChild variant="outline"><Link href={q.href}>Open</Link></Button>
            </CardContent>
          </Card>
        ))}
      </div>
    </main>
  );
}
