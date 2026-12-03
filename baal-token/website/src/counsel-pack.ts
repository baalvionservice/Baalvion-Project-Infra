import { readFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { loadAllocation } from '../../token/src/allocation.ts';
import { buildPages } from './pages.ts';
import { esc } from './render.ts';
import { protectEmails, renderMarkdown } from './markdown.ts';

export interface PackPart {
  readonly title: string;
  readonly intro: string;
  /** Paths relative to docs/legal. */
  readonly docs: readonly string[];
}

/** The pack, in reading order. */
export const PACK_PARTS: readonly PackPart[] = [
  {
    title: 'Part 1. Start here',
    intro: 'The brief, a plain-language glossary, and one sheet of facts with their status.',
    docs: ['LAWYER-BRIEF.md', 'glossary-for-counsel.md', 'facts-sheet.md'],
  },
  {
    title: 'Part 2. Documents to mark up (the 24-hour ask)',
    intro: 'Drafts and reviews for markup. Every legal decision is highlighted.',
    docs: [
      'drafts/privacy-policy.md',
      'drafts/terms-of-use.md',
      'drafts/waitlist-consent.md',
      'drafts/restricted-jurisdictions.md',
      'drafts/issuer-and-legal-structure.md',
      'risk-disclosure.md',
      'website-claims-review.md',
      'marketing-claims-review.md',
    ],
  },
  {
    title: 'Part 3. Position papers and disclosures',
    intro: 'What the project is for, what must be disclosed, and why no sale or booking exists.',
    docs: ['token-purpose.md', 'tokenomics-disclosure.md', 'sale-and-booking-position.md'],
  },
  {
    title: 'Part 4. Questions for the longer engagement',
    intro: 'The larger questions, with time and fee to be quoted.',
    docs: [
      'jurisdiction-questions.md',
      'liquidity-and-launch-questions.md',
      'legal-counsel-checklist.md',
    ],
  },
  {
    title: 'Part 5. Appendices',
    intro:
      'Supporting detail: supply, vesting, control, signers, liquidity, listings and known risks.',
    docs: [
      '../03-tokenomics/supply-model.md',
      '../03-tokenomics/vesting.md',
      '../03-tokenomics/schedule-options.md',
      '../audit/authority-matrix.md',
      '../05-treasury/signer-policy.md',
      '../05-treasury/signer-decisions.md',
      '../security/signer-onboarding-checklist.md',
      '../security/transaction-approval-policy.md',
      '../liquidity/dex-comparison.md',
      '../liquidity/liquidity-sizing-framework.md',
      '../liquidity/lp-lock-policy.md',
      '../liquidity/lp-transparency-policy.md',
      '../listings/platform-requirements.md',
      '../listings/launch-information.md',
      '../audit/known-risks.md',
    ],
  },
];

export const PACK_DOCS: readonly string[] = PACK_PARTS.flatMap((p) => p.docs);

export const PACK_CSS = `
:root { color-scheme: light; }
* { box-sizing: border-box; }
@page { size: A4; margin: 18mm 16mm 20mm; @bottom-center { content: "BAAL pack for counsel  |  page " counter(page) " of " counter(pages); font: 9pt -apple-system, Helvetica, Arial, sans-serif; color: #555; } }
body { margin: 0; font: 16px/1.55 -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; color: #111; background: #fff; }
main { max-width: 900px; margin: 0 auto; padding: 32px 20px 80px; }
h1 { font-size: 30px; margin: 0 0 8px; }
h2 { font-size: 24px; margin: 0 0 12px; border-bottom: 2px solid #111; padding-bottom: 6px; }
h3 { font-size: 19px; margin: 26px 0 8px; }
h4 { font-size: 16px; margin: 18px 0 6px; }
p, li { max-width: 78ch; }
code { background: #f2f2f2; padding: 1px 4px; border-radius: 3px; font-size: 0.92em; }
pre { background: #f2f2f2; padding: 12px; overflow-x: auto; }
blockquote { margin: 12px 0; padding: 8px 14px; border-left: 4px solid #999; background: #f7f7f7; }
mark.lawyer { background: #fff1a8; padding: 0 3px; border-radius: 3px; font-weight: 600; }
.table-wrap { overflow-x: auto; margin: 12px 0; }
table { border-collapse: collapse; width: 100%; font-size: 14px; }
th, td { border: 1px solid #bbb; padding: 6px 8px; text-align: left; vertical-align: top; }
th { background: #eee; }
tr { break-inside: avoid; }
section.doc { margin-top: 56px; }
.part { margin-top: 64px; padding: 18px 20px; background: #111; color: #fff; }
.part h2 { color: #fff; border: 0; margin: 0 0 6px; padding: 0; }
.part p { margin: 0; color: #ddd; }
.banner { border: 2px solid #b00020; padding: 12px 16px; margin: 16px 0 24px; background: #fff5f5; }
.cover { min-height: 90vh; display: flex; flex-direction: column; justify-content: center; }
.cover h1 { font-size: 44px; line-height: 1.1; }
.cover .sub { font-size: 20px; color: #444; margin: 6px 0 28px; }
.cover dl { display: grid; grid-template-columns: max-content 1fr; gap: 6px 18px; margin: 20px 0; }
.cover dt { font-weight: 600; }
.cover dd { margin: 0; }
.toc h3 { margin: 18px 0 4px; font-size: 16px; }
.toc ol { margin: 0 0 6px; padding-left: 22px; }
.toc li { margin: 3px 0; }
.site-page { border: 1px solid #ccc; padding: 4px 16px 12px; margin: 10px 0 24px; background: #fcfcfc; }
.site-page .ph { background: #e8e8e8; padding: 0 4px; border-radius: 3px; font-style: italic; }
.site-page dl.facts, .site-page dl.stats { margin: 8px 0; }
.site-page dt { font-weight: 600; margin-top: 8px; }
.site-page dd { margin: 0 0 4px; }
.site-page .notice, .site-page .callout { border-left: 4px solid #999; padding: 4px 12px; background: #f5f5f5; margin: 10px 0; }
a { color: #0b4fb3; }
@media print { section.doc, .appendix-site { break-before: page; } .part { break-before: page; } .cover { break-after: page; min-height: 0; padding-top: 60mm; } mark.lawyer { background: #ffe97a; -webkit-print-color-adjust: exact; print-color-adjust: exact; } .part { -webkit-print-color-adjust: exact; print-color-adjust: exact; } a { color: inherit; text-decoration: none; } }
`;

export interface PackOptions {
  readonly inlineCss: boolean;
  readonly noindex: boolean;
  readonly generatedOn: string;
}

const idOf = (doc: string): string =>
  `doc-${doc
    .replace(/\.md$/, '')
    .replace(/[^a-z0-9]+/gi, '-')
    .replace(/^-|-$/g, '')
    .toLowerCase()}`;

function titleOf(markdown: string, fallback: string): string {
  const m = /^#\s+(.+)$/m.exec(markdown);
  return (m?.[1] ?? fallback).trim();
}

const SITE_ORIGIN = 'https://baal.baalvion.com';

/** The website's pages exactly as the build produces them, so every claim can be read in context. */
function websiteAppendix(repoRoot: string): string {
  const doc = loadAllocation(join(repoRoot, 'token', 'allocation.json'));
  const pages = buildPages(doc, {});
  const blocks = pages.map((page) => {
    const body = page.body.replace(/href="\//g, `href="${SITE_ORIGIN}/`);
    return `<h3>${esc(page.path === '/' ? 'Home page' : page.title)} <small>(${SITE_ORIGIN}${esc(page.path)})</small></h3>\n<div class="site-page">\n${body}\n</div>`;
  });
  return `<section class="doc appendix-site" id="doc-website-as-published">
<h2>Appendix: the website as published</h2>
<p>The text of every page of ${SITE_ORIGIN}, generated from the same source that builds the live site, so it cannot drift from it. Greyed italic text in square brackets is a placeholder: something that does not exist yet, or a legal document awaiting counsel. Layout and styling are simplified here; wording is exact.</p>
${blocks.join('\n')}
</section>`;
}

export function buildCounselPack(
  repoRoot: string,
  options: PackOptions,
): { html: string; css: string } {
  const legalDir = join(repoRoot, 'docs', 'legal');
  const absOf = (doc: string): string => resolve(legalDir, doc);
  const byAbs = new Map(PACK_DOCS.map((d) => [absOf(d), d]));
  const sections: string[] = [];
  const toc: string[] = [];
  let n = 0;
  for (const part of PACK_PARTS) {
    const items: string[] = [];
    sections.push(`<div class="part"><h2>${esc(part.title)}</h2><p>${esc(part.intro)}</p></div>`);
    for (const doc of part.docs) {
      n++;
      const source = readFileSync(absOf(doc), 'utf8');
      const title = titleOf(source, doc);
      const id = idOf(doc);
      items.push(`<li value="${String(n)}"><a href="#${id}">${esc(title)}</a></li>`);
      const body = renderMarkdown(source.replace(/^#\s+.+\n/, ''), {
        baseLevel: 3,
        rewriteLink: (target) => {
          const path = target.split('#')[0] ?? '';
          const hit = byAbs.get(resolve(dirname(absOf(doc)), path));
          return hit ? `#${idOf(hit)}` : undefined;
        },
      });
      sections.push(
        `<section class="doc" id="${id}">\n<h2>${esc(String(n))}. ${esc(title)}</h2>\n${body}\n</section>`,
      );
    }
    toc.push(`<h3>${esc(part.title)}</h3>\n<ol>\n${items.join('\n')}\n</ol>`);
  }
  toc.push(
    `<h3>Part 6. Appendix: the website as published</h3>\n<ol>\n<li value="${String(n + 1)}"><a href="#doc-website-as-published">The website as published (all 16 pages)</a></li>\n</ol>`,
  );
  sections.push(websiteAppendix(repoRoot));
  const head = options.inlineCss
    ? `<style>${PACK_CSS}</style>`
    : '<link rel="stylesheet" href="counsel.css">';
  const robots = options.noindex
    ? '\n  <meta name="robots" content="noindex, nofollow, noarchive">'
    : '';
  const raw = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">${robots}
  <title>BAAL: pack for counsel</title>
  ${head}
</head>
<body>
<main>
<div class="cover">
<h1>BAAL<br>Pack for counsel</h1>
<p class="sub">Detailed edition: facts, drafts for markup, and questions</p>
<dl>
<dt>Prepared for</dt><dd>The lawyer engaged by the founder</dd>
<dt>Company</dt><dd>Baalvion Industries Private Limited (CIN U43121OD2025PTC048479), India</dd>
<dt>Founder contact</dt><dd>founder@baalvion.com</dd>
<dt>Version</dt><dd>${esc(options.generatedOn)}, generated from the project repository</dd>
<dt>Website</dt><dd>${SITE_ORIGIN}</dd>
<dt>Confidential</dt><dd>Prepared for legal review. Not for onward circulation without the founder's consent.</dd>
</dl>
<div class="banner"><strong>Drafts and questions only. Nothing here is approved, published or legal advice.</strong> BAAL does not exist: no token, no sale, no pool, no trading. Highlighted text such as <mark class="lawyer">LAWYER: …</mark> marks a decision or fact for counsel. Start with item 1, the brief.</div>
</div>
<div class="toc">
<h2>Contents</h2>
${toc.join('\n')}
</div>
${sections.join('\n')}
</main>
</body>
</html>
`;
  return { html: protectEmails(raw), css: PACK_CSS };
}

export function packRelativePaths(repoRoot: string): string[] {
  return PACK_DOCS.map((d) => relative(repoRoot, resolve(repoRoot, 'docs', 'legal', d)));
}
