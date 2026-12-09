import type { Metadata } from 'next';
import { EnquiryForm } from './form';

export const metadata: Metadata = { title: 'Send an enquiry', robots: { index: false, follow: false }, referrer: 'no-referrer' };

export default async function EnquirePage({ params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  return (
    <main className="mx-auto max-w-lg px-5 py-12">
      <EnquiryForm address={encodeURIComponent(key)} />
    </main>
  );
}
