// Reads a web server access log and counts the visits of search and AI crawlers. Runs in the
// browser, so the log never leaves the visitor's computer.

export type Kind = 'search' | 'ai-search' | 'ai-user' | 'training';

// Matched against the user agent. A visitor can write any user agent, so these are claims.
export const BOTS: { token: string; who: string; kind: Kind }[] = [
  { token: 'Googlebot', who: 'Google Search', kind: 'search' },
  { token: 'bingbot', who: 'Bing', kind: 'search' },
  { token: 'OAI-SearchBot', who: 'ChatGPT search', kind: 'ai-search' },
  { token: 'Claude-SearchBot', who: 'Claude search', kind: 'ai-search' },
  { token: 'PerplexityBot', who: 'Perplexity', kind: 'ai-search' },
  { token: 'ChatGPT-User', who: 'ChatGPT, fetching for a person', kind: 'ai-user' },
  { token: 'Claude-User', who: 'Claude, fetching for a person', kind: 'ai-user' },
  { token: 'Perplexity-User', who: 'Perplexity, fetching for a person', kind: 'ai-user' },
  { token: 'GPTBot', who: 'OpenAI training', kind: 'training' },
  { token: 'ClaudeBot', who: 'Anthropic training', kind: 'training' },
];

export interface BotRow { token: string; who: string; kind: Kind; visits: number; failed: number; last: string | null; pages: [string, number][] }
export interface LogSummary { lines: number; understood: number; bots: BotRow[] }

// Common and combined log formats (nginx, Apache): [time] "METHOD /path HTTP/x" status … "agent"
const LINE = /\[([^\]]+)\] "(?:[A-Z]+) (\S+)[^"]*" (\d{3}) .*"([^"]*)"\s*$/;

export function summarise(text: string): LogSummary {
  const found = new Map<string, { visits: number; failed: number; last: string | null; pages: Map<string, number> }>();
  let lines = 0;
  let understood = 0;
  for (const line of text.split('\n')) {
    if (!line.trim()) continue;
    lines += 1;
    const match = LINE.exec(line);
    if (!match) continue;
    understood += 1;
    const [, time, path, status, agent] = match as unknown as [string, string, string, string, string];
    const lower = agent.toLowerCase();
    const bot = BOTS.find((b) => lower.includes(b.token.toLowerCase()));
    if (!bot) continue;
    const row = found.get(bot.token) ?? { visits: 0, failed: 0, last: null, pages: new Map<string, number>() };
    row.visits += 1;
    if (Number(status) >= 400) row.failed += 1;
    row.last = time;
    row.pages.set(path, (row.pages.get(path) ?? 0) + 1);
    found.set(bot.token, row);
  }
  const bots = BOTS.map((b) => {
    const row = found.get(b.token);
    return {
      ...b, visits: row?.visits ?? 0, failed: row?.failed ?? 0, last: row?.last ?? null,
      pages: [...(row?.pages ?? [])].sort((a, c) => c[1] - a[1]).slice(0, 50),
    };
  });
  return { lines, understood, bots };
}
