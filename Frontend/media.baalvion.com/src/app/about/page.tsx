import { Checklist, Enquire, Facts, Hero, OnThisPage, Rows, Section, wrap } from '@/components/media/Enterprise';
import { Photo } from '@/components/media/Photo';
import { NetworkFigures } from '@/components/media/Sections';
import { TrustBand } from '@/components/media/TrustBand';
import { generateMetadata as seo } from '@/lib/seo';
import { TEAM } from '@/lib/media/network';
import { PHOTOS } from '@/lib/media/photos';
import { NETWORK_STATUS, NEVER, WHAT_WE_DO, type Point } from '@/lib/media/story';
import { COMPANY_FACTS } from '@/lib/media/trust';

export const metadata = seo({
  title: 'About us',
  description: 'Who runs Baalvion Media, what we do for creators and brands, who we serve and the standards we work to.',
  path: '/about',
});

const values: Point[] = [
  ['Direct accountability', 'Every application is reviewed by our team, and each managed creator has a dedicated manager.'],
  ['Documented agreements', 'Terms, revenue, approvals and cases are recorded and visible to you.'],
  ['Verifiable claims', 'We publish no figures, names or badges we cannot substantiate, and we state what we do not offer.'],
];

const audiences: Point[] = [
  ['Creators', 'People who publish regularly and want help running, protecting and earning from a channel.'],
  ['Brands', 'Companies that want creator campaigns with a clear brief, approvals and disclosure.'],
  ['Rights holders', 'Owners of video or music who need their records in order and their claims handled with care.'],
  ['Platform teams', 'Anyone assessing how we work can read our standards and write to us.'],
];

export default function AboutPage() {
  return (
    <main id="main-content" className="bg-white text-slate-900">
      <Hero
        eyebrow="About Baalvion Media"
        title="A creator services company you can check."
        intro="We are based in India. We manage channels, look after rights and bring creators and brands together, on terms written down before anything starts."
        trail={[['About', '/about']]}
        picture={PHOTOS.crew}
        primary={['Contact us', '#enquire']}
      />
      <TrustBand />
      <OnThisPage items={[['Why we exist', 'why'], ['What we do', 'what'], ['Who we serve', 'who'], ['Our commitments', 'never'], ['Company details', 'company']]} />
      <NetworkFigures />

      <Section id="why" title="Why we exist">
        <div className="max-w-2xl space-y-5 border-t border-slate-900 pt-6 text-xl leading-relaxed text-slate-700">
          <p>Running a channel is more than making videos. A creator also has to understand copyright, keep the account safe, answer brands and check that the money adds up.</p>
          <p>Baalvion Media takes on that work alongside the creator. The creator keeps the channel and the content. We agree what we will do, record what happens and show it in the creator’s own dashboard.</p>
        </div>
      </Section>

      <Section id="what" title="What we do" shaded>
        <Rows points={WHAT_WE_DO} />
      </Section>

      <Section id="values" title="What defines us">
        <Rows points={values} />
      </Section>

      <Section id="who" title="Who we serve" shaded>
        <Rows points={audiences} />
      </Section>

      <div className={`${wrap} py-16`}>
        <Photo picture={PHOTOS.workshop} className="aspect-[3/2] !rounded-none md:aspect-[21/9]" sizes="(min-width: 1152px) 1088px, 100vw" />
      </div>

      <Section id="never" title="What we will not do" intro={NETWORK_STATUS}>
        <Checklist items={NEVER} />
      </Section>

      {TEAM.length > 0 && (
        <Section id="team" title="Who runs it" shaded>
          <ul className="grid gap-10 sm:grid-cols-2">
            {TEAM.map((person) => (
              <li key={person.name} className="border-t border-slate-900 pt-5">
                <h3 className="text-xl">
                  {person.profileUrl ? <a href={person.profileUrl} rel="noopener" className="underline">{person.name}</a> : person.name}
                </h3>
                <p className="text-sm font-semibold text-violet-700">{person.role}</p>
                <p className="mt-2 text-slate-600">{person.bio}</p>
              </li>
            ))}
          </ul>
        </Section>
      )}

      <Section id="company" title="Company details">
        <Facts items={COMPANY_FACTS} />
      </Section>

      <Enquire topic="About Baalvion Media" text="Questions about the company, how we work or a partnership are welcome." />
    </main>
  );
}
