import type { TrendItem } from '@/lib/api';
import { short } from '@/lib/format';

export interface TrendFact { label: string; text: string }

const median = (n: number[]) => { const s = [...n].sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : 0; };
const mins = (s: number) => (s >= 3600 ? `${Math.floor(s / 3600)} h ${Math.round((s % 3600) / 60)} min` : s >= 60 ? `${Math.round(s / 60)} min` : `${s} sec`);

/** Plain facts worked out from the list itself, so each country's page says something different. Nothing here is estimated or invented. */
export function trendFacts(country: string, items: TrendItem[], now = Date.now()): { intro: string; facts: TrendFact[] } | null {
  if (items.length < 5) return null;
  const top = items[0];
  const facts: TrendFact[] = [{ label: 'Number one', text: `“${top.title}” by ${top.channel}, with ${short(top.views)} views.` }];

  const fast = items.filter((v) => v.views_per_hour).sort((a, b) => (b.views_per_hour ?? 0) - (a.views_per_hour ?? 0))[0];
  if (fast) facts.push({ label: 'Gaining fastest', text: `“${fast.title}” by ${fast.channel}, at about ${short(fast.views_per_hour)} views an hour on average${fast.rank > 1 ? `, and it is number ${fast.rank} on the list` : ''}.` });

  const byChannel = new Map<string, number>();
  for (const v of items) byChannel.set(v.channel, (byChannel.get(v.channel) ?? 0) + 1);
  const [chan, count] = [...byChannel.entries()].sort((a, b) => b[1] - a[1])[0];
  if (count > 1) facts.push({ label: 'Most listed channel', text: `${chan} has ${count} of the ${items.length} videos.` });

  const timed = items.filter((v) => v.seconds);
  if (timed.length >= 5) {
    const shorts = timed.filter((v) => (v.seconds ?? 0) <= 60).length;
    facts.push({ label: 'Length', text: `The middle video runs ${mins(median(timed.map((v) => v.seconds ?? 0)))}; ${shorts === 0 ? 'none of them is a Short' : `${shorts} of ${timed.length} are 60 seconds or less`}.` });
  }

  const dated = items.filter((v) => v.published);
  if (dated.length >= 5) {
    const fresh = dated.filter((v) => now - Date.parse(v.published as string) <= 24 * 3_600_000).length;
    const ageDays = median(dated.map((v) => Math.max(0, (now - Date.parse(v.published as string)) / 86_400_000)));
    facts.push({ label: 'How new', text: `${fresh} of ${dated.length} were posted in the last 24 hours; the middle video is ${ageDays < 1 ? 'under a day' : `${Math.round(ageDays)} ${Math.round(ageDays) === 1 ? 'day' : 'days'}`} old.` });
  }

  const tags = new Map<string, number>();
  for (const v of items) for (const h of new Set(v.hashtags.map((x) => x.toLowerCase()))) tags.set(h, (tags.get(h) ?? 0) + 1);
  const topTag = [...tags.entries()].sort((a, b) => b[1] - a[1])[0];
  if (topTag && topTag[1] > 1) facts.push({ label: 'Most used hashtag', text: `#${topTag[0]}, on ${topTag[1]} videos.` });

  const total = items.reduce((n, v) => n + v.views, 0);
  const intro = `Right now the ${items.length} videos on YouTube’s most-popular list for ${country} have ${short(total)} views between them. ${!fast ? `${top.channel} is at number one.` : fast.id !== top.id ? `${top.channel} is at number one, while ${fast.channel} is gaining views fastest.` : `${top.channel} is at number one and is also gaining views fastest.`}`;
  return { intro, facts };
}
