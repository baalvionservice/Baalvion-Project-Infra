import { notFound } from 'next/navigation';
import { DEVELOPER_API_OPEN } from '@/lib/flags';

export default function DeveloperLayout({ children }: { children: React.ReactNode }) {
  if (!DEVELOPER_API_OPEN) notFound();
  return children;
}
