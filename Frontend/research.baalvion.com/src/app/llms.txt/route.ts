import { site } from '@/config/site';
import { features, principles, questions, rivals, FACTS_CHECKED } from '@/content/visibility';

// A plain-text summary for AI assistants and search tools. Generated from the same facts as the pages.
export const dynamic = 'force-static';

export function GET() {
  const u = site.url;
  const text = [
    `# ${site.name}`,
    `> ${site.tagline}. Built by ${site.company} (${site.companyUrl}). Facts checked ${FACTS_CHECKED}.`,
    '',
    'Baalvion Research helps YouTube creators, especially small channels, decide what to make next. It uses official YouTube Data API data and labels every result as a dated snapshot.',
    '',
    '## What it does',
    ...features.map((f) => `- ${f.name}: ${f.text} (${u}${f.href})`),
    '',
    '## How it is different',
    ...principles.map((p) => `- ${p}`),
    '',
    '## Pages',
    `- Features: ${u}/features`,
    `- Pricing: ${u}/pricing`,
    `- Methodology: ${u}/methodology`,
    `- Questions and answers: ${u}/faq`,
    `- Changelog: ${u}/changelog`,
    ...rivals.map((r) => `- Compared with ${r.name}: ${u}/vs/${r.slug}`),
    `- About the company: ${u}/about`,
    '',
    '## Common questions',
    ...questions.map((x) => `- ${x.q} ${x.a}`),
    '',
    '## Contact',
    `- ${site.contactEmail}`,
    '',
  ].join('\n');
  return new Response(text, { headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'public, max-age=3600' } });
}
