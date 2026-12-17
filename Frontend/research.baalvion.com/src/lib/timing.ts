// When things were posted, in the reader's own time, plus the speed-window and gap readings.
// Every sentence is built from counts the service returned; nothing here promises views.
// Kept free of imports so the node test runner can load it directly.
const short = (n: number | null | undefined) =>
  n === null || n === undefined ? '—' : n >= 1e9 ? `${(n / 1e9).toFixed(1)}B` : n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${Math.round(n / 1e3)}K` : String(n);

export interface PullingVideo { id: string; title: string; channel: string; channel_id?: string; subs: number | null; views: number; published: string; country?: string | null; views_per_hour: number }
export interface SpeedWindow { state: 'not_enough' | 'open' | 'crowded' | 'quiet'; uploads_7d: number; uploads_8_to_30d?: number; usual_views_per_hour?: number; pulling: PullingVideo[]; note?: string }
export interface ChannelPattern {
  channel: string; country: string | null; subs: number | null; enough: boolean; note?: string; sample: number; span_days: number; per_week: number;
  days_utc: { day: number; videos: number }[]; hours_utc: { hour: number; videos: number }[]; best_hours_utc?: { hour: number; videos: number }[];
  shorts_share: number; long: { count: number; median_minutes: number | null; median_views: number };
  shapes?: { label: string; times: number; videos: number }[];
}

// One main time zone per country (large countries have several, so the label says which). Used only to show a clock time.
const ZONES: Record<string, [string, string]> = {
  IN: ['Asia/Kolkata', 'India'], US: ['America/New_York', 'the US (Eastern time)'], GB: ['Europe/London', 'the UK'], CA: ['America/Toronto', 'Canada (Eastern time)'],
  AU: ['Australia/Sydney', 'Australia (Sydney time)'], DE: ['Europe/Berlin', 'Germany'], FR: ['Europe/Paris', 'France'], ES: ['Europe/Madrid', 'Spain'], IT: ['Europe/Rome', 'Italy'],
  BR: ['America/Sao_Paulo', 'Brazil'], MX: ['America/Mexico_City', 'Mexico'], AR: ['America/Argentina/Buenos_Aires', 'Argentina'], ID: ['Asia/Jakarta', 'Indonesia'],
  PH: ['Asia/Manila', 'the Philippines'], VN: ['Asia/Ho_Chi_Minh', 'Vietnam'], TH: ['Asia/Bangkok', 'Thailand'], MY: ['Asia/Kuala_Lumpur', 'Malaysia'], SG: ['Asia/Singapore', 'Singapore'],
  PK: ['Asia/Karachi', 'Pakistan'], BD: ['Asia/Dhaka', 'Bangladesh'], NG: ['Africa/Lagos', 'Nigeria'], ZA: ['Africa/Johannesburg', 'South Africa'], EG: ['Africa/Cairo', 'Egypt'],
  SA: ['Asia/Riyadh', 'Saudi Arabia'], AE: ['Asia/Dubai', 'the UAE'], TR: ['Europe/Istanbul', 'Turkey'], RU: ['Europe/Moscow', 'Russia (Moscow time)'], JP: ['Asia/Tokyo', 'Japan'],
  KR: ['Asia/Seoul', 'South Korea'], NZ: ['Pacific/Auckland', 'New Zealand'],
};
const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export const viewerZone = (): string => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'; } catch { return 'UTC'; } };
export const zoneOf = (country?: string | null) => (country && ZONES[country]) || null;

/** Minutes a zone is ahead of UTC at a moment (handles daylight saving). */
export function zoneOffsetMinutes(tz: string, at: number): number {
  const p: Record<string, number> = {};
  for (const x of new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' }).formatToParts(new Date(at))) p[x.type] = Number(x.value);
  return Math.round((Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - Math.floor(at / 1000) * 1000) / 60000);
}
const clock = (h: number, m: number) => `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
const partOfDay = (h: number) => (h >= 5 && h < 12 ? 'morning' : h >= 12 && h < 17 ? 'afternoon' : h >= 17 && h < 21 ? 'evening' : 'night');

/** A moment as "Tue 9:00 AM" in a zone, plus the part of the day. */
export function stamp(at: number, tz: string) {
  const local = new Date(at + zoneOffsetMinutes(tz, at) * 60000);
  const h = local.getUTCHours(); const m = local.getUTCMinutes();
  return { text: `${DAY_NAMES[local.getUTCDay()]} ${clock(h, m)}`, part: partOfDay(h) };
}
/** A clock hour in UTC, shown in a zone. */
export function utcHourIn(hourUtc: number, tz: string, at: number) {
  const total = hourUtc * 60 + zoneOffsetMinutes(tz, at);
  const mins = ((total % 1440) + 1440) % 1440;
  return { text: clock(Math.floor(mins / 60), mins % 60) };
}

/** One plain line for a video: when it went out in its own country and in the reader's time. */
export function postedLine(video: { published?: string; country?: string | null }, tz: string): string {
  const at = Date.parse(video.published ?? '');
  if (!Number.isFinite(at)) return '';
  const yours = stamp(at, tz);
  const theirs = zoneOf(video.country);
  if (!theirs) return `Posted ${yours.text} your time (${yours.part}).`;
  const there = stamp(at, theirs[0]);
  return there.text === yours.text ? `Posted ${yours.text} (${yours.part}) in ${theirs[1]} and for you.` : `Posted ${there.text} (${there.part}) in ${theirs[1]} = ${yours.text} your time.`;
}

export const NUDGE = "Posting around then puts your video out when this country's viewers are most often online, as far as these winners show. It helps; it does not guarantee views.";

/** When the winners of a keyword posted (their country's time) and what that is on the reader's clock. Null without enough winners. */
export function bestTimeAdvice(times: { enough: boolean; local_offset_hours?: number | null; days?: { day: string }[]; hours?: { hour: number }[] } | undefined, region: string, tz: string, now: number) {
  const zone = zoneOf(region);
  if (!times || !times.enough || !zone || typeof times.local_offset_hours !== 'number' || !times.hours || !times.hours.length) return null;
  const off = times.local_offset_hours;
  const days = (times.days ?? []).map((x) => String(x.day).slice(0, 3)).join(' and ');
  const slots = times.hours.slice(0, 2).map((h) => {
    const utc = (h.hour - off + 24) % 24;
    return { theirs: clock(h.hour, 0), mine: utcHourIn(utc + ((((h.hour - off) % 1) + 1) % 1), tz, now).text };
  });
  return {
    lines: [`Winners in ${zone[1]} most often posted${days ? ` on ${days}` : ''} around ${slots.map((s) => s.theirs).join(' or ')} their time.`, `On your clock that is ${slots.map((s) => s.mine).join(' or ')}.`],
    nudge: NUDGE,
  };
}

/** A channel's posting pattern in plain sentences, with its usual hour in its own country's time and the reader's. */
export function patternLines(p: ChannelPattern, tz: string, now: number): string[] {
  if (!p.enough) return [p.note ?? 'Not enough videos to see a pattern.'];
  const lines: string[] = [`Posts about ${p.per_week} ${p.per_week === 1 ? 'video' : 'videos'} a week (${p.sample} videos over ${p.span_days} days).`];
  const hour = p.best_hours_utc && p.best_hours_utc.length ? p.best_hours_utc[0].hour : p.hours_utc[0].hour;
  const theirs = zoneOf(p.country);
  const days = (p.days_utc || []).map((x) => DAY_NAMES[x.day]).join(' and ');
  lines.push(`Mostly on ${days}${theirs ? `, around ${utcHourIn(hour, theirs[0], now).text} in ${theirs[1]}` : ''} = ${utcHourIn(hour, tz, now).text} your time.`);
  lines.push(`${100 - p.shorts_share}% long videos${p.long.median_minutes ? `, usually about ${p.long.median_minutes} min` : ''}; ${p.shorts_share}% Shorts.`);
  for (const s of (p.shapes || []).slice(0, 2)) lines.push(`${s.label}: ${s.times}× the middle views of its other videos (${s.videos} videos).`);
  return lines;
}

/** Phrases inside a keyword where small channels already win and few videos exist. Best first, at most five. */
export function gapPhrases(items: { phrase: string; videos: number; small_wins: number; median_views: number; opening: string }[] | undefined) {
  return (items ?? []).filter((i) => i.opening === 'open' && i.videos >= 3).sort((a, b) => b.small_wins - a.small_wins || b.median_views - a.median_views).slice(0, 5);
}

/** Is there a speed window? Plain words from the counts in the window, nothing added. */
export function windowView(w: SpeedWindow | undefined, tz: string) {
  if (!w) return null;
  if (w.state === 'not_enough') return { state: w.state, headline: 'Window: not enough to judge', lines: [w.note ?? ''], videos: [] as { id: string; title: string; line: string }[] };
  const n = w.uploads_7d;
  const newOnes = `${n} new ${n === 1 ? 'video' : 'videos'}`;
  const videos = (w.pulling || []).filter((v) => /^[\w-]{11}$/.test(String(v.id))).slice(0, 3).map((v) => ({ id: v.id, title: String(v.title).slice(0, 90), line: `${String(v.channel).slice(0, 40)} · ${short(v.views)} views. ${postedLine(v, tz)}` }));
  if (w.state === 'open') return { state: w.state, headline: 'Speed window: open', videos, lines: [`Newer videos here are pulling at least 3× the views per hour of this keyword's usual video, and only ${newOnes} went out in the last 7 days.`, `A video made in the next 2 to 3 days would be one of about ${n + 1} new ones this week.`] };
  if (w.state === 'crowded') return { state: w.state, headline: 'Strong pull, crowded week', videos, lines: [`Newer videos are pulling well, but ${newOnes} went out in the last 7 days.`, 'A narrower phrase below is a better place to be early.'] };
  return { state: w.state, headline: 'Speed window: quiet', videos: [], lines: [`No video from the last 7 days is pulling unusually well here (${newOnes} went out).`] };
}
