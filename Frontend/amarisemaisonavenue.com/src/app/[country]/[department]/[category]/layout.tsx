import { notFound } from 'next/navigation';
import { getDepartments } from '@/lib/catalog';
import { normalizeCountry } from '@/lib/i18n/countries';

export default async function CategoryLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ country: string; department: string }>;
}) {
  const { country, department } = await params;
  const departments = await getDepartments(normalizeCountry(country));
  // These routes match any address. Only a loaded catalogue can say a department does not exist.
  if (departments.length > 0 && !departments.some((d) => d.id === department)) notFound();
  return <>{children}</>;
}
