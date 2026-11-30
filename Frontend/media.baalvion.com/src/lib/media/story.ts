// How Baalvion Media works. Each statement must match what the team does and what the dashboards enforce.
import { COMPANY } from './company';

export type Point = [title: string, text: string];

export const WHAT_WE_DO: Point[] = [
  ['Channel management', 'A dedicated manager for content planning, publishing, metadata optimisation and platform issues.'],
  ['Rights management', 'Ownership documentation, copyright claims and strikes, disputes and unauthorised uploads, handled as tracked cases.'],
  ['Brand partnerships', 'Reviewed campaign briefs and sponsorship opportunities that you accept or decline.'],
  ['Revenue reporting', 'Itemised statements showing gross revenue, our share and the net amount due to you.'],
];

export const CREATOR_BENEFITS: Point[] = [
  ['Full channel ownership', 'Your channel and content remain yours. We never ask for your password.'],
  ['Written agreement', 'Services, share and term are written down. You read it in your dashboard and can decline.'],
  ['Dedicated manager', 'An assigned manager and a support desk with a complete case history.'],
  ['Transparent statements', 'Gross, share and net for each entry, with a spreadsheet download.'],
  ['Brand approval control', 'Every invitation can be accepted or declined.'],
  ['Clear exit terms', 'Send the request from your dashboard. Your agreement sets out the notice period.'],
];

export const CREATOR_REQUIREMENTS = [
  'You own or control the channel and are 18 or older, or a parent or guardian applies for you.',
  'Your videos are your own work, or you hold written permission for what you use.',
  'No bought views, subscribers or comments.',
  'You follow the rules of each platform and disclose paid promotion.',
];

export const JOINING_STEPS: Point[] = [
  ['Apply', 'Send your channel link and tell us what you need. Applying is free.'],
  ['Channel review', 'Our team assesses your channel and replies by email.'],
  ['Account setup', 'An approved applicant signs up with the same email address and completes a profile.'],
  ['Ownership verification', 'Add the channel and place a short code in its description so we can confirm it is yours.'],
  ['Agreement', 'Read the agreement in your dashboard. Accept it or decline it.'],
  ['Onboarding', 'Meet your manager, plan the schedule and follow earnings and cases in one place.'],
];

export const BRAND_STEPS: Point[] = [
  ['Register', 'Create a company account. Our team reviews it before you can send a brief.'],
  ['Brief', 'Goals, deliverables, dates, budget and how the content may be used.'],
  ['Choose creators', 'Search creators who agreed to be listed and invite the ones who fit.'],
  ['Approve work', 'Creators accept or decline. You review each deliverable before the campaign closes.'],
  ['Report', 'See where each deliverable stands and download the campaign report.'],
];

export const MONEY_RULES: Point[] = [
  ['Itemised earnings', 'Each earning shows its source, gross amount, commission and net.'],
  ['Cleared funds only', 'An earning is scheduled for payment only after the funds are confirmed as received.'],
  ['Dual authorisation', 'Each payment run is prepared by one person and approved by another.'],
  ['Audit trail', 'Staff decisions are written to an audit log.'],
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
