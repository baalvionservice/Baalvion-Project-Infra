import type { Exploration } from './api';

// A real result from the research tool, checked on 1 December 2026, trimmed to 5 of its 15 rows (keeping their real positions) for the home page. Shown as a labelled sample.
export const SAMPLE: Exploration = {
  cached: true,
  age_minutes: 0,
  q: 'how to stop overspending',
  region: 'US',
  language: 'en',
  taken_at: '2026-12-01T20:55:08.000Z',
  results: 50,
  score: 42,
  opening: 'possible',
  small_wins: 1,
  median_views: 18,
  shorts_share: 56,
  fresh_share: 54,
  typical_minutes: 12.2,
  tags: [
    { tag: 'personal finance', videos: 31, avg_views: 1000 },
    { tag: 'budgeting', videos: 16, avg_views: 598 },
    { tag: 'shorts', videos: 13, avg_views: 505 },
    { tag: 'stop overspending', videos: 11, avg_views: 302 },
    { tag: 'savingmoney', videos: 11, avg_views: 57 },
    { tag: 'moneytips', videos: 11, avg_views: 35 },
    { tag: 'money management', videos: 10, avg_views: 64 },
  ],
  times: { enough: false, sample: 3, note: 'Too few winning videos in this snapshot to say when to post.' },
  ranking: [
    { rank: 1, id: 'sample1', title: 'How to Stop Overspending Without Willpower (The System That Fixes It)', channel: 'TheFinancialAutopsy', subs: 39, views: 5000, seconds: 600, times_channel_size: 5.1 },
    { rank: 3, id: 'sample2', title: 'Stop Overspending This Christmas? Try THIS Instead…', channel: 'Joyce Pring', subs: 241000, views: 49000, seconds: 600, times_channel_size: 0.2 },
    { rank: 7, id: 'sample3', title: 'How to STOP Overspending Without Feeling Miserable', channel: 'Startup Seekho', subs: 25000, views: 6000, seconds: 600, times_channel_size: 0.2 },
    { rank: 10, id: 'sample4', title: 'How to Stop Overspending Without a Strict Budget', channel: 'Fuanyi Johnson · Timeless Finance', subs: 13000, views: 148, seconds: 600, times_channel_size: null },
    { rank: 15, id: 'sample5', title: 'Lesson 7: The Fastest Way To Stop Overspending', channel: 'The Budget Mom', subs: 280000, views: 11000, seconds: 600, times_channel_size: null },
  ],
  note: 'A snapshot: what YouTube shows differs by viewer, place and time, so no rank is guaranteed.',
};
