// Single source for Baalvion Media services and niches.
// Flip `available` to true only once the team can actually deliver a service.

export type Audience = 'creators' | 'brands';

export const BENEFITS = ['Views', 'Subscribers', 'Watch time', 'Income', 'Security'] as const;
export type Benefit = (typeof BENEFITS)[number];

export interface Service {
  slug: string;
  name: string;
  category: string;
  audience: Audience;
  summary: string;
  available: boolean;
  benefits: Benefit[];
}

export type Art = 'growth' | 'production' | 'brands' | 'translation' | 'safety' | 'music' | 'earnings' | 'income' | 'ai' | 'partners';

export interface Category {
  name: string;
  art: Art;
  pitch: string;
  gradient: string;
}

export const CATEGORY_LIST: Category[] = [
  { name: 'Channel growth', art: 'growth', pitch: 'Reviews and planning to help your channel move.', gradient: 'from-emerald-400 via-emerald-500 to-teal-800' },
  { name: 'Brand partnerships', art: 'brands', pitch: 'Sponsorships and creator campaigns in one place.', gradient: 'from-violet-500 via-violet-600 to-indigo-900' },
  { name: 'Production', art: 'production', pitch: 'Editing, thumbnails and channel design.', gradient: 'from-orange-400 via-rose-500 to-rose-900' },
  { name: 'Translation', art: 'translation', pitch: 'Subtitles and dubbing for new audiences.', gradient: 'from-sky-400 via-blue-600 to-blue-900' },
  { name: 'Channel safety', art: 'safety', pitch: 'Protect your account and answer claims.', gradient: 'from-teal-400 via-cyan-700 to-slate-900' },
  { name: 'Music', art: 'music', pitch: 'Release your tracks and keep rights in order.', gradient: 'from-fuchsia-400 via-purple-600 to-purple-950' },
  { name: 'Earnings', art: 'earnings', pitch: 'Statements you can actually read.', gradient: 'from-amber-300 via-amber-500 to-orange-800' },
  { name: 'More ways to earn', art: 'income', pitch: 'Extra income from the videos and audience you already have.', gradient: 'from-lime-400 via-green-600 to-emerald-950' },
  { name: 'AI tools', art: 'ai', pitch: 'Ideas, titles and comments, with you in control.', gradient: 'from-blue-500 via-indigo-600 to-indigo-950' },
  { name: 'Partner programmes', art: 'partners', pitch: 'Refer creators and brands you trust.', gradient: 'from-pink-500 via-rose-600 to-slate-950' },
];

export const CATEGORIES = CATEGORY_LIST.map((c) => c.name);
export const categoryOf = (name: string) => CATEGORY_LIST.find((c) => c.name === name) ?? CATEGORY_LIST[0];

const service = (
  slug: string,
  name: string,
  category: string,
  summary: string,
  benefits: Benefit[],
  audience: Audience = 'creators',
): Service => ({ slug, name, category, summary, benefits, audience, available: false });

export const SERVICES: Service[] = [
  service('channel-review', 'Channel review', 'Channel growth', 'A person goes through your titles, thumbnails, retention and upload rhythm, then sends a written action list.', ['Views', 'Watch time']),
  service('content-strategy', 'Content strategy', 'Channel growth', 'Plan formats, series and a publishing calendar around what your audience already watches.', ['Views', 'Subscribers']),
  service('thumbnail-design', 'Thumbnail and channel design', 'Production', 'Thumbnails, banners and a consistent visual identity for your channel.', ['Views', 'Subscribers']),
  service('video-editing', 'Video editing', 'Production', 'Editing for long videos and short clips, with revision rounds agreed up front.', ['Watch time']),
  service('sponsorships', 'Sponsorship matching', 'Brand partnerships', 'Find brand briefs that fit your audience and manage proposals and deliverables in one place.', ['Income']),
  service('influencer-campaigns', 'Creator campaigns', 'Brand partnerships', 'Brief, shortlist and work with creators, with approvals recorded for every deliverable.', ['Views'], 'brands'),
  service('subtitles', 'Subtitles and localisation', 'Translation', 'Translated subtitles, titles and descriptions to reach viewers in other languages.', ['Views', 'Watch time']),
  service('dubbing', 'Dubbing', 'Translation', 'Voice tracks in additional languages for your existing videos.', ['Views', 'Subscribers']),
  service('account-security', 'Account security check', 'Channel safety', 'Review sign-in, access and recovery settings to lower the risk of losing your channel.', ['Security']),
  service('strike-help', 'Strike and claim guidance', 'Channel safety', 'Help understanding a copyright claim or policy strike and preparing your response.', ['Security', 'Income']),
  service('music-distribution', 'Music distribution', 'Music', 'Release your tracks to streaming platforms and keep your rights documents together.', ['Income']),
  service('earnings-reports', 'Earnings statements', 'Earnings', 'One clear statement of what each campaign and source has earned.', ['Income']),
  service('troubleshooting', 'Channel troubleshooting', 'Channel safety', 'Sudden traffic drops, bugs and settings problems: we help you work out the cause and the next step.', ['Views', 'Security']),
  service('hacked-channel-help', 'Hacked channel help', 'Channel safety', 'Guidance on the platform’s official recovery process if someone takes over your account.', ['Security']),
  service('monetisation-appeals', 'Monetisation appeal guidance', 'Channel safety', 'Understand why monetisation was limited and prepare an appeal. The platform makes the decision.', ['Income', 'Security']),
  service('content-rights', 'Content rights records', 'Channel safety', 'Keep proof of ownership and licences ready for when your work is copied or claimed.', ['Security']),
  service('promotion-campaigns', 'Promotion campaigns', 'Channel growth', 'Plan paid promotion with a set budget, using the platforms’ own advertising tools.', ['Views', 'Subscribers']),
  service('metadata-translation', 'Title and description translation', 'Translation', 'Translate titles, descriptions and tags so viewers can find videos in their language.', ['Views']),
  service('live-streaming', '24/7 live streaming', 'More ways to earn', 'Replay your own videos as a continuous live stream, within platform rules.', ['Watch time', 'Income']),
  service('video-distribution', 'Video distribution', 'More ways to earn', 'Publish your videos to more platforms where you hold the rights to do so.', ['Views', 'Income']),
  service('memberships-setup', 'Fan memberships setup', 'More ways to earn', 'Set up tiers, perks and a posting plan for paying supporters.', ['Income']),
  service('idea-generator', 'Video idea helper', 'AI tools', 'Suggests topics to consider based on what you tell it about your channel.', ['Views']),
  service('title-thumbnail-helper', 'Title and thumbnail helper', 'AI tools', 'Drafts title and thumbnail options for you to edit and choose from.', ['Views']),
  service('comment-analysis', 'Comment summary', 'AI tools', 'Groups viewer comments into questions, requests and complaints.', ['Watch time']),
  service('creator-referrals', 'Creator referral programme', 'Partner programmes', 'Invite other creators. Any reward and its terms will be published before it opens.', ['Income']),
  service('affiliate-programme', 'Affiliate programme', 'Partner programmes', 'Share services you use with your audience, with clear disclosure.', ['Income']),
];

export interface Niche {
  slug: string;
  name: string;
  intro: string;
  focus: string[];
}

export const NICHES: Niche[] = [
  { slug: 'gaming', name: 'Gaming', intro: 'For streamers, let’s-players and esports channels.', focus: ['Turning long streams into clips', 'Sponsors that suit a gaming audience', 'Music and footage rights'] },
  { slug: 'education', name: 'Education', intro: 'For teachers, explainers and skill channels.', focus: ['Series that viewers finish', 'Subtitles for learners abroad', 'Partners that fit a learning audience'] },
  { slug: 'entertainment', name: 'Entertainment', intro: 'For comedy, vlogs, challenges and shows.', focus: ['Formats that can repeat', 'Thumbnails and titles', 'Brand integrations with clear disclosure'] },
  { slug: 'music', name: 'Music', intro: 'For artists, producers and labels.', focus: ['Release planning', 'Rights and licence records', 'Short video around releases'] },
  { slug: 'kids-and-family', name: 'Kids and family', intro: 'For channels made for children and parents.', focus: ['Made-for-kids platform rules', 'Child privacy obligations', 'Family-safe brand partners'] },
  { slug: 'news-and-commentary', name: 'News and commentary', intro: 'For independent journalists and commentators.', focus: ['Footage and quote rights', 'Advertiser suitability', 'Account security'] },
];
