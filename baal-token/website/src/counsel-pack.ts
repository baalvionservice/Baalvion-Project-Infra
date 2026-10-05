import { readFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { esc } from './render.ts';
import { protectEmails, renderMarkdown } from './markdown.ts';

/** The documents in the counsel pack, in reading order (paths relative to docs/legal). */
export const PACK_DOCS: readonly string[] = [
  'LAWYER-BRIEF.md',
  'drafts/privacy-policy.md',
  'drafts/terms-of-use.md',
  'drafts/waitlist-consent.md',
  'drafts/restricted-jurisdictions.md',
  'drafts/issuer-and-legal-structure.md',
  'website-claims-review.md',
  'marketing-claims-review.md',
  'token-purpose.md',
  'tokenomics-disclosure.md',
  'risk-disclosure.md',
  'sale-and-booking-position.md',
  'jurisdiction-questions.md',
  'liquidity-and-launch-questions.md',
  'legal-counsel-checklist.md',
  '../03-tokenomics/schedule-options.md',
  '../audit/authority-matrix.md',
];

export const PACK_CSS = `
:root { color-scheme: light; }
* { box-sizing: border-box; }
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
section.doc { margin-top: 56px; }
.banner { border: 2px solid #b00020; padding: 12px 16px; margin: 16px 0 24px; background: #fff5f5; }
.toc li { margin: 4px 0; }
a { color: #0b4fb3; }
@media print { section.doc { break-before: page; } mark.lawyer { background: #ffe97a; -webkit-print-color-adjust: exact; print-color-adjust: exact; } a { color: inherit; text-decoration: none; } }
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

export function buildCounselPack(
  repoRoot: string,
  options: PackOptions,
): { html: string; css: string } {
  const legalDir = join(repoRoot, 'docs', 'legal');
  const absOf = (doc: string): string => resolve(legalDir, doc);
  const byAbs = new Map(PACK_DOCS.map((d) => [absOf(d), d]));
  const sections: string[] = [];
  const toc: string[] = [];
  for (const doc of PACK_DOCS) {
    const source = readFileSync(absOf(doc), 'utf8');
    const title = titleOf(source, doc);
    const id = idOf(doc);
    toc.push(`<li><a href="#${id}">${esc(title)}</a></li>`);
    const body = renderMarkdown(source.replace(/^#\s+.+\n/, ''), {
      baseLevel: 3,
      rewriteLink: (target) => {
        const path = target.split('#')[0] ?? '';
        const hit = byAbs.get(resolve(dirname(absOf(doc)), path));
        return hit ? `#${idOf(hit)}` : undefined;
      },
    });
    sections.push(`<section class="doc" id="${id}">\n<h2>${esc(title)}</h2>\n${body}\n</section>`);
  }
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
<h1>BAAL: pack for counsel</h1>
<p>Baalvion Industries Private Limited. Generated ${esc(options.generatedOn)} from the project repository.</p>
<div class="banner"><strong>Drafts and questions only. Nothing here is approved, published or legal advice.</strong> BAAL does not exist: no token, no sale, no pool, no trading. Yellow highlights marked <mark class="lawyer">LAWYER: …</mark> are decisions or facts for counsel.</div>
<h2>Contents</h2>
<ol class="toc">
${toc.join('\n')}
</ol>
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
