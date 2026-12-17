'use client';

/** Your own account and the company record you can edit. */
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Loader2 } from 'lucide-react';
import { getProfile, getCompany, updateCompany, UserProfile, Company } from '@/services/profile-service';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';

const FIELDS = [
  ['name', 'Company name'],
  ['industry', 'Industry'],
  ['business_type', 'Business type'],
  ['website', 'Website'],
] as const;

type FieldKey = (typeof FIELDS)[number][0];

export default function ProfilePage() {
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [company, setCompany] = useState<Company | null>(null);
  const [form, setForm] = useState<Record<FieldKey, string>>({ name: '', industry: '', business_type: '', website: '' });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const { toast } = useToast();

  useEffect(() => {
    (async () => {
      const p = await getProfile();
      const c = await getCompany(p.companyId);
      setProfile(p);
      setCompany(c);
      if (c) setForm({ name: c.name ?? '', industry: c.industry ?? '', business_type: c.business_type ?? '', website: c.website ?? '' });
    })().finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="flex h-[60vh] items-center justify-center">
        <Loader2 aria-label="Loading" className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!company) return;
    setSaving(true);
    try {
      setCompany(await updateCompany(company.id, form));
      toast({ title: 'Company record saved' });
    } catch (error) {
      toast({ variant: 'destructive', title: 'Not saved', description: error instanceof Error ? error.message : 'Please try again.' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <main className="mx-auto w-full max-w-3xl space-y-4 p-4 md:p-6">
      <h1 className="text-2xl font-bold">Your profile</h1>

      <Card>
        <CardHeader><CardTitle className="text-base">Your account</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <p className="font-medium">{profile?.name || 'No name given'}</p>
          <p className="text-sm text-muted-foreground">{profile?.email}</p>
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline"><Link href="/settings/mfa">Two-step sign-in</Link></Button>
            <Button asChild variant="outline"><Link href="/compliance/kyc">Identity and company checks</Link></Button>
          </div>
        </CardContent>
      </Card>

      {company ? (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="text-base">Your company</CardTitle>
            <Badge variant="outline">{company.verified_badge ? 'Verified' : 'Not verified'}</Badge>
          </CardHeader>
          <CardContent>
            <form className="space-y-4" onSubmit={save}>
              {FIELDS.map(([key, label]) => (
                <div key={key} className="space-y-1">
                  <Label htmlFor={key}>{label}</Label>
                  <Input id={key} value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} />
                </div>
              ))}
              <div className="flex flex-wrap gap-2">
                <Button type="submit" disabled={saving || !form.name.trim()}>{saving ? 'Saving…' : 'Save'}</Button>
                <Button asChild variant="outline"><Link href={`/company/${company.id}`}>View public record</Link></Button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardContent className="space-y-3 p-6">
            <p className="text-sm text-muted-foreground">No company record yet. It is created when you complete your company checks.</p>
            <Button asChild><Link href="/compliance/kyc">Start company checks</Link></Button>
          </CardContent>
        </Card>
      )}
    </main>
  );
}
