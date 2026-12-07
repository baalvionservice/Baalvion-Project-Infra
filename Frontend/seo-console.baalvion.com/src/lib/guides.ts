/** Help guides. Each one describes what the product does today; change a guide with the feature. */
export interface Guide {
  slug: string;
  title: string;
  summary: string;
  steps: string[];
  notes?: string[];
  more?: { href: string; label: string }[];
}

export const GUIDES: Guide[] = [
  {
    slug: 'first-check', title: 'Run your first free check', summary: 'Check one page of any website in under a minute, with no account.',
    steps: ['Open the free check and type a page address, such as example.com or example.com/about.', 'Press Check this page and wait. It can take up to half a minute.', 'Your report opens. Its address is yours to keep: anyone who has it can read it, so share it on purpose.'],
    notes: ['The check reads one page, plus the site’s robots.txt file.', 'You can check ten times a day. Checking the same page again within ten minutes shows the earlier result.'],
    more: [{ href: '/check', label: 'Open the free check' }, { href: '/help/read-your-report', label: 'Read your report' }],
  },
  {
    slug: 'read-your-report', title: 'Read your report', summary: 'What each part of a report tells you, and where to start.',
    steps: ['Start with What to fix. Problems are listed worst first, each with an instruction.', 'Open Who can read this page to see whether Google, Bing, ChatGPT search, Claude search and Perplexity are allowed in. Crawlers used for AI training are shown separately because blocking them is your choice.', 'Ready to be quoted in answers is a checklist, not a score you can rely on. It shows whether the page gives short, clear answers and says who wrote it and when.', 'The sections below, from keywords to links and images, show what the page contains, so you can see why a problem was raised.'],
    notes: ['If the page builds its text with scripts, the report also says how many words appear once scripts run.'],
    more: [{ href: '/how-we-score', label: 'How the score is worked out' }],
  },
  {
    slug: 'add-a-website', title: 'Add a website and confirm it is yours', summary: 'Whole-site audits start after you prove you control the website.',
    steps: ['Sign in, press Add website, and enter its name and address.', 'Open the website. A box called Confirm this website is yours shows a code.', 'At the company that manages your domain, add a DNS record of type TXT. For the name use your domain without www, such as example.com. For the value paste the code exactly.', 'Press Check now. DNS changes can take some hours, so if it is not found yet, try again later.', 'When it is confirmed, press Run audit.'],
    notes: ['This stops anyone auditing a website that is not theirs.', 'The free plan includes one website. Paid plans include more.'],
    more: [{ href: '/pricing', label: 'See plans' }],
  },
  {
    slug: 'fix-and-prove', title: 'Fix a problem and prove it worked', summary: 'Work through the list, then let the next check confirm each fix.',
    steps: ['Open Issues. Start with critical and high problems.', 'Give an issue to the person who will fix it, and add notes as you go.', 'Make the change on your website.', 'Run another audit, or check the page again with the free check. A problem that is gone is marked fixed by itself, and the report shows what changed since last time.'],
    notes: ['An issue is marked fixed only when the audit looked at that page again and no longer found it.', 'You can ignore an issue you have decided to keep. It stays ignored.'],
  },
  {
    slug: 'allow-ai-search', title: 'Let AI search read your website', summary: 'How robots.txt decides which assistants can read your pages.',
    steps: ['Open your report and look at Who can read this page.', 'Blocked ChatGPT search, Claude search or Perplexity means your robots.txt has a Disallow rule for that crawler (OAI-SearchBot, Claude-SearchBot, PerplexityBot).', 'If you want to appear in their answers, remove that rule or allow the crawler. Ask whoever manages your website to do this.', 'Run the check again to confirm.'],
    notes: ['Allowing a crawler does not promise a service will show your page.', 'Training crawlers such as GPTBot and ClaudeBot are a separate choice. Blocking them does not affect appearing in search.', 'The free tool on this site can read your server log and show which crawlers actually visit.'],
    more: [{ href: '/tools/ai-crawlers', label: 'See which AI crawlers visit you' }],
  },
  {
    slug: 'check-form-for-your-site', title: 'Put the free check on your own website', summary: 'For agencies: show the check under your name and receive the people who use it.',
    steps: ['Open Enquiries in the console.', 'Set the name shown and a button colour.', 'Copy the code under Paste this into your website and add it to a page of your site.', 'People who use the form enter their email and agree to be contacted. Their address, the website they checked and the result appear in Enquiries.'],
    notes: ['You are responsible for how you use those details: contact people only about what they agreed to, and delete an entry if asked.', 'The number of enquiries a month depends on your plan.'],
  },
  {
    slug: 'team-and-clients', title: 'Invite your team and your clients', summary: 'Give each person the access they need and no more.',
    steps: ['Open Team and choose Invite someone.', 'Pick a role. Admins manage websites and people, members work on issues, viewers only read, and clients see only the reports you choose.', 'For a client, tick the websites they may see. Client logins come with a paid plan.', 'You get a link to send. It works once, for seven days, and only for that email address.'],
    notes: ['Everyone except clients sees all of the workspace’s websites.', 'You can change a client’s websites later, or switch a person off.'],
  },
  {
    slug: 'client-reports', title: 'Send a report to a client', summary: 'A report under your name, saved as a PDF.',
    steps: ['Run an audit of the website.', 'Open the website and press Client report.', 'Press Save as PDF or print and choose Save as PDF in the window that opens.'],
    notes: ['The report uses the name and colour set in Enquiries.', 'The monthly summary email for each website can also go to your clients.'],
  },
  {
    slug: 'plans-and-refunds', title: 'Plans, payment and refunds', summary: 'How buying works.',
    steps: ['Open Plan in the console and choose one month or one year.', 'Choose how to pay. You are taken to the payment provider’s own page; we never see your card.', 'When the payment is confirmed, your plan starts. This page updates by itself.', 'A plan does not renew by itself. A week before it ends you get an email and a notice in the console.'],
    notes: ['Prices are in US dollars. PayPal cannot charge rupees.', 'If your plan ends you return to the free limits and nothing is deleted.'],
    more: [{ href: '/refunds', label: 'The refund rule' }, { href: '/pricing', label: 'Prices' }],
  },
  {
    slug: 'when-something-fails', title: 'When something does not work', summary: 'The common stops, and what to do.',
    steps: ['The check says the page could not be read: make sure the address is right and the website is up, and that it is not blocking automated visits.', 'The ownership check does not find your record: add the TXT record on the domain without www, paste the code exactly, and wait. DNS can take some hours.', 'An audit failed: the failure reason is shown on the website. Run it again; if it keeps failing, use the support button.', 'You paid but the plan did not start: wait a few minutes, then use the support button with your account email. Do not pay again.'],
    notes: ['The support button is on every page of the console and this website.'],
  },
];

export const guide = (slug: string) => GUIDES.find((g) => g.slug === slug);
