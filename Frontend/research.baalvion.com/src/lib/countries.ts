// Countries YouTube serves, with the language people there most often search in.
export const COUNTRIES: { code: string; name: string; language: string; slug: string }[] = [
  { code: 'US', name: 'United States', language: 'en', slug: 'united-states' },
  { code: 'IN', name: 'India', language: 'en', slug: 'india' },
  { code: 'GB', name: 'United Kingdom', language: 'en', slug: 'united-kingdom' },
  { code: 'CA', name: 'Canada', language: 'en', slug: 'canada' },
  { code: 'AU', name: 'Australia', language: 'en', slug: 'australia' },
  { code: 'DE', name: 'Germany', language: 'de', slug: 'germany' },
  { code: 'FR', name: 'France', language: 'fr', slug: 'france' },
  { code: 'ES', name: 'Spain', language: 'es', slug: 'spain' },
  { code: 'IT', name: 'Italy', language: 'it', slug: 'italy' },
  { code: 'BR', name: 'Brazil', language: 'pt', slug: 'brazil' },
  { code: 'MX', name: 'Mexico', language: 'es', slug: 'mexico' },
  { code: 'AR', name: 'Argentina', language: 'es', slug: 'argentina' },
  { code: 'ID', name: 'Indonesia', language: 'id', slug: 'indonesia' },
  { code: 'PH', name: 'Philippines', language: 'en', slug: 'philippines' },
  { code: 'VN', name: 'Vietnam', language: 'vi', slug: 'vietnam' },
  { code: 'TH', name: 'Thailand', language: 'th', slug: 'thailand' },
  { code: 'MY', name: 'Malaysia', language: 'en', slug: 'malaysia' },
  { code: 'SG', name: 'Singapore', language: 'en', slug: 'singapore' },
  { code: 'PK', name: 'Pakistan', language: 'en', slug: 'pakistan' },
  { code: 'BD', name: 'Bangladesh', language: 'en', slug: 'bangladesh' },
  { code: 'NG', name: 'Nigeria', language: 'en', slug: 'nigeria' },
  { code: 'ZA', name: 'South Africa', language: 'en', slug: 'south-africa' },
  { code: 'EG', name: 'Egypt', language: 'ar', slug: 'egypt' },
  { code: 'SA', name: 'Saudi Arabia', language: 'ar', slug: 'saudi-arabia' },
  { code: 'AE', name: 'United Arab Emirates', language: 'ar', slug: 'united-arab-emirates' },
  { code: 'TR', name: 'Turkey', language: 'tr', slug: 'turkey' },
  { code: 'RU', name: 'Russia', language: 'ru', slug: 'russia' },
  { code: 'JP', name: 'Japan', language: 'ja', slug: 'japan' },
  { code: 'KR', name: 'South Korea', language: 'ko', slug: 'south-korea' },
  { code: 'NZ', name: 'New Zealand', language: 'en', slug: 'new-zealand' },
];

export const countryByCode = (code: string) => COUNTRIES.find((c) => c.code === code.toUpperCase());
export const countryBySlug = (slug: string) => COUNTRIES.find((c) => c.slug === slug);
export const languageFor = (code: string) => countryByCode(code)?.language ?? 'en';

export const CATEGORIES: { id: string; name: string }[] = [
  { id: '', name: 'Everything' }, { id: '10', name: 'Music' }, { id: '17', name: 'Sports' }, { id: '20', name: 'Gaming' },
  { id: '22', name: 'People and blogs' }, { id: '23', name: 'Comedy' }, { id: '24', name: 'Entertainment' }, { id: '25', name: 'News and politics' },
  { id: '26', name: 'How-to and style' }, { id: '27', name: 'Education' }, { id: '28', name: 'Science and technology' },
];
