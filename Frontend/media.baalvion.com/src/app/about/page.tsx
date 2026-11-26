import Link from 'next/link';
import { PageIntro } from '@/components/media/PageIntro';
import { generateMetadata as seo } from '@/lib/seo';

export const metadata = seo({
  title: 'About',
  description: 'Baalvion Media is building services for creators and the brands that work with them.',
  path: '/about',
});

const principles = [
  ['Say what is real', 'A service is marked coming soon until we can deliver it. We publish no numbers we cannot back up.'],
  ['Your channel stays yours', 'Connections to platforms use their official sign-in. We never ask for your password.'],
  ['Agree before starting', 'Scope, fees and rights are written down before any campaign or service begins.'],
];

export default function AboutPage() {
  return (
    <main id="main-content" className="bg-[#121214] pb-16 text-white">
      <PageIntro title="About Baalvion Media">
        We are building services for creators and the brands that work with them. We are at the start, and we say so.
      </PageIntro>
      <div className="container mx-auto px-4 py-16 md:px-6">
        <div className="grid gap-8 md:grid-cols-3">
          {principles.map(([title, text]) => (
            <section key={title} className="rounded-3xl bg-[#1d1d20] p-8">
              <h2 className="text-2xl">{title}</h2>
              <p className="mt-3 text-zinc-400">{text}</p>
            </section>
          ))}
        </div>
        <p className="mt-12 text-center">
          <Link href="/contact" className="font-semibold underline">Write to us</Link>
        </p>
      </div>
    </main>
  );
}
