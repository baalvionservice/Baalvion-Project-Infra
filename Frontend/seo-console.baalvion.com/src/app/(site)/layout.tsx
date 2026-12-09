import { SiteFooter, SiteHeader } from '@/components/siteChrome';
import { SupportWidget } from '@/components/supportWidget';

export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main id="main" className="mx-auto w-full max-w-6xl flex-1 px-5 py-12">{children}</main>
      <SiteFooter />
      <SupportWidget />
    </div>
  );
}
