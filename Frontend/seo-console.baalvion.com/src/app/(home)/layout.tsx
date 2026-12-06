import { SiteFooter, SiteHeader } from '@/components/siteChrome';
import { SupportWidget } from '@/components/supportWidget';

// The home page runs edge to edge, so it has no page frame of its own.
export default function HomeLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main id="main" className="flex-1">{children}</main>
      <SiteFooter />
      <SupportWidget />
    </div>
  );
}
