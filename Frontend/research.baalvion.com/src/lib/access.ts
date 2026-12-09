// The waiting list: while it is on, a new account applies with its social profiles and staff open it.
export type AccessState = 'open' | 'none' | 'waiting' | 'approved' | 'declined';
export interface SocialProfile { platform: string; url: string; followers: number; avg_views?: number | null; source?: 'youtube' | 'self_reported'; title?: string; owner_proved?: boolean }
export interface AccessAnswer {
  state: AccessState;
  platforms: string[];
  application: null | { name: string | null; country: string | null; niche: string | null; about: string | null; socials: SocialProfile[]; total_followers: number; status: string; note_from_us: string | null; submitted_at: string };
}
export const isWaiting = (state: AccessState) => state === 'none' || state === 'waiting' || state === 'declined';

export const PLATFORM_NAMES: Record<string, string> = {
  youtube: 'YouTube', instagram: 'Instagram', tiktok: 'TikTok', facebook: 'Facebook', x: 'X (Twitter)', linkedin: 'LinkedIn', threads: 'Threads',
  snapchat: 'Snapchat', twitch: 'Twitch', telegram: 'Telegram', whatsapp: 'WhatsApp channel', pinterest: 'Pinterest', sharechat: 'ShareChat', other: 'Other',
};

// Signed-in pages that stay closed until the account is open. The server enforces this; here it only saves a person from a wall of errors.
const CLOSED = ['/dashboard', '/welcome', '/account', '/plan', '/projects', '/audit', '/rank', '/top-videos', '/gap', '/tracking', '/strategy', '/compare', '/seo-check', '/ai', '/analyzer', '/thumbnails', '/clips', '/workspace', '/protect', '/business', '/reports', '/apps', '/extension'];
export const isClosedPage = (path: string) => CLOSED.some((p) => path === p || path.startsWith(`${p}/`));
