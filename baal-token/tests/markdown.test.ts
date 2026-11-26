import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { protectEmails, renderMarkdown } from '../website/src/markdown.ts';

describe('markdown renderer for legal text', () => {
  it('escapes raw HTML and script, never passing it through', () => {
    const html = renderMarkdown(
      '# Title <img src=x onerror=alert(1)>\n\n<script>alert(1)</script> text',
    );
    assert.doesNotMatch(html, /<script|<img/);
    assert.match(html, /&lt;script&gt;/);
  });

  it('only allows http, mailto, anchor and root-relative links; drops javascript: links', () => {
    const html = renderMarkdown(
      '[a](https://example.com) [b](javascript:alert(1)) [c](mailto:x@y.z) [d](other.md)',
    );
    assert.match(html, /<a href="https:\/\/example.com" rel="noopener noreferrer">a<\/a>/);
    assert.doesNotMatch(html, /javascript:/);
    assert.match(html, /<a href="mailto:x@y.z">c<\/a>/);
    assert.doesNotMatch(html, /href="other.md"/);
  });

  it('rewrites relative links only through the supplied function', () => {
    const html = renderMarkdown('[d](other.md)', {
      rewriteLink: (t) => (t === 'other.md' ? '#other' : undefined),
    });
    assert.match(html, /<a href="#other">d<\/a>/);
  });

  it('renders headings, lists, tables, code and highlights lawyer decision markers', () => {
    const md =
      '## Head\n\n- one\n- two\n\n1. first\n2. second\n\n| A | B |\n| --- | --- |\n| 1 | 2 |\n\n`code` and **bold** [[LAWYER: confirm governing law]]\n\n- [ ] open\n- [x] done';
    const html = renderMarkdown(md);
    assert.match(html, /<h2>Head<\/h2>/);
    assert.match(html, /<ul><li>one<\/li><li>two<\/li><\/ul>/);
    assert.match(html, /<ol><li>first<\/li><li>second<\/li><\/ol>/);
    assert.match(html, /<th>A<\/th><th>B<\/th>/);
    assert.match(html, /<td>1<\/td><td>2<\/td>/);
    assert.match(html, /<code>code<\/code>/);
    assert.match(html, /<mark class="lawyer">LAWYER: confirm governing law<\/mark>/);
    assert.match(
      renderMarkdown('[[LAWYER/ENGINEERING: confirm region]] [[ENGINEERING: retention]]'),
      /<mark class="lawyer">LAWYER\/ENGINEERING: confirm region<\/mark> <mark class="lawyer">ENGINEERING: retention<\/mark>/,
    );
    assert.match(html, /☐ open/);
    assert.match(html, /☑ done/);
  });

  it('does not break on an empty document or stray pipes', () => {
    assert.equal(renderMarkdown(''), '');
    assert.match(renderMarkdown('a | b | c'), /<p>a \| b \| c<\/p>/);
  });

  it('shields plain email addresses from Cloudflare but leaves mailto link targets alone', () => {
    const html = protectEmails(
      '<p>Write to founder@baalvion.com or <a href="mailto:a@b.co">a@b.co</a></p>',
    );
    assert.match(html, /<!--email_off-->founder@baalvion\.com<!--\/email_off-->/);
    assert.match(html, /href="mailto:a@b\.co"/);
    assert.equal((html.match(/email_off-->/g) ?? []).length, 4);
  });
});
