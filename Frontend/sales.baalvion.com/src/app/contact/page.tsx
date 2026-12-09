import type { Metadata } from 'next';
import { BookingForm } from '@/components/landing/bookingForm';
import { Crumbs, PublicFooter, PublicHeader } from '@/components/landing/chrome';
import { breadcrumbJsonLd, LEGAL_NAME, OPERATING_ADDRESS, SOCIAL_IMAGE } from '@/lib/site';
import { PRODUCT } from '@/lib/text';

const TITLE = `Contact ${PRODUCT}`;
const DESC = `Ask for a demonstration of ${PRODUCT} or send a question. Someone from Baalvion will call you. You pay nothing to ask.`;

export const metadata: Metadata = {
  title: 'Contact us',
  description: DESC,
  alternates: { canonical: '/contact' },
  robots: { index: true, follow: true },
  openGraph: { type: 'website', url: '/contact', title: TITLE, description: DESC, siteName: PRODUCT, images: [SOCIAL_IMAGE] },
  twitter: { card: 'summary_large_image', title: TITLE, description: DESC, images: [SOCIAL_IMAGE] },
};

export default function Contact() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd([{ name: 'Home', path: '/' }, { name: 'Contact', path: '/contact' }])).replace(/</g, '\\u003c') }} />
      <PublicHeader />
      <main className="mx-auto max-w-3xl px-5 py-12">
        <Crumbs trail={[{ name: 'Home', href: '/' }, { name: 'Contact' }]} />
        <h1 className="text-[34px] leading-tight">Contact us</h1>
        <span aria-hidden="true" className="mt-3 block h-[2px] w-12 bg-gold" />
        <p className="mt-4 max-w-xl">Tell us about your business and what takes most of your time on the phone. Someone from Baalvion will call you. This form takes bookings and questions alike.</p>
        <div className="panel mt-8 p-5 sm:p-7"><BookingForm /></div>
        <p className="mt-8 text-[13.5px] text-muted">{PRODUCT} is a product of {LEGAL_NAME}. Post: {OPERATING_ADDRESS}.</p>
      </main>
      <PublicFooter />
    </>
  );
}
