import {
  CIN,
  CONTACT_EMAIL,
  COMPANY_X_URL,
  COMPANY_LINKEDIN_URL,
  CONTACT_PHONE,
  CONTACT_PHONE_DISPLAY,
  LEGAL_ENTITY_NAME,
  OPERATING_ADDRESS,
} from './company.ts';

export function esc(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Cloudflare's email obfuscation rewrites addresses into a script-decoded stub, which the site's
 * strict CSP blocks. The email_off comments tell Cloudflare to leave this link alone.
 */
export function emailLink(address: string): string {
  return `<!--email_off--><a href="mailto:${esc(address)}">${esc(address)}</a><!--/email_off-->`;
}

/** Marks a value that will only exist after a (future, human-run) token generation on Mainnet. */
export function placeholder(
  label: string,
  note = 'Not published. Token generation has not occurred.',
): string {
  const id = label.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  return `<span class="ph" data-placeholder="${id}">[${esc(label)}: ${esc(note)}]</span>`;
}

export interface Page {
  readonly path: string;
  readonly title: string;
  readonly description: string;
  readonly body: string;
  /** Wide pages lay out their own sections; the rest are wrapped in a readable column. */
  readonly wide?: boolean;
}

export interface RenderOptions {
  /** Absolute https origin of the deployed site, e.g. https://example.org. Enables canonical URLs. */
  readonly siteUrl?: string | undefined;
  /** Extra footer links for lawyer-approved legal pages ([path, label]). */
  readonly legalLinks?: readonly (readonly [string, string])[] | undefined;
}

export const NAV: readonly (readonly [string, string])[] = [
  ['/launch-status', 'Launch status'],
  ['/what-is-baal', 'What is BAAL'],
  ['/baalvion', 'Baalvion'],
  ['/global-trade', 'Global trade'],
  ['/tokenomics', 'Tokenomics'],
  ['/vesting', 'Vesting'],
  ['/security', 'Security'],
  ['/documentation', 'Documentation'],
  ['/roadmap', 'Roadmap'],
  ['/risks', 'Risks'],
  ['/faq', 'FAQ'],
  ['/verify', 'Verify'],
  ['/waitlist', 'Waitlist'],
  ['/contact', 'Contact'],
  ['/legal', 'Legal'],
];

const PRIMARY = ['/launch-status', '/tokenomics', '/vesting', '/security', '/risks'];

export const STATUS_BANNER =
  '<strong>PRE-LAUNCH.</strong> Token generation has not occurred: no BAAL token exists, the TGE has not occurred, BAAL is not available for purchase or transfer, and liquidity and trading have not started.';

const FAVICON = '/logo.svg';

function link(path: string, label: string, current: string): string {
  return `<a href="${path}"${path === current ? ' aria-current="page"' : ''}>${esc(label)}</a>`;
}

function header(current: string): string {
  const label = new Map(NAV);
  const primary = PRIMARY.map((p) => link(p, label.get(p) ?? p, current)).join('\n        ');
  const more = NAV.filter(([p]) => !PRIMARY.includes(p) && p !== '/waitlist')
    .map(([p, l]) => link(p, l, current))
    .join('\n          ');
  const all = NAV.map(([p, l]) => link(p, l, current)).join('\n        ');
  return `<header class="site-header">
    <div class="container bar">
      <a class="brand" href="/" aria-label="BAAL home"><img class="mark" src="/logo.svg" alt="" width="32" height="32"><span>BAAL</span></a>
      <nav class="nav-desktop" aria-label="Primary">
        ${primary}
        <details class="more"><summary>More</summary>
          <div class="more-panel">
          ${more}
          </div>
        </details>
      </nav>
      <a class="btn btn-small nav-cta" href="/waitlist">Waitlist</a>
      <details class="nav-mobile">
        <summary aria-label="Menu"><span class="burger" aria-hidden="true"></span>Menu</summary>
        <nav aria-label="Mobile">
        ${all}
        </nav>
      </details>
    </div>
  </header>`;
}

// Structured data is written as microdata. The only script is ANALYTICS_TAG.
function breadcrumbs(path: string): string {
  const label = new Map(NAV).get(path);
  if (!label) return '';
  const item = (position: number, href: string, name: string, current = false): string =>
    `<li itemprop="itemListElement" itemscope itemtype="https://schema.org/ListItem"><a itemprop="item" href="${href}"${current ? ' aria-current="page"' : ''}><span itemprop="name">${esc(name)}</span></a><meta itemprop="position" content="${position}"></li>`;
  return `<nav class="container crumbs" aria-label="Breadcrumb"><ol itemscope itemtype="https://schema.org/BreadcrumbList">${item(1, '/', 'Home')}${item(2, path, label, true)}</ol></nav>
`;
}

function footer(options: RenderOptions): string {
  const col = (title: string, items: readonly (readonly [string, string])[]): string =>
    `<div><h2>${esc(title)}</h2><ul>${items.map(([h, l]) => `<li><a href="${h}">${esc(l)}</a></li>`).join('')}</ul></div>`;
  return `<footer class="site-footer">
    <div class="container footer-grid">
      <div class="footer-about">
        <a class="brand" href="/" aria-label="BAAL home"><img class="mark" src="/logo.svg" alt="" width="32" height="32" loading="lazy"><span>BAAL</span></a>
        <p>A planned global token associated with the broader Baalvion vision. Pre-launch and informational.</p>
        <address itemscope itemtype="https://schema.org/Organization">
          <strong itemprop="legalName">${esc(LEGAL_ENTITY_NAME)}</strong><meta itemprop="name" content="Baalvion"><meta itemprop="url" content="https://baalvion.com/"><br>
          CIN ${esc(CIN)}<br>
          ${esc(OPERATING_ADDRESS)}<br>
          ${emailLink(CONTACT_EMAIL)} · <a href="tel:${esc(CONTACT_PHONE)}">${esc(CONTACT_PHONE_DISPLAY)}</a>
        </address>
        <p>Company accounts: <a href="${COMPANY_X_URL}" rel="noopener noreferrer">X</a> · <a href="${COMPANY_LINKEDIN_URL}" rel="noopener noreferrer">LinkedIn</a></p>
      </div>
      ${col('Project', [
        ['/launch-status', 'Launch status'],
        ['/what-is-baal', 'What is BAAL'],
        ['/roadmap', 'Roadmap'],
        ['/baalvion', 'Baalvion'],
        ['/global-trade', 'Global trade'],
      ])}
      ${col('Token', [
        ['/tokenomics', 'Tokenomics'],
        ['/vesting', 'Vesting'],
        ['/security', 'Security'],
        ['/verify', 'Verify'],
        ['/documentation', 'Documentation'],
      ])}
      ${col('Community', [
        ['/waitlist', 'Waitlist'],
        ['/faq', 'FAQ'],
        ['/contact', 'Contact'],
        ['/risks', 'Risks'],
        ['/legal', 'Legal notices'],
        ...(options.legalLinks ?? []),
      ])}
    </div>
    <div class="container legal">
      <p>BAAL is a global token associated with the broader Baalvion vision. BAAL does not represent equity, ownership, revenue rights, or assets of Baalvion. Nothing on this site is an offer, a solicitation, or financial, legal or tax advice, and nothing here promises a price, a return, a listing or an allocation. Creating a token does not by itself create demand, value, liquidity or an exchange listing.</p>
      <p class="copy">© 2026 ${esc(LEGAL_ENTITY_NAME)}. All rights reserved.</p>
    </div>
  </footer>`;
}

/** Google Analytics, loaded only after the visitor accepts. Copied from scripts/analytics in the platform repo. */
export const ANALYTICS_TAG =
  '<script src="/consent-analytics.js" defer data-privacy="/legal"></script>';

export function renderPage(page: Page, options: RenderOptions = {}): string {
  const title = page.path === '/' ? 'BAAL (pre-launch)' : `${page.title} · BAAL`;
  const canonical = options.siteUrl
    ? `\n  <link rel="canonical" href="${esc(options.siteUrl + (page.path === '/' ? '/' : `${page.path}/`))}">`
    : '';
  const main = page.wide ? page.body : `<div class="container prose">\n${page.body}\n</div>`;
  // A share image needs an absolute address, so it is added only when the origin is known.
  const share = options.siteUrl
    ? `\n  <meta property="og:image" content="${esc(options.siteUrl)}/og-image.png">\n  <meta name="twitter:card" content="summary_large_image">`
    : '\n  <meta name="twitter:card" content="summary">';
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(page.description)}">
  <meta name="theme-color" content="#0b1020">
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="BAAL">
  <meta property="og:title" content="${esc(title)}">
  <meta property="og:description" content="${esc(page.description)}">${share}${canonical}
  <link rel="icon" href="${FAVICON}">
  <link rel="stylesheet" href="/styles.css">
</head>
<body>
  <a class="skip" href="#main">Skip to content</a>
  <div class="status" role="note"><div class="container">${STATUS_BANNER} <a href="/launch-status">Launch status</a></div></div>
  ${header(page.path)}
  ${breadcrumbs(page.path)}<main id="main">
${main}
  </main>
  ${footer(options)}
  ${ANALYTICS_TAG}
</body>
</html>
`;
}
