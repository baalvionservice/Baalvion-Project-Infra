export type Role = 'admin' | 'member' | 'viewer' | 'client';
export type Severity = 'critical' | 'high' | 'medium' | 'low';
export type Status = 'open' | 'fixed' | 'ignored';

export interface Workspace { id: string; name: string; internal: boolean; planUntil?: string | null }
export interface Me {
  userId: string;
  email: string | null;
  role: Role | null;
  workspace: Workspace | null;
  workspaces: (Workspace & { role: Role })[];
  canCreateWorkspace: boolean;
}

export interface Site {
  id: string;
  name: string;
  url: string;
  gscProperty: string | null;
  ga4PropertyId: string | null;
  maxPages: number;
  auditEveryDays: number | null;
  verified: boolean;
  verifyToken: string;
  openIssues: Partial<Record<Severity, number>> | null;
  lastAudit: { status: 'queued' | 'running' | 'done' | 'failed'; error: string | null; finishedAt: string | null } | null;
  result: { pagesChecked: number; cleanPages: number; complete: boolean; score: number | null; finishedAt: string } | null;
}

export interface Audit {
  id: string;
  status: 'queued' | 'running' | 'done' | 'failed';
  pagesChecked: number | null;
  cleanPages: number | null;
  complete: boolean | null;
  found: number | null;
  resolved: number | null;
  error: string | null;
  createdAt: string;
}

export interface Issue {
  id: string;
  siteId: string;
  siteName: string;
  checkId: string;
  url: string;
  severity: Severity;
  message: string;
  evidence: string;
  status: Status;
  assigneeId: string | null;
  assigneeEmail: string | null;
  firstSeenAt: string;
  lastSeenAt: string;
}

export interface IssueDetail extends Issue {
  events: { id: number; kind: 'comment' | 'status' | 'assigned'; body: string; createdAt: string; actorEmail: string | null; actor: string }[];
}

export interface IssuePage { items: Issue[]; total: number; page: number; pageSize: number }

export interface Member { userId: string; email: string; role: Role; active: boolean; joinedAt: string; siteIds: string[] }
export interface Team { members: Member[]; invitations: { id: string; email: string; role: Role; expiresAt: string }[] }

interface Row { key: string; clicks: number; impressions: number; ctr: number; position: number }
export interface Speed {
  scores: Record<'performance' | 'accessibility' | 'bestPractices' | 'seo', number | null>;
  lab: { lcp: string | null; cls: string | null; tbt: string | null };
  field: string | null;
}
type Snap<T> = { data: T; fetchedAt: string } | undefined;
export interface SiteData {
  search: { day: string; clicks: number; impressions: number; position: number }[];
  traffic: { day: string; sessions: number; users: number; views: number }[];
  snapshots: {
    queries?: Snap<Row[]>;
    searchPages?: Snap<Row[]>;
    channels?: Snap<{ key: string; sessions: number }[]>;
    trafficPages?: Snap<{ key: string; views: number }[]>;
    'speed:mobile'?: Snap<Speed>;
    'speed:desktop'?: Snap<Speed>;
  };
}

export interface Group { checkId: string; severity: Severity; message: string; count: number }
export interface PageRow {
  url: string; status: number | null; depth: number; title: string | null; word_count: number | null;
  inlinks: number; outlinks: number | null; images_total: number | null; images_missing_alt: number | null;
}
export interface Overview {
  site: Site;
  history: { finishedAt: string; score: number | null; counts: Record<Severity, number> | null; pagesChecked: number; found: number; resolved: number; complete: boolean }[];
  groups: Group[];
  pages: { items: PageRow[]; statusCounts: Record<string, number>; linkIdeas?: { source: string; target: string; phrase: string; inlinks: number }[]; graph?: SiteGraph | null } | null;
}

export interface Keyword {
  keyword: string; searchVolume: number | null; cpc: number | null; competition: string | null; volumeAt: string | null;
  ranks: { day: string; position: number; clicks: number; impressions: number }[] | null;
}
export interface AdviceText { summary: string; steps: string[]; examples: { url: string; suggestion: string }[]; verify: string }
type Saved<T> = { data: T; fetchedAt: string } | undefined;
export type Research = {
  backlinks?: Saved<{ domain: string; summary: { backlinks: number; referringDomains: number; brokenBacklinks: number; rank: number | null }; referring: { domain: string; rank: number | null; backlinks: number; firstSeen: string | null }[] }>;
  competitors?: Saved<{ domain: string; items: { domain: string; sharedKeywords: number; averagePosition: number | null; keywords: number | null; estimatedVisits: number | null }[] }>;
  bingQueries?: Saved<{ key: string; clicks: number; impressions: number; position: number }[]>;
} & { [key: `advice:${string}`]: Saved<AdviceText> };

export interface Finding { checkId: string; severity: Severity; subject: string; message: string; evidence: string }
export interface PageDetails {
  response: { status: number | null; firstByteMs: number | null; downloadMs: number | null; htmlBytes: number | null; compression: string | null; server: string | null; cacheControl: string | null; redirects: number; https: boolean };
  basics: { title: string | null; titleLength: number | null; description: string | null; descriptionLength: number | null; canonical: string | null; robots: string | null; language: string | null; charset: string | null; mobileViewport: boolean; alternateLanguages: number; elements: number | null; depth: number | null };
  headings: { level: number; text: string }[];
  links: Record<'internal' | 'external', { total: number; items: { href: string; text: string; nofollow: boolean }[] }>;
  images: { total: number; missingAlt: number | null; missingSize: number | null; items: { src: string | null; alt: string | null; width: string | null; height: string | null }[] };
  phrases: Record<string, { phrase: string; count: number; share: number; inTitle: boolean; inHeading: boolean; inDescription: boolean }[]>;
  social: { tag: string; value: string }[];
  security: { header: string; value: string | null }[];
  passed: string[];
}

export interface Report {
  /** Set when the page was also read with its scripts running. */
  rendered?: { failed: boolean; words?: number; mainHeadings?: number; links?: number } | null;
  /** Missing on reports saved before this was measured. */
  answers?: { signals: { id: string; title: string; passed: boolean | null; found: string; advice: string }[]; questions: string[] };
  /** Missing on reports saved before details were collected. */
  details?: PageDetails;
  id: string;
  url: string;
  title: string;
  score: number;
  createdAt: string;
  findings: Finding[];
  access: { agent: string; who: string; kind: 'search' | 'ai-search' | 'training'; allowed: boolean }[] | null;
  words: number;
  schemaTypes: string[];
  previous: { score: number; checkedAt: string; fixed: Finding[]; added: string[] } | null;
}
export interface Leads {
  form: { widgetKey: string; name: string; brandName: string | null; brandColor: string | null; leadsMonthly: number | null };
  items: { id: string; email: string; url: string; score: number; reportId: string | null; createdAt: string }[];
}

type Provider = 'razorpay' | 'payu' | 'cashfree' | 'paypal';
export interface Billing {
  current: { plan: string; until: string | null };
  canBuy: boolean;
  providers: { id: Provider; currency: string }[];
  plans: { key: string; label: string; sites: number; pages: number; auditsPerDay: number; leadsPerMonth: number | null; prices: { month: number; year: number } | null }[];
  orders: { id: string; plan: string; period: string; chargeMinor: string; currency: string; provider: Provider; status: 'created' | 'paid' | 'failed' | 'refunding' | 'refunded'; createdAt: string; accessUntil: string | null }[];
}

export interface Customers {
  workspaces: { id: string; name: string; plan: string; until: string | null; createdAt: string; owner: string | null; sites: number; people: number; lastAudit: string | null }[];
  orders: { id: string; customer: string; plan: string; period: string; chargeMinor: string; currency: string; provider: string; status: 'created' | 'paid' | 'failed' | 'refunding' | 'refunded'; note: string | null; createdAt: string; refundable: boolean; withinRule: boolean }[];
  last30Days: { currency: string; payments: number; minor: string }[];
}

export interface ClientReport {
  brand: { name: string; color: string | null };
  site: { name: string; url: string };
  latest: { score: number | null; counts: Record<Severity, number> | null; pagesChecked: number; complete: boolean; finishedAt: string };
  previous: { score: number | null; finishedAt: string } | null;
  open: { checkId: string; severity: Severity; message: string; count: number; examples: string[] }[];
  fixed: { checkId: string; severity: Severity; count: number }[];
  history: { finishedAt: string; score: number | null }[];
}

export interface ApiKeys { included: boolean; items: { id: string; name: string; starts: string; createdAt: string; lastUsedAt: string | null }[] }

export interface ClientSite { id: string; name: string; url: string; score: number | null; auditedAt: string | null }

export interface PlanItem { checkId: string; severity: Severity; message: string; count: number; effort: 'easy' | 'medium' | 'hard'; arrivals: number | null; priority: number; examples: string[] }
export interface PlanAction {
  id: string; checkId: string; status: 'approved' | 'done' | 'verified' | 'dismissed'; approvedBy: string; approvedAt: string; doneAt: string | null; verifiedAt: string | null;
  impact: { scoreBefore: number | null; scoreAfter: number | null; waitedDays: number; search: { clicksBefore: number; clicksAfter: number; impressionsBefore: number; impressionsAfter: number; days: number } | null } | null;
}
export interface Plan { proposals: PlanItem[]; actions: PlanAction[]; connected: boolean }

export interface SiteGraph {
  nodes: { url: string; title: string; depth: number | null; words: number | null; in: number; out: number; group: number }[];
  edges: [number, number][];
  groups: { id: number; topic: string | null; pages: number; links: number; hubs: string[] }[];
  insights: { pages: number; links: number; groups: number; mostLinked: { url: string; in: number }[]; weaklyLinked: { url: string; in: number }[]; deep: { url: string; depth: number | null }[]; loosely: number[] };
}

interface QueryRow { key: string; clicks: number; impressions: number; ctr: number; position: number; intent: string }
export type Opportunities =
  | { connected: false }
  | {
      connected: true; fetchedAt: string; queries: number;
      curve: { label: string; queries: number; impressions: number; ctr: number | null }[];
      striking: (QueryRow & { extraClicks: number | null; confidence: 'low' | 'medium' | 'higher' })[];
      lowCtr: (QueryRow & { typical: number })[];
      groups: { topic: string | null; queries: number; clicks: number; impressions: number; position: number | null; examples: string[] }[];
      intents: Record<string, { queries: number; clicks: number; impressions: number }>;
    };
