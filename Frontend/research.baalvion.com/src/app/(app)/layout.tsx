import type { ReactNode } from 'react';
import { AppShell } from '@/components/AppShell';

// One signed-in shell for every tool page, so the left panel and top bar stay put while you move between pages
// (they used to be rebuilt on every click). Signed-out visitors still see the page alone, inside the public header and footer.
export default function AppLayout({ children }: { children: ReactNode }) {
  return <AppShell>{children}</AppShell>;
}
