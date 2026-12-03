import { Container, PageHeader } from '@/components/ui';
import { ContactForm } from '@/components/site/contact-form';
import { SITE } from '@/lib/site';
import { pageMeta } from '@/lib/seo';

export const metadata = pageMeta('Contact', 'Get in touch with the Baalvion AI team about support, billing or enterprise plans.', '/contact');

export default function ContactPage() {
  const a = SITE.address;
  return (
    <Container className="py-16">
      <PageHeader eyebrow="Contact" title="Talk to us" description="Questions about your account, a payment or a larger project. We read every message." />
      <div className="grid gap-10 lg:grid-cols-[1fr_20rem]">
        <ContactForm />
        <aside className="space-y-4 text-sm">
          <div className="card p-5">
            <p className="eyebrow mb-2">Company</p>
            <p className="font-medium">{SITE.legalName}</p>
            <p className="mt-1 text-muted">CIN {SITE.cin}</p>
          </div>
          <div className="card p-5">
            <p className="eyebrow mb-2">Post</p>
            <address className="not-italic text-muted">{a.street}<br />{a.locality}<br />{a.region} {a.postalCode}<br />India</address>
          </div>
        </aside>
      </div>
    </Container>
  );
}
