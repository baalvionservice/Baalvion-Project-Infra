// A creator's media kit: shared shapes and how its figures read on screen.
export interface Platform {
  platform: string; url: string; handle?: string | null; followers: number; avg_views?: number | null; monthly_views?: number | null;
  avg_likes?: number | null; avg_comments?: number | null; posts_per_month?: number | null; engagement_rate?: number | null; source?: string;
}
export interface Audience {
  countries?: { code: string; percent: number }[]; languages?: string[];
  ages?: Record<string, number | null>; genders?: Record<string, number | null>;
}
export interface Commercial { currency?: string; rate_post?: number | null; rate_video?: number | null; rate_story?: number | null; brand_work?: string | null }

const NAMES: Record<string, string> = {
  youtube: 'YouTube', instagram: 'Instagram', tiktok: 'TikTok', facebook: 'Facebook', x: 'X (Twitter)', linkedin: 'LinkedIn', threads: 'Threads',
  snapchat: 'Snapchat', twitch: 'Twitch', telegram: 'Telegram', whatsapp: 'WhatsApp channel', pinterest: 'Pinterest', sharechat: 'ShareChat', other: 'Other',
};
export const platformName = (p: string) => NAMES[p] ?? p;
export const AGE_NAMES: Record<string, string> = { '13_17': '13–17', '18_24': '18–24', '25_34': '25–34', '35_44': '35–44', '45_plus': '45+' };
export const GENDER_NAMES: Record<string, string> = { female: 'Women', male: 'Men', other: 'Other' };
export const RATE_NAMES = [['rate_post', 'Post'], ['rate_video', 'Video or reel'], ['rate_story', 'Story']] as const;

/** 1234567 reads as 1.2M. */
export const short = (n: number) => new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 }).format(n);

export const shares = (values: Record<string, number | null> | undefined, names: Record<string, string>) =>
  Object.entries(names).flatMap(([key, name]) => (values?.[key] ? [`${name} ${values[key]}%`] : []));
