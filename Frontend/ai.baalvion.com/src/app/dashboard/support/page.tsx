import Link from 'next/link';
import { PageHeader } from '@/components/ui';
import { ContactForm } from '@/components/site/contact-form';

export default function SupportPage() {
  return (
    <>
      <PageHeader eyebrow="Support" title="Get help" description={<>Billing question, a failed generation, or something not working? Tell us below. API questions are often answered in the <Link href="/docs" className="text-foreground underline underline-offset-2">documentation</Link>.</>} />
      <ContactForm defaultTopic="support" />
    </>
  );
}
