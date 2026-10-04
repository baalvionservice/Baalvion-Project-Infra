/**
 * Public registry facts about the operator, copied from `@baalvion/company`
 * (Backend/packages/company/src/index.ts), which is the monorepo's single source for them.
 * This package is deliberately standalone, so the values are duplicated and
 * tests/website.test.ts fails if they drift from that file.
 */
export const LEGAL_ENTITY_NAME = 'Baalvion Industries Private Limited';
export const CIN = 'U43121OD2025PTC048479';
export const INCORPORATED = '11 March 2025';
export const REGISTERED_ADDRESS =
  'C/o Dilip Kumar Kuldeep, Upper Mania, PO Pakjhola, Semiliguda, Koraput, Odisha 764036, India';
export const OPERATING_ADDRESS =
  'Yeshwant Avenue Building, NX Road, Y K Nagar, Virar West, Vasai-Virar, Maharashtra 401303, India';
export const CONTACT_EMAIL = 'founder@baalvion.com';
// Founder-designated contact for this site; deliberately differs from the registry's investor-relations address.
export const CONTACT_PHONE = '+918951284770';
export const CONTACT_PHONE_DISPLAY = '+91 89512 84770';
export const BASE_SITE = 'https://baalvion.com';
export const COMPANY_X_URL = 'https://x.com/baalvion';
export const COMPANY_LINKEDIN_URL = 'https://in.linkedin.com/company/baalvion';
