// Builds the structured data a local business puts on its website, from what the owner types.
// Nothing is filled in that was not given.

export interface Business {
  type: string; name: string; url: string; phone: string; image: string;
  street: string; city: string; region: string; postalCode: string; country: string;
  latitude: string; longitude: string; hours: string; profiles: string;
}

export const TYPES = ['LocalBusiness', 'Restaurant', 'Store', 'Dentist', 'MedicalClinic', 'BeautySalon', 'AutoRepair', 'RealEstateAgent', 'LegalService', 'AccountingService', 'Hotel', 'Bakery', 'Florist', 'HealthClub'];

const given = <T extends Record<string, unknown>>(o: T) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== '' && v !== undefined));
const web = (value: string) => (/^https?:\/\/\S+$/i.test(value.trim()) ? value.trim() : '');
const list = (value: string) => value.split('\n').map((v) => v.trim()).filter(Boolean);

export function problems(b: Business): string[] {
  const out: string[] = [];
  if (!b.name.trim()) out.push('Give the business name.');
  if (!b.street.trim() || !b.city.trim() || !b.country.trim()) out.push('Give at least the street, city and country.');
  for (const [label, value] of [['Website', b.url], ['Picture', b.image], ...list(b.profiles).map((p) => ['Profile', p])] as [string, string][]) {
    if (value.trim() && !web(value)) out.push(`${label} must be a full address starting with https://`);
  }
  const lat = Number(b.latitude);
  const lon = Number(b.longitude);
  if (Boolean(b.latitude.trim()) !== Boolean(b.longitude.trim())) out.push('Give both latitude and longitude, or neither.');
  else if (b.latitude.trim() && !(Math.abs(lat) <= 90 && Math.abs(lon) <= 180)) out.push('Those map coordinates are not valid.');
  for (const line of list(b.hours)) {
    if (!/^(Mo|Tu|We|Th|Fr|Sa|Su)(-(Mo|Tu|We|Th|Fr|Sa|Su))? ([01]\d|2[0-3]):[0-5]\d-([01]\d|2[0-4]):[0-5]\d$/.test(line)) out.push(`Write hours like "Mo-Fr 09:00-18:00" (not "${line}").`);
  }
  return out;
}

export function snippet(b: Business): string {
  const geo = b.latitude.trim() && b.longitude.trim() ? { '@type': 'GeoCoordinates', latitude: Number(b.latitude), longitude: Number(b.longitude) } : undefined;
  const data = given({
    '@context': 'https://schema.org', '@type': b.type, name: b.name.trim(), url: web(b.url), telephone: b.phone.trim(), image: web(b.image),
    address: given({ '@type': 'PostalAddress', streetAddress: b.street.trim(), addressLocality: b.city.trim(), addressRegion: b.region.trim(), postalCode: b.postalCode.trim(), addressCountry: b.country.trim() }),
    geo,
    openingHours: list(b.hours).length ? list(b.hours) : undefined,
    sameAs: list(b.profiles).map(web).filter(Boolean).length ? list(b.profiles).map(web).filter(Boolean) : undefined,
  });
  // "<" is escaped so that nothing typed here can close the script element.
  return `<script type="application/ld+json">\n${JSON.stringify(data, null, 2).replace(/</g, '\\u003c')}\n</script>`;
}
