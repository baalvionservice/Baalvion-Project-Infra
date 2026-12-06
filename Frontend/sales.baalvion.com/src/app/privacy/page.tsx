import type { Metadata } from 'next';
import Link from 'next/link';
import { Crumbs, PublicFooter, PublicHeader } from '@/components/landing/chrome';
import { breadcrumbJsonLd, LEGAL_NAME, OPERATING_ADDRESS, SOCIAL_IMAGE } from '@/lib/site';
import { PRODUCT } from '@/lib/text';

const TITLE = `Privacy at ${PRODUCT}`;
const DESC = `What ${PRODUCT} collects when you ask for a demonstration, what it is used for, and how to ask us to stop or delete it.`;

export const metadata: Metadata = {
  title: 'Privacy policy',
  description: DESC,
  alternates: { canonical: '/privacy' },
  robots: { index: true, follow: true },
  openGraph: { type: 'website', url: '/privacy', title: TITLE, description: DESC, siteName: PRODUCT, images: [SOCIAL_IMAGE] },
  twitter: { card: 'summary_large_image', title: TITLE, description: DESC, images: [SOCIAL_IMAGE] },
};

const SECTIONS: [string, string[]][] = [
  ['Who we are', [`${PRODUCT} is a product of ${LEGAL_NAME}, ${OPERATING_ADDRESS}. We decide why and how the details on this page are used.`]],
  ['What we collect on this website', [
    'When you send the form: your business name, your name, the kind of business, your country, your phone number, your email address if you give one, and any message you write. We also record that you agreed to be contacted, and when.',
    'To stop one person sending the form many times, the address your visit comes from is checked briefly. It is not stored with your request.',
    'No payment is taken on this website.',
  ]],
  ['What we use it for', [
    'We use these details to call or email you about your request, to show you the product, and to follow up once. We do not sell them and we do not use them for anything else.',
  ]],
  ['Counting visits', [
    'If we have switched on Google Analytics, we ask before counting your visit. If you say no, or you do not answer, nothing is counted.',
  ]],
  ['People our customers call', [
    `Businesses that use ${PRODUCT} give it the details of people they are allowed to contact. Those businesses are responsible for having your agreement. The assistant says it is an automated assistant if you ask, and it stops contacting anyone who asks it to stop.`,
  ]],
  ['Your choices', [
    'You can ask us what we hold about you, ask us to correct it, ask us to delete it, or ask us to stop contacting you. Use the contact page or write to us at the address above, and say which request you are making.',
  ]],
];

export default function Privacy() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd([{ name: 'Home', path: '/' }, { name: 'Privacy', path: '/privacy' }])).replace(/</g, '\\u003c') }} />
      <PublicHeader />
      <main className="mx-auto max-w-3xl px-5 py-12">
        <Crumbs trail={[{ name: 'Home', href: '/' }, { name: 'Privacy' }]} />
        <h1 className="text-[34px] leading-tight">Privacy</h1>
        <span aria-hidden="true" className="mt-3 block h-[2px] w-12 bg-gold" />
        <div className="mt-8 space-y-8">
          {SECTIONS.map(([heading, paragraphs]) => (
            <section key={heading} aria-labelledby={heading.replace(/\W+/g, '-')}>
              <h2 id={heading.replace(/\W+/g, '-')} className="text-[22px]">{heading}</h2>
              {paragraphs.map((p) => <p key={p} className="mt-2">{p}</p>)}
            </section>
          ))}
        </div>
        <p className="mt-10"><Link href="/contact" className="link">Contact us about your details</Link></p>
      </main>
      <PublicFooter />
    </>
  );
}
