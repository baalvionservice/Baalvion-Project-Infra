import { ButtonLink } from '@/components/ui';
import { meta } from '@/lib/site';
import { PRODUCT } from '@/lib/text';

export const metadata = meta('/features', 'Features', `What ${PRODUCT} checks: technical SEO, content, links, images, crawler access, scheduled audits, team issue lists and an enquiry form for agencies.`);

// Only what works today. A feature is added here when it ships.
const GROUPS = [
  ['Page report', ['Problems ordered by seriousness, each with a fix', 'Preview of how the page may look in search results', 'Words and phrases the page uses most', 'Headings, links and images, with spreadsheet export', 'Server response, security headers and social sharing tags']],
  ['Who can read your pages', ['What robots.txt allows for Google and Bing', 'The same for ChatGPT search, Claude search and Perplexity', 'AI training crawlers listed separately, since blocking them is your choice', 'How much text is visible without running scripts', 'A checklist for how easily a page can be quoted in an answer']],
  ['Whole-site audits', ['Crawl of up to 500 pages, by plan', 'Broken internal links, duplicate titles and descriptions, pages nothing links to', 'Repeat audits on a schedule', 'Suggestions for links between your own pages', 'A health score and its history', 'A map of how the pages link and which topics they form', 'An action plan: what to fix first, your approval, confirmation by the next audit, and what moved afterwards']],
  ['Working together', ['One list of issues with owners, notes and status', 'Fixed issues close themselves when a later audit confirms them', 'Invite your team with different levels of access', 'Email alerts for new serious problems, and a monthly summary of each website', 'Every customer’s data kept in its own workspace']],
  ['For agencies', ['The free check inside your own website', 'Your business name and button colour on it', 'Enquiries only from people who agreed to be contacted', 'Client reports under your name, to save as PDF or print', 'Read-only API for your own software, on paid plans', 'Client logins that show only the reports you choose, on paid plans']],
  ['Free tools', ['See which search and AI crawlers visit you, from your own server log', 'Make local business structured data']],
] as const;

export default function FeaturesPage() {
  return (
    <div className="space-y-8">
      <header><h1 className="text-[32px]">Features</h1><p className="mt-2 max-w-2xl text-muted">The score is our own measure of the checks we run. It is not a Google score, and no tool can promise a ranking.</p></header>
      <div className="grid gap-4 sm:grid-cols-2">
        {GROUPS.map(([title, items]) => (
          <section key={title} className="panel p-6"><h2 className="text-[18px]">{title}</h2>
            <ul className="mt-3 list-disc space-y-1.5 pl-5">{items.map((i) => <li key={i}>{i}</li>)}</ul>
          </section>
        ))}
      </div>
      <ButtonLink href="/check">Try the free check</ButtonLink>
    </div>
  );
}
