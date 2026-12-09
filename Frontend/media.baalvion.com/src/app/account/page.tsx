import Link from 'next/link';
import { generateMetadata as seo } from '@/lib/seo';

export const metadata = seo({ title: 'Your account', path: '/account', noIndex: true });

const places = [
  ['Creator dashboard', '/studio', 'Your profile, channels, invitations and earnings.'],
  ['Brand dashboard', '/brand-hub', 'Campaigns, creators and your team.'],
  ['Support', '/help-desk', 'Ask us for help.'],
  ['Your data', '/my-data', 'Download or delete what we hold.'],
];

export default function AccountPage() {
  return (
    <main id="main-content" className="min-h-[75vh] bg-white pb-20 text-slate-900">
      <header className="bg-[#6c3ae8] px-4 py-12 text-white md:py-16">
        <h1 className="mx-auto max-w-3xl text-4xl font-extrabold tracking-tight md:text-6xl">Where would you like to go?</h1>
      </header>
      <ul className="mx-auto max-w-3xl px-4 pt-6">
        {places.map(([name, href, what]) => (
          <li key={href} className="border-b border-slate-200">
            <Link href={href} className="flex items-center justify-between gap-4 py-6 hover:text-primary">
              <span>
                <span className="block text-2xl font-extrabold">{name}</span>
                <span className="text-slate-500">{what}</span>
              </span>
              <span aria-hidden="true" className="text-2xl">→</span>
            </Link>
          </li>
        ))}
      </ul>
    </main>
  );
}
