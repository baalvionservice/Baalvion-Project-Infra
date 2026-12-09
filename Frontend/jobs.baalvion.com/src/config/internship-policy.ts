/**
 * The terms of the Baalvion Internship Programme, as confirmed by the company.
 *
 * The programme page and every internship listing read from here, and the careers page
 * on baalvion.com repeats the headline terms (Frontend/baalvion.com/src/lib/site-pages.ts).
 * Change a term in both places, and in the jobs-service role catalogue, or the sites
 * will tell a student two different things.
 */
export const INTERNSHIP_POLICY = {
  stipend: '₹15,000 – ₹25,000 per month',
  stipendBasis: 'depending on the internship role and its performance structure',
  duration: '3 to 6 months',
  mode: 'Hybrid',
  modeDetail: 'at least 3 days a week on-site in India',
  fee: '₹0',
} as const;

export const PPO_DISCLAIMER =
  'A pre-placement offer is not guaranteed. Joining or completing the internship, or receiving the completion certificate, does not by itself entitle anyone to a job.';

export const INTERNSHIP_PROGRAMME_PATH = '/careers/internship-program';
