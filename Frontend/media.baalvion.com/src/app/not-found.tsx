import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = {
  title: 'Page not found | Baalvion Media',
  robots: { index: false, follow: true },
};

const links = [
  ['Home', '/'],
  ['Services', '/marketplace'],
  ['For creators', '/membership'],
  ['For brands', '/brands'],
  ['Contact us', '/contact'],
];

export default function NotFound() {
  return (
    <main id="main-content" className="bg-white px-4 py-28 text-center text-slate-900">
      <p className="text-sm font-bold uppercase tracking-widest text-violet-700">Error 404</p>
      <h1 className="mt-4 text-4xl md:text-6xl">Page not found</h1>
      <p className="mx-auto mt-5 max-w-md text-lg text-slate-600">
        The address may be wrong, or the page may have moved. These are good places to start.
      </p>
      <ul className="mt-10 flex flex-wrap justify-center gap-3">
        {links.map(([name, href]) => (
          <li key={href}>
            <Link href={href} className="inline-block border border-slate-900 px-6 py-3 text-sm font-semibold hover:bg-slate-950 hover:text-white">
              {name}
            </Link>
          </li>
        ))}
      </ul>
    </main>
  );
}
