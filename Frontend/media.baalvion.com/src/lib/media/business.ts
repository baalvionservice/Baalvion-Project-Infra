// For organisations that own catalogs. Say only what the team can do without YouTube network or Content ID access.
import type { Point } from './story';

export const CATALOG_OWNERS = ['Broadcasters', 'Music labels', 'Studios', 'Publishers', 'Catalog owners', 'Brands'];

export const CATALOG_SERVICES: { title: string; text: string; gradient: string }[] = [
  {
    title: 'Rights records',
    text: 'We list your works with the proof that you own them, so a claim or a dispute does not start with a search for paperwork.',
    gradient: 'from-slate-800 to-slate-950',
  },
  {
    title: 'Copies and claims',
    text: 'When your work is reused or wrongly claimed, we open a case, use the platform’s own copyright routes available to you and follow it to a result.',
    gradient: 'from-blue-600 to-blue-950',
  },
  {
    title: 'Channel operations',
    text: 'We plan and manage channels built from your archive, with a production schedule you can see.',
    gradient: 'from-violet-600 to-indigo-950',
  },
  {
    title: 'Brand campaigns',
    text: 'Run campaigns with creators who agreed to be listed, with a reviewed brief, approvals and disclosure.',
    gradient: 'from-fuchsia-700 to-purple-950',
  },
];

export const CATALOG_FAQS: Point[] = [
  ['Do I need to take my content down from where it is now?', 'No. Your work stays where it is and stays yours. We only manage what the written agreement names.'],
  ['Do you offer Content ID?', 'Not today. YouTube grants Content ID to rights owners who meet its criteria, and Baalvion Media does not have it. We can help you keep the ownership evidence such an application needs.'],
  ['What kind of catalog fits?', 'Original video or audio that you own exclusively, or control in writing, and can show proof for. Material licensed without exclusivity, compilations of other people’s work and public domain footage are poor fits for rights work.'],
  ['What is the commercial model?', 'A fee or a share, set out in a written agreement before any work starts. Sending us a summary costs nothing.'],
  ['How soon will we see results?', 'It depends on the catalog and the platforms. We do not promise a date or an income figure.'],
];
