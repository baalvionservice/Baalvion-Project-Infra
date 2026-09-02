/**
 * @fileOverview Display formatting for business fields.
 *
 * Kept separate from the components because every one of these is a judgement about how much
 * to change what a provider gave us. The rule throughout: reformat presentation, never alter
 * meaning — a phone number that cannot be confidently parsed is shown exactly as supplied
 * rather than mangled into a shape it does not have.
 */

/**
 * Formats a phone number for reading.
 *
 * Only NANP (+1) numbers are reformatted, because those are the only ones whose grouping can
 * be inferred with certainty from the digits alone. Everything else is returned untouched:
 * guessing at international grouping produces numbers that look authoritative and are wrong.
 */
export function formatPhone(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  const digits = trimmed.replace(/\D/g, '');

  if (digits.length === 11 && digits.startsWith('1')) {
    const d = digits.slice(1);
    return `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}`;
  }
  if (digits.length === 10 && !trimmed.startsWith('+')) {
    return `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}`;
  }
  return trimmed;
}

/** A tel: href. Digits and a leading +, nothing else — punctuation breaks some dialers. */
export function telHref(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const cleaned = raw.replace(/[^\d+]/g, '');
  return cleaned ? `tel:${cleaned}` : null;
}

/**
 * The readable form of a URL: no scheme, no www, no trailing slash.
 * The full URL is still what gets linked — this only changes what is printed.
 */
export function formatWebsite(raw: string | null | undefined): string | null {
  if (!raw) return null;
  try {
    const url = new URL(raw);
    const host = url.hostname.replace(/^www\./, '');
    const path = url.pathname.replace(/\/$/, '');
    return path && path !== '' ? `${host}${path}` : host;
  } catch {
    return raw.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '');
  }
}

/** Street address only — city and region are shown separately and would read as repetition. */
export function streetAddress(business: {
  address_line_1?: string | null;
  address_line_2?: string | null;
}): string | null {
  const parts = [business.address_line_1, business.address_line_2].filter(Boolean);
  return parts.length ? parts.join(', ') : null;
}

/** "Chicago, Illinois" — the line under the business name. */
export function placeLine(business: {
  city?: { name: string } | null;
  region?: { name: string } | null;
  country?: { name: string } | null;
}): string | null {
  const parts = [business.city?.name, business.region?.name].filter(Boolean);
  if (parts.length === 0 && business.country?.name) return business.country.name;
  return parts.length ? parts.join(', ') : null;
}

/**
 * A Google Maps directions link built from the ADDRESS, not from coordinates.
 *
 * Deliberately a plain search URL: it needs no API key, no script, and sends nothing until the
 * visitor actually clicks it — so the page carries no third-party tracking for a feature most
 * readers will never use.
 */
export function directionsHref(business: {
  name: string;
  address_line_1?: string | null;
  postal_code?: string | null;
  city?: { name: string } | null;
  region?: { name: string } | null;
}): string | null {
  const parts = [
    business.address_line_1,
    business.city?.name,
    business.region?.name,
    business.postal_code,
  ].filter(Boolean);
  if (parts.length < 2) return null;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    `${business.name}, ${parts.join(', ')}`,
  )}`;
}
