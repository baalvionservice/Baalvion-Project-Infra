import Link from 'next/link';
import { PageIntro } from '@/components/media/PageIntro';
import { Block, Points } from '@/components/media/Sections';
import { generateMetadata as seo } from '@/lib/seo';
import { NETWORK_STATUS, NEVER, type Point } from '@/lib/media/story';

export const metadata = seo({
  title: 'Rights and platform standards',
  description: 'How Baalvion Media checks channel ownership, records rights, handles claims and strikes and protects creator accounts.',
  path: '/standards',
});

const ownership: Point[] = [
  ['Channel due diligence', 'Each channel is assessed before a creator is accepted.'],
  ['Ownership verification', 'A creator places a short code in the channel description, and we check it before treating the channel as theirs.'],
  ['Terms are accepted in writing', 'The agreement a creator accepts is the exact text they were shown.'],
];

const rights: Point[] = [
  ['Rights records', 'For each work the creator records what it is, where it is and why they own it. Our team marks it verified or rejected.'],
  ['Case management', 'Copyright claims, strikes, unauthorised uploads and release requests are tracked to resolution against platform deadlines.'],
  ['Honest disputes', 'We dispute only where there is a real right to rely on. A legal notice may need a lawyer.'],
];

const access: Point[] = [
  ['No password sharing', 'Where we need access to a channel, you grant it through the platform’s own permissions and can remove it.'],
  ['Limited staff access', 'Staff see what their role needs, and each opening of an uploaded document is recorded.'],
  ['Your data', 'Signed-in users can download their data and ask for deletion.'],
];

export default function StandardsPage() {
  return (
    <main id="main-content" className="bg-[#121214] pb-16 text-white">
      <PageIntro title="Rights and platform standards" trail={[['Standards', '/standards']]}>
        For creators, brands, rights holders and platform teams who want to know how we work before trusting us.
      </PageIntro>
      <Block id="status" title="Where we stand with YouTube">
        <p className="max-w-3xl text-lg text-zinc-300">{NETWORK_STATUS}</p>
      </Block>
      <Block id="ownership" title="Who we work with">
        <Points points={ownership} />
      </Block>
      <Block id="rights" title="Rights, claims and strikes">
        <Points points={rights} />
      </Block>
      <Block id="access" title="Accounts and data">
        <Points points={access} />
      </Block>
      <Block id="never" title="What we will not do">
        <ul className="max-w-3xl divide-y divide-white/15 border-y border-white/15">
          {NEVER.map((item) => <li key={item} className="py-3 text-zinc-300">{item}</li>)}
        </ul>
        <p className="mt-8 flex flex-wrap gap-x-6 gap-y-2 font-semibold">
          <Link href="/legal/creator-guidelines" className="underline">Creator guidelines</Link>
          <Link href="/legal/copyright" className="underline">Copyright complaints</Link>
          <Link href="/legal/platforms" className="underline">Platform independence</Link>
          <Link href="/contact" className="underline">Report a concern</Link>
        </p>
      </Block>
    </main>
  );
}
