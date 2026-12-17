import type { SpeedWindow } from './timing';
// What the research service sends back. The browser talks only to this site (/api/research/…), which forwards to the service.
export interface RankedVideo {
  rank: number;
  id: string;
  title: string;
  channel: string;
  subs: number | null;
  views: number;
  seconds: number;
  times_channel_size: number | null;
  /** Views an hour since it was published. Absent on results saved before this existed. */
  views_per_hour?: number;
  /** What the same channel's other recent uploads of the same kind usually get, how many were used, and how many times that this video got. */
  published?: string;
  /** The channel’s own country, when it has set one. */
  country?: string | null;
  channel_id?: string;
  usual_views?: number;
  usual_from?: number;
  times_usual?: number;
}
export interface ScorePart { id: string; label: string; score: number | null; basis: string }
export interface Breakdown { parts: ScorePart[]; rating: 'excellent' | 'good' | 'moderate' | 'high_competition' | 'avoid' | 'unclear'; confidence: 'low' | 'medium' | 'high'; sample: { videos: number; long: number }; interest: { measured: boolean; ok: boolean; basis: string }; demand: { measured: boolean; note: string }; note: string }
export interface ModeSummary { count: number; median_views: number; median_seconds: number; small_wins: number; fresh: number }
export interface ExpansionItem { phrase: string; videos: number; median_views: number; small_wins: number; kind: 'long_tail' | 'question' | 'shorts' | 'related'; intent: 'learn' | 'compare' | 'buy' | 'news' | 'general'; opening: 'open' | 'mixed' | 'crowded' | 'thin' }
export interface Expansion { items: ExpansionItem[]; clusters: { name: string; phrases: string[] }[]; sample: number; note: string }
export interface HeatSide { sample: number; enough: boolean; confidence: 'none' | 'low' | 'medium' | 'high'; grid?: number[][] }
export interface Heatmap { long: HeatSide; shorts: HeatSide; days: string[]; local_offset_hours: number | null; note: string }
export interface ShortsReading {
  sample: number; enough: boolean; small_wins: number; opening: 'good' | 'possible' | 'hard' | 'thin'; median_views: number; median_seconds: number;
  median_views_per_hour: number; fresh_share: number; big_channel_share: number; note: string;
}
export interface ShortsExploration {
  mode: 'shorts'; cached: boolean; stale?: boolean; age_minutes: number; q: string; region: string; language: string; taken_at: string; results: number;
  reading: ShortsReading; tags: TagUse[]; related?: { phrase: string; videos: number; avg_views: number }[]; expansion: Expansion; heatmap: Heatmap; ranking: RankedVideo[]; note: string;
}
export interface VerdictCheck { id: string; ok: boolean; title: string; detail: string }
export interface Verdict { verdict: 'enter' | 'wait' | 'avoid' | 'unclear'; checks: VerdictCheck[]; note: string }
export interface TagUse { tag: string; videos: number; avg_views: number }
export interface Times {
  enough: boolean;
  local_offset_hours?: number | null;
  sample: number;
  note: string;
  days?: { day: string; videos: number }[];
  hours?: { hour: number; videos: number }[];
}
export interface Exploration {
  cached: boolean;
  age_minutes: number;
  q: string;
  region: string;
  language: string;
  taken_at: string;
  results: number;
  score: number;
  opening: 'good' | 'possible' | 'hard';
  small_wins: number;
  /** Absent on results saved before this existed. */
  verdict?: Verdict;
  breakdown?: Breakdown;
  /** Absent on results saved before this existed. */
  expansion?: Expansion;
  /** Absent on results saved before this existed. */
  heatmap?: Heatmap;
  modes?: { shorts: ModeSummary; long: ModeSummary };
  median_views: number;
  shorts_share: number;
  fresh_share: number;
  typical_minutes: number;
  tags: TagUse[];
  /** Phrases the winners also use for this topic, from their own titles and tags. Absent on results saved before this existed. */
  related?: { phrase: string; videos: number; avg_views: number }[];
  times: Times;
  /** Are newer videos pulling views while few were uploaded. Absent on results saved before this existed. */
  window?: SpeedWindow;
  ranking: RankedVideo[];
  note: string;
}
export interface TrendItem { rank: number; id: string; title: string; channel: string; views: number; hashtags: string[]; seconds?: number; published?: string; views_per_hour?: number }
export interface Trending {
  cached: boolean;
  region: string;
  taken_at: string;
  tags: TagUse[];
  items: TrendItem[];
  note: string;
}

export class ApiProblem extends Error {
  constructor(message: string, readonly status: number, readonly code: string) {
    super(message);
  }
}

async function unwrap<T>(res: Response): Promise<T> {
  let body: { success?: boolean; data?: T; error?: { code?: string; message?: string } } | null = null;
  try { body = await res.json(); } catch { /* not JSON */ }
  if (!res.ok || !body?.success) {
    throw new ApiProblem(body?.error?.message ?? 'Something went wrong. Please try again.', res.status, body?.error?.code ?? 'ERROR');
  }
  return body.data as T;
}

/** From the browser. */
export const explore = (q: string, region: string, language: string, signal?: AbortSignal) =>
  fetch(`/api/research/explore?${new URLSearchParams({ q, region, language })}`, { signal }).then((r) => unwrap<Exploration>(r));

export const exploreShorts = (q: string, region: string, language: string, signal?: AbortSignal) =>
  fetch(`/api/research/shorts?${new URLSearchParams({ q, region, language })}`, { signal }).then((r) => unwrap<ShortsExploration>(r));

export const joinWaitlist = (email: string, plan: string) =>
  fetch('/api/research/waitlist', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, plan, consent: true }) })
    .then((r) => unwrap<{ joined: boolean }>(r));

/** From the server, for pages that are built ahead and refreshed hourly. Returns null if the service is not reachable. */
export async function trendingOnServer(region: string, category = ''): Promise<Trending | null> {
  const base = process.env.BRAND_API_URL || 'http://localhost:3006';
  try {
    const res = await fetch(`${base}/api/v1/media/public/research/trending?${new URLSearchParams({ region, ...(category ? { category } : {}) })}`, {
      next: { revalidate: 600 },
      signal: AbortSignal.timeout(15_000),
    });
    return await unwrap<Trending>(res);
  } catch {
    return null;
  }
}

export interface PublicKit {
  handle: string; display_name: string; tagline: string | null; bio: string | null; country: string | null; languages: string[]; categories: string[];
  availability: 'open' | 'limited' | 'closed'; links: { label: string; url: string }[]; rates: { label: string; amount_minor: number; currency: string }[];
  past_work: { brand: string; note?: string; url?: string }[];
  stats: { channel: string; views_last_28_days: number; days_with_data: number; as_of: string | null; source: string }[]; notes: string[];
}
/** A creator's public media kit, or null when it does not exist or is not published. */
export async function kitOnServer(handle: string): Promise<PublicKit | null> {
  const base = process.env.BRAND_API_URL || 'http://localhost:3006';
  try {
    const res = await fetch(`${base}/api/v1/media/public/research/kits/${encodeURIComponent(handle)}`, { next: { revalidate: 60 }, signal: AbortSignal.timeout(15_000) });
    return await unwrap<PublicKit>(res);
  } catch { return null; }
}
export const sendKitEnquiry = (handle: string, body: Record<string, string>) =>
  fetch(`/api/research/kits/${encodeURIComponent(handle)}/enquiries`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    .then((r) => unwrap<{ sent: boolean; note: string }>(r));

export interface Offer {
  id: string; name: string; rank: number; highlights: string[]; recommended?: boolean;
  limits: { saved: number; tracked: number; connect: number; aiCredits: number; riskChecks: number; workspaces: number; seats: number; plannerItems: number; businessDeals: number };
  prices: { id: number; interval: 'month' | 'year'; currency: string; amount_minor: number; buyable: boolean }[];
}
export interface Offers { plans: Offer[]; payments_on: boolean; pass_providers?: string[] }
/** What can be bought, with prices staff have set. Null if the service is not reachable. */
export async function offersOnServer(): Promise<Offers | null> {
  const base = process.env.BRAND_API_URL || 'http://localhost:3006';
  try {
    const res = await fetch(`${base}/api/v1/media/public/research/plans`, { next: { revalidate: 300 }, signal: AbortSignal.timeout(10_000) });
    return await unwrap<Offers>(res);
  } catch { return null; }
}
export const offers = () => fetch('/api/research/plans').then((r) => unwrap<Offers>(r));

export interface WeeklyVideo { id: string; title: string; channel: string; published: string | null; views: number; gained: number; hours: number; per_hour: number; regions: string[]; seen_in: number }
export interface Weekly {
  generated_at: string; from: string | null; to: string | null; lists: number; videos_seen: number; videos_with_growth: number;
  world: WeeklyVideo[]; regions: Record<string, WeeklyVideo[]>; note: string;
}
/** The week's fastest-growing videos, or null before the first one is built or when the service is not reachable. */
export async function weeklyOnServer(): Promise<Weekly | null> {
  const base = process.env.BRAND_API_URL || 'http://localhost:3006';
  try {
    const res = await fetch(`${base}/api/v1/media/public/research/trending-weekly`, { next: { revalidate: 1800 }, signal: AbortSignal.timeout(15_000) });
    return await unwrap<Weekly | null>(res);
  } catch { return null; }
}
