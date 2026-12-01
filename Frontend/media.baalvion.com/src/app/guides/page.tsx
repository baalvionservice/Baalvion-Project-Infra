import Link from 'next/link';
import { Hero, wrap } from '@/components/media/Enterprise';
import { generateMetadata as seo } from '@/lib/seo';
import { GUIDES } from '@/lib/media/guides';
import { PHOTOS } from '@/lib/media/photos';

export const metadata = seo({
  title: 'Creator guides',
  description: 'Free guides for creators on copyright, account security, monetisation and sponsorship disclosure.',
  path: '/guides',
});

export default function GuidesPage() {
  return (
    <main id="main-content" className="bg-white text-slate-900">
      <Hero
        eyebrow="Guides"
        title="What to do when it matters."
        intro="Short, free guides for urgent creator problems. No sign-up needed."
        trail={[['Guides', '/guides']]}
        picture={PHOTOS.creatorCamera}
        primary={null}
        secondary={null}
      />
      <ul className={`${wrap} py-16`}>
        {GUIDES.map((guide) => (
          <li key={guide.slug} className="border-t border-slate-900">
            <Link href={`/guides/${guide.slug}`} className="group grid gap-2 py-8 md:grid-cols-[22rem_1fr] md:gap-12">
              <h2 className="text-2xl group-hover:text-violet-700">{guide.title}</h2>
              <p className="leading-relaxed text-slate-600">{guide.summary}</p>
            </Link>
          </li>
        ))}
      </ul>
    </main>
  );
}
