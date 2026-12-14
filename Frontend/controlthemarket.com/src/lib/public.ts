// Server-side reads of the public figures. A failed read returns null so pages can say so
// instead of showing a number that is not real.
export type Stats = {
  views: number; videos: number; creators: number; updated_at: string | null; since: string | null;
  registered_creators: number; active_campaigns: number; completed_campaigns: number;
  platforms: { platform: string; views: number }[];
};
export type CaseStudy = {
  slug: string; title: string; objective: string; brand: string; starts_at: string; ends_at: string; status: string;
  views: number; videos: number; creators: number; platforms: number; updated_at: string | null;
};

export async function publicData<T>(path: string): Promise<T | null> {
  try {
    const res = await fetch(`${process.env.CTM_API_URL || 'http://127.0.0.1:3120'}/v1/public${path}`, { next: { revalidate: 60 } });
    return res.ok ? ((await res.json()) as T) : null;
  } catch {
    return null;
  }
}
