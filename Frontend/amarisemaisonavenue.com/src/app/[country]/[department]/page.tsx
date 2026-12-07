import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import DepartmentClient from './DepartmentClient';
import { getDepartments } from '@/lib/catalog';
import { normalizeCountry } from '@/lib/i18n/countries';
import { buildAlternates } from '@/lib/seo';

interface Props {
  params: Promise<{ country: string; department: string }>;
}

async function findDepartment({ params }: Props) {
  const { country, department } = await params;
  const cc = normalizeCountry(country);
  const departments = await getDepartments(cc);
  return { cc, department, departments, found: departments.find((d) => d.id === department) };
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { cc, department, found } = await findDepartment(props);
  if (!found) return { robots: { index: false, follow: false } };
  return {
    title: `${found.name} | AMARISÉ MAISON`,
    description: `Shop the ${found.name} collection at AMARISÉ MAISON.`,
    alternates: buildAlternates(cc, `/${department}`),
  };
}

export default async function DepartmentPage(props: Props) {
  const { departments, found } = await findDepartment(props);
  // This route matches any address. An empty list means the catalogue could not be read, so
  // only a loaded list can say a department does not exist.
  if (departments.length > 0 && !found) notFound();
  return <DepartmentClient />;
}
