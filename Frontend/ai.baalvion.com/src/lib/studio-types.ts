export interface LibraryFile {
  id: string; kind: 'image' | 'video' | 'audio'; contentType: string; bytes: number; width: number | null; height: number | null;
  name: string | null; title: string | null; source: 'web' | 'api' | 'generated'; url: string; createdAt: string;
  folderId: string | null; brandId: string | null;
}
export interface Folder { id: string; name: string; files: number }
export interface Brand {
  id: string; name: string; tagline: string | null; description: string | null; voice: string | null; visualStyle: string | null; language: string;
  colors: { name: string; hex: string }[]; defaultHashtags: string[]; descriptions: { label: string; text: string }[];
  preferences: { emoji?: boolean; callToAction?: string; avoid?: string; accounts?: string[] }; logoUploadId: string | null; logoUrl: string | null;
}
export interface Snippet { id: string; brandId: string | null; kind: 'prompt' | 'caption'; name: string; body: string }
export interface Platform {
  id: string; name: string; bodyMax: number; titleMax: number | null; titleRequired?: boolean; hashtagMax: number | null; mediaMin: number; mediaMax: number;
  accepts: ('image' | 'video')[]; basis: 'official' | 'secondary'; note?: string; checkedAt: string; connectable: boolean; privacyOptions?: string[];
}
export type PostStatus = 'draft' | 'scheduled' | 'due' | 'published' | 'failed' | 'canceled';
export interface Target {
  id: string; platform: string; profileId: string | null; override: { title: string | null; body: string | null; hashtags: string[] | null };
  text: string; title: string | null; problems: string[]; status: 'pending' | 'due' | 'publishing' | 'published' | 'failed'; publishedUrl: string | null; error: string | null;
  note: string | null; options: { privacy?: string; madeForKids?: boolean }; automatic: boolean;
}
export interface Post {
  id: string; title: string; body: string; hashtags: string[]; status: PostStatus; scheduledAt: string | null; brandId: string | null; queueId: string | null;
  revision: number; createdAt: string; updatedAt: string;
  media: { id: string; kind: 'image' | 'video' | 'audio'; url: string; name: string | null }[];
  targets: Target[];
}
export interface Queue { id: string; name: string; slots: { day: number; time: string }[]; timezone: string; next: string[] }
export interface Account { id: string; platform: string; handle: string; connected: boolean; connection: 'connected' | 'needs_reconnect' | null; problem: string | null }
export interface HashtagSet { id: string; name: string; tags: string[] }

export const STATUS_TONE = { draft: 'neutral', scheduled: 'iris', due: 'warn', published: 'ok', failed: 'danger', canceled: 'neutral' } as const;
export const STATUS_LABEL: Record<PostStatus, string> = { draft: 'Draft', scheduled: 'Scheduled', due: 'Ready to publish', published: 'Published', failed: 'Failed', canceled: 'Cancelled' };

export const bytes = (n: number) => (n >= 1 << 30 ? `${(n / (1 << 30)).toFixed(1)} GB` : n >= 1 << 20 ? `${(n / (1 << 20)).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
