// How Baalvion Media works. Each statement must match what the team does and what the dashboards enforce.
import { COMPANY } from './company';

export type Point = [title: string, text: string];

export const WHAT_WE_DO: Point[] = [
  ['Channel management', 'A named manager works with you on planning, publishing, packaging and the problems that come up.'],
  ['Rights and channel safety', 'We keep your ownership records and work through claims, strikes and copied videos with you.'],
  ['Brand partnerships', 'Brands send a brief, we review it, and you decide whether to take part.'],
  ['Clear money records', 'Every earning is listed with the gross amount, our share and what is due to you.'],
];

export const CREATOR_BENEFITS: Point[] = [
  ['You keep your channel', 'It stays in your account and your videos stay yours. We never ask for your password.'],
  ['A written agreement first', 'Services, share and term are written down. You read it in your dashboard and can decline.'],
  ['A person to ask', 'An assigned manager and a support desk that keeps the whole conversation.'],
  ['Statements you can check', 'Gross, share and net for each entry, with a spreadsheet download.'],
  ['You choose the brands', 'Every invitation can be accepted or declined.'],
  ['You can ask to leave', 'Send the request from your dashboard. Your agreement sets out the notice period.'],
];

export const CREATOR_REQUIREMENTS = [
  'You own or control the channel and are 18 or older, or a parent or guardian applies for you.',
  'Your videos are your own work, or you hold written permission for what you use.',
  'No bought views, subscribers or comments.',
  'You follow the rules of each platform and disclose paid promotion.',
];

export const JOINING_STEPS: Point[] = [
  ['Apply', 'Send your channel link and tell us what you need. Applying is free.'],
  ['Review', 'A person looks at your channel and replies by email.'],
  ['Create your account', 'An approved applicant signs up with the same email address and completes a profile.'],
  ['Prove ownership', 'Add the channel and place a short code in its description so we can confirm it is yours.'],
  ['Agree terms', 'Read the agreement in your dashboard. Accept it or decline it.'],
  ['Start work', 'Meet your manager, plan the schedule and follow earnings and cases in one place.'],
];

export const BRAND_STEPS: Point[] = [
  ['Register', 'Create a company account. Our team reviews it before you can send a brief.'],
  ['Brief', 'Goals, deliverables, dates, budget and how the content may be used.'],
  ['Choose creators', 'Search creators who agreed to be listed and invite the ones who fit.'],
  ['Approve work', 'Creators accept or decline. You review each deliverable before the campaign closes.'],
  ['Report', 'See where each deliverable stands and download the campaign report.'],
];

export const MONEY_RULES: Point[] = [
  ['Recorded line by line', 'Each earning shows its source, gross amount, commission and net.'],
  ['Money must arrive first', 'An earning enters a payment run only after the money for it is confirmed as received.'],
  ['Two people for every payment', 'The person who prepares a payment run cannot approve it.'],
  ['History is kept', 'Staff decisions are written to an audit log.'],
];

export const NETWORK_STATUS =
  'Baalvion Media is not yet an approved YouTube multi-channel network and does not have YouTube Content Manager or Content ID access. Our work today is management, support and brand partnerships under written agreements.';

export const IF_LINKED: Point[] = [
  ['Only with your agreement', 'A channel would be linked only if YouTube grants us network access, your channel qualifies and you accept written terms.'],
  ['Payment would change', 'For a linked channel, YouTube pays the network and the network pays the creator. The share and payment date would be in your agreement.'],
  ['Shared responsibility', 'YouTube holds a network responsible for its linked channels following YouTube’s rules, so we would not link a channel that breaks them.'],
  ['You would still be in the Partner Program', 'YouTube requires every affiliate channel to join the YouTube Partner Program and accept its terms.'],
];

export const NEVER: string[] = [
  'Ask for your password or a sign-in code.',
  'Promise views, subscribers, income or the result of an appeal.',
  'Sell or arrange fake views, subscribers, likes or comments.',
  'Claim content that you or we do not have the right to claim.',
  'Show a platform badge or partner title that the platform has not granted us.',
];

export const FAQS: Point[] = [
  ['What is Baalvion Media?', `A creator services company run by ${COMPANY.name} in India. We manage channels and connect creators with brands.`],
  ['Are you part of YouTube?', 'No. We are independent. YouTube makes its own decisions about monetisation, claims, strikes and accounts.'],
  ['Do I give up ownership of my channel?', 'No. The channel stays in your account and your content stays yours. Any licence we need is written into your agreement.'],
  ['What does it cost?', 'Applying is free. Our share or fee is set in your written agreement, and nothing applies until you accept it.'],
  ['Do I need a minimum audience?', 'There is no published minimum. We review each channel on its content, rights position and fit.'],
  ['How do I leave?', 'Send a request to leave from your dashboard or write to us. Your agreement sets out the notice period.'],
];
