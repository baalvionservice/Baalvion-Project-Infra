import { esc } from './render.ts';

/** A deliberately small Markdown renderer for legal text. Everything is escaped first; the only
 *  HTML it emits is the fixed set of tags below. No raw HTML in the input is ever passed through. */
export interface MarkdownOptions {
  /** Rewrites a relative link target (for example "other-doc.md"); return undefined to drop the link. */
  readonly rewriteLink?: (target: string) => string | undefined;
  /** First heading level to emit for "#" (default 1). */
  readonly baseLevel?: number;
}

const SAFE_URL = /^(https?:\/\/|mailto:|#|\/)/i;

function inline(text: string, options: MarkdownOptions): string {
  let out = esc(text);
  out = out.replace(/`([^`]+)`/g, '<code>$1</code>');
  out = out.replace(
    /\[\[([A-Z][A-Z/ ]*):\s*([^\]]*?)\s*\]\]/g,
    '<mark class="lawyer">$1: $2</mark>',
  );
  out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  out = out.replace(/(^|[\s(])\*([^*\s][^*]*?)\*(?=[\s).,;:]|$)/g, '$1<em>$2</em>');
  out = out.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_m, label: string, rawTarget: string) => {
    // esc() already ran, so the target is HTML-escaped; undo only &amp; for matching.
    const target = rawTarget.replace(/&amp;/g, '&');
    const rewritten = SAFE_URL.test(target) ? target : options.rewriteLink?.(target);
    if (rewritten === undefined || !SAFE_URL.test(rewritten)) return label;
    const external = /^https?:\/\//i.test(rewritten);
    return `<a href="${esc(rewritten)}"${external ? ' rel="noopener noreferrer"' : ''}>${label}</a>`;
  });
  return out;
}

function tableRow(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((c) => c.trim());
}

const isSeparator = (line: string): boolean =>
  /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(line);

export function renderMarkdown(source: string, options: MarkdownOptions = {}): string {
  const base = options.baseLevel ?? 1;
  const lines = source.replace(/\r\n/g, '\n').split('\n');
  const out: string[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i] ?? '';
    if (line.trim() === '') {
      i++;
      continue;
    }
    if (line.startsWith('```')) {
      const code: string[] = [];
      i++;
      while (i < lines.length && !(lines[i] ?? '').startsWith('```')) code.push(lines[i++] ?? '');
      i++;
      out.push(`<pre><code>${esc(code.join('\n'))}</code></pre>`);
      continue;
    }
    const heading = /^(#{1,4})\s+(.*)$/.exec(line);
    if (heading) {
      const level = Math.min(6, (heading[1] ?? '#').length + base - 1);
      out.push(`<h${String(level)}>${inline(heading[2] ?? '', options)}</h${String(level)}>`);
      i++;
      continue;
    }
    if (/^---+\s*$/.test(line)) {
      out.push('<hr>');
      i++;
      continue;
    }
    if (line.startsWith('>')) {
      const quote: string[] = [];
      while (i < lines.length && (lines[i] ?? '').startsWith('>'))
        quote.push((lines[i++] ?? '').replace(/^>\s?/, ''));
      out.push(`<blockquote>${inline(quote.join(' '), options)}</blockquote>`);
      continue;
    }
    if (line.includes('|') && isSeparator(lines[i + 1] ?? '')) {
      const head = tableRow(line);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && (lines[i] ?? '').includes('|') && (lines[i] ?? '').trim() !== '')
        rows.push(tableRow(lines[i++] ?? ''));
      const th = head.map((c) => `<th>${inline(c, options)}</th>`).join('');
      const body = rows
        .map((r) => `<tr>${r.map((c) => `<td>${inline(c, options)}</td>`).join('')}</tr>`)
        .join('');
      out.push(
        `<div class="table-wrap"><table><thead><tr>${th}</tr></thead><tbody>${body}</tbody></table></div>`,
      );
      continue;
    }
    const bullet = /^\s*[-*]\s+(.*)$/.exec(line);
    const numbered = /^\s*\d+[.)]\s+(.*)$/.exec(line);
    if (bullet || numbered) {
      const ordered = !bullet;
      const items: string[] = [];
      while (i < lines.length) {
        const cur = lines[i] ?? '';
        const m = ordered ? /^\s*\d+[.)]\s+(.*)$/.exec(cur) : /^\s*[-*]\s+(.*)$/.exec(cur);
        if (!m) break;
        let text = m[1] ?? '';
        text = text.replace(/^\[ \]\s+/, '☐ ').replace(/^\[x\]\s+/i, '☑ ');
        items.push(`<li>${inline(text, options)}</li>`);
        i++;
      }
      out.push(`<${ordered ? 'ol' : 'ul'}>${items.join('')}</${ordered ? 'ol' : 'ul'}>`);
      continue;
    }
    const para: string[] = [];
    while (
      i < lines.length &&
      (lines[i] ?? '').trim() !== '' &&
      !/^(#{1,4}\s|```|>|---+\s*$)/.test(lines[i] ?? '') &&
      !/^\s*([-*]|\d+[.)])\s+/.test(lines[i] ?? '')
    ) {
      if ((lines[i] ?? '').includes('|') && isSeparator(lines[i + 1] ?? '')) break;
      para.push(lines[i++] ?? '');
    }
    if (para.length === 0) {
      para.push(lines[i++] ?? '');
    }
    out.push(`<p>${inline(para.join(' '), options)}</p>`);
  }
  return out.join('\n');
}

/** Cloudflare rewrites plain email addresses into a script-decoded stub, which the site's strict CSP
 *  blocks (a console error). Wrapping them in email_off comments tells Cloudflare to leave them alone.
 *  Addresses inside attributes (for example a mailto: link target) are not touched. */
export function protectEmails(html: string): string {
  return html.replace(
    /(?<![:"'\w.@-])([A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,})(?![\w@-])/g,
    '<!--email_off-->$1<!--/email_off-->',
  );
}
