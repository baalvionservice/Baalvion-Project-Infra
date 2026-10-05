import assert from 'node:assert/strict';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { loadAllocation } from '../token/src/allocation.ts';
import { REPO_ROOT } from '../token/src/guards.ts';
import { parseApprovedDoc, loadApprovedLegal } from '../website/src/approved-legal.ts';
import { buildCounselPack, PACK_DOCS, PACK_PARTS } from '../website/src/counsel-pack.ts';
import { buildSite } from '../website/src/site.ts';

const doc = loadAllocation(join(REPO_ROOT, 'token', 'allocation.json'));
const good =
  '---\ntitle: Privacy Policy\napproved-by: Example & Partners LLP\napproved-on: 2026-10-12\n---\n# Privacy Policy\n\n## 1. Who we are\n\nText with <b>html</b> and a [link](https://example.com).\n';
const filesOf = (approved: ReturnType<typeof parseApprovedDoc>[]): Map<string, string> =>
  new Map(
    buildSite(doc, { siteUrl: 'https://example.org', approved }).map((f) => [f.file, f.html]),
  );

describe('lawyer-approved legal pages', () => {
  it('publishes nothing by default: no approved files exist in the repository', () => {
    assert.deepEqual(loadApprovedLegal(REPO_ROOT), []);
    const files = filesOf([]);
    assert.ok(!files.has('privacy/index.html'));
    assert.match(files.get('legal/index.html') ?? '', /data-placeholder="privacy-policy"/);
    assert.match(files.get('legal/index.html') ?? '', /data-placeholder="terms-of-use"/);
  });

  it('refuses an unknown file name, missing approver, bad date, or a draft marker', () => {
    assert.throws(() => parseApprovedDoc('cookies.md', good), /unknown page/);
    assert.throws(
      () =>
        parseApprovedDoc('privacy.md', good.replace('approved-by: Example & Partners LLP\n', '')),
      /approved-by/,
    );
    assert.throws(
      () => parseApprovedDoc('privacy.md', good.replace('2026-10-12', '12 Oct 2026')),
      /approved-on/,
    );
    assert.throws(
      () =>
        parseApprovedDoc('privacy.md', good.replace('Text with', 'Text [[LAWYER: confirm]] with')),
      /draft marker/,
    );
    assert.throws(
      () => parseApprovedDoc('privacy.md', good.replace('Text with', 'DRAFT text with')),
      /draft marker/,
    );
    assert.throws(() => parseApprovedDoc('privacy.md', '# no front matter\n\ntext'), /title/);
  });

  it('publishes a complete approved page, links it from the legal page and the footer, and escapes HTML', () => {
    const approved = parseApprovedDoc('privacy.md', good);
    const files = filesOf([approved]);
    const page = files.get('privacy/index.html') ?? '';
    assert.match(page, /Approved by Example &amp; Partners LLP on 2026-10-12/);
    assert.match(page, /<h2>1\. Who we are<\/h2>/);
    assert.doesNotMatch(page, /<b>html<\/b>/);
    assert.match(page, /&lt;b&gt;html&lt;\/b&gt;/);
    assert.match(
      files.get('legal/index.html') ?? '',
      /<a href="\/privacy">Privacy policy<\/a> \(approved 2026-10-12\)/,
    );
    assert.match(files.get('index.html') ?? '', /href="\/privacy"/);
    assert.match(files.get('sitemap.xml') ?? '', /https:\/\/example\.org\/privacy\//);
    assert.match(files.get('legal/index.html') ?? '', /data-placeholder="terms-of-use"/);
  });
});

describe('counsel pack', () => {
  const pack = buildCounselPack(REPO_ROOT, {
    inlineCss: true,
    noindex: true,
    generatedOn: '2026-10-05',
  });

  it('contains every document, is noindex, and has no script', () => {
    for (const d of PACK_DOCS) assert.ok(pack.html.includes(`id="doc-`), d);
    assert.equal((pack.html.match(/<section class="doc"/g) ?? []).length, PACK_DOCS.length);
    assert.match(pack.html, /<meta name="robots" content="noindex, nofollow, noarchive">/);
    assert.doesNotMatch(pack.html, /<script/i);
    assert.match(pack.html, /Drafts and questions only/);
  });

  it('highlights lawyer decision points and every internal link resolves', () => {
    assert.ok((pack.html.match(/<mark class="lawyer">/g) ?? []).length > 20);
    const ids = new Set([...pack.html.matchAll(/id="(doc-[a-z0-9-]+)"/g)].map((m) => m[1]));
    for (const m of pack.html.matchAll(/href="#(doc-[a-z0-9-]+)"/g))
      assert.ok(ids.has(m[1]), String(m[1]));
  });

  it('the website variant uses an external stylesheet (the site CSP forbids inline styles)', () => {
    const site = buildCounselPack(REPO_ROOT, {
      inlineCss: false,
      noindex: true,
      generatedOn: '2026-10-05',
    });
    assert.doesNotMatch(site.html, /<style/i);
    assert.match(site.html, /<link rel="stylesheet" href="counsel\.css">/);
  });

  it('claims nothing is approved and never states a price, listing or sale as fact', () => {
    assert.doesNotMatch(
      pack.html,
      /\bBAAL (is|has been|was) (now )?(live|trading|listed|audited)\b/i,
    );
  });

  it('is grouped into parts, has a cover, page numbering for print, and every part has documents', () => {
    assert.equal(PACK_PARTS.length, 5);
    for (const part of PACK_PARTS) assert.ok(part.docs.length > 0, part.title);
    assert.match(pack.html, /class="cover"/);
    assert.match(pack.html, /counter\(page\)/);
    assert.match(pack.html, /Part 2\. Documents to mark up/);
    assert.match(pack.html, /Part 6\. Appendix: the website as published/);
  });

  it('includes every live website page as published, with links made absolute and placeholders visible', () => {
    const start = pack.html.indexOf('id="doc-website-as-published"');
    assert.ok(start > 0);
    const appendix = pack.html.slice(start);
    for (const title of [
      'Home page',
      'Tokenomics',
      'Vesting',
      'Security',
      'Verify',
      'Risks',
      'Legal notices',
      'Contact',
      'FAQ',
    ]) {
      assert.ok(appendix.includes(title), title);
    }
    assert.match(appendix, /data-placeholder="mint-address"/);
    assert.doesNotMatch(appendix, /href="\/[a-z]/);
    assert.match(appendix, /href="https:\/\/baal\.baalvion\.com\/risks"/);
  });

  it('every document the brief refers to by title is in the pack', () => {
    for (const title of [
      'Privacy Policy',
      'Terms of Use',
      'Waitlist consent text',
      'Restricted jurisdictions',
      'Issuer and legal structure',
      'Website claims review',
      'Marketing claims review',
      'Risk disclosure',
      'Jurisdiction questions',
      'Liquidity and launch questions',
      'Legal counsel checklist',
    ]) {
      assert.ok(pack.html.includes(title), title);
    }
  });
});
