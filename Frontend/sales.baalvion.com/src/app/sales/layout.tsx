import type { Metadata } from 'next';
import { FieldShell } from '@/components/field/shell';

export const metadata: Metadata = { title: 'Sales desk' };

export default function SalesLayout({ children }: { children: React.ReactNode }) {
  return <FieldShell>{children}</FieldShell>;
}
