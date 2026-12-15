'use client';

/** Home for banks, insurers, customs bodies, regulators and other institution accounts. */
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ORG_TYPE_CONFIG } from '@/core/organizations';
import { useAppState } from '../_components/app-state';

const TOOLS = [
  { title: 'Look up a product code', desc: 'Search HS codes, duty rates and import rules.', href: '/one-search' },
  { title: 'Your documents', desc: 'Upload and keep the documents your team works with.', href: '/documents' },
  { title: 'Your team', desc: 'Invite colleagues and choose what each person can do.', href: '/organization/users' },
  { title: 'Organization details', desc: 'Keep your legal name, address and contact up to date.', href: '/organization/settings' },
  { title: 'Activity log', desc: 'See who did what in your organization.', href: '/organization/audit' },
];

export default function InstitutionHomePage() {
  const { orgType, displayName } = useAppState();
  const label = orgType ? ORG_TYPE_CONFIG[orgType].label : 'Institution';

  return (
    <main className="w-full space-y-6 p-4 md:p-6">
      <div className="space-y-1">
        <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">{label}</p>
        <h1 className="text-2xl font-bold">{displayName ? `Welcome, ${displayName}` : 'Your workspace'}</h1>
        <p className="max-w-2xl text-sm text-muted-foreground">
          Your account is active. Orders and shipments appear here once your organization is named on one, for example as the
          bank, insurer, customs body or regulator for that order. Until then, these tools are open to you.
        </p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {TOOLS.map((t) => (
          <Card key={t.href}>
            <CardHeader className="pb-2"><CardTitle className="text-base">{t.title}</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <p className="text-sm text-muted-foreground">{t.desc}</p>
              <Button asChild variant="outline"><Link href={t.href}>Open</Link></Button>
            </CardContent>
          </Card>
        ))}
      </div>
    </main>
  );
}
