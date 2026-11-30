// For organisations that own catalogs. Say only what the team can do without YouTube network or Content ID access.
import type { Point } from './story';

export const CATALOG_OWNERS = ['Broadcasters', 'Record labels', 'Production studios', 'Publishers', 'Rights holders', 'Brands'];

export const CATALOG_SERVICES: { title: string; text: string; gradient: string }[] = [
  {
    title: 'Rights management',
    text: 'Asset-level ownership documentation by work and territory, licence chain review and Content ID readiness for catalogs that may qualify.',
    gradient: 'from-slate-800 to-slate-950',
  },
  {
    title: 'Copyright enforcement',
    text: 'Review of unauthorised uploads, copyright removal requests made on your written authority, claim disputes and counter-notification support.',
    gradient: 'from-blue-600 to-blue-950',
  },
  {
    title: 'Channel management',
    text: 'Programming, metadata optimisation, publishing and production scheduling for channels built from your catalog.',
    gradient: 'from-violet-600 to-indigo-950',
  },
  {
    title: 'Branded content',
    text: 'Creator campaigns with a reviewed brief, deliverable approval and paid promotion disclosure.',
    gradient: 'from-fuchsia-700 to-purple-950',
  },
];

export const CATALOG_FAQS: Point[] = [
  ['Does our content need to be removed from existing platforms?', 'No. Your catalog stays where it is and ownership stays with you. We manage only the assets and territories named in the written agreement.'],
  ['Do you provide Content ID?', 'Not at present. YouTube grants Content ID to rights holders who meet its eligibility criteria, and Baalvion Media does not hold that access. We help you prepare the ownership evidence an application requires.'],
  ['Which catalogs are suitable?', 'Original audio-visual or music works to which you hold exclusive rights, with documentary proof. Non-exclusively licensed material, compilations of third-party work and public domain content are generally not eligible for rights management.'],
  ['What is the commercial model?', 'A management fee or revenue share, defined in a written agreement before work begins. An initial catalog summary carries no charge.'],
  ['What is the expected timeline?', 'It depends on catalog size, the quality of ownership records and each platform’s review. We do not commit to a date or a revenue figure.'],
];
