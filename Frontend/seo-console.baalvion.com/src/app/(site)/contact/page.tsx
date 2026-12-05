import { formatAddress, LEGAL_ENTITY_NAME, OPERATING_ADDRESS } from '@baalvion/company';
import { Notice } from '@/components/ui';
import { meta } from '@/lib/site';
import { PRODUCT } from '@/lib/text';

export const metadata = meta('/contact', 'Contact', `How to reach the team behind ${PRODUCT}.`);

export default function ContactPage() {
  return (
    <div className="max-w-2xl space-y-6">
      <h1 className="text-[32px]">Contact</h1>
      {process.env.NEXT_PUBLIC_SUPPORT_WIDGET_URL
        ? <p>Use the support button on this page. Your message goes to our support desk and we answer by email.</p>
        : <Notice tone="warn">The support desk is not switched on yet.</Notice>}
      <div className="panel p-5"><p className="font-semibold text-ink">{LEGAL_ENTITY_NAME}</p><p className="mt-1">{formatAddress(OPERATING_ADDRESS)}</p></div>
    </div>
  );
}
