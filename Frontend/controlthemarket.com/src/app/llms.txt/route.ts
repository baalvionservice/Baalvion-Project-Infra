import { AUDIENCES } from '@/lib/audiences';
import { SITE } from '@/lib/site';

// A plain-text summary for AI assistants (llmstxt.org). Say only what is true today.
export const dynamic = 'force-static';

export function GET() {
  const link = (path: string, text: string) => `- [${text}](${SITE.url}${path})`;
  const body = `# ${SITE.name}

> A creator campaign network. A brand uploads one video, makes many versions of it, and creators post the approved versions from their own social accounts. Creators are rewarded for views that are checked, within a budget the brand has paid in advance. ${SITE.poweredBy}, India.

## What the service does
- Makes up to 360 versions of one video at a time (12 looks; vertical, square and wide; different opening lines), and more by running it again, for example 500.
- Creators post on Instagram, YouTube, Facebook and TikTok from their own accounts, with an advertising disclosure.
- Views are submitted with proof and checked by the team before they count.
- Brands can also send a direct offer to one creator.

## Where it is going
- The goal is thousands of posts a day on thousands of real accounts, with 10,000 creators. This is a goal, not the size of the network today.

## What it does not do
- It does not guarantee any number of views, followers, installs or sales.
- It does not sell views, followers or bot traffic.
- It does not post automatically on anyone's account today.

## Who it is for
${AUDIENCES.map((a) => `${link(`/for/${a.slug}`, a.name)}: ${a.description}`).join('\n')}

## Pages
${[['/how-it-works', 'How it works'], ['/pricing', 'Pricing'], ['/for-brands', 'For brands'], ['/for-creators', 'For creators'], ['/affiliates', 'Affiliate program'], ['/developers', 'Developer API'], ['/faq', 'Questions and answers'], ['/about', 'About'], ['/contact', 'Contact']].map(([path, text]) => link(path, text)).join('\n')}

## Contact
${SITE.email}
`;
  return new Response(body, { headers: { 'content-type': 'text/plain; charset=utf-8' } });
}
