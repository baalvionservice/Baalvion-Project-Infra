// The one place for the product's name, address, prices and contact details. Change them here and the whole site follows.
export const site = {
  name: 'Baalvion Research',
  short: 'Research',
  tagline: 'Keyword, hashtag and trend intelligence for YouTube',
  description:
    'Find what to make next. See who ranks for any keyword in any country, which hashtags the winners use, when they posted, and whether a small channel has a real chance. Free, with official YouTube data.',
  // Set SITE_URL when building. The default is only for local work.
  url: (process.env.SITE_URL || 'http://localhost:3045').replace(/\/$/, ''),
  company: 'Baalvion Industries Private Limited',
  companyUrl: 'https://baalvion.com',
  // Must be a mailbox that is read. Set SITE_CONTACT_EMAIL when building.
  contactEmail: process.env.SITE_CONTACT_EMAIL || 'support@baalvion.com',
  // Grievance officer mailbox (India) and the mailbox that answers help and billing requests.
  grievanceEmail: process.env.SITE_GRIEVANCE_EMAIL || 'support@baalvion.com',
  supportEmail: process.env.SITE_SUPPORT_EMAIL || 'support@baalvion.com',
  // The operating company, as published on Baalvion's other sites. Payment gateways check that the legal name and a way to reach us are visible.
  cin: 'U43121OD2025PTC048479',
  gstin: '21AANCB3490M1ZF',
  registeredOffice: 'C/o Dilip Kumar Kuldeep, Upper Mania, PO Pakjhola, Semiliguda, Koraput, Odisha 764036, India',
  operatingOffice: 'Yeshwant Avenue Building, NX Road, Y K Nagar, Virar West, Virar, Maharashtra 401303, India',
  phone: '+91 89512 84770',
  lastUpdated: '16 December 2026',
  // The Chrome Web Store page. Set live to true on the day the store shows the extension, so no button points at a page that is not there yet.
  extensionStore: { live: false, url: 'https://chromewebstore.google.com/detail/ocfhcedkdlmpldfgollgongibdmidhhj' },
} as const;

// "free" is live. The paid plans take names for a waiting list until payments are switched on, so prices stay null.
export const plans = [
  {
    id: 'free',
    name: 'Free',
    price: '$0',
    blurb: 'For trying it and for occasional checks.',
    features: ['Any keyword, 30+ countries', 'Ranking, tags, hashtags and posting times', 'Trending by country and category', 'Saved results load instantly'],
    live: true,
  },
  {
    id: 'creator',
    name: 'Creator',
    price: null,
    blurb: 'For one channel that checks keywords every week.',
    features: ['Everything in Free', 'Save keywords and compare over time', 'Weekly email of new small-channel openings', 'Track up to 10 competitor channels'],
    live: false,
  },
  {
    id: 'agency',
    name: 'Agency',
    price: null,
    blurb: 'For teams that research for several channels or clients.',
    features: ['Everything in Creator', 'Track up to 100 channels', 'Shareable reports for clients', 'Seats for your team'],
    live: false,
  },
] as const;

export const faqs = [
  {
    q: 'Is a ranking guaranteed?',
    a: 'No, and nobody can honestly promise one. YouTube shows different results to different people, in different places, at different times. We show a snapshot of what YouTube returned for that keyword and country when we checked, and label it as one.',
  },
  {
    q: 'Where does the data come from?',
    a: 'From the official YouTube Data API. We do not scrape YouTube. Every result carries its date, and a result that others searched recently is served from a saved copy so it loads instantly.',
  },
  {
    q: 'What does the opportunity score mean?',
    a: 'It is our own rule of thumb, from 0 to 100, not a YouTube number. It rises when small channels already get thousands of views on a keyword, when the top results are not all from giant channels, and when most results are full-length videos. It falls when large channels own the top.',
  },
  {
    q: 'How is "best time to post" worked out?',
    a: 'From the publishing day and hour of videos that beat their own channel’s size for that keyword, shown in the country’s local time. If fewer than eight such videos exist we say there is not enough data instead of guessing.',
  },
  {
    q: 'Do you show revenue?',
    a: 'Not on this site. Public figures from YouTube cannot reveal what another channel earns, and we will not present estimates as facts.',
  },
  {
    q: 'Does it work for my niche and language?',
    a: 'Yes. It works for any keyword, in 30+ countries and in the language of your audience. Results depend on how much people publish about the topic.',
  },
  {
    q: 'Is it really free?',
    a: 'Yes, today. Each new keyword uses a small part of a daily allowance that YouTube gives us, so at busy times a brand-new keyword may ask you to try again later while saved ones stay instant. Paid plans will add saving, alerts and tracking.',
  },
] as const;
