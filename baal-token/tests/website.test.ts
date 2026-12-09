import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { parseAllocationDocument } from '../token/src/allocation.ts';
import { buildSite } from '../website/src/site.ts';
import { ANALYTICS_TAG, NAV, esc, placeholder } from '../website/src/render.ts';
import {
  BASE_SITE,
  CIN,
  CONTACT_EMAIL,
  CONTACT_PHONE,
  INCORPORATED,
  LEGAL_ENTITY_NAME,
  OPERATING_ADDRESS,
  REGISTERED_ADDRESS,
} from '../website/src/company.ts';
import { load } from './helpers.ts';

const doc = parseAllocationDocument(load('token', 'allocation.json'));
const site = buildSite(doc);
const byFile = new Map(site.map((f) => [f.file, f.html]));
const pageFiles = [...byFile].filter(([file]) => file.endsWith('.html'));
const WAITLIST = 'https://forms.example.org/baal-waitlist';
const withWaitlist = new Map(
  buildSite(doc, { waitlistUrl: WAITLIST }).map((f) => [f.file, f.html]),
);
const withSiteUrl = new Map(
  buildSite(doc, { siteUrl: 'https://baal.example.org' }).map((f) => [f.file, f.html]),
);

const stripFooter = (html: string): string => html.replace(/<footer>[\s\S]*<\/footer>/, '');

/** Sentences that only deny something ("not available for purchase") are allowed. */
function withoutDenials(html: string): string {
  return stripFooter(html)
    .replace(/Holders can swap BAAL on at least one venue\./g, '')
    .replace(
      /\b(not|no|never|cannot|nor)\b[^.<]{0,60}\b(buy|purchase|purchased|swap|presale)\b/gi,
      '',
    );
}

const REQUIRED = [
  '/',
  '/what-is-baal',
  '/baalvion',
  '/global-trade',
  '/tokenomics',
  '/vesting',
  '/security',
  '/documentation',
  '/roadmap',
  '/risks',
  '/faq',
  '/verify',
  '/contact',
  '/launch-status',
  '/waitlist',
  '/legal',
];

describe('website skeleton', () => {
  it('has exactly the specified pages', () => {
    const expected = REQUIRED.map((p) =>
      p === '/' ? 'index.html' : `${p.slice(1)}/index.html`,
    ).sort();
    const pages = [...byFile.keys()].filter((f) => f === 'index.html' || f.endsWith('/index.html'));
    assert.deepEqual(pages.sort(), expected);
    assert.deepEqual([...byFile.keys()].filter((f) => !pages.includes(f)).sort(), [
      '404.html',
      'robots.txt',
    ]);
  });

  it('navigation links only to pages that exist', () => {
    for (const [href] of NAV) assert.ok(REQUIRED.includes(href), href);
    assert.equal(NAV.length, REQUIRED.length - 1);
  });

  it('every page says token generation has not occurred, with a title, description and language', () => {
    for (const [file, html] of pageFiles) {
      assert.match(html, /Token generation has not occurred/, file);
      assert.match(html, /PRE-LAUNCH/, file);
      assert.match(html, /the TGE has not occurred/, file);
      assert.match(html, /not available for purchase or transfer/, file);
      assert.match(html, /liquidity and trading have not started/, file);
      assert.match(
        html,
        /does not by itself create demand, value, liquidity or an exchange listing/,
        file,
      );
      assert.match(html, /<html lang="en">/, file);
      assert.match(html, /<title>[^<]+<\/title>/, file);
      assert.match(html, /<meta name="description" content="[^"]+">/, file);
      assert.match(
        html,
        /does not represent equity, ownership, revenue rights, or assets of Baalvion/,
        file,
      );
    }
  });

  it('has no scripts except consented analytics, and no forms, buttons, wallet connection or buy/sale calls to action', () => {
    for (const [file, raw] of pageFiles) {
      const html = raw.replace(ANALYTICS_TAG, '');
      assert.ok(
        !/<script|<form|<button|<input|onclick=/i.test(html),
        `${file}: interactive element`,
      );
      assert.ok(
        !/connect[- ](your )?wallet\b|wallet[- ]connect|phantom|solflare|backpack|walletconnect/i.test(
          html,
        ),
        `${file}: wallet`,
      );
      assert.ok(
        !/\bbuy\b|\bpurchase\b|\bswap\b|\btrade now\b|\bpresale\b|\bairdrop now\b/i.test(
          withoutDenials(html),
        ),
        `${file}: buy CTA`,
      );
    }
  });

  it('publishes no token address: the only base58-looking string is the public SPL Token program id', () => {
    for (const [file, html] of pageFiles) {
      const found = (html.match(/\b[1-9A-HJ-NP-Za-km-z]{32,88}\b/g) ?? []).filter(
        (s) => s !== doc.token.tokenProgram,
      );
      assert.deepEqual(found, [], file);
    }
  });

  it('makes no price, return or launch-date promises', () => {
    for (const [file, html] of pageFiles) {
      assert.ok(
        !/\b(guaranteed?|100x|moon|profits?|passive income|to the moon|launching (on|in)|coming soon|get in early)\b/i.test(
          html.replace(/<footer>[\s\S]*<\/footer>/, ''),
        ),
        file,
      );
      assert.ok(!/\$\s?\d/.test(html), `${file}: dollar figure`);
    }
  });

  it('shows mainnet-dependent values as explicit placeholders', () => {
    const verify = byFile.get('verify/index.html') ?? '';
    for (const id of [
      'mint-address',
      'mint-authority-status',
      'freeze-authority-status',
      'token-generation-transaction',
    ]) {
      assert.match(verify, new RegExp(`data-placeholder="${id}"`));
    }
    assert.match(
      byFile.get('tokenomics/index.html') ?? '',
      /data-placeholder="circulating-supply"/,
    );
  });

  it('tokenomics page is generated from allocation.json', () => {
    const html = byFile.get('tokenomics/index.html') ?? '';
    assert.match(html, /1,000,000,000 BAAL \(fixed\)/);
    assert.match(html, /Founder \/ team<\/th><td>15%<\/td><td>150,000,000 BAAL/);
    assert.match(html, /Community \/ ecosystem<\/th><td>30%<\/td><td>300,000,000 BAAL/);
    for (const a of doc.allocations) assert.ok(html.includes(`${a.percent}%`), a.id);
  });

  it('vesting page states the approved founder schedule and that others are unapproved', () => {
    const html = byFile.get('vesting/index.html') ?? '';
    assert.match(
      html,
      /0% at the TGE, nothing for 12 months \(the cliff\), then released at a constant rate per second over 36 months, with any remainder released at the end/,
    );
    assert.match(html, /constant-rate-with-final-remainder schedule/);
    assert.match(html, /not identical<\/strong> to the previous continuous formula/);
    assert.doesNotMatch(html, /vest continuously|released linearly/);
    assert.match(html, /Release schedule TBD \(not yet approved or published\)/);
  });

  it('makes none of the unsupported claims about audit, safety, immutability or liveness', () => {
    const allowedDenials =
      /\b(not|never|un|no claim of)[- ]?(been )?(audited|secure|safety)\b|not (yet )?(trustless|immutable|live|a live token)/gi;
    for (const [file, html] of pageFiles) {
      const text = withoutDenials(html)
        .replace(allowedDenials, '')
        .replace(/builds of the audited commit/g, '')
        .replace(/no such use is live/g, '')
        .replace(/No guarantees\./g, '');
      assert.ok(
        !/\b(audited|secure|securely|trustless|immutable|guarantee[ds]?)\b/i.test(text),
        `${file}: claim`,
      );
      assert.ok(
        !/\blive token\b|\bnow live\b|\bis live\b|\bnow trading\b/i.test(text),
        `${file}: live`,
      );
      assert.ok(!/\b(guaranteed|assured) (listing|allocation|value|returns?)\b/i.test(text), file);
      assert.ok(
        !/\b(price|market cap(italization)?|fully diluted)\b[^.<]{0,20}\$?\d/i.test(html),
        `${file}: market data`,
      );
      assert.ok(
        !/\b(binance|coinbase|kraken|raydium|jupiter|orca|uniswap|coingecko|coinmarketcap)\b/i.test(
          html,
        ),
        `${file}: venue`,
      );
    }
  });

  it('never implies an approved TGE date and says so explicitly', () => {
    for (const id of ['launch-status', 'faq', 'roadmap', 'tokenomics']) {
      assert.match(
        byFile.get(`${id}/index.html`) ?? '',
        /TGE date(: |<\/dt><dd>)To be announced/,
        id,
      );
    }
    for (const [file, html] of pageFiles) {
      assert.ok(
        !/\b20[2-9]\d-\d\d-\d\d\b|\b(Q[1-4]|January|February|March|April|June|July|August|September|October|November|December) 20[2-9]\d\b/.test(
          html.replaceAll(INCORPORATED, ''),
        ),
        `${file}: date`,
      );
    }
  });

  it('launch status is generated from the release gate and event records', () => {
    const html = byFile.get('launch-status/index.html') ?? '';
    const gate = JSON.parse(
      readFileSync(join(process.cwd(), 'token', 'vesting-program-gate.json'), 'utf8'),
    ) as {
      auditStatus: string;
      conditions: { title: string; status: string }[];
    };
    const metCount = gate.conditions.filter((c) => c.status === 'met').length;
    for (const c of gate.conditions) assert.ok(html.includes(c.title), c.title);
    assert.ok(html.includes(gate.auditStatus));
    assert.equal(
      (html.match(/<td>Not met<\/td>/g) ?? []).length,
      gate.conditions.length - metCount,
    );
    assert.equal((html.match(/<td>Met<\/td>/g) ?? []).length, metCount);
    assert.equal((html.match(/<td>Not occurred<\/td>/g) ?? []).length, 7);
    assert.doesNotMatch(html, /<td>Occurred<\/td>/);
    for (const term of [
      'Liquidity creation',
      'Trading opening',
      'Token generation event',
      'Website / community pre-launch',
    ]) {
      assert.ok(html.includes(term), term);
    }
  });

  it('waitlist is closed without a URL, an external link with one, and never a form', () => {
    const closed = byFile.get('waitlist/index.html') ?? '';
    assert.match(closed, /data-waitlist="closed"/);
    assert.ok(
      !/href="https?:\/\/(?!baalvion\.com"|x\.com\/baalvion"|in\.linkedin\.com\/company\/baalvion")/.test(
        closed,
      ),
    );
    const open = withWaitlist.get('waitlist/index.html') ?? '';
    assert.match(
      open,
      new RegExp(`href="${WAITLIST}" rel="noopener noreferrer" data-waitlist="open"`),
    );
    for (const html of [closed, open]) {
      assert.match(html, /does <strong>not<\/strong> reserve, allocate or promise any BAAL/);
      assert.match(
        html,
        /never asks for payment, a deposit, a wallet address, a seed phrase or a private key/,
      );
      assert.ok(!/<form|<input|<script/i.test(html.replace(ANALYTICS_TAG, '')));
    }
    for (const [file, html] of byFile) {
      const external = (html.match(/href="https?:[^"]*"/g) ?? []).filter(
        (h) =>
          ![BASE_SITE, 'https://x.com/baalvion', 'https://in.linkedin.com/company/baalvion'].some(
            (ok) => h === `href="${ok}"`,
          ),
      );
      assert.deepEqual(external, [], `${file}: external link by default`);
    }
    const others = [...withWaitlist].filter(([f]) => f !== 'waitlist/index.html');
    for (const [file, html] of others) assert.ok(!html.includes(WAITLIST), file);
  });

  it('home page has the three calls to action', () => {
    for (const map of [byFile, withWaitlist]) {
      const html = map.get('index.html') ?? '';
      assert.match(html, /href="\/waitlist"/);
      assert.match(html, /href="\/tokenomics">Read Tokenomics</);
      assert.match(html, /href="\/documentation">Read Documentation</);
    }
    assert.match(withWaitlist.get('index.html') ?? '', />Join the BAAL Launch Waitlist</);
    assert.match(byFile.get('index.html') ?? '', />BAAL Launch Waitlist: not open yet</);
  });

  it('legal page invents no approvals and lists its placeholders', () => {
    const html = byFile.get('legal/index.html') ?? '';
    assert.match(html, /no regulatory approval, registration or licence has been obtained/);
    for (const id of ['terms-of-use', 'privacy-policy', 'restricted-jurisdictions']) {
      assert.match(html, new RegExp(`data-placeholder="${id}"`));
    }
  });

  it('every internal link resolves to a built page or file', () => {
    const targets = new Set([
      '/styles.css',
      '/logo.svg',
      '/consent-analytics.js',
      ...[...byFile.keys()].map((f) => '/' + f.replace(/index\.html$/, '')),
    ]);
    for (const [file, html] of withWaitlist) {
      if (!file.endsWith('.html')) continue;
      for (const m of html.matchAll(/(?:href|src)="([^"#]*)(?:#[^"]*)?"/g)) {
        const href = m[1] ?? '';
        if (
          href === '' ||
          href.startsWith('data:') ||
          href.startsWith('mailto:') ||
          href.startsWith('tel:') ||
          href.startsWith('https://')
        )
          continue;
        const want =
          href === '/'
            ? '/'
            : href.endsWith('.css') || href.endsWith('.svg') || href.endsWith('.js')
              ? href
              : href.replace(/\/?$/, '/');
        assert.ok(
          targets.has(want) || targets.has('/' + want.slice(1)),
          `${file}: broken link ${href}`,
        );
      }
    }
    const hrefs = [...(byFile.get('launch-status/index.html') ?? '').matchAll(/href="(\/[^"]*)"/g)];
    assert.ok(hrefs.length > 10);
  });

  it('leaks no local paths, localhost URLs, development links or secrets', () => {
    for (const [file, rawHtml] of byFile) {
      const html = rawHtml.replace(/no TODO remains in scope/g, '');
      assert.ok(
        !/localhost|127\.0\.0\.1|0\.0\.0\.0|\/Users\/|\/private\/tmp|\/home\/|C:\\|file:\/\/|\.env\b|BEGIN [A-Z ]*PRIVATE KEY|sourceMappingURL|TODO|FIXME|lorem ipsum/i.test(
          html,
        ),
        file,
      );
    }
  });

  it('canonical URLs and sitemap exist only when a site URL is configured', () => {
    assert.ok(![...byFile.values()].some((h) => h.includes('rel="canonical"')));
    assert.ok(!(byFile.get('robots.txt') ?? '').includes('Sitemap'));
    const html = withSiteUrl.get('launch-status/index.html') ?? '';
    assert.match(
      html,
      /<link rel="canonical" href="https:\/\/baal\.example\.org\/launch-status\/">/,
    );
    const sitemap = withSiteUrl.get('sitemap.xml') ?? '';
    assert.equal((sitemap.match(/<loc>/g) ?? []).length, REQUIRED.length);
    assert.match(
      withSiteUrl.get('robots.txt') ?? '',
      /Sitemap: https:\/\/baal\.example\.org\/sitemap\.xml/,
    );
    assert.ok(!(withSiteUrl.get('404.html') ?? '').includes('canonical'));
  });

  it('is mobile-ready: viewport meta, responsive css and scrollable tables', () => {
    for (const [file, html] of pageFiles)
      assert.match(
        html,
        /<meta name="viewport" content="width=device-width, initial-scale=1">/,
        file,
      );
    const css = readFileSync(join(process.cwd(), 'website', 'styles.css'), 'utf8');
    assert.match(css, /@media \(max-width: 1000px\)/);
    assert.match(css, /@media \(max-width: 560px\)/);
    assert.match(css, /\.table-wrap\s*\{[^}]*overflow-x: auto/);
    for (const [file, html] of pageFiles) {
      assert.equal(
        (html.match(/<table/g) ?? []).length,
        (html.match(/class="table-wrap"/g) ?? []).length,
        file,
      );
    }
  });

  it('company details match @baalvion/company and appear where they should', () => {
    const source = readFileSync(
      join(process.cwd(), '..', 'Backend', 'packages', 'company', 'src', 'index.ts'),
      'utf8',
    );
    for (const value of [LEGAL_ENTITY_NAME, CIN, CONTACT_PHONE]) {
      assert.ok(source.includes(`'${value}'`), `drifted from @baalvion/company: ${value}`);
    }
    for (const part of REGISTERED_ADDRESS.split(', ').slice(0, 2))
      assert.ok(source.includes(part), part);
    for (const part of OPERATING_ADDRESS.split(', ').slice(0, 2))
      assert.ok(source.includes(part), part);
    for (const [file, html] of pageFiles) {
      assert.ok(html.includes(LEGAL_ENTITY_NAME) && html.includes(CIN), `${file}: footer entity`);
    }
    const contact = byFile.get('contact/index.html') ?? '';
    assert.ok(
      contact.includes(`mailto:${CONTACT_EMAIL}`) && contact.includes(`tel:${CONTACT_PHONE}`),
    );
    assert.doesNotMatch(contact, /Private Limited Private/);
    assert.ok((byFile.get('baalvion/index.html') ?? '').includes(INCORPORATED));
    assert.match(
      byFile.get('legal/index.html') ?? '',
      /data-placeholder="baal-issuer-and-legal-structure"/,
    );
  });

  it('works without inline styles or scripts so the strict CSP holds', () => {
    for (const [file, html] of pageFiles) {
      assert.ok(
        !/\sstyle=|<style|<script|javascript:/i.test(html.replace(ANALYTICS_TAG, '')),
        file,
      );
    }
  });

  it('escapes HTML in dynamic values', () => {
    assert.equal(esc('<a href="x">&</a>'), '&lt;a href=&quot;x&quot;&gt;&amp;&lt;/a&gt;');
    assert.ok(!placeholder('<b>x</b>').includes('<b>'));
  });

  it('builds relative-safe output paths', () => {
    for (const { file } of site) assert.ok(!file.startsWith('/') && !file.includes('..'), file);
    assert.equal(join('a', byFile.has('index.html') ? 'index.html' : ''), join('a', 'index.html'));
  });
});
