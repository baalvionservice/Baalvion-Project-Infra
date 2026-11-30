// Single source for Baalvion Media services and niches.
// A service is open only while it has an entry in service-details.ts.

import { SERVICE_DETAILS } from './service-details';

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
  { name: 'Management', art: 'partners', pitch: 'A manager and a plan for your channel.', gradient: 'from-indigo-500 via-violet-700 to-slate-950' },
  { name: 'Channel growth', art: 'growth', pitch: 'Reviews and planning to help your channel move.', gradient: 'from-emerald-400 via-emerald-500 to-teal-800' },
  { name: 'Brand partnerships', art: 'brands', pitch: 'Sponsorships and creator campaigns in one place.', gradient: 'from-violet-500 via-violet-600 to-indigo-900' },
  { name: 'Production', art: 'production', pitch: 'Editing, thumbnails and channel design.', gradient: 'from-orange-400 via-rose-500 to-rose-900' },
  { name: 'Translation', art: 'translation', pitch: 'Subtitles and dubbing for new audiences.', gradient: 'from-sky-400 via-blue-600 to-blue-900' },
  { name: 'Rights and security', art: 'safety', pitch: 'Protect your account and answer claims.', gradient: 'from-teal-400 via-cyan-700 to-slate-900' },
  { name: 'Music', art: 'music', pitch: 'Release your tracks and keep rights in order.', gradient: 'from-fuchsia-400 via-purple-600 to-purple-950' },
  { name: 'Earnings', art: 'earnings', pitch: 'Statements you can actually read.', gradient: 'from-amber-300 via-amber-500 to-orange-800' },
  { name: 'Revenue diversification', art: 'income', pitch: 'Extra income from the videos and audience you already have.', gradient: 'from-lime-400 via-green-600 to-emerald-950' },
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
): Service => ({ slug, name, category, summary, benefits, audience, available: slug in SERVICE_DETAILS });

export const SERVICES: Service[] = [
  service('channel-management', 'Channel management', 'Management', 'A dedicated manager for content planning, publishing, metadata optimisation and platform issues, under a written agreement.', ['Views', 'Subscribers', 'Income']),
  service('rights-management', 'Rights management', 'Rights and security', 'Ownership documentation, copyright claims, removal requests and release requests, managed as tracked cases.', ['Security', 'Income']),
  service('channel-review', 'Channel review', 'Channel growth', 'An audit of titles, thumbnails, audience retention and publishing frequency, with a prioritised action plan.', ['Views', 'Watch time']),
  service('content-strategy', 'Content strategy', 'Channel growth', 'Plan formats, series and a publishing calendar around what your audience already watches.', ['Views', 'Subscribers']),
  service('thumbnail-design', 'Thumbnails and channel branding', 'Production', 'Thumbnails, banners and a consistent visual identity for your channel.', ['Views', 'Subscribers']),
  service('video-editing', 'Video editing', 'Production', 'Editing for long videos and short clips, with revision rounds agreed up front.', ['Watch time']),
  service('sponsorships', 'Brand sponsorships', 'Brand partnerships', 'Find brand briefs that fit your audience and manage proposals and deliverables in one place.', ['Income']),
  service('influencer-campaigns', 'Influencer campaigns', 'Brand partnerships', 'Brief, shortlist and work with creators, with approvals recorded for every deliverable.', ['Views'], 'brands'),
  service('subtitles', 'Subtitles and localisation', 'Translation', 'Translated subtitles, titles and descriptions to reach viewers in other languages.', ['Views', 'Watch time']),
  service('dubbing', 'Dubbing', 'Translation', 'Voice tracks in additional languages for your existing videos.', ['Views', 'Subscribers']),
  service('account-security', 'Account security audit', 'Rights and security', 'An audit of sign-in methods, access permissions and recovery settings to reduce the risk of losing control of a channel.', ['Security']),
  service('strike-help', 'Copyright claims and strikes', 'Rights and security', 'Assessment of copyright claims and policy strikes, with the available options, deadlines and response preparation.', ['Security', 'Income']),
  service('music-distribution', 'Music distribution', 'Music', 'Release your tracks to streaming platforms and keep your rights documents together.', ['Income']),
  service('earnings-reports', 'Revenue reporting', 'Earnings', 'Consolidated statements of campaign and platform earnings recorded with us.', ['Income']),
  service('troubleshooting', 'Performance diagnostics', 'Rights and security', 'Diagnosis of sudden traffic changes, feature issues and settings problems, with a clear route to resolution.', ['Views', 'Security']),
  service('hacked-channel-help', 'Channel recovery', 'Rights and security', 'Support through the platform’s official recovery process when a channel has been compromised.', ['Security']),
  service('monetisation-appeals', 'Monetisation appeals', 'Rights and security', 'Policy analysis and appeal preparation when monetisation is limited. The platform makes the final decision.', ['Income', 'Security']),
  service('content-rights', 'Ownership documentation', 'Rights and security', 'Ownership evidence and licences organised by work, ready for claims, disputes and unauthorised uploads.', ['Security']),
  service('promotion-campaigns', 'Promotion campaigns', 'Channel growth', 'Plan paid promotion with a set budget, using the platforms’ own advertising tools.', ['Views', 'Subscribers']),
  service('metadata-translation', 'Metadata localisation', 'Translation', 'Translate titles, descriptions and tags so viewers can find videos in their language.', ['Views']),
  service('live-streaming', '24/7 live streaming', 'Revenue diversification', 'Replay your own videos as a continuous live stream, within platform rules.', ['Watch time', 'Income']),
  service('video-distribution', 'Video distribution', 'Revenue diversification', 'Publish your videos to more platforms where you hold the rights to do so.', ['Views', 'Income']),
  service('memberships-setup', 'Fan memberships setup', 'Revenue diversification', 'Set up tiers, perks and a posting plan for paying supporters.', ['Income']),
  service('idea-generator', 'Content ideation', 'AI tools', 'AI-assisted topic research for your channel, reviewed and shortlisted by our team.', ['Views']),
  service('title-thumbnail-helper', 'Title and thumbnail assistant', 'AI tools', 'AI-assisted title and thumbnail options, refined by our team for you to choose from.', ['Views']),
  service('comment-analysis', 'Comment insights', 'AI tools', 'AI-assisted grouping of viewer comments into questions, requests and complaints, summarised by our team.', ['Watch time']),
  service('creator-referrals', 'Creator referral programme', 'Partner programmes', 'Introduce creators to Baalvion Media with a personal code, with any reward set out in written terms.', ['Income']),
  service('affiliate-programme', 'Affiliate programme', 'Partner programmes', 'Affiliate partnerships that suit your audience, with written terms and clear disclosure.', ['Income']),
];

export interface Niche {
  slug: string;
  name: string;
  intro: string;
  focus: string[];
}

export const NICHE_GROUPS: { name: string; niches: Niche[] }[] = [
  {
    name: 'Entertainment and culture',
    niches: [
      { slug: 'gaming', name: 'Gaming', intro: 'For streamers, let’s-players and esports channels.', focus: ['Turning long streams into clips', 'Sponsors that suit a gaming audience', 'Music and footage rights'] },
      { slug: 'entertainment', name: 'Entertainment', intro: 'For challenges, shows and variety channels.', focus: ['Formats that can repeat', 'Thumbnails and titles', 'Brand integrations with clear disclosure'] },
      { slug: 'comedy', name: 'Comedy', intro: 'For sketch, stand-up and parody creators.', focus: ['Series audiences return for', 'Where parody and borrowed clips become a rights risk', 'Brands comfortable with your humour'] },
      { slug: 'music', name: 'Music', intro: 'For artists, producers and labels.', focus: ['Release planning', 'Rights and licence records', 'Short video around releases'] },
      { slug: 'film-and-animation', name: 'Film and animation', intro: 'For filmmakers, animators and reviewers.', focus: ['Releasing work that takes months to make', 'Using clips lawfully in reviews', 'Studio and software partners'] },
      { slug: 'vlogs-and-lifestyle', name: 'Vlogs and lifestyle', intro: 'For daily life, family routines and personal stories.', focus: ['A schedule you can keep up', 'Protecting your privacy and others’', 'Natural brand placements'] },
      { slug: 'podcasts', name: 'Podcasts', intro: 'For interview and conversation shows.', focus: ['Clips that bring people to full episodes', 'Guest permissions', 'Sponsor reads with disclosure'] },
      { slug: 'regional-language', name: 'Regional language', intro: 'For creators working in Indian and other regional languages.', focus: ['Titles viewers search in their language', 'Subtitles to reach other regions', 'Brands targeting your region'] },
    ],
  },
  {
    name: 'Learning and news',
    niches: [
      { slug: 'education', name: 'Education', intro: 'For teachers, explainers and skill channels.', focus: ['Series that viewers finish', 'Subtitles for learners abroad', 'Partners that fit a learning audience'] },
      { slug: 'science-and-nature', name: 'Science and nature', intro: 'For science explainers, wildlife and environment channels.', focus: ['Showing your sources', 'Footage and image licences', 'Sponsors that do not undermine trust'] },
      { slug: 'technology', name: 'Technology and gadgets', intro: 'For reviewers and tech explainers.', focus: ['Independent, clearly disclosed reviews', 'Handling review units and embargoes', 'Titles that match the content'] },
      { slug: 'news-and-commentary', name: 'News and commentary', intro: 'For independent journalists and commentators.', focus: ['Footage and quote rights', 'Advertiser suitability', 'Account security'] },
      { slug: 'finance-and-business', name: 'Finance and business', intro: 'For business, money and career explainers.', focus: ['Rules on financial advice and promotion', 'Clear disclosure of paid links', 'Avoiding promises of returns'] },
      { slug: 'books-and-writing', name: 'Books and writing', intro: 'For book reviewers, authors and storytellers.', focus: ['Short formats from long reading', 'Quoting without copying too much', 'Publisher partnerships'] },
      { slug: 'motivation', name: 'Motivation and self-improvement', intro: 'For habits, productivity and personal growth channels.', focus: ['Honest claims about results', 'Original scripts and footage', 'Courses and memberships done fairly'] },
    ],
  },
  {
    name: 'Lifestyle',
    niches: [
      { slug: 'beauty', name: 'Beauty and makeup', intro: 'For tutorials, reviews and skincare.', focus: ['Disclosing gifted and paid products', 'Careful product claims', 'Brand campaigns with approvals'] },
      { slug: 'fashion', name: 'Fashion and style', intro: 'For styling, hauls and thrift creators.', focus: ['Lookbooks and short video', 'Affiliate links with disclosure', 'Usage rights for brand photos'] },
      { slug: 'food-and-cooking', name: 'Food and cooking', intro: 'For recipes, street food and reviews.', focus: ['Series by cuisine or occasion', 'Filming permission at venues', 'Kitchen and food brand partners'] },
      { slug: 'travel', name: 'Travel', intro: 'For destination guides and travel diaries.', focus: ['Disclosing sponsored trips', 'Local filming rules', 'Tourism and gear partners'] },
      { slug: 'fitness-and-sport', name: 'Fitness and sport', intro: 'For training, coaching and sport channels.', focus: ['Safe, honest guidance', 'Match footage rights', 'Equipment and apparel partners'] },
      { slug: 'health-and-wellness', name: 'Health and wellness', intro: 'For wellbeing, nutrition and mental health creators.', focus: ['Platform rules on health claims', 'Saying what is not medical advice', 'Choosing sponsors with care'] },
      { slug: 'photography', name: 'Photography', intro: 'For photographers and visual storytellers.', focus: ['Showing process as well as results', 'Licensing your images', 'Camera and software partners'] },
    ],
  },
  {
    name: 'Interests and community',
    niches: [
      { slug: 'kids-and-family', name: 'Kids and family', intro: 'For channels made for children and parents.', focus: ['Made-for-kids platform rules', 'Child privacy obligations', 'Family-safe brand partners'] },
      { slug: 'art-and-craft', name: 'Art and craft', intro: 'For artists, illustrators and makers.', focus: ['Time-lapses and tutorials', 'Commission and print enquiries', 'Protecting your designs'] },
      { slug: 'diy-and-home', name: 'DIY and home', intro: 'For repairs, interiors and gardening.', focus: ['Step-by-step series', 'Safety notes', 'Tool and home brand partners'] },
      { slug: 'cars-and-bikes', name: 'Cars and bikes', intro: 'For reviews, rides and restoration.', focus: ['Filming safely and legally', 'Disclosing loaned vehicles', 'Accessory partners'] },
      { slug: 'pets-and-animals', name: 'Pets and animals', intro: 'For pet owners and animal care channels.', focus: ['Animal welfare rules on platforms', 'Pet product partners', 'Short clips that travel well'] },
      { slug: 'farming-and-rural-life', name: 'Farming and rural life', intro: 'For farmers and village life creators.', focus: ['Content in local languages', 'Honest product demonstrations', 'Agriculture and equipment partners'] },
      { slug: 'spiritual-and-devotional', name: 'Spiritual and devotional', intro: 'For devotional music, talks and festivals.', focus: ['Rights in devotional music', 'Respectful monetisation', 'Event and festival coverage'] },
      { slug: 'sports-commentary', name: 'Sports commentary', intro: 'For analysis, reactions and fan channels.', focus: ['What match footage you may not use', 'Original graphics and analysis', 'Fan community partners'] },
    ],
  },
];

export const NICHES: Niche[] = NICHE_GROUPS.flatMap((group) => group.niches);

/** The ones shown where there is not room for all. */
export const FEATURED_NICHES: Niche[] = [
  'gaming', 'education', 'entertainment', 'technology', 'beauty', 'food-and-cooking',
  'travel', 'fitness-and-sport', 'music', 'comedy', 'finance-and-business', 'kids-and-family',
].map((slug) => NICHES.find((n) => n.slug === slug)!);
