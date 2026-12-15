'use client';

/** Where to go for the compliance work that exists today. */
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

const TOOLS = [
  { title: 'Identity and company checks', desc: 'Send your documents and follow their review.', href: '/compliance/kyc' },
  { title: 'Sanctions screening', desc: 'Check a company or person against the sanctions lists.', href: '/sanctions-screening' },
  { title: 'Customs and product codes', desc: 'HS codes, declarations and documents.', href: '/compliance-regulatory' },
];

export default function ComplianceHubPage() {
  return (
    <main className="w-full space-y-6 p-4 md:p-6">
      <h1 className="text-2xl font-bold">Compliance</h1>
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
