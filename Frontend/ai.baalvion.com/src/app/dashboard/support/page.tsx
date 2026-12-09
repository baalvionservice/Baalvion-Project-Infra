import Link from 'next/link';
import { PageHeader } from '@/components/ui';
import { ContactForm } from '@/components/site/contact-form';
import { DEVELOPER_API_OPEN } from '@/lib/flags';

export default function SupportPage() {
  return (
    <>
      <PageHeader eyebrow="Support" title="Get help" description={<>Billing question, a failed generation, or something not working? Tell us below.{DEVELOPER_API_OPEN && <> API questions are often answered in the <Link href="/docs" className="text-foreground underline underline-offset-2">documentation</Link>.</>}</>} />
      <ContactForm defaultTopic="support" />
    </>
  );
}
