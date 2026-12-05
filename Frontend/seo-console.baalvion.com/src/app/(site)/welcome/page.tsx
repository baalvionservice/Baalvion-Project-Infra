import Link from 'next/link';
import { CheckForm } from '@/components/checkForm';
import { ButtonLink } from '@/components/ui';
import { meta } from '@/lib/site';
import { PRODUCT } from '@/lib/text';

export const metadata = meta('/welcome', 'Website checks, fixes and proof they worked', `${PRODUCT} checks your website for search problems, tells you how to fix each one and shows what changed. Free single-page check, plans for businesses and agencies.`);

const STEPS = [
  ['Check', 'Enter an address. The page is read and its problems are listed, worst first.'],
  ['Fix', 'Each problem comes with an instruction you can follow or pass to whoever looks after the site.'],
  ['Prove', 'Check again. The report shows what is now fixed and what is new.'],
] as const;

// Each line must stay true to the product. Remove it the day it stops being so.
const TRUST = [
  ['Nothing hidden in the score', 'Every check and what it costs is published.', '/how-we-score', 'How we score'],
  ['No ranking promises', 'We report what we can see on your pages. Nobody can guarantee a position in search.', '/terms', 'Terms'],
  ['No automatic renewal', 'You pay in advance. When the time ends you drop to the free plan and your data stays.', '/refunds', 'Refund rule'],
  ['A named company', 'Registered in India, with its company number and address published.', '/about', 'Who we are'],
] as const;

const FOR = [
  ['Business owners', 'Keep an eye on your own website without learning a large tool. Scheduled audits keep the list current.', '/features', 'What it checks'],
  ['Agencies', 'Put the free check on your own website under your name, and receive the people who use it and agree to be contacted.', '/pricing', 'See plans'],
] as const;

export default function WelcomePage() {
  return (
    <div className="space-y-14">
      <section className="grid items-start gap-8 lg:grid-cols-2">
        <div>
          <h1 className="text-[38px] leading-[1.15]">Find what holds your website back, and fix it.</h1>
          <p className="mt-4 max-w-lg text-[16px] text-muted">{PRODUCT} checks pages for search problems, shows whether search engines and AI search are allowed to read them, and confirms your fixes.</p>
          <div className="mt-6 flex flex-wrap gap-3"><ButtonLink href="/pricing">See plans</ButtonLink><ButtonLink href="/features" tone="plain">All features</ButtonLink></div>
        </div>
        <div className="panel p-6">
          <h2 className="mb-4 text-[18px]">Check one page free</h2>
          <CheckForm />
          <p className="mt-3 text-[12.5px] text-muted">No account needed. See our <Link className="link" href="/privacy">privacy notice</Link>.</p>
        </div>
      </section>
      <section className="grid gap-4 sm:grid-cols-3">
        {STEPS.map(([title, text]) => <div key={title} className="panel p-5"><h2 className="text-[18px]">{title}</h2><p className="mt-2 text-muted">{text}</p></div>)}
      </section>
      <section>
        <h2 className="text-[24px]">Why you can trust what you read here</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          {TRUST.map(([title, text, href, label]) => <div key={title} className="panel p-5"><h3 className="text-[16px]">{title}</h3><p className="mt-1.5 text-muted">{text}</p><p className="mt-3"><Link className="link" href={href}>{label}</Link></p></div>)}
        </div>
      </section>
      <section className="grid gap-4 sm:grid-cols-2">
        {FOR.map(([title, text, href, label]) => <div key={title} className="panel p-6"><h2 className="text-[20px]">{title}</h2><p className="mt-2 text-muted">{text}</p><p className="mt-4"><Link className="link" href={href}>{label}</Link></p></div>)}
      </section>
    </div>
  );
}
