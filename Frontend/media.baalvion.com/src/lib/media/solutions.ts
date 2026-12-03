// One page per service category. Statements must match what the team delivers.
import { PHOTOS, type Picture } from './photos';
import type { Point } from './story';

export interface Solution {
  slug: string;
  category: string;
  headline: [string, string];
  intro: string;
  picture: Picture;
  groups?: { name: string; text: string; services: string[] }[];
  process: Point[];
  standards: Point[];
  faqs: Point[];
}

export const SOLUTIONS: Solution[] = [
  {
    slug: 'channel-management',
    category: 'Management',
    headline: ['Your channel.', 'Run properly.'],
    intro: 'A dedicated manager for planning, publishing, packaging and platform issues, under a written agreement, while the channel stays yours.',
    picture: PHOTOS.creatorDesk,
    process: [
      ['Assessment', 'We review the channel, its history and your goals.'],
      ['Agreement', 'Scope, share and term are written down for you to accept.'],
      ['Plan', 'A publishing calendar and priorities for the coming period.'],
      ['Operate', 'Production, publishing support and issue handling.'],
      ['Review', 'Results and next steps are discussed against the plan.'],
    ],
    standards: [
      ['Ownership stays with you', 'The channel remains in your account and your content remains yours.'],
      ['Approval before publishing', 'Nothing is posted that you have not agreed to.'],
      ['No password sharing', 'Access uses the platform’s own permissions and can be withdrawn.'],
      ['Honest reporting', 'We report what happened, including what did not work.'],
    ],
    faqs: [
      ['Do I lose control of my channel?', 'No. You keep ownership and can remove our access at any time. Your agreement sets out notice and exit terms.'],
      ['What does management cost?', 'A share or fee defined in your written agreement. Applying is free.'],
      ['Do you guarantee growth?', 'No. We commit to the work in the agreement, not to a number of views or subscribers.'],
    ],
  },
  {
    slug: 'channel-growth',
    category: 'Channel growth',
    headline: ['Grow on evidence,', 'not guesswork.'],
    intro: 'Channel audits, content strategy and paid promotion planned around what your audience already watches.',
    picture: PHOTOS.workshop,
    process: [
      ['Audit', 'Titles, thumbnails, retention and publishing frequency are reviewed.'],
      ['Strategy', 'Formats, series and a calendar you can keep to.'],
      ['Test', 'One change at a time, so its effect can be read.'],
      ['Review', 'We keep what works and drop what does not.'],
    ],
    standards: [
      ['No artificial engagement', 'We never buy views, subscribers, likes or comments.'],
      ['Accurate packaging', 'Titles and thumbnails must match the video.'],
      ['Your decisions', 'We advise. You decide what to make.'],
      ['Platform rules first', 'Nothing that puts the channel at risk for a short-term gain.'],
    ],
    faqs: [
      ['How quickly will I see growth?', 'It depends on the channel, the niche and how consistently changes are applied. We do not promise a date.'],
      ['Do you need access to my analytics?', 'It helps. You choose what to share, using the platform’s own permissions.'],
      ['Is paid promotion required?', 'No. It is one option, with a budget you set.'],
    ],
  },
  {
    slug: 'brand-partnerships',
    category: 'Brand partnerships',
    headline: ['Brand work', 'with approvals on record.'],
    intro: 'Sponsorships for creators and managed campaigns for brands, from a reviewed brief to an approved deliverable.',
    picture: PHOTOS.crew,
    process: [
      ['Brief', 'Goals, deliverables, dates, budget and usage rights.'],
      ['Review', 'Our team checks the brief before any creator sees it.'],
      ['Match', 'Creators who opted in are invited and may decline.'],
      ['Approve', 'Drafts are submitted, revised and approved on record.'],
      ['Report', 'A campaign report you can download.'],
    ],
    standards: [
      ['Disclosure required', 'Paid content says it is paid, using the platform’s setting too.'],
      ['Consent to be listed', 'Brands see only creators who agreed to be listed.'],
      ['Written fees and rights', 'Payment and usage terms are agreed before work starts.'],
      ['No promised results', 'We do not guarantee views or sales.'],
    ],
    faqs: [
      ['How do brands start?', 'Register a company account. Our team verifies it before you can send a brief.'],
      ['Can a creator refuse a campaign?', 'Yes. Every invitation can be accepted or declined.'],
      ['Is payment taken on this website?', 'No. Fees and payment terms are agreed with you in writing.'],
    ],
  },
  {
    slug: 'production',
    category: 'Production',
    headline: ['Production that', 'keeps your schedule.'],
    intro: 'Video editing, thumbnails and channel branding with agreed revision rounds and delivery dates.',
    picture: PHOTOS.cameraRig,
    process: [
      ['Brief', 'Style, references, length and deadline.'],
      ['Draft', 'A first cut or concept for your review.'],
      ['Revise', 'The agreed number of revision rounds.'],
      ['Deliver', 'Final files, ready to publish.'],
    ],
    standards: [
      ['Licensed material only', 'Music and clips are used only with the right to use them.'],
      ['Your files', 'Delivered work and agreed source files are handed over.'],
      ['Clear deadlines', 'Dates are agreed before work begins.'],
      ['Confidential footage', 'Unpublished material is not shared.'],
    ],
    faqs: [
      ['How long does an edit take?', 'It depends on length and footage. The date is agreed before we start.'],
      ['Who owns the finished video?', 'Your agreement states ownership. For creator work, the content remains yours.'],
      ['Do you supply music?', 'Only from sources we are licensed to use for your purpose.'],
    ],
  },
  {
    slug: 'translation',
    category: 'Translation',
    headline: ['The same story,', 'in their language.'],
    intro: 'Subtitles, dubbing and metadata localisation to make your videos understandable and findable in more languages.',
    picture: PHOTOS.creatorMic,
    process: [
      ['Select', 'Choose videos and target languages.'],
      ['Translate', 'Script and metadata are adapted.'],
      ['Review', 'Names, terms and timing are checked.'],
      ['Publish', 'Files are delivered or added with your permission.'],
    ],
    standards: [
      ['Voice consent', 'No voice is replaced or recreated without written consent.'],
      ['Disclosure', 'Synthetic or altered audio is disclosed where platforms require it.'],
      ['Meaning over word count', 'Translations are reviewed for sense, not only accuracy of words.'],
      ['Your approval', 'You see the result before it is published.'],
    ],
    faqs: [
      ['Which languages do you cover?', 'Tell us the languages you need and we confirm availability before quoting.'],
      ['Subtitles or dubbing first?', 'Subtitles cost less and show whether an audience responds. Dubbing can follow.'],
      ['Will this increase views?', 'It can make a video accessible to more people. No result is guaranteed.'],
    ],
  },
  {
    slug: 'rights-and-security',
    category: 'Rights and security',
    headline: ['Protect the channel.', 'Prove the rights.'],
    intro: 'Rights management, copyright and policy response, and account security for creators and catalog owners, run as documented cases from first report to outcome.',
    picture: PHOTOS.archive,
    groups: [
      { name: 'Rights management', text: 'Establishing what you own, in which territories, and keeping the evidence in order before it is needed.', services: ['rights-management', 'content-rights'] },
      { name: 'Copyright and platform policy', text: 'Responding to claims, strikes and monetisation decisions accurately and inside platform deadlines.', services: ['strike-help', 'monetisation-appeals'] },
      { name: 'Account security and recovery', text: 'Reducing the risk of losing a channel, and knowing the official route back.', services: ['account-security', 'hacked-channel-help', 'troubleshooting'] },
    ],
    process: [
      ['Opened', 'You report the issue with a link and any platform deadline.'],
      ['Evidence', 'We list what is needed to support your position.'],
      ['Review', 'Ownership, licences and platform policy are checked.'],
      ['Submitted', 'The response goes to the platform on your authority.'],
      ['Resolved', 'The outcome is recorded and visible in your dashboard.'],
    ],
    standards: [
      ['Written authority', 'We act for a client only under a written agreement.'],
      ['Evidence before action', 'No removal request or dispute without a real right to rely on.'],
      ['No password sharing', 'Access uses the platform’s own permissions and can be withdrawn.'],
      ['The platform decides', 'We never promise the outcome of a claim, appeal or recovery.'],
    ],
    faqs: [
      ['Do you provide Content ID?', 'Not at present. YouTube grants it to eligible rights holders, and Baalvion Media does not hold that access.'],
      ['Can you remove a strike?', 'Only the platform can. We help you understand it and respond within the options it gives.'],
      ['Is this legal advice?', 'No. Counter-notifications and disputes with legal consequences may need a lawyer.'],
    ],
  },
  {
    slug: 'music',
    category: 'Music',
    headline: ['Release your music', 'with the paperwork done.'],
    intro: 'Release preparation and delivery to streaming services through distribution partners, with ownership and splits on file.',
    picture: PHOTOS.microphone,
    process: [
      ['Rights check', 'Ownership, samples and contributor splits are confirmed.'],
      ['Prepare', 'Audio, artwork and metadata are checked.'],
      ['Deliver', 'The release goes to distribution partners.'],
      ['Record', 'Release details and statements are kept together.'],
    ],
    standards: [
      ['Cleared samples only', 'Uncleared material is not released.'],
      ['Splits in writing', 'Every contributor’s share is agreed first.'],
      ['No stream manipulation', 'No bought plays or playlist schemes.'],
      ['Your masters', 'Ownership does not transfer unless a written agreement says so.'],
    ],
    faqs: [
      ['Do I keep my rights?', 'Yes, unless you agree otherwise in writing.'],
      ['When will my track be live?', 'Each store sets its own timing. We recommend allowing several weeks.'],
      ['Can I release a cover?', 'Only with the permissions the composition requires.'],
    ],
  },
  {
    slug: 'earnings',
    category: 'Earnings',
    headline: ['See every figure.', 'Check every line.'],
    intro: 'Itemised statements showing gross revenue, our share, the net amount and whether it has been paid.',
    picture: PHOTOS.planning,
    process: [
      ['Record', 'Each earning is entered with source and reference.'],
      ['Confirm', 'Funds are confirmed as received.'],
      ['Approve', 'One person prepares a payment run and another approves it.'],
      ['Pay', 'Payment is made and marked on your statement.'],
    ],
    standards: [
      ['Itemised entries', 'Gross, share and net on every line.'],
      ['Cleared funds only', 'Nothing is scheduled before the money is confirmed.'],
      ['Dual authorisation', 'The preparer cannot approve the payment run.'],
      ['Audit trail', 'Entries and decisions are logged.'],
    ],
    faqs: [
      ['Is this all of my income?', 'It covers earnings recorded with Baalvion Media, not income you receive elsewhere.'],
      ['Can I download statements?', 'Yes, as a spreadsheet file from your dashboard.'],
      ['Is it a tax document?', 'No. Ask your accountant about tax treatment.'],
    ],
  },
  {
    slug: 'revenue-diversification',
    category: 'Revenue diversification',
    headline: ['More than', 'one revenue stream.'],
    intro: 'Fan memberships, continuous live streaming and distribution to further platforms, built on content you have the rights to use.',
    picture: PHOTOS.videographer,
    process: [
      ['Check eligibility', 'Platform requirements and your rights are reviewed.'],
      ['Design', 'Format, schedule and offer are planned.'],
      ['Launch', 'Setup with your approval.'],
      ['Monitor', 'Results and policy notices are followed.'],
    ],
    standards: [
      ['Rights first', 'Only content cleared for the platform and territory.'],
      ['Platform policy', 'We advise against formats likely to be treated as repetitive.'],
      ['Written terms', 'Shares and fees are agreed before launch.'],
      ['No income promises', 'Revenue depends on your audience.'],
    ],
    faqs: [
      ['Will this work for a small channel?', 'Some features have platform eligibility thresholds. We check them first.'],
      ['Can streaming old videos earn money?', 'It can, but platforms may limit monetisation of repetitive streams.'],
      ['Do I need new content?', 'Not always. Memberships do need perks you can keep delivering.'],
    ],
  },
  {
    slug: 'ai-tools',
    category: 'AI tools',
    headline: ['AI assistance,', 'human judgement.'],
    intro: 'AI-assisted topic research, title and thumbnail options and comment insights, reviewed by our team before they reach you.',
    picture: PHOTOS.filming,
    process: [
      ['Input', 'You share the goals and the material to be used.'],
      ['Draft', 'AI-assisted suggestions are produced.'],
      ['Review', 'Our team checks and edits them.'],
      ['Decide', 'You choose what to use.'],
    ],
    standards: [
      ['Human review', 'Nothing generated is delivered unchecked.'],
      ['Permission for data', 'Comments or footage are processed only with your agreement.'],
      ['Original work', 'We advise against mass-produced, templated videos.'],
      ['Disclosure', 'Realistic altered or synthetic content is labelled as platforms require.'],
    ],
    faqs: [
      ['Is this software I log in to?', 'It is a service our team delivers to you.'],
      ['Will AI content affect monetisation?', 'Platforms restrict mass-produced and unoriginal content. We help you use AI without replacing your own work.'],
      ['Who owns the output?', 'Your agreement states ownership and any limits that apply.'],
    ],
  },
  {
    slug: 'partner-programmes',
    category: 'Partner programmes',
    headline: ['Grow the network', 'you trust.'],
    intro: 'Creator referrals and affiliate partnerships on written terms, with clear disclosure.',
    picture: PHOTOS.cityPhotographer,
    process: [
      ['Join', 'Ask for your referral code or an affiliate plan.'],
      ['Agree', 'Terms and any reward are set out in writing.'],
      ['Share', 'Introduce creators or partners, with disclosure.'],
      ['Track', 'See what joined through you.'],
    ],
    standards: [
      ['Written terms', 'No reward applies until its terms are in writing.'],
      ['Disclose the link', 'Your audience is told when you may earn.'],
      ['No spam', 'No mass messaging or misleading claims.'],
      ['Same review', 'Referred creators are assessed like everyone else.'],
    ],
    faqs: [
      ['What is the referral reward?', 'It is published in written terms before it applies. Ask us for the current position.'],
      ['Do referrals guarantee acceptance?', 'No. Every creator is reviewed.'],
      ['Can I refer a brand?', 'Yes. Write to us with an introduction.'],
    ],
  },
];

/** The category as a heading, and as it reads inside a sentence. */
export const labelOf = (category: string) => (category === 'Management' ? 'Channel management' : category);
export const inSentence = (category: string) => {
  const label = labelOf(category);
  return label.startsWith('AI ') ? label : label.toLowerCase();
};

export const solutionFor = (category: string) => SOLUTIONS.find((s) => s.category === category)!;
export const solutionPath = (category: string) => `/solutions/${solutionFor(category).slug}`;
