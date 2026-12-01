import Link from 'next/link';
import { Checklist, Enquire, Facts, Hero, OnThisPage, Rows, Section } from '@/components/media/Enterprise';
import { generateMetadata as seo } from '@/lib/seo';
import { PHOTOS } from '@/lib/media/photos';
import { MONEY_RULES, NETWORK_STATUS, NEVER, type Point } from '@/lib/media/story';
import { COMPANY_FACTS } from '@/lib/media/trust';

export const metadata = seo({
  title: 'Rights and platform standards',
  description: 'How Baalvion Media checks channel ownership, records rights, handles claims and strikes and protects creator accounts.',
  path: '/standards',
});

const ownership: Point[] = [
  ['Channel due diligence', 'Each channel is assessed before a creator is accepted.'],
  ['Ownership verification', 'A creator places a short code in the channel description, and we check it before treating the channel as theirs.'],
  ['Terms accepted in writing', 'The agreement a creator accepts is the exact text they were shown.'],
];

const rights: Point[] = [
  ['Rights records', 'For each work the creator records what it is, where it is and why they own it. Our team marks it verified or rejected.'],
  ['Case management', 'Copyright claims, strikes, unauthorised uploads and release requests are tracked to resolution against platform deadlines.'],
  ['Good-faith disputes', 'We dispute only where there is a real right to rely on. A legal notice may need a lawyer.'],
];

const access: Point[] = [
  ['No password sharing', 'Where we need access to a channel, you grant it through the platform’s own permissions and can remove it.'],
  ['Limited staff access', 'Staff see what their role needs, and each opening of an uploaded document is recorded.'],
  ['Your data', 'Signed-in users can download their data and ask for deletion.'],
];

const policies: [string, string][] = [
  ['/legal/privacy', 'Privacy policy'],
  ['/legal/terms', 'Terms of use'],
  ['/legal/creator-guidelines', 'Creator guidelines'],
  ['/legal/copyright', 'Copyright complaints'],
  ['/legal/platforms', 'Platform independence'],
];

export default function StandardsPage() {
  return (
    <main id="main-content" className="bg-white text-slate-900">
      <Hero
        eyebrow="Standards"
        title="How we earn your trust."
        intro="For creators, brands, rights holders and platform teams who want to know how we work before relying on us."
        trail={[['Standards', '/standards']]}
        picture={PHOTOS.archive}
        primary={['Report a concern', '#enquire']}
        secondary={['Privacy policy', '/legal/privacy']}
      />
      <OnThisPage items={[['YouTube status', 'status'], ['Ownership', 'ownership'], ['Rights', 'rights'], ['Accounts and data', 'access'], ['Money', 'money'], ['Policies', 'policies']]} />

      <Section id="status" title="Where we stand with YouTube">
        <p className="max-w-2xl border-t border-slate-900 pt-6 text-xl leading-relaxed text-slate-700">{NETWORK_STATUS}</p>
      </Section>
      <Section id="ownership" title="Who we work with" shaded><Rows points={ownership} /></Section>
      <Section id="rights" title="Rights, claims and strikes"><Rows points={rights} /></Section>
      <Section id="access" title="Accounts and data" shaded><Rows points={access} /></Section>
      <Section id="money" title="Money"><Rows points={MONEY_RULES} /></Section>
      <Section id="never" title="What we will not do" shaded><Checklist items={NEVER} /></Section>

      <Section id="policies" title="Policies and company">
        <ul className="mb-12 border-t border-slate-900">
          {policies.map(([href, name]) => (
            <li key={href} className="border-b border-slate-200">
              <Link href={href} className="block py-4 font-semibold hover:text-violet-700">{name}</Link>
            </li>
          ))}
        </ul>
        <Facts items={COMPANY_FACTS} />
      </Section>

      <Enquire topic="Standards or concern" text="Report a concern about our conduct, a creator we work with or content you believe is yours." />
    </main>
  );
}
