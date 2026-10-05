import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { REPO_ROOT } from '../token/src/guards.ts';

// Word (.docx) copies of the lawyer documents, for tracked-changes markup. Needs pandoc on the PATH or
// PANDOC=/path/to/pandoc. Decision markers [[LABEL: text]] become yellow highlights; links to repository
// files are reduced to their text (they mean nothing outside the repository).
const FILES: readonly (readonly [string, string])[] = [
  ['00-Brief-for-counsel', 'LAWYER-BRIEF.md'],
  ['01-Glossary', 'glossary-for-counsel.md'],
  ['02-Facts-sheet', 'facts-sheet.md'],
  ['10-Privacy-Policy-DRAFT', 'drafts/privacy-policy.md'],
  ['11-Terms-of-Use-DRAFT', 'drafts/terms-of-use.md'],
  ['12-Waitlist-consent-DRAFT', 'drafts/waitlist-consent.md'],
  ['13-Restricted-jurisdictions-OPTIONS', 'drafts/restricted-jurisdictions.md'],
  ['14-Issuer-and-legal-structure', 'drafts/issuer-and-legal-structure.md'],
  ['15-Risk-disclosure-DRAFT', 'risk-disclosure.md'],
  ['16-Website-claims-review', 'website-claims-review.md'],
  ['17-Marketing-claims-review', 'marketing-claims-review.md'],
  ['20-Token-purpose', 'token-purpose.md'],
  ['21-Tokenomics-disclosure', 'tokenomics-disclosure.md'],
  ['22-Position-on-sales-and-booking', 'sale-and-booking-position.md'],
  ['30-Jurisdiction-questions', 'jurisdiction-questions.md'],
  ['31-Liquidity-and-launch-questions', 'liquidity-and-launch-questions.md'],
  ['32-Counsel-checklist', 'legal-counsel-checklist.md'],
];

const { values } = parseArgs({ options: { out: { type: 'string' } } });
if (!values.out) throw new Error('usage: node scripts/build-lawyer-word.ts --out <dir>');
const out = resolve(values.out);
const pandoc = process.env.PANDOC ?? 'pandoc';
mkdirSync(out, { recursive: true });
const work = mkdtempSync(join(tmpdir(), 'baal-word-'));
try {
  for (const [name, file] of FILES) {
    const source = readFileSync(join(REPO_ROOT, 'docs', 'legal', file), 'utf8')
      .replace(/\[\[([A-Z][A-Z/ ]*):\s*([^\]]*?)\s*\]\]/g, '[**$1: $2**]{.mark}')
      .replace(/\[([^\]]+)\]\((?!https?:\/\/|mailto:)[^)]+\)/g, '$1');
    const md = join(work, `${name}.md`);
    writeFileSync(md, source);
    execFileSync(pandoc, [md, '-f', 'markdown', '-t', 'docx', '-o', join(out, `${name}.docx`)], {
      stdio: 'inherit',
    });
  }
  console.log(`wrote ${String(FILES.length)} Word files to ${out}`);
} finally {
  rmSync(work, { recursive: true, force: true });
}
