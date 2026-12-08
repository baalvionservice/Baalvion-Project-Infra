import { approvedPageBody } from './approved-legal.ts';
import type { ApprovedDoc } from './approved-legal.ts';
import { join } from 'node:path';
import type { AllocationDocument } from '../../token/src/allocation.ts';
import { loadEvents } from '../../token/src/events.ts';
import { REPO_ROOT, readJson } from '../../token/src/guards.ts';
import { formatBaseUnits } from '../../token/src/units.ts';
import { parseVestingProgramGate } from '../../token/src/vesting-program-gate.ts';
import {
  CIN,
  CONTACT_EMAIL,
  COMPANY_X_URL,
  COMPANY_LINKEDIN_URL,
  CONTACT_PHONE,
  CONTACT_PHONE_DISPLAY,
  INCORPORATED,
  LEGAL_ENTITY_NAME,
  OPERATING_ADDRESS,
  REGISTERED_ADDRESS,
} from './company.ts';
import { emailLink, esc, placeholder } from './render.ts';
import type { Page } from './render.ts';

export interface PageOptions {
  /** Lawyer-approved legal pages, from website/legal/approved. Empty until counsel approves text. */
  readonly approved?: readonly ApprovedDoc[] | undefined;
  /** https URL of an externally hosted waitlist form. Unset means the waitlist is not open yet. */
  readonly waitlistUrl?: string | undefined;
}

const TGE_DATE = 'To be announced';

function eventRows(): string {
  const { events } = loadEvents(join(REPO_ROOT, 'token', 'events.json'));
  return [...events]
    .sort((a, b) => a.order - b.order)
    .map(
      (e) =>
        `<tr><th scope="row">${e.order}. ${esc(e.label)}</th><td>${esc(e.status.replace('-', ' ').replace(/^./, (c) => c.toUpperCase()))}</td><td>${esc(e.means)}</td></tr>`,
    )
    .join('\n');
}

function gateRows(): { rows: string; unmet: number; total: number; audit: string; deploy: string } {
  const gate = parseVestingProgramGate(
    readJson(join(REPO_ROOT, 'token', 'vesting-program-gate.json')),
  );
  const rows = gate.conditions
    .map(
      (c) =>
        `<tr><th scope="row">${esc(c.title)}</th><td>${c.status === 'met' ? 'Met' : 'Not met'}</td><td>${esc(c.requirement)}</td></tr>`,
    )
    .join('\n');
  return {
    rows,
    unmet: gate.conditions.filter((c) => c.status !== 'met').length,
    total: gate.conditions.length,
    audit: gate.auditStatus,
    deploy: gate.deploymentStatus,
  };
}

function ctaBlock(options: PageOptions): string {
  const open = options.waitlistUrl !== undefined;
  return `<p class="cta">
  <a class="btn btn-primary" href="/waitlist">${open ? 'Join the BAAL Launch Waitlist' : 'BAAL Launch Waitlist: not open yet'}</a>
  <a class="btn" href="/tokenomics">Read Tokenomics</a>
  <a class="btn" href="/documentation">Read Documentation</a>
</p>`;
}

function allocationRows(doc: AllocationDocument): string {
  return doc.allocations
    .map(
      (a) =>
        `<tr><th scope="row">${esc(a.label)}</th><td>${esc(a.percent)}%</td><td>${esc(formatBaseUnits(BigInt(a.baseUnits), doc.token.decimals))} ${esc(doc.token.symbol)}</td></tr>`,
    )
    .join('\n');
}

function allocationBar(doc: AllocationDocument): string {
  let x = 0;
  const segs = doc.allocations.map((a, i) => {
    const w = Number(a.percent);
    const rect = `<rect class="seg seg-${i}" x="${x}%" width="${w}%" height="100%"><title>${esc(a.label)}: ${esc(a.percent)}%</title></rect>`;
    x += w;
    return rect;
  });
  const legend = doc.allocations
    .map(
      (a, i) =>
        `<li><span class="swatch seg-${i}" aria-hidden="true"></span><span class="lg-label">${esc(a.label)}</span><span class="lg-pct">${esc(a.percent)}%</span></li>`,
    )
    .join('');
  return `<figure class="alloc">
<svg viewBox="0 0 100 8" preserveAspectRatio="none" role="img" aria-label="Planned allocation of the fixed supply">${segs.join('')}</svg>
<ul class="legend">${legend}</ul>
<figcaption>Planned allocation of the fixed supply. Allocated is not vested, and vested is not circulating.</figcaption>
</figure>`;
}

function vestingBlock(doc: AllocationDocument): string {
  const items = doc.allocations.map((a) => {
    const v = a.vesting;
    const text =
      v.type === 'cliff-linear'
        ? `${v.tgeUnlockPercent}% at the TGE, nothing for ${v.cliffMonths} months (the cliff), then released at a constant rate per second over ${v.linearMonths} months, with any remainder released at the end.`
        : v.type === 'none'
          ? 'Fully released at the TGE.'
          : 'Release schedule TBD (not yet approved or published).';
    return `<li><strong>${esc(a.label)}</strong> (${esc(a.percent)}%): ${text}</li>`;
  });
  return `<ul>\n${items.join('\n')}\n</ul>`;
}

function legalItem(
  approved: readonly ApprovedDoc[] | undefined,
  key: string,
  label: string,
  note: string,
): string {
  const hit = approved?.find((d) => d.key === key);
  return hit
    ? `<a href="${hit.path}">${esc(hit.label)}</a> (approved ${esc(hit.approvedOn)})`
    : placeholder(label, note);
}

export function buildPages(doc: AllocationDocument, options: PageOptions = {}): Page[] {
  const { token } = doc;
  const supply = formatBaseUnits(BigInt(token.totalSupplyBaseUnits), token.decimals);
  const gate = gateRows();
  const waitlistOpen = options.waitlistUrl !== undefined;
  const pages: Page[] = [
    {
      path: '/',
      title: 'BAAL',
      wide: true,
      description:
        'BAAL is a planned global token associated with the Baalvion vision. It is pre-launch: no token exists and it cannot be bought or transferred.',
      body: `<section class="hero">
  <div class="container">
    <p class="eyebrow">Pre-launch · Informational</p>
    <h1>BAAL</h1>
    <p class="hero-lead">A planned global token associated with the broader Baalvion vision, designed in the open and released only when every safety gate is met.</p>
    <ul class="chips" aria-label="Current status">
      <li><span>Token</span><strong>Not created</strong></li>
      <li><span>TGE date</span><strong>${TGE_DATE}</strong></li>
      <li><span>Liquidity</span><strong>Not started</strong></li>
      <li><span>Trading</span><strong>Not started</strong></li>
    </ul>
    ${ctaBlock(options)}
    <p class="hero-note">BAAL is not available for purchase or transfer. There is no sale, presale or airdrop, and no allocation is promised to anyone.</p>
  </div>
</section>
<section class="section">
  <div class="container">
    <h2 class="section-title">From pre-launch to trading: four separate events</h2>
    <p class="section-lead">Creating a token, creating liquidity and opening trading are different events. None of the last three has happened, and the TGE comes only after the remaining technical, security, audit and release gates are satisfied.</p>
    <ol class="steps">
      <li class="step step-now"><span class="step-n">1</span><h3>Website and community pre-launch</h3><p>This informational site and the waitlist. It creates no token.</p><span class="tag tag-now">In progress</span></li>
      <li class="step"><span class="step-n">2</span><h3>Token generation event (TGE)</h3><p>The fixed supply is minted and allocations are set up. Only after the gates below are met.</p><span class="tag">Not occurred</span></li>
      <li class="step"><span class="step-n">3</span><h3>Liquidity creation</h3><p>Someone funds a market pool or order book. Separate from the TGE.</p><span class="tag">Not occurred</span></li>
      <li class="step"><span class="step-n">4</span><h3>Trading opening</h3><p>Holders can trade BAAL on a venue. Separate again, and not promised.</p><span class="tag">Not occurred</span></li>
    </ol>
  </div>
</section>
<section class="section section-alt">
  <div class="container">
    <h2 class="section-title">The design at a glance</h2>
    <dl class="stats">
      <div><dt>Planned supply</dt><dd>${esc(supply)}</dd><dd class="note">${esc(token.symbol)}, fixed</dd></div>
      <div><dt>Decimals</dt><dd>${token.decimals}</dd><dd class="note">Solana SPL Token</dd></div>
      <div><dt>Allocations</dt><dd>${doc.allocations.length}</dd><dd class="note">planned categories</dd></div>
      <div><dt>Release gates met</dt><dd>${gate.total - gate.unmet} of ${gate.total}</dd><dd class="note">for the vesting program</dd></div>
    </dl>
    ${allocationBar(doc)}
    <p><a class="more-link" href="/tokenomics">Read the full tokenomics</a></p>
  </div>
</section>
<section class="section">
  <div class="container">
    <h2 class="section-title">Readiness, stated plainly</h2>
    <div class="cards">
      <article class="card"><h3>Launch gates</h3><p>${gate.unmet} of ${gate.total} release-gate conditions for the vesting program are not met. That program is <strong>not audited</strong> and not deployed to Mainnet. No gate is waived to meet a date.</p><a class="more-link" href="/launch-status">See every gate</a></article>
      <article class="card"><h3>What BAAL is not</h3><p>BAAL does not represent equity, ownership, revenue rights, or assets of Baalvion, and no price, return or value is promised.</p><a class="more-link" href="/what-is-baal">What BAAL is</a></article>
      <article class="card"><h3>Risks and verification</h3><p>Fake tokens and fake sites are common. No official token address exists yet, and it will be published on one page only.</p><a class="more-link" href="/risks">Read the risks</a></article>
    </div>
  </div>
</section>
<section class="section band">
  <div class="container band-inner">
    <div><h2>Follow the build, not the hype</h2><p>Join the waitlist for progress updates only. It reserves nothing and never takes payment.</p></div>
    ${ctaBlock(options)}
  </div>
</section>`,
    },
    {
      path: '/launch-status',
      wide: true,
      title: 'Launch status',
      description:
        'Where BAAL stands: pre-launch, TGE not occurred, and the release gates that must pass first.',
      body: `<div class="container prose">
<h1>Launch status</h1>
<div class="notice" role="note">
  <p><strong>BAAL is PRE-LAUNCH. The TGE has not occurred. TGE date: ${TGE_DATE}.</strong></p>
  <p>BAAL is not available for purchase or transfer. Liquidity and trading have not started. No token sale exists and no allocation is promised to anyone.</p>
</div>
<h2>Summary</h2>
<div class="progress" role="img" aria-label="${gate.total - gate.unmet} of ${gate.total} release gates met"><svg viewBox="0 0 100 3" preserveAspectRatio="none"><rect class="track" width="100" height="3"/><rect class="fill" width="${((gate.total - gate.unmet) / gate.total) * 100}" height="3"/></svg><p>${gate.total - gate.unmet} of ${gate.total} release gates met</p></div>
<dl class="facts">
  <dt>Website / community pre-launch</dt><dd>This informational site${waitlistOpen ? ' and an externally hosted waitlist' : '; the waitlist is not open yet'}. It creates no token.</dd>
  <dt>Token generation event (TGE)</dt><dd>Has not occurred. TGE date: ${TGE_DATE}.</dd>
  <dt>Liquidity creation</dt><dd>Has not occurred. Not part of the TGE.</dd>
  <dt>Trading opening</dt><dd>Has not occurred. Not part of the TGE.</dd>
  <dt>Token address</dt><dd>${placeholder('Mint address')}</dd>
  <dt>Vesting program audit</dt><dd>${esc(gate.audit)}</dd>
  <dt>Vesting program deployment</dt><dd>${esc(gate.deploy)}</dd>
</dl>
<h2>What has to happen first</h2>
<p>The TGE will occur only after the remaining technical, security, audit and release gates below are satisfied, and then only on the explicit written approval of the project's founder. Satisfying every gate is necessary, not sufficient, and no gate may be waived to meet a date. No date has been approved, so none is given.</p>
<div class="table-wrap">
<table>
  <caption>Release gate for the vesting program: ${gate.unmet} of ${gate.total} conditions not met</caption>
  <thead><tr><th scope="col">Condition</th><th scope="col">Status</th><th scope="col">Requirement</th></tr></thead>
  <tbody>
${gate.rows}
  </tbody>
</table>
</div>
<h2>The seven separate events</h2>
<p>Token generation and trading are different events. Public trading or liquidity is never evidence that the token supply was created, and creating a token does not create demand, value, liquidity or an exchange listing.</p>
<div class="table-wrap">
<table>
  <caption>Lifecycle events, in order</caption>
  <thead><tr><th scope="col">Event</th><th scope="col">Status</th><th scope="col">Meaning</th></tr></thead>
  <tbody>
${eventRows()}
  </tbody>
</table>
</div>
<p>The TGE is the combination of events 1 and 2 plus technical readiness. Events 4 to 6 are not TGE prerequisites. These tables are generated from the project's own records, so a condition appears as met only when the record is changed with evidence.</p>
${ctaBlock(options)}
</div>`,
    },
    {
      path: '/waitlist',
      title: 'Waitlist',
      description:
        'The BAAL launch waitlist: updates only. It does not reserve tokens or an allocation and takes no payment.',
      body: `<h1>BAAL launch waitlist</h1>
<p class="lead">Get updates about BAAL's progress. That is all the waitlist is.</p>
<div class="notice" role="note">
  <ul>
    <li>Joining does <strong>not</strong> reserve, allocate or promise any BAAL, and does not put you in a sale. There is no sale.</li>
    <li>The waitlist never asks for payment, a deposit, a wallet address, a seed phrase or a private key. If anything asks for those, it is not BAAL.</li>
    <li>Joining is not a commitment to anything, and gives you no priority, discount or right.</li>
  </ul>
</div>
${
  waitlistOpen
    ? `<p><a class="btn btn-primary" href="${esc(options.waitlistUrl ?? '')}" rel="noopener noreferrer" data-waitlist="open">Join the BAAL Launch Waitlist</a></p>
<p>This opens an external form run by a third-party provider. This site does not collect or store your details. The provider's own privacy terms apply: ${placeholder('Waitlist privacy notice', 'To be published and reviewed by qualified counsel before the waitlist is promoted.')}</p>`
    : `<p data-waitlist="closed"><strong>The waitlist is not open yet.</strong> ${placeholder('Waitlist signup', 'Not yet configured. Nothing is collected on this site.')}</p>
<p>Until it opens, this site collects no email addresses or any other personal data.</p>`
}
<p>What the waitlist is for: updates about the website, documentation and security work, and an eventual announcement if the project decides to proceed. See the <a href="/launch-status">launch status</a>.</p>`,
    },
    {
      path: '/legal',
      title: 'Legal',
      description:
        'Legal notices and disclaimers for the BAAL website. Placeholders pending counsel review.',
      body: `<h1>Legal notices</h1>
<p>No legal documents for BAAL have been reviewed or approved by counsel, and no regulatory approval, registration or licence has been obtained for BAAL anywhere. Nothing on this site should be read as saying otherwise.</p>
<h2>Operator of this website</h2>
<p>${esc(LEGAL_ENTITY_NAME)}, CIN ${esc(CIN)}, incorporated ${esc(INCORPORATED)}. Registered office: ${esc(REGISTERED_ADDRESS)}. Contact: ${emailLink(CONTACT_EMAIL)}.</p>
<h2>Disclaimer</h2>
<ul>
  <li>This site is informational. It is not an offer, a solicitation or a sale of any token, security or other financial product, in any jurisdiction.</li>
  <li>Nothing here is financial, legal, tax or investment advice.</li>
  <li>BAAL does not represent equity, ownership, revenue rights, or assets of Baalvion.</li>
  <li>Nothing here promises a price, a return, a listing, a launch date or an allocation.</li>
  <li>Descriptions of future design are plans that may change or not happen. See the <a href="/risks">risks</a>.</li>
</ul>
<h2>Documents not yet published</h2>
<ul>
  <li>${legalItem(options.approved, 'terms', 'Terms of use', 'Not published. Pending review by qualified counsel.')}</li>
  <li>${legalItem(options.approved, 'privacy', 'Privacy policy', 'Not published. Pending review by qualified counsel.')}</li>
  <li>${legalItem(options.approved, 'restricted-jurisdictions', 'Restricted jurisdictions', 'Not determined. Pending legal advice.')}</li>
  <li>${legalItem(options.approved, 'issuer', 'BAAL issuer and legal structure', 'Not decided. Pending legal advice.')}</li>
</ul>
<h2>This site's own data practices</h2>
<p>This site has no forms. If you accept in the cookie banner, we use Google Analytics to count visits; it sets cookies and nothing is loaded unless you accept. Whoever hosts the site may keep ordinary server logs. The waitlist, when open, is an external form operated by a third party.</p>`,
    },
    {
      path: '/what-is-baal',
      title: 'What is BAAL',
      description: 'What BAAL is, and what it is not.',
      body: `<h1>What is BAAL</h1>
<p>BAAL is a global token associated with the broader Baalvion vision. It is designed as a plain, fixed-supply Solana token so that anyone can inspect its rules directly on-chain once it exists. It does not exist yet.</p>
<h2>What BAAL is not</h2>
<ul>
  <li>It does not represent equity, ownership, revenue rights, or assets of Baalvion. That would change only if a future, legally valid structure explicitly established such rights, and no such structure exists.</li>
  <li>It is not an investment product, and no price, return or future value is promised.</li>
  <li>It is not live and cannot be bought or transferred. There is no initial public sale.</li>
</ul>
<h2>Design in one paragraph</h2>
<p>Classic SPL Token program, ${token.decimals} decimals, ${esc(supply)} total supply minted once, mint authority to be permanently revoked, freeze authority not enabled. The token itself uses no custom program. Vesting of the founder allocation is a separate matter: see <a href="/vesting">vesting</a>. Details: <a href="/tokenomics">tokenomics</a>, <a href="/security">security</a>, <a href="/launch-status">launch status</a>.</p>`,
    },
    {
      path: '/baalvion',
      title: 'Baalvion',
      description: 'How BAAL relates to the Baalvion vision, and who operates this site.',
      body: `<h1>Baalvion</h1>
<p>BAAL is associated with the broader Baalvion vision. Baalvion's own products, services and company information are published by Baalvion itself and are not described or warranted by this site.</p>
<p>Association with Baalvion does not give BAAL holders any claim on Baalvion, its revenue, or its assets.</p>
<h2>Company details</h2>
<dl class="facts">
  <dt>Registered name</dt><dd>${esc(LEGAL_ENTITY_NAME)}</dd>
  <dt>Type</dt><dd>Private limited company, unlisted</dd>
  <dt>CIN</dt><dd>${esc(CIN)}</dd>
  <dt>Incorporated</dt><dd>${esc(INCORPORATED)}</dd>
  <dt>Registered office</dt><dd>${esc(REGISTERED_ADDRESS)}</dd>
  <dt>Operating address</dt><dd>${esc(OPERATING_ADDRESS)}</dd>
</dl>
<p>These are the company's published registry details. They identify the operator of this website and do not describe BAAL, which has no legal structure, issuer approval or registration. See <a href="/legal">legal notices</a>.</p>
<p>Baalvion's main website: <a href="https://baalvion.com" rel="noopener noreferrer">baalvion.com</a>.</p>`,
    },
    {
      path: '/global-trade',
      title: 'Global trade',
      description:
        'Global trade as part of the long-term Baalvion vision. BAAL has no utility today.',
      body: `<h1>Global trade</h1>
<p>Global trade is part of Baalvion's long-term vision. BAAL is intended to be a token associated with that vision.</p>
<p><strong>Today BAAL has no function in any trade, payment, shipping, customs or financing product.</strong> Because BAAL does not exist yet, no such use is live, and none is promised here. Any future use would be announced separately, with its own documentation and risks.</p>`,
    },
    {
      path: '/tokenomics',
      title: 'Tokenomics',
      description: 'Fixed supply and allocation of BAAL.',
      body: `<h1>Tokenomics</h1>
<p>These figures are generated from the project's single source of truth, <code>token/allocation.json</code>, and are checked by automated tests on every change. BAAL has not launched, so none of these amounts exist on-chain yet.</p>
<dl class="facts">
  <dt>Total supply</dt><dd>${esc(supply)} ${esc(token.symbol)} (fixed)</dd>
  <dt>Decimals</dt><dd>${token.decimals}</dd>
  <dt>Token standard</dt><dd>Classic Solana SPL Token</dd>
  <dt>Mint authority</dt><dd>To be permanently revoked at token generation</dd>
  <dt>Freeze authority</dt><dd>None</dd>
  <dt>Public sale</dt><dd>None in the initial version</dd>
  <dt>TGE date</dt><dd>${TGE_DATE}</dd>
  <dt>Circulating supply</dt><dd>${placeholder('Circulating supply', 'Not yet determined. Release schedules for six of seven allocations are TBD.')}</dd>
</dl>
${allocationBar(doc)}
<div class="table-wrap">
<table>
  <caption>Allocation of the fixed supply</caption>
  <thead><tr><th scope="col">Allocation</th><th scope="col">Share</th><th scope="col">Amount</th></tr></thead>
  <tbody>
${allocationRows(doc)}
  </tbody>
</table>
</div>
<p><strong>Allocated is not vested, and vested is not circulating.</strong> The table shows allocation only. Tokens become circulating only after a schedule releases them and they are actually distributed. An allocation here is a planned category, not an entitlement of any person, and the waitlist confers none.</p>
<p>Allocation wallets do not exist yet. Their addresses will appear on the <a href="/verify">verify page</a> only after token generation.</p>`,
    },
    {
      path: '/vesting',
      title: 'Vesting',
      description: 'Vesting schedule for BAAL allocations.',
      body: `<h1>Vesting</h1>
<p>Only the founder and team schedule has been approved. Nothing is claimable for the first 12 months and there is no lump sum at the cliff. After month 12, tokens are released at a constant whole-number rate per second, and any rounding remainder is released at month 48, so 100% is reached exactly at month 48. This is the approved constant-rate-with-final-remainder schedule. It is <strong>not identical</strong> to the previous continuous formula: it never releases earlier, and trails it by less than 0.06 BAAL at most. Months are calendar months in UTC counted from the TGE. Every other allocation's schedule is TBD.</p>
${vestingBlock(doc)}
<h2>Enforcement status</h2>
<p>The founder schedule is to be enforced by a purpose-built vesting program. That program has been tested on developer machines and rehearsed on Solana Devnet with worthless test tokens only. It is <strong>not audited</strong>, it has <strong>not been deployed to Mainnet</strong>, and its production release is <strong>blocked</strong> until every condition on the <a href="/launch-status">launch status</a> page is met. Until then this schedule is a specification, and nothing on-chain enforces it. The intended policy is that the production program has no upgrade authority, but that can be stated as fact only after it is checked on the network.</p>`,
    },
    {
      path: '/security',
      title: 'Security',
      description: 'Security design for BAAL and the status of verification.',
      body: `<h1>Security</h1>
<p>Token generation has not occurred and the design has <strong>not been audited</strong>, including the vesting program planned for the founder allocation. The design aims to limit what can go wrong, but no claim of safety is made:</p>
<ul>
  <li><strong>Standard token program.</strong> The token itself uses only the standard Solana SPL Token program, with no custom token code.</li>
  <li><strong>Vesting program: unaudited.</strong> A purpose-built vesting program has been tested locally and rehearsed on Devnet with worthless test tokens. It is not audited, not deployed to Mainnet and blocked by a release gate. Custom code can contain bugs that testing misses.</li>
  <li><strong>Fixed supply.</strong> The mint authority is to be revoked permanently, so no one can create more.</li>
  <li><strong>No freeze authority.</strong> No one will be able to freeze holders' tokens.</li>
  <li><strong>Hardware-wallet signing.</strong> Any real deployment will be signed by humans on hardware wallets, outside automation.</li>
  <li><strong>No automated deployment.</strong> The repository's CI has no deployment path, and tests enforce that.</li>
  <li><strong>No secrets in the repository.</strong> Secret scanning runs on every change.</li>
</ul>
<p>Security reports: ${placeholder('Security contact', 'To be published before token generation.')}</p>`,
    },
    {
      path: '/documentation',
      title: 'Documentation',
      description: 'Index of BAAL project documentation.',
      body: `<h1>Documentation</h1>
<p>Project documentation lives in the project repository's <code>docs/</code> directory. Public hosting of these documents is not set up yet. Meanwhile, this site's <a href="/tokenomics">tokenomics</a>, <a href="/vesting">vesting</a>, <a href="/security">security</a>, <a href="/risks">risks</a> and <a href="/launch-status">launch status</a> pages summarize the current position.</p>
<ol>
  <li>Overview</li><li>Architecture, including decision records ADR-001 to ADR-014</li><li>Token</li><li>Tokenomics</li><li>Governance</li><li>Treasury</li><li>Security, including the vesting program security specification and audit checklist</li><li>Deployment, including the vesting program release gate</li><li>Verification</li><li>Risks</li><li>Roadmap</li><li>Legal</li><li>Incident response</li><li>Transparency</li>
</ol>
<p>${placeholder('Public documentation URL', 'To be added when documentation is published.')}</p>`,
    },
    {
      path: '/roadmap',
      title: 'Roadmap',
      description: 'Where the BAAL project stands. No dates are promised.',
      body: `<h1>Roadmap</h1>
<p>Stages are listed in order. No dates are given, and later stages may change or may not happen.</p>
<ol>
  <li><strong>Phase 0: design decisions.</strong> Approved.</li>
  <li><strong>Phases 1 to 2: repository, validators, safety guards, founder decisions and treasury design.</strong> Done locally.</li>
  <li><strong>Phases 3 to 6: TGE definition, vesting research and the founder schedule.</strong> The founder schedule is approved. Done locally; no provider selected.</li>
  <li><strong>Phase 7: vesting program design, local tests and Devnet rehearsals.</strong> Done with test tokens only. Not audited, not deployed to Mainnet, release blocked.</li>
  <li><strong>Public website and community pre-launch.</strong> This site and the waitlist. They create no token.</li>
  <li><strong>Remaining gates.</strong> Completing and reviewing the program, independent audit, reproducible build, two devnet rehearsals, an independent operator, treasury signers, and legal review. Each requires explicit approval and none is scheduled.</li>
  <li><strong>TGE.</strong> Only after every gate is satisfied and the founder approves in writing. TGE date: ${TGE_DATE}. Liquidity creation, trading, market-data submission and any product launch are separate later events that are not part of the TGE and are not promised.</li>
</ol>
<p>Current gate status: <a href="/launch-status">launch status</a>.</p>`,
    },
    {
      path: '/risks',
      title: 'Risks',
      description: 'Risks associated with BAAL.',
      body: `<h1>Risks</h1>
<ul>
  <li><strong>No guarantees.</strong> BAAL may have little or no value, and there is no promise of price, liquidity, listing, allocation or return.</li>
  <li><strong>No rights in Baalvion.</strong> BAAL does not represent equity, ownership, revenue rights, or assets of Baalvion.</li>
  <li><strong>The TGE may be delayed or not happen.</strong> It depends on gates that are not yet met, and no date is set.</li>
  <li><strong>Not yet generated and unaudited.</strong> The design, including the vesting program, has had no independent security review yet.</li>
  <li><strong>Custom code risk.</strong> The planned vesting program is custom code. If it ships without an upgrade authority, a defect could not be patched, and tokens held in it would follow the defective code.</li>
  <li><strong>Irreversibility.</strong> Revoking the mint authority cannot be undone, and an error at token generation could not be fixed by changing the supply.</li>
  <li><strong>Key loss or compromise.</strong> Lost or stolen keys cannot be recovered. No freeze authority means stolen tokens cannot be frozen.</li>
  <li><strong>Concentration.</strong> Large allocations are held by few parties; see the <a href="/tokenomics">allocation</a>.</li>
  <li><strong>Regulatory.</strong> Laws on tokens vary by country and may change. Legal review is not complete.</li>
  <li><strong>Impersonation and scams.</strong> Fake tokens and fake sites are common. See <a href="/verify">how to verify</a>.</li>
  <li><strong>Network risk.</strong> Solana can suffer outages, congestion or software bugs.</li>
</ul>`,
    },
    {
      path: '/faq',
      title: 'FAQ',
      description: 'Frequently asked questions about BAAL.',
      body: `<h1>FAQ</h1>
<h2>Does BAAL exist yet?</h2>
<p>No. There is no BAAL token and no token address. Treat any token claiming to be BAAL as fake.</p>
<h2>Is BAAL pre-launch? When is the TGE?</h2>
<p>BAAL is pre-launch. TGE date: ${TGE_DATE}. The TGE will occur only after the remaining technical, security, audit and release gates are satisfied. See the <a href="/launch-status">launch status</a>.</p>
<h2>Can BAAL be bought or traded today?</h2>
<p>No. BAAL is not available for purchase or transfer, liquidity has not been created and trading has not started. Anyone offering BAAL today is not offering the real token.</p>
<h2>Does joining the waitlist get me tokens?</h2>
<p>No. The waitlist is for updates only. It reserves nothing, promises no allocation, and never takes payment.</p>
<h2>Is there a sale or an airdrop?</h2>
<p>No. There is no public sale in the initial version, and no sale or airdrop has been announced.</p>
<h2>Does BAAL give me a share of Baalvion?</h2>
<p>No. It does not represent equity, ownership, revenue rights, or assets of Baalvion.</p>
<h2>Can more BAAL be created later?</h2>
<p>The design revokes the mint authority permanently at token generation, so supply stays at ${esc(supply)}.</p>
<h2>Does this site connect to wallets?</h2>
<p>No. This site is informational. It does not connect wallets or create transactions. Be wary of any site claiming otherwise.</p>
<h2>Where will I be able to verify the real token?</h2>
<p>On the <a href="/verify">verify page</a>, after token generation.</p>
<h2>Does creating the token create demand, liquidity or a listing?</h2>
<p>No. Token generation, liquidity creation, trading, market-data submission and any product launch are separate events. Creating the token does not by itself create demand, value, liquidity or an exchange listing, and none of those is promised.</p>`,
    },
    {
      path: '/verify',
      title: 'Verify',
      description: 'How the real BAAL token will be verified after token generation.',
      body: `<h1>Verify</h1>
<p>Token generation has not occurred, so there is nothing to verify yet. These fields will be filled in only after a real token generation, and only by a person approving the exact values.</p>
<dl class="facts">
  <dt>Mint address</dt><dd>${placeholder('Mint address')}</dd>
  <dt>Mint authority</dt><dd>${placeholder('Mint authority status', 'Verified after token generation. Expected: none (revoked).')}</dd>
  <dt>Freeze authority</dt><dd>${placeholder('Freeze authority status', 'Verified after token generation. Expected: none.')}</dd>
  <dt>Token generation transaction</dt><dd>${placeholder('Token generation transaction')}</dd>
  <dt>Token program</dt><dd>Classic SPL Token: <code>${esc(token.tokenProgram)}</code></dd>
</dl>
<h2>What to check once an address is published</h2>
<ol>
  <li>The address matches the one published here and in the project's other official channels.</li>
  <li>On a block explorer: ${token.decimals} decimals, raw supply ${esc(token.totalSupplyBaseUnits)}.</li>
  <li>Mint authority and freeze authority are both empty.</li>
</ol>`,
    },
    {
      path: '/contact',
      title: 'Contact',
      description: 'How to contact the company behind this website.',
      body: `<h1>Contact</h1>
<p>This site is operated by ${esc(LEGAL_ENTITY_NAME)}. Use these company channels for general enquiries about this website.</p>
<dl class="facts">
  <dt>Email</dt><dd>${emailLink(CONTACT_EMAIL)}</dd>
  <dt>Phone</dt><dd><a href="tel:${esc(CONTACT_PHONE)}">${esc(CONTACT_PHONE_DISPLAY)}</a></dd>
  <dt>Operating address</dt><dd>${esc(OPERATING_ADDRESS)}</dd>
  <dt>Registered office</dt><dd>${esc(REGISTERED_ADDRESS)}</dd>
  <dt>Security reports</dt><dd>${placeholder('Security contact', 'To be published before launch.')}</dd>
  <dt>Baalvion on X (company account)</dt><dd><a href="${COMPANY_X_URL}" rel="noopener noreferrer">x.com/baalvion</a></dd>
  <dt>Baalvion on LinkedIn (company page)</dt><dd><a href="${COMPANY_LINKEDIN_URL}" rel="noopener noreferrer">linkedin.com/company/baalvion</a></dd>
  <dt>Official BAAL community channels</dt><dd>${placeholder('Official BAAL channels', 'None published yet.')}</dd>
</dl>
<div class="notice" role="note">
  <p>Nobody from this project will ask for your seed phrase or private keys, ask you to send funds, or offer BAAL for sale. The accounts above belong to the company, not to a BAAL token. No BAAL-specific social or community accounts exist yet, so any account or message claiming to be BAAL is not verified.</p>
</div>`,
    },
  ];
  for (const a of options.approved ?? []) {
    pages.push({
      path: a.path,
      title: a.title,
      description: `${a.label} for the BAAL website, approved by counsel.`,
      body: approvedPageBody(a),
    });
  }
  return pages;
}
