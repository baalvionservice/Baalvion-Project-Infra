// Help articles. Each one is written from what the product and its backend actually do. If behaviour changes, change the article in the same commit.
export type Block = { h: string } | { p: string } | { ul: string[] } | { note: string };
export interface Article {
  slug: string;
  title: string;
  summary: string;
  updated: string;
  body: Block[];
  related: { href: string; label: string }[];
}

export const HELP_UPDATED = '2 December 2026';

export const articles: Article[] = [
  {
    slug: 'connect-youtube',
    title: 'Connect your YouTube channel',
    summary: 'What connecting does, what we ask Google for, and how to undo it.',
    updated: HELP_UPDATED,
    body: [
      { p: 'Connecting your channel shows your own real numbers on the dashboard: views, watch time and subscribers from YouTube Analytics. Open My channels and choose Connect YouTube. Google then shows its own permission screen.' },
      { h: 'What we ask Google for' },
      { ul: [
        'Read-only access to your channel (youtube.readonly) and to YouTube Analytics (yt-analytics.readonly).',
        'Read-only access to Analytics revenue (yt-analytics-monetary.readonly). Revenue appears only if YouTube returns it for your channel. If your channel is not monetised, there is none to show.',
        'We never post, edit, delete or change anything on your channel.',
      ] },
      { h: 'What happens next' },
      { p: 'After you connect, the first sync can take a little while, and the dashboard says it is preparing rather than showing made-up numbers. Connected channels are refreshed about once a day. If a refresh fails, the channel shows a note asking you to reconnect.' },
      { h: 'Disconnecting' },
      { p: 'Choose Disconnect next to the channel. That removes our access at Google and deletes the numbers we saved for that channel. You can also remove access yourself from your Google account permissions page.' },
      { note: 'How many channels you can connect depends on your plan. If you reach the number, disconnect one first.' },
    ],
    related: [{ href: '/channels', label: 'My channels' }, { href: '/help/your-data', label: 'Your data: download and delete' }],
  },
  {
    slug: 'keyword-explorer',
    title: 'The keyword explorer and the opportunity score',
    summary: 'What a check shows, where the data comes from and what the score does and does not mean.',
    updated: HELP_UPDATED,
    body: [
      { p: 'Type a keyword and choose a country. The explorer shows who ranked for it when we checked, the tags and hashtags the winners use, and the days and hours that videos which beat their own channel’s size were posted.' },
      { h: 'Where the data comes from' },
      { p: 'From the official YouTube Data API, not scraping. Every result carries the date it was checked. If someone searched the same keyword recently, you get a saved copy so it loads instantly. A fresh check can use a little of our daily YouTube allowance, which is why plans have a limit on fresh searches per hour.' },
      { h: 'The opportunity score' },
      { p: 'A number from 0 to 100 that is our own rule of thumb, not a YouTube number. It goes up when small channels already get thousands of views on the keyword, when the top results are not all from giant channels, and when most results are full-length videos. It goes down when large channels own the top.' },
      { ul: [
        'It is a guide, not a guarantee. Nobody outside YouTube can promise a ranking or a result.',
        'We have not yet proved the score predicts success. Our plan for testing it is written on the Methodology page.',
        'Best time to post is shown only when at least eight qualifying videos exist. Otherwise we say there is not enough data.',
      ] },
      { note: 'YouTube shows different results to different people, in different places, at different times. A result here is one snapshot, and is labelled as one.' },
    ],
    related: [{ href: '/explore', label: 'Keyword explorer' }, { href: '/methodology', label: 'Methodology' }, { href: '/help/limits', label: 'Limits and what we cannot show' }],
  },
  {
    slug: 'tracking',
    title: 'Save keywords and track channels',
    summary: 'How saved keywords, keyword tracking, competitor channels and the topic gap work.',
    updated: HELP_UPDATED,
    body: [
      { p: 'Saving and tracking need a verified email address. We send a link when you sign up.' },
      { h: 'Saved keywords and keyword tracking' },
      { p: 'Save a keyword from a result. Each time you re-check it, we store the score and typical views. The Keyword tracking page draws one point per day that a keyword was checked, over 30 to 365 days, with the change from the first to the last point.' },
      { note: 'Keyword tracking shows how the opportunity score moved between your checks. It is not your rank on YouTube search and it is not search volume.' },
      { h: 'Tracking other channels' },
      { p: 'Paste a channel link or handle on Saved & tracked. You see public numbers only: subscribers, views in the last 30 days, typical views and uploads. Growth is worked out from snapshots we take ourselves, so it needs at least two checks before a growth figure appears. Each channel shows when it was last checked. We never show another channel’s earnings.' },
      { h: 'Compare channels and Topic gap' },
      { p: 'Compare channels puts the channels you track side by side and, for each, shows a rule-based audit of its public numbers. It describes what the channel does; it does not predict results. Topic gap lists tags that your tracked channels use on recent videos and that you have not saved as keywords. Creators can leave tags empty, so it is a sample, not their full strategy.' },
      { note: 'How many keywords you can save and channels you can track depends on your plan.' },
    ],
    related: [{ href: '/tracking', label: 'Keyword tracking' }, { href: '/compare', label: 'Compare channels' }, { href: '/gap', label: 'Topic gap' }],
  },
  {
    slug: 'billing',
    title: 'Plans, payments and cancelling',
    summary: 'How paying works, when a plan changes, and what happens when you cancel.',
    updated: HELP_UPDATED,
    body: [
      { p: 'Payments are taken on Razorpay’s own page. We never see or store your card details. Prices come from our plan catalogue and are shown in the currency you choose, only where a price exists in that currency. Taxes may be added at payment.' },
      { h: 'When your plan changes' },
      { ul: [
        'Your plan changes only after Razorpay confirms the payment to us. Closing the payment page does not change your plan by itself.',
        'Upgrades start straight away. Downgrades start at the end of the period you already paid for.',
        'To switch between monthly and yearly, or to change currency, cancel and subscribe again after your current period ends.',
      ] },
      { h: 'Cancelling' },
      { p: 'Cancel on the Plan & billing page. You keep your plan until the end of the period you paid for, then you move to Free. Your saved data stays; limits of the Free plan apply.' },
      { h: 'If a payment fails' },
      { p: 'The Plan & billing page shows that a payment failed and the reason Razorpay gave. Payment history, with amounts and statuses, is on the same page.' },
      { h: 'Coupons' },
      { p: 'If you have a code, enter it on the Plan & billing page before you choose a plan.' },
      { note: 'Limits on every plan are fair-use allowances, not unlimited use.' },
    ],
    related: [{ href: '/plan', label: 'Plan & billing' }, { href: '/pricing', label: 'Pricing' }],
  },
  {
    slug: 'your-data',
    title: 'Your data: download and delete',
    summary: 'What the download contains, what the delete button removes, and what it does not.',
    updated: HELP_UPDATED,
    body: [
      { h: 'Download my data' },
      { p: 'On the Saved & tracked page, choose Download my data. You get one file with everything Baalvion Research keeps about your account: saved keywords and their checks, tracked and connected channels, AI usage, content-check reports, workspaces, business records, connected browsers, your set-up answers, share links, plan and payment history. Google access tokens are stored encrypted and are never included.' },
      { h: 'Delete' },
      { p: 'The delete button at the bottom of the same page is labelled “Delete all my saved keywords”, but the request it sends removes more than keywords. It removes, in one go: saved keywords and their history, tracked channels, connected channels (including our access at Google), AI usage, content-check reports, workspaces, business records, connected browsers, your set-up answers and share links.' },
      { note: 'It does not remove payment records, your subscription record, or the sign-in account itself. It cannot be undone.' },
      { h: 'Closing the account' },
      { p: 'Closing the sign-in account itself is not a button yet. Write to us from the address you signed up with (see Contact support). Payment records are not deleted by the button above, and we have not yet published how long they are kept; ask us if you need to know.' },
    ],
    related: [{ href: '/account', label: 'Saved & tracked' }, { href: '/privacy', label: 'Privacy policy' }, { href: '/help/contact', label: 'Contact support' }],
  },
  {
    slug: 'share-links',
    title: 'Share your dashboard with a link',
    summary: 'Read-only links: who can see what, how long they last, and how to revoke them.',
    updated: HELP_UPDATED,
    body: [
      { p: 'On the dashboard choose Share to make a read-only link, for example for a client or a collaborator. The person does not need an account.' },
      { ul: [
        'A link lasts 7, 30 or 90 days (30 by default). You can have up to 5 active links.',
        'You can revoke a link at any time. Expired, revoked and unknown links all show the same “not found” page, so a link cannot be probed.',
        'The shared page is a reduced snapshot. It has no email address, no money or deals, no usage figures and no plan information.',
        'It is a snapshot for reading, not live collaboration.',
        'Shared pages ask search engines not to index them.',
      ] },
      { note: 'Anyone who has the link can open it until it expires or you revoke it, so treat it like a password and send it only to people you trust.' },
    ],
    related: [{ href: '/dashboard', label: 'Dashboard' }],
  },
  {
    slug: 'browser-extension',
    title: 'The browser extension',
    summary: 'What the extension can and cannot do, and how to connect it.',
    updated: HELP_UPDATED,
    body: [
      { p: 'The extension shows opportunity scores on YouTube while you browse and lets you save keywords to your account. Open Browser extension in your account, choose Get a connection code, and paste the code into the extension.' },
      { ul: [
        'The code is single-use and expires after a few minutes. Never share it. Baalvion will never ask you for it.',
        'A connected browser can only save keywords to your account, read your saved keywords and plan, and ask for suggestions from them.',
        'It cannot see your channel analytics, files, projects or billing.',
        'Up to 5 browsers can be connected. Disconnect any browser from the same page.',
        'The title check in YouTube Studio runs inside your browser and is not sent anywhere.',
      ] },
    ],
    related: [{ href: '/extension', label: 'Browser extension' }],
  },
  {
    slug: 'limits',
    title: 'Limits and what we cannot show',
    summary: 'The numbers people ask for that YouTube does not give us, and so we do not show.',
    updated: HELP_UPDATED,
    body: [
      { p: 'We use only data YouTube publishes through its official API, plus what you connect yourself. That is why some things you may expect from other SEO tools are not here. We would rather leave a gap than fill it with a guess.' },
      { h: 'We do not show' },
      { ul: [
        'Search volume. YouTube does not publish how many times a term is searched.',
        'Another channel’s private analytics: their traffic sources, watch time, impressions or click-through rate. Only the owner can see those. We show public numbers for channels you track.',
        'Other channels’ earnings. Revenue appears only for your own connected channel, and only when YouTube returns it.',
        'Backlinks and website traffic. This product is about YouTube.',
        'A guaranteed ranking, or a promise that a high score means views.',
      ] },
      { h: 'What to keep in mind' },
      { ul: [
        'Results are snapshots. YouTube varies results by person, place and time.',
        'Public numbers are as fresh as the last check, and each shows when that was.',
        'AI suggestions can be wrong. Read them before you use them.',
        'Plan limits are fair-use allowances, not unlimited use, and our daily YouTube allowance is finite. When it runs out, a fresh check may wait.',
      ] },
    ],
    related: [{ href: '/not-available', label: 'Tools we leave out, and why' }, { href: '/methodology', label: 'Methodology' }, { href: '/faq', label: 'Questions and answers' }],
  },
];

export const bySlug = (slug: string) => articles.find((a) => a.slug === slug);
