/**
 * @file server/duty/text.ts
 * @description Turns tariff text that may hold HTML markup into plain text. The result is
 * only ever rendered as text, never as HTML. Scans characters rather than using a regex,
 * so no "<" or ">" survives, whatever the input.
 */
export function stripTags(input: unknown): string {
  const s = String(input ?? '');
  let out = '';
  let inTag = false;
  for (const ch of s) {
    if (ch === '<') inTag = true;
    else if (ch === '>') inTag = false;
    else if (!inTag) out += ch;
  }
  return out;
}
