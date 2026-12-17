export const SITE = {
  name: 'Control The Market',
  tagline: 'One platform. Every creator. Global reach.',
  url: (process.env.SITE_URL || 'https://controlthemarket.com').replace(/\/$/, ''),
  poweredBy: 'Powered by Baalvion',
  email: 'support@baalvion.com',
  // The company GST number, the same one printed on tax invoices.
  gstin: '21AANCB3490M1ZF',
  // Shown on the contact page and in the footer once set.
  phone: '+91 89512 84770',
};

export const rupees = (paise: number) =>
  `₹${(paise / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
export const price = (minor: number, currency: string) =>
  new Intl.NumberFormat(currency === 'INR' ? 'en-IN' : 'en-US', { style: 'currency', currency, maximumFractionDigits: 2 }).format(minor / 100);
export const count = (n: number) => n.toLocaleString('en-US');
export const day = (value: string) =>
  new Date(value).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
export const PLATFORM_NAMES: Record<string, string> = {
  instagram: 'Instagram', youtube: 'YouTube', facebook: 'Facebook', tiktok: 'TikTok',
};
