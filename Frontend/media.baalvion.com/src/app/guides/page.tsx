import Link from 'next/link';
import { PageIntro } from '@/components/media/PageIntro';
import { generateMetadata as seo } from '@/lib/seo';
import { GUIDES } from '@/lib/media/guides';

export const metadata = seo({
  title: 'Creator guides',
  description: 'Free guides for creators on copyright, account security, monetisation and sponsorship disclosure.',
  path: '/guides',
});

export default function GuidesPage() {
  return (
    <main id="main-content" className="bg-[#121214] pb-16 text-white">
      <PageIntro title="Guides" trail={[['Guides', '/guides']]}>Free help for creators. No sign-up needed.</PageIntro>
      <ul className="container mx-auto grid gap-4 px-4 pt-6 md:grid-cols-2 md:px-6">
        {GUIDES.map((guide) => (
          <li key={guide.slug}>
            <Link href={`/guides/${guide.slug}`} className="block h-full rounded-3xl bg-[#1d1d20] p-8 hover:bg-[#26262b]">
              <h2 className="text-2xl">{guide.title}</h2>
              <p className="mt-3 text-zinc-400">{guide.summary}</p>
            </Link>
          </li>
        ))}
      </ul>
    </main>
  );
}
