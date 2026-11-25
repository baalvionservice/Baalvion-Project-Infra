import Link from 'next/link';
import { generateMetadata as seo } from '@/lib/seo';

export const metadata = seo({ title: 'Your account', path: '/account', noIndex: true });

const places = [
  ['Creator dashboard', '/studio'],
  ['Brand dashboard', '/brand-hub'],
  ['Support', '/help-desk'],
  ['Your data', '/my-data'],
];

export default function AccountPage() {
  return (
    <main id="main-content" className="min-h-[75vh] bg-[#121214] px-4 py-14 text-white">
      <div className="mx-auto max-w-2xl">
        <h1 className="text-4xl">Where would you like to go?</h1>
        <ul className="mt-8 grid gap-4 sm:grid-cols-2">
          {places.map(([name, href]) => (
            <li key={href}>
              <Link href={href} className="block rounded-3xl bg-white p-8 text-xl font-semibold text-slate-900 hover:bg-violet-50">{name}</Link>
            </li>
          ))}
        </ul>
      </div>
    </main>
  );
}
