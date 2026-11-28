export const KINDS = ['video', 'short', 'podcast', 'livestream', 'music', 'photo', 'article', 'campaign', 'other'] as const;
export const STAGES = ['idea', 'writing', 'pre_production', 'filming', 'editing', 'review', 'scheduled', 'published', 'cancelled'] as const;
/** Stages that appear as board columns: everything still in progress. */
export const OPEN_STAGES = STAGES.slice(0, 7);
export const PLATFORMS = ['youtube', 'instagram', 'facebook', 'tiktok', 'x', 'spotify', 'website', 'other'] as const;

export interface Production {
  id: number;
  title: string;
  kind: string;
  status: string;
  priority: string;
  platform: string | null;
  owner_staff_id: number | null;
  creator_id: number | null;
  due_date: string | null;
  publish_at: string | null;
  published_url: string | null;
  notes: string | null;
  owner_name: string | null;
  creator_name: string | null;
  tasks_total: number;
  tasks_done: number;
}

export interface ProductionTask {
  id: number;
  title: string;
  assignee_staff_id: number | null;
  due_date: string | null;
  done_at: string | null;
}

export interface Person {
  id: number;
  display_name: string;
}

/** A date in the viewer's own timezone, as YYYY-MM-DD. */
export const dayOf = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

export const shortDate = (day: string) => new Date(`${day}T00:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });

export const isLate = (p: Pick<Production, 'due_date' | 'status'>) =>
  Boolean(p.due_date) && p.due_date! < dayOf(new Date()) && !['published', 'cancelled'].includes(p.status);
