import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { esc } from './render.ts';
import { protectEmails, renderMarkdown } from './markdown.ts';

/** Lawyer-approved legal pages. A page appears on the site only when its file carries the approver
 *  and the approval date, and contains no draft markers. A file that does not meet this fails the build. */
export const APPROVED_PAGES: Readonly<Record<string, { path: string; label: string }>> = {
  privacy: { path: '/privacy', label: 'Privacy policy' },
  terms: { path: '/terms', label: 'Terms of use' },
  'restricted-jurisdictions': {
    path: '/restricted-jurisdictions',
    label: 'Restricted jurisdictions',
  },
  issuer: { path: '/issuer', label: 'BAAL issuer and legal structure' },
};

export interface ApprovedDoc {
  readonly key: string;
  readonly path: string;
  readonly label: string;
  readonly title: string;
  readonly approvedBy: string;
  readonly approvedOn: string;
  readonly bodyHtml: string;
}

function frontMatter(text: string): { meta: Record<string, string>; body: string } {
  const m = /^---\n([\s\S]*?)\n---\n?([\s\S]*)$/.exec(text.replace(/\r\n/g, '\n'));
  if (!m) return { meta: {}, body: text };
  const meta: Record<string, string> = {};
  for (const line of (m[1] ?? '').split('\n')) {
    const kv = /^([a-z-]+):\s*(.*)$/.exec(line.trim());
    if (kv) meta[kv[1] ?? ''] = (kv[2] ?? '').trim();
  }
  return { meta, body: m[2] ?? '' };
}

export function parseApprovedDoc(fileName: string, text: string): ApprovedDoc {
  const key = fileName.replace(/\.md$/, '');
  const spec = APPROVED_PAGES[key];
  if (!spec)
    throw new Error(
      `website/legal/approved/${fileName}: unknown page (allowed: ${Object.keys(APPROVED_PAGES).join(', ')})`,
    );
  const { meta, body } = frontMatter(text);
  const fail = (why: string): never => {
    throw new Error(`website/legal/approved/${fileName}: ${why}`);
  };
  if (!meta.title) fail('missing "title:" in the front matter');
  if (!meta['approved-by'])
    fail('missing "approved-by:" (the lawyer or firm that approved this text)');
  if (!meta['approved-on'] || !/^\d{4}-\d{2}-\d{2}$/.test(meta['approved-on']))
    fail('"approved-on:" must be a date like 2026-10-12');
  if (/\[\[[A-Z][A-Z/ ]*:|\bDRAFT\b/i.test(body))
    fail(
      'still contains a draft marker ([[LAWYER: ...]], any [[LABEL: ...]] or DRAFT); publish only final approved text',
    );
  return {
    key,
    path: spec.path,
    label: spec.label,
    title: meta.title ?? spec.label,
    approvedBy: meta['approved-by'] ?? '',
    approvedOn: meta['approved-on'] ?? '',
    bodyHtml: protectEmails(renderMarkdown(body.replace(/^#\s+.+\n/, ''), { baseLevel: 1 })),
  };
}

export function loadApprovedLegal(repoRoot: string): ApprovedDoc[] {
  const dir = join(repoRoot, 'website', 'legal', 'approved');
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => f.endsWith('.md') && f !== 'README.md')
    .sort()
    .map((f) => parseApprovedDoc(f, readFileSync(join(dir, f), 'utf8')));
}

export function approvedPageBody(doc: ApprovedDoc): string {
  return `<h1>${esc(doc.title)}</h1>
<div class="notice" role="note"><p>Approved by ${esc(doc.approvedBy)} on ${esc(doc.approvedOn)}. BAAL does not exist yet and is not for sale.</p></div>
${doc.bodyHtml}`;
}
