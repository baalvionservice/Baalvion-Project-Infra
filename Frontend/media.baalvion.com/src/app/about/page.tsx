import { PageIntro } from '@/components/media/PageIntro';
import { Actions, Block, NetworkFigures, Points } from '@/components/media/Sections';
import { Photo } from '@/components/media/Photo';
import { PHOTOS } from '@/lib/media/photos';
import { generateMetadata as seo } from '@/lib/seo';
import { COMPANY } from '@/lib/media/company';
import { TEAM } from '@/lib/media/network';
import { NEVER, WHAT_WE_DO, type Point } from '@/lib/media/story';

export const metadata = seo({
  title: 'About us',
  description: 'Who runs Baalvion Media, what we do for creators and brands, who we serve and the standards we work to.',
  path: '/about',
});

const audiences: Point[] = [
  ['Creators', 'People who publish regularly and want help running, protecting and earning from a channel.'],
  ['Brands', 'Companies that want creator campaigns with a clear brief, approvals and disclosure.'],
  ['Rights holders', 'Owners of video or music who need their records in order and their claims handled with care.'],
];

const values: Point[] = [
  ['Direct accountability', 'Every application is reviewed by our team, and each managed creator has a dedicated manager.'],
  ['Documented agreements', 'Terms, revenue, approvals and cases are recorded and visible to you.'],
  ['Verifiable claims', 'We publish no figures, names or badges we cannot substantiate, and we state what we do not offer.'],
];

const founded = new Date(COMPANY.incorporated).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

const facts = [
  ['Legal name', COMPANY.name],
  ['Corporate identity number', COMPANY.cin],
  ['Incorporated', `${founded}, India`],
  ['Office address', COMPANY.address],
  ['Email', COMPANY.email],
];

export default function AboutPage() {
  return (
    <main id="main-content" className="bg-[#121214] pb-16 text-white">
      <PageIntro title="About Baalvion Media" trail={[['About', '/about']]}>
        We are a creator services company in India. We manage channels, look after rights and bring creators and brands together.
      </PageIntro>
      <div className="container mx-auto px-4 pb-8 md:px-6">
        <Photo picture={PHOTOS.crew} className="mx-auto aspect-[3/2] max-w-4xl md:aspect-[21/9]" sizes="(min-width: 900px) 896px, 100vw" priority />
      </div>
      <NetworkFigures />

      <Block id="why" title="Why we exist">
        <div className="max-w-3xl space-y-4 text-lg text-zinc-300">
          <p>Running a channel is more than making videos. A creator also has to understand copyright, keep the account safe, answer brands, and check that the money adds up.</p>
          <p>Baalvion Media takes on that work alongside the creator. The creator keeps the channel and the content. We agree what we will do, record what happens and show it in the creator’s own dashboard.</p>
        </div>
      </Block>

      <Block id="values" title="What defines us">
        <Points points={values} />
      </Block>

      <Block id="what" title="What we do">
        <Points points={WHAT_WE_DO} columns={4} />
      </Block>

      <Block id="who" title="Who we serve">
        <Points points={audiences} />
      </Block>

      <Block id="never" title="What we will not do">
        <ul className="max-w-3xl divide-y divide-white/15 border-y border-white/15">
          {NEVER.map((item) => <li key={item} className="py-3 text-zinc-300">{item}</li>)}
        </ul>
      </Block>

      {TEAM.length > 0 && (
        <Block id="team" title="Who runs it">
          <ul className="grid gap-8 md:grid-cols-3">
            {TEAM.map((person) => (
              <li key={person.name} className="border-t border-white/20 pt-5">
                <h3 className="text-xl">
                  {person.profileUrl ? <a href={person.profileUrl} rel="noopener" className="underline">{person.name}</a> : person.name}
                </h3>
                <p className="text-sm text-violet-400">{person.role}</p>
                <p className="mt-2 text-zinc-400">{person.bio}</p>
              </li>
            ))}
          </ul>
        </Block>
      )}

      <Block id="company" title="Company details">
        <dl className="max-w-3xl divide-y divide-white/15 border-y border-white/15">
          {facts.map(([label, value]) => (
            <div key={label} className="grid gap-1 py-3 sm:grid-cols-3">
              <dt className="text-zinc-400">{label}</dt>
              <dd className="sm:col-span-2">{value}</dd>
            </div>
          ))}
        </dl>
        <div className="mt-10">
          <Actions primary={['Contact us', '/contact']} secondary={['Our standards', '/standards']} />
        </div>
      </Block>
    </main>
  );
}
