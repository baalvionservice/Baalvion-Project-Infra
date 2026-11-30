import { PageIntro } from '@/components/media/PageIntro';
import { Actions, Block, Points, Questions, Steps } from '@/components/media/Sections';
import { generateMetadata as seo } from '@/lib/seo';
import { BRAND_STEPS, FAQS, IF_LINKED, JOINING_STEPS, MONEY_RULES, NETWORK_STATUS } from '@/lib/media/story';

export const metadata = seo({
  title: 'How it works',
  description: 'The steps for creators and brands: applying, proving channel ownership, agreements, campaigns, statements and payments.',
  path: '/how-it-works',
});

export default function HowItWorksPage() {
  return (
    <main id="main-content" className="bg-[#121214] pb-16 text-white">
      <PageIntro title="How it works" trail={[['How it works', '/how-it-works']]}>
        What happens from the first message to the first statement.
      </PageIntro>
      <Block id="creators" title="For creators">
        <Steps steps={JOINING_STEPS} />
      </Block>
      <Block id="brands" title="For brands">
        <Steps steps={BRAND_STEPS} />
      </Block>
      <Block id="money" title="Earnings and payments" intro="Your platform earnings are paid as they are today unless your agreement says otherwise.">
        <Points points={MONEY_RULES} columns={4} />
      </Block>
      <Block id="network" title="YouTube networks" intro={NETWORK_STATUS}>
        <Points points={IF_LINKED} columns={4} />
      </Block>
      <Block id="questions" title="Questions">
        <Questions items={FAQS} />
        <div className="mt-10">
          <Actions primary={['Apply as a creator', '/membership']} secondary={['Register a brand', '/auth/signup/brand']} />
        </div>
      </Block>
    </main>
  );
}
