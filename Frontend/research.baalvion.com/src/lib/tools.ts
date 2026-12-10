// One list of every page inside the signed-in app. The side rail, the mobile menu and the "Go to tool" search all read it, so a page added here shows up in all three.
// Only tools that run on real YouTube data are listed. What YouTube cannot support is explained on /not-available instead of being faked.

export type AreaId = 'seo' | 'create' | 'grow' | 'reports' | 'apps' | 'account';
export interface Area { id: AreaId; label: string; icon: string }
export interface Tool { href: string; label: string; icon: string; area: AreaId; group: string | null; keywords?: string }

export const AREAS: Area[] = [
  { id: 'seo', label: 'YouTube SEO', icon: '⌕' },
  { id: 'create', label: 'Create', icon: '✎' },
  { id: 'grow', label: 'Grow', icon: '₹' },
  { id: 'reports', label: 'Reports', icon: '▥' },
  { id: 'apps', label: 'Apps', icon: '⊞' },
  { id: 'account', label: 'Account', icon: '◈' },
];

export const TOOLS: Tool[] = [
  { href: '/projects', label: 'Projects', icon: '❖', area: 'seo', group: null, keywords: 'group channel keywords competitors' },
  { href: '/dashboard', label: 'Dashboard', icon: '▦', area: 'seo', group: null, keywords: 'home overview kpi' },

  { href: '/audit', label: 'Channel audit', icon: '✔', area: 'seo', group: 'Channel performance', keywords: 'health check own channel cadence' },
  { href: '/rank', label: 'Rank tracking', icon: '⇅', area: 'seo', group: 'Channel performance', keywords: 'position search results over time' },
  { href: '/channels', label: 'My channels', icon: '▶', area: 'seo', group: 'Channel performance', keywords: 'connect youtube analytics' },

  { href: '/outliers', label: 'Discover outliers', icon: '✸', area: 'seo', group: 'Competitor intelligence', keywords: 'outliers small channels beat size title changes formats thumbnails' },
  { href: '/compare', label: 'Compare channels', icon: '⇄', area: 'seo', group: 'Competitor intelligence', keywords: 'competitor overview growth subscribers' },
  { href: '/top-videos', label: 'Top videos', icon: '★', area: 'seo', group: 'Competitor intelligence', keywords: 'best videos competitors views' },
  { href: '/gap', label: 'Topic gap', icon: '◫', area: 'seo', group: 'Competitor intelligence', keywords: 'tags missing competitors use' },

  { href: '/niches', label: 'Niche board', icon: '◆', area: 'seo', group: 'Keyword research', keywords: 'best niches verdict enter now wait avoid ideas' },
  { href: '/explore', label: 'Keyword explorer', icon: '⌕', area: 'seo', group: 'Keyword research', keywords: 'keyword overview opportunity score search' },
  { href: '/shorts', label: 'Shorts research', icon: '▯', area: 'seo', group: 'Keyword research', keywords: 'shorts vertical short videos opening small channels' },
  { href: '/long-form', label: 'Long-form research', icon: '▭', area: 'seo', group: 'Keyword research', keywords: 'long videos horizontal opening small channels' },
  { href: '/hidden', label: 'Hidden opportunities', icon: '◇', area: 'seo', group: 'Keyword research', keywords: 'hidden opportunities outperformers small channels beat size' },
  { href: '/micro-niches', label: 'Micro-niche finder', icon: '❋', area: 'seo', group: 'Keyword research', keywords: 'micro niche narrow topics long tail questions open' },
  { href: '/publishing-time', label: 'Best time to publish', icon: '◷', area: 'seo', group: 'Keyword research', keywords: 'publishing time heatmap day hour weekly schedule' },
  { href: '/trending', label: 'Trends', icon: '↯', area: 'seo', group: 'Keyword research', keywords: 'trending now most popular country videos hashtags' },
  { href: '/tracking', label: 'Keyword tracking', icon: '↗', area: 'seo', group: 'Keyword research', keywords: 'score history trend' },
  { href: '/strategy', label: 'Strategy builder', icon: '⌘', area: 'seo', group: 'Keyword research', keywords: 'topic clusters plan groups' },
  { href: '/account', label: 'Saved & tracked', icon: '☆', area: 'seo', group: 'Keyword research', keywords: 'saved keywords list account' },

  { href: '/seo-check', label: 'Video SEO check', icon: '✓', area: 'seo', group: 'Content ideas', keywords: 'title description tags writing assistant' },
  { href: '/analyzer', label: 'Title & thumbnail', icon: '◩', area: 'seo', group: 'Content ideas', keywords: 'title thumbnail analyzer check clarity curiosity readability preview list' },
  { href: '/thumbnails', label: 'Thumbnails', icon: '▣', area: 'seo', group: 'Content ideas', keywords: 'thumbnail maker design check image' },
  { href: '/clips', label: 'Short clips', icon: '▷', area: 'seo', group: 'Content ideas', keywords: 'shorts clip cut video vertical captions' },
  { href: '/ai', label: 'AI help', icon: '✦', area: 'seo', group: 'Content ideas', keywords: 'ideas titles script assistant credits' },

  { href: '/workspace', label: 'Workspace', icon: '▤', area: 'create', group: null, keywords: 'plan videos checklist approvals team' },
  { href: '/protect', label: 'Protect', icon: '⛨', area: 'create', group: null, keywords: 'risk check copyright policy' },

  { href: '/business', label: 'Business', icon: '₹', area: 'grow', group: null, keywords: 'brand deals invoices money' },

  { href: '/reports', label: 'My reports', icon: '▥', area: 'reports', group: null, keywords: 'saved builder csv pdf print' },
  { href: '/reports#templates', label: 'Report templates', icon: '❏', area: 'reports', group: null, keywords: 'keyword progress competitor snapshot channel performance' },

  { href: '/tools', label: 'All tools', icon: '▦', area: 'apps', group: null, keywords: 'directory list everything' },
  { href: '/apps', label: 'App Center', icon: '⊞', area: 'apps', group: null, keywords: 'modules store tools' },
  { href: '/extension', label: 'Browser extension', icon: '⧉', area: 'apps', group: null, keywords: 'chrome studio' },

  { href: '/plan', label: 'Plan & billing', icon: '◈', area: 'account', group: null, keywords: 'upgrade invoice subscription price' },
  { href: '/help', label: 'Help center', icon: '?', area: 'account', group: null, keywords: 'support articles how to contact' },
  { href: '/not-available', label: 'What YouTube data cannot show', icon: 'ⓘ', area: 'account', group: null, keywords: 'backlinks search volume traffic limits semrush' },
];

/** Groups of one area in order, keeping the ungrouped tools first. */
export const groupsOf = (area: AreaId): { title: string | null; items: Tool[] }[] => {
  const out: { title: string | null; items: Tool[] }[] = [];
  for (const t of TOOLS.filter((x) => x.area === area)) {
    const g = out.find((x) => x.title === t.group);
    if (g) g.items.push(t); else out.push({ title: t.group, items: [t] });
  }
  return out;
};

/** The tool whose address matches the current path, longest address first so /reports does not swallow a longer one. */
export const toolFor = (path: string): Tool | undefined =>
  [...TOOLS].sort((a, b) => b.href.length - a.href.length).find((t) => { const h = t.href.split('#')[0]; return path === h || (h !== '/dashboard' && path.startsWith(`${h}/`)); });

/** Fuzzy match: every typed letter must appear in order. Starts of words and exact runs score higher. Returns null for no match. */
export function score(query: string, text: string): number | null {
  const q = query.toLowerCase().replace(/\s+/g, ''); const s = text.toLowerCase();
  if (!q) return 0;
  const whole = s.indexOf(query.toLowerCase().trim());
  if (whole >= 0) return 1000 - whole - s.length / 100 + (whole === 0 || s[whole - 1] === ' ' ? 50 : 0);
  let at = 0; let pts = 0; let run = 0;
  for (const ch of q) {
    const i = s.indexOf(ch, at);
    if (i < 0) return null;
    run = i === at ? run + 1 : 0;
    pts += 1 + run * 2 + (i === 0 || s[i - 1] === ' ' ? 4 : 0);
    at = i + 1;
  }
  return pts - s.length / 100;
}

export function search(query: string, tools: { tool: Tool; label: string }[]): { tool: Tool; label: string }[] {
  if (!query.trim()) return tools;
  return tools
    .map((x) => {
      const a = score(query, x.label); const b = score(query, `${x.tool.group ?? ''} ${x.tool.keywords ?? ''}`);
      const best = a != null ? a + 100 : b != null ? b : null;
      return { x, best };
    })
    .filter((r): r is { x: { tool: Tool; label: string }; best: number } => r.best != null)
    .sort((m, n) => n.best - m.best)
    .map((r) => r.x);
}
