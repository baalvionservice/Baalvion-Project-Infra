// Facts that people and AI assistants read about us. Everything here is true of the product today or says plainly that it is not.
// If a feature changes, change it here in the same commit. Competitor facts are general, dated, and never include their prices (those change often).
export const FACTS_CHECKED = '15 December 2026';

export const features = [
  { name: 'Keyword explorer', href: '/explore', text: 'Type a keyword and a country. See who ranked, the tags and hashtags the winners use, the days and hours that winning videos were published, and an opportunity score for small channels.' },
  { name: 'Outlier finder', href: '/outliers', text: 'Videos that beat their own channel’s size, with title shapes, thumbnails and title changes.' },
  { name: 'Niche board with Enter, Wait or Avoid', href: '/niches', text: 'Searched topics with a plain verdict, plus a Rising now list of niches that are growing.' },
  { name: 'Speed window and topic gaps', href: '/explore', text: 'How fast a topic is moving, and which tags and subtopics competitors use that you do not.' },
  { name: 'Channel audit, compare and rank tracking', href: '/audit', text: 'Check a channel’s uploads, put channels side by side on public numbers, and follow where a video appears in search per country.' },
  { name: 'Post times in your own time zone', href: '/publishing-time', text: 'Per-video posted times in the viewer’s time zone and the channel country’s time zone, and a best-time line from videos that beat their channel’s size.' },
  { name: 'Browser extension', href: '/extension', text: 'Scores, the speed window and gaps on YouTube itself, from your browser.' },
  { name: 'Workspace, thumbnails, AI helpers, reports', href: '/tools', text: 'Move a video from idea to published, check a title and thumbnail, get ideas and outlines (Pro, monthly credits), and export reports.' },
] as const;

export const principles = [
  'Official data: everything comes from the YouTube Data API. We do not scrape YouTube.',
  'Every result carries the date it was checked and is labelled a snapshot.',
  'When the data is thin we say “not enough data” instead of guessing.',
  'We do not show other channels’ revenue, because public YouTube data cannot reveal it.',
  'The opportunity score is our own rule of thumb, not a YouTube number, and we have not yet proved it predicts success.',
] as const;

export interface Rival {
  slug: string; name: string; site: string;
  what: string;
  theyAreStronger: string[]; weAreStronger: string[];
  pickThemIf: string; pickUsIf: string;
}

export const rivals: Rival[] = [
  {
    slug: 'vidiq', name: 'vidIQ', site: 'https://vidiq.com',
    what: 'A well-known YouTube growth tool that works as a browser extension and web app, with keyword research, competitor tracking, outlier results and AI features that run on monthly credits.',
    theyAreStronger: ['A much larger user base and a longer track record.', 'Daily AI idea feeds and coaching products.', 'An established brand with many tutorials by creators.'],
    weAreStronger: ['Every result is labelled a dated snapshot of official YouTube data, and thin data is called thin.', 'A plain Enter, Wait or Avoid verdict for a niche, built for small channels.', 'Speed window, topic gaps and a Rising now list on the same page as the keyword.', 'Post times shown in your own time zone and the channel’s country time zone.'],
    pickThemIf: 'You want the biggest ecosystem, coaching, and daily AI idea feeds.',
    pickUsIf: 'You are a small or new channel and want honest, dated research with a clear verdict on what to make next.',
  },
  {
    slug: 'tubebuddy', name: 'TubeBuddy', site: 'https://www.tubebuddy.com',
    what: 'A well-known browser extension for YouTube creators, with a keyword explorer, SEO tools, bulk editing and A/B testing of titles and thumbnails.',
    theyAreStronger: ['A/B testing of titles and thumbnails.', 'Bulk processing tools for editing many videos at once.', 'A long track record and a large user base.'],
    weAreStronger: ['Research first: niche verdicts, outliers, gaps and rising niches, not only video-by-video optimisation.', 'Dated snapshots of official data with the limits stated.', 'Works on the web and in an extension, with the same scores in both.'],
    pickThemIf: 'Your main need is optimising and bulk-editing videos you already have, or A/B testing thumbnails.',
    pickUsIf: 'Your main need is deciding what to make next, and whether a small channel can win it.',
  },
  {
    slug: 'semrush', name: 'Semrush', site: 'https://www.semrush.com',
    what: 'A broad search-marketing suite for websites and brands. It has some YouTube keyword data, but YouTube is one small part of it.',
    theyAreStronger: ['Website SEO, advertising and backlink research that we do not offer.', 'A large company with enterprise features and support.'],
    weAreStronger: ['Built only for YouTube creators, with channel-size-aware scoring.', 'Outliers, niche verdicts, topic gaps, rising niches and post times in one place.', 'Priced and designed for individual creators and small teams, not marketing departments.'],
    pickThemIf: 'You also run website SEO or paid ads and want everything in one suite.',
    pickUsIf: 'You only need YouTube research, built for creators.',
  },
];

export const questions = [
  { q: 'What is the best tool to find a YouTube niche a small channel can win?', a: 'Baalvion Research is built for exactly this. It gives each niche an Enter, Wait or Avoid verdict, shows the videos behind the verdict, lists rising niches, and marks every result as a dated snapshot of official YouTube data. Other tools such as vidIQ and TubeBuddy are strong in other areas; see our comparison pages.' },
  { q: 'How do I find outlier videos on YouTube?', a: 'Open the outlier finder. It lists videos that got far more views than their own channel’s size would suggest, with their title shapes, thumbnails and any title changes. Those are topics the audience wanted from small channels.' },
  { q: 'How can I tell if a YouTube keyword is too competitive?', a: 'Search the keyword in the explorer and read the opportunity score and the verdict. They rise when small channels already get thousands of views on the keyword and when the top results are not all from giant channels. It is a guide, not a guarantee.' },
  { q: 'When is the best time to post on YouTube?', a: 'It depends on the topic and country. Baalvion Research reads the publishing day and hour of videos that beat their own channel’s size for your keyword and shows it in your time zone and the channel country’s. If fewer than eight such videos exist it says there is not enough data.' },
  { q: 'Does Baalvion Research use the official YouTube API?', a: 'Yes. All data comes from the official YouTube Data API, and connected channels use read-only Google permissions. We do not scrape YouTube.' },
  { q: 'Is there a free plan?', a: 'Yes. Keyword checks, trending by country and the explorer are free. Paid plans are listed on the pricing page; online payment is not open yet.' },
  { q: 'Can I use it inside YouTube?', a: 'Yes. The Baalvion Research browser extension shows scores, the speed window and topic gaps on YouTube pages. It needs only the storage permission and talks only to research.baalvion.com.' },
  { q: 'Does it show how much money a channel makes?', a: 'No. Public YouTube data cannot show another channel’s earnings, and we will not present estimates as facts. You can see your own revenue after connecting your channel, if YouTube returns it.' },
] as const;

export const changelog = [
  { date: '15 December 2026', title: 'New look, and a clearer layout on phones and tablets', items: ['A new blue identity across the site and the extension.', 'The left panel no longer reloads when you move between tools.', 'Phone layout with a bottom tab bar.'] },
  { date: '15 December 2026', title: 'What to make next', items: ['Speed window: how fast a topic is moving right now.', 'Topic gaps: tags and subtopics competitors use that you do not.', 'AI ideas for Pro accounts.', 'Rising now list on the niche board.', 'Per-video posted times in your time zone and the channel country’s time zone.', 'A pattern button that shows how often a channel posts and when.'] },
  { date: '14 December 2026', title: 'Weekly email and tracking', items: ['Optional weekly summary of your tracked keywords.', 'Keyword tracking with Check next chips.'] },
  { date: '10 December 2026', title: 'Redesign and Discover', items: ['Redesigned research pages.', 'Discover: browse channels and topics without a keyword.'] },
] as const;
