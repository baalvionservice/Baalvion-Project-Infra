'use client';

/** A company's public record, as trade-service holds it. */
import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { getCompany, Company } from '@/services/profile-service';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

export default function PublicCompanyPage() {
  const { id } = useParams<{ id: string }>();
  const [company, setCompany] = useState<Company | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getCompany(id).then(setCompany).finally(() => setLoading(false));
  }, [id]);

  if (loading) {
    return (
      <div className="flex h-[60vh] items-center justify-center">
        <Loader2 aria-label="Loading" className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!company) {
    return <div className="p-8 text-center text-muted-foreground">This company was not found.</div>;
  }

  const facts = [
    ['Country', company.country],
    ['Industry', company.industry],
    ['Business type', company.business_type],
    ['Website', company.website],
  ];

  return (
    <main className="mx-auto w-full max-w-3xl space-y-4 p-4 md:p-6">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-bold">{company.name}</h1>
        <Badge variant="outline">{company.verified_badge ? 'Verified' : 'Not verified'}</Badge>
      </div>
      <Card>
        <CardHeader><CardTitle className="text-base">Company record</CardTitle></CardHeader>
        <CardContent>
          <dl className="grid gap-4 sm:grid-cols-2">
            {facts.map(([label, value]) => (
              <div key={label}>
                <dt className="text-sm text-muted-foreground">{label}</dt>
                <dd className="break-words font-medium">{value || 'Not given'}</dd>
              </div>
            ))}
          </dl>
        </CardContent>
      </Card>
    </main>
  );
}
