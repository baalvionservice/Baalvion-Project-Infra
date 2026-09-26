/**
 * Categories created directly in the CMS (not part of the original 8 bundled
 * practice areas in docs/seed-data.json, and not in law-service's /categories
 * API). Shared by src/app/[categorySlug]/page.tsx (masthead H1/description +
 * JSON-LD) and src/app/[categorySlug]/layout.tsx (generateMetadata fallback
 * when law-service doesn't know the category), so a hub's name/description/
 * SEO title only need to be defined once.
 *
 * `pillarTitle`/`metaTitle`/`metaDescription` are optional overrides for a hub
 * that also serves as a written pillar/"Complete Guide" page at its own URL
 * (currently only maritime-offshore-injury-law) -- everywhere else falls back
 * to `name`/`description`.
 */
export interface CmsOnlyCategory {
  id: string;
  name: string;
  slug: string;
  description: string;
  /** Rendered as HTML in the masthead when present (pillar hub content). */
  descriptionHtml?: string;
  pillarTitle?: string;
  metaTitle?: string;
  metaDescription?: string;
  /**
   * LEN master-IA vertical this category belongs under (see the People-pillar
   * memory/build). Omitted = 'legal', the site's original and still-dominant
   * pillar -- every category defined before this field existed is legal, so
   * leaving it unset there is correct, not a gap. [categorySlug]/page.tsx and
   * layout.tsx branch on this to avoid hardcoded legal copy ("Practice Area",
   * "{name} Lawyers", "{name} attorney" keywords) leaking onto a Movies or
   * Music hub.
   */
  pillar?: 'legal' | 'entertainment';
  /**
   * External reference links, rendered as their own "Authoritative Sources"
   * section after the article grid -- kept out of descriptionHtml so the
   * page can place it near the bottom of the page (with the author bio)
   * without it interrupting the flow from the main educational text into
   * "Explore the Guides"' article grid, which sits between them.
   */
  authoritativeSources?: { label: string; href: string; note: string }[];
}

export const CMS_ONLY_CATEGORIES: Record<string, CmsOnlyCategory> = {
  'maritime-offshore-injury-law': {
    id: 'cms-cat-maritime-offshore-injury-law',
    name: 'Maritime & Offshore Injury Law',
    slug: 'maritime-offshore-injury-law',
    description: 'Guides covering maritime and offshore injury law, including the Jones Act, LHWCA, OCSLA, and general maritime law claims.',
    pillarTitle: "Maritime & Offshore Injury Law: Complete Guide",
    metaTitle: "Maritime & Offshore Injury Law: Complete Guide",
    metaDescription: 'A complete guide to maritime and offshore injury law -- the Jones Act, general maritime law, LHWCA, and OCSLA -- covering who these laws protect, how claims work, and where to find related guides.',
    descriptionHtml: `
<p>Workers and others injured on navigable waters or in connection with maritime and offshore activity are often governed by a distinct body of federal law rather than the ordinary state workers' compensation or negligence rules that apply to most land-based jobs. This hub is a starting point for understanding that body of law -- who it covers, which statutes and doctrines typically apply, and how a maritime or offshore injury claim generally differs from a standard personal injury case. It is general legal information, not legal advice about any specific injury.</p>

<h2>Which Framework Applies, at a Glance</h2>
<table style="width:100%; border-collapse:collapse; margin:1.5rem 0;">
<thead>
<tr>
<th style="text-align:left; padding:0.85rem 1rem; border:1px solid #e2e8f0; background:#f8fafc; color:#0f172a;">Framework</th>
<th style="text-align:left; padding:0.85rem 1rem; border:1px solid #e2e8f0; background:#f8fafc; color:#0f172a;">Who It Typically Covers</th>
<th style="text-align:left; padding:0.85rem 1rem; border:1px solid #e2e8f0; background:#f8fafc; color:#0f172a;">Fault Requirement</th>
<th style="text-align:left; padding:0.85rem 1rem; border:1px solid #e2e8f0; background:#f8fafc; color:#0f172a;">Typical Remedies</th>
</tr>
</thead>
<tbody>
<tr><td style="padding:0.85rem 1rem; border:1px solid #e2e8f0;"><strong>Jones Act</strong></td><td style="padding:0.85rem 1rem; border:1px solid #e2e8f0;">Seamen with a substantial connection to a vessel</td><td style="padding:0.85rem 1rem; border:1px solid #e2e8f0;">Employer negligence must be shown</td><td style="padding:0.85rem 1rem; border:1px solid #e2e8f0;">Lawsuit for lost wages, medical costs, and pain &amp; suffering</td></tr>
<tr><td style="padding:0.85rem 1rem; border:1px solid #e2e8f0;"><strong>General Maritime Law</strong></td><td style="padding:0.85rem 1rem; border:1px solid #e2e8f0;">Seamen (unseaworthiness &amp; maintenance and cure)</td><td style="padding:0.85rem 1rem; border:1px solid #e2e8f0;">No-fault for maintenance and cure; unseaworthiness doesn't require negligence</td><td style="padding:0.85rem 1rem; border:1px solid #e2e8f0;">Daily living/medical expenses (maintenance and cure), plus unseaworthiness damages</td></tr>
<tr><td style="padding:0.85rem 1rem; border:1px solid #e2e8f0;"><strong>LHWCA</strong></td><td style="padding:0.85rem 1rem; border:1px solid #e2e8f0;">Non-seaman maritime workers (longshore, harbor)</td><td style="padding:0.85rem 1rem; border:1px solid #e2e8f0;">No-fault workers' comp</td><td style="padding:0.85rem 1rem; border:1px solid #e2e8f0;">Fixed statutory wage-replacement schedule plus medical benefits</td></tr>
<tr><td style="padding:0.85rem 1rem; border:1px solid #e2e8f0;"><strong>OCSLA</strong></td><td style="padding:0.85rem 1rem; border:1px solid #e2e8f0;">Workers on fixed offshore platforms</td><td style="padding:0.85rem 1rem; border:1px solid #e2e8f0;">Generally extends LHWCA's no-fault framework</td><td style="padding:0.85rem 1rem; border:1px solid #e2e8f0;">Same as LHWCA in most cases</td></tr>
</tbody>
</table>

<h2>Which Framework Applies to You?</h2>
<ul>
<li>Injured while working aboard a vessel, with a substantial connection to it? <strong>The Jones Act</strong> (and general maritime law) likely applies.</li>
<li>Injured on a fixed offshore platform on the Outer Continental Shelf? <strong>OCSLA</strong>, generally extending LHWCA, likely applies.</li>
<li>A longshore or harbor worker injured on or near navigable waters, not a vessel crew member? <strong>LHWCA</strong> likely applies.</li>
</ul>
<p>More than one framework can be relevant to the same injury, and the threshold question -- job duties, connection to a vessel, where the accident happened -- is often the first thing an offshore injury lawyer evaluates. See our guide to <a href="/jones-act-seamans-injury-rights">Jones Act &amp; seaman's injury rights</a> and <a href="/jones-act-vs-general-maritime-law">Jones Act vs. general maritime law</a>.</p>

<h2>Maintenance and Cure</h2>
<p>A seaman injured while in the service of a vessel is generally entitled to <strong>maintenance and cure</strong> -- daily living expenses and medical care -- regardless of who was at fault for the injury, including the seaman's own negligence in most circumstances. It's a separate, automatic entitlement from a Jones Act negligence claim, not a substitute for one. Our <a href="/maintenance-and-cure-explained">maintenance and cure explained</a> guide covers what it pays for and when it can be terminated.</p>

<h2>Immediate Steps After an Offshore Accident</h2>
<ol>
<li>Report the injury to a supervisor and get it documented in an official incident or accident report.</li>
<li>Seek medical care, and request an independent evaluation if the only option offered is a company-selected doctor.</li>
<li>Write down what happened while it's fresh -- date, time, location, witnesses, conditions.</li>
<li>Be cautious about giving a recorded statement to an insurer or employer representative before speaking with a lawyer.</li>
</ol>

<h2>Statutory Deadlines</h2>
<div class="key-takeaways">
<h2>Key Takeaways</h2>
<ul>
<li>Jones Act negligence claims generally must be filed within <strong>3 years</strong> of the injury (46 U.S.C. &sect; 30106).</li>
<li>LHWCA claims generally require written notice of the injury within <strong>30 days</strong> and a formal claim within <strong>1 year</strong> (33 U.S.C. &sect;&sect; 912, 913).</li>
<li>Missing either deadline can bar the claim entirely -- see our guide on <a href="/offshore-accident-statute-of-limitations">offshore accident filing deadlines</a> for exceptions and state-specific wrinkles.</li>
</ul>
</div>

<h2>Who This Area of Law Covers</h2>
<p>Maritime and offshore injury law can potentially apply to commercial vessel crew members, offshore oil and gas workers, dockworkers and longshore workers, harbor workers, and others whose work has a substantial connection to navigable waters or traditional maritime activity. Guides throughout this hub address specific roles and accident types in more depth, including <a href="/oil-rig-injury-lawyer">offshore drilling and oil rig injuries</a> and <a href="/houston-offshore-accident-attorney">region-specific guidance for the Gulf Coast</a>.</p>

<h2>Two Illustrative Scenarios</h2>
<p>These are hypothetical examples to illustrate how the framework question plays out in practice -- not real cases or client outcomes.</p>
<ul>
<li><strong>Deckhand injured on a moving tugboat:</strong> as a crew member with a connection to the vessel, this generally points toward a Jones Act negligence claim and, separately, automatic maintenance and cure regardless of fault.</li>
<li><strong>Technician injured on a fixed oil platform on the Outer Continental Shelf:</strong> because the platform is fixed rather than a vessel, this generally points toward OCSLA/LHWCA's no-fault workers' comp framework instead.</li>
</ul>

<h2>How These Claims Differ From a Typical Injury Case</h2>
<p>Maritime and offshore injury claims often follow different rules than a standard car accident or slip-and-fall case: different deadlines, different available benefits, different standards of liability, and, in some cases, different courts. Our guides on <a href="/offshore-injury-settlement-value">how offshore settlements are calculated</a> and <a href="/causes-of-offshore-oil-rig-accidents">common causes of offshore accidents</a> go into these differences in more detail.</p>

<h2>Explore This Hub</h2>
<p>The guides below cover offshore and maritime injury lawyers, oil rig accidents, Jones Act claims, and the process and deadlines involved in these cases. For related passenger-vessel and cruise ship injury topics, see the <a href="/cruise-ship-passenger-vessel-accidents">Cruise Ship &amp; Passenger Vessel Accidents</a> hub. For general personal injury topics that apply across practice areas -- contingency fees, choosing a lawyer, and the statute of limitations generally -- see <a href="/what-is-a-personal-injury-lawyer">What Is a Personal Injury Lawyer?</a> and the related guides linked from it.</p>

<h2>Frequently Asked Questions</h2>
<p><strong>Can I collect workers' comp and sue under the Jones Act?</strong> Generally, no -- Jones Act seamen are covered by federal maritime law instead of state workers' compensation, so the two systems don't typically apply to the same injury and employer at once.</p>
<p><strong>How long do I have to report an offshore injury?</strong> It depends which framework applies: LHWCA generally requires written notice within 30 days, while a Jones Act negligence claim generally must be filed within 3 years.</p>
<p><strong>Do I have to prove my employer was at fault?</strong> Not under maintenance and cure or LHWCA/OCSLA, which are no-fault. A Jones Act claim, by contrast, requires showing employer negligence.</p>
<p><strong>What's the difference between a seaman and other maritime workers?</strong> A "seaman" generally has a substantial connection to a vessel in navigation; other maritime workers, like longshore and harbor workers, are typically covered by LHWCA instead of the Jones Act.</p>
<p><strong>Can maintenance and cure be cut off?</strong> Yes, generally once the seaman reaches "maximum medical improvement" -- the point past which further treatment isn't expected to improve the condition. Our <a href="/maintenance-and-cure-explained">maintenance and cure explained</a> guide covers this in more depth.</p>
`.trim(),
  },
  'cruise-ship-passenger-vessel-accidents': {
    id: 'cms-cat-cruise-ship-passenger-vessel-accidents',
    name: 'Cruise Ship & Passenger Vessel Accidents',
    slug: 'cruise-ship-passenger-vessel-accidents',
    description: 'Guides covering cruise ship and passenger vessel accident claims, including passenger injuries, cruise ticket contracts, and maritime law issues specific to cruise travel.',
    descriptionHtml: `
<p>A cruise ship injury claim generally works differently from an ordinary personal injury case, because a cruise ticket is itself a contract that can dictate where a passenger is allowed to sue, how quickly they have to act, and what a cruise line's legal duties actually are. This hub explains those differences and links to our guides on specific cruise lines, ports, and accident types. It is general legal information, not legal advice about any specific incident.</p>

<h2>Passenger Claims vs. Crew/Seaman Claims</h2>
<p>A cruise passenger and a crew member injured on the same ship are governed by different rules entirely:</p>
<table style="width:100%; border-collapse:collapse; margin:1.5rem 0;">
<thead>
<tr>
<th style="text-align:left; padding:0.85rem 1rem; border:1px solid #e2e8f0; background:#f8fafc; color:#0f172a;"></th>
<th style="text-align:left; padding:0.85rem 1rem; border:1px solid #e2e8f0; background:#f8fafc; color:#0f172a;">Passenger Claims</th>
<th style="text-align:left; padding:0.85rem 1rem; border:1px solid #e2e8f0; background:#f8fafc; color:#0f172a;">Crew/Seaman Claims</th>
</tr>
</thead>
<tbody>
<tr><td style="padding:0.85rem 1rem; border:1px solid #e2e8f0;"><strong>Governing law</strong></td><td style="padding:0.85rem 1rem; border:1px solid #e2e8f0;">The passenger's ticket contract, plus general maritime law</td><td style="padding:0.85rem 1rem; border:1px solid #e2e8f0;">The Jones Act</td></tr>
<tr><td style="padding:0.85rem 1rem; border:1px solid #e2e8f0;"><strong>Venue</strong></td><td style="padding:0.85rem 1rem; border:1px solid #e2e8f0;">Whatever single court the ticket's forum-selection clause names -- commonly Miami, but not always (see the table below)</td><td style="padding:0.85rem 1rem; border:1px solid #e2e8f0;">Generally a choice of state or federal court</td></tr>
<tr><td style="padding:0.85rem 1rem; border:1px solid #e2e8f0;"><strong>Burden of proof</strong></td><td style="padding:0.85rem 1rem; border:1px solid #e2e8f0;">Reasonable care under the circumstances (<em>Kermarec v. Compagnie Generale Transatlantique</em>, 358 U.S. 625 (1959))</td><td style="padding:0.85rem 1rem; border:1px solid #e2e8f0;">A lower negligence threshold than an ordinary case -- often described as a "featherweight" or slight-negligence standard</td></tr>
</tbody>
</table>
<p>This hub covers passenger claims. For crew and other maritime worker claims, see our <a href="/maritime-offshore-injury-law">Maritime &amp; Offshore Injury Law</a> hub.</p>

<h2>Why the Ticket Contract Matters</h2>
<p>Nearly every major cruise line's passenger ticket contract includes a forum-selection clause naming the single court where a lawsuit must be filed — for most large lines operating out of U.S. ports, that's the U.S. District Court for the Southern District of Florida, in Miami, regardless of where the passenger boarded or lives. The U.S. Supreme Court upheld the enforceability of these clauses in <em>Carnival Cruise Lines, Inc. v. Shute</em>, 499 U.S. 585 (1991), so a passenger who wants to sue almost always has to do so where the contract requires. See our guide on <a href="/cruise-ship-accident-lawyer-miami">pursuing a claim in Miami federal court</a> for what that involves in practice.</p>

<h2>Where Each Major Line Requires You to Sue</h2>
<p>Not every line uses the same court -- two, in particular, break from the Miami pattern. Confirm the exact language against your own ticket contract, since terms can change:</p>
<table style="width:100%; border-collapse:collapse; margin:1.5rem 0;">
<thead>
<tr>
<th style="text-align:left; padding:0.85rem 1rem; border:1px solid #e2e8f0; background:#f8fafc; color:#0f172a;">Cruise Line</th>
<th style="text-align:left; padding:0.85rem 1rem; border:1px solid #e2e8f0; background:#f8fafc; color:#0f172a;">Required Court</th>
</tr>
</thead>
<tbody>
<tr><td style="padding:0.85rem 1rem; border:1px solid #e2e8f0;">Carnival Cruise Line</td><td style="padding:0.85rem 1rem; border:1px solid #e2e8f0;">U.S. District Court, Southern District of Florida (Miami)</td></tr>
<tr><td style="padding:0.85rem 1rem; border:1px solid #e2e8f0;">Royal Caribbean</td><td style="padding:0.85rem 1rem; border:1px solid #e2e8f0;">U.S. District Court, Southern District of Florida (Miami)</td></tr>
<tr><td style="padding:0.85rem 1rem; border:1px solid #e2e8f0;">Norwegian Cruise Line</td><td style="padding:0.85rem 1rem; border:1px solid #e2e8f0;">U.S. District Court, Southern District of Florida (Miami)</td></tr>
<tr><td style="padding:0.85rem 1rem; border:1px solid #e2e8f0;">Celebrity Cruises</td><td style="padding:0.85rem 1rem; border:1px solid #e2e8f0;">U.S. District Court, Southern District of Florida (Miami)</td></tr>
<tr><td style="padding:0.85rem 1rem; border:1px solid #e2e8f0;">MSC Cruises</td><td style="padding:0.85rem 1rem; border:1px solid #e2e8f0;">U.S. District Court, Southern District of Florida (Fort Lauderdale/Broward County)</td></tr>
<tr><td style="padding:0.85rem 1rem; border:1px solid #e2e8f0;">Disney Cruise Line</td><td style="padding:0.85rem 1rem; border:1px solid #e2e8f0;">Brevard County, Florida state court, or U.S. District Court, Middle District of Florida (Orlando)</td></tr>
<tr><td style="padding:0.85rem 1rem; border:1px solid #e2e8f0;"><strong>Princess Cruises</strong></td><td style="padding:0.85rem 1rem; border:1px solid #e2e8f0;">U.S. District Court, <strong>Central District of California (Los Angeles)</strong> -- not Florida (<em>Wallis v. Princess Cruises, Inc.</em>, 306 F.3d 827 (9th Cir. 2002))</td></tr>
<tr><td style="padding:0.85rem 1rem; border:1px solid #e2e8f0;"><strong>Holland America Line</strong></td><td style="padding:0.85rem 1rem; border:1px solid #e2e8f0;">U.S. District Court, <strong>Western District of Washington (Seattle)</strong> -- not Florida (<em>Oltman v. Holland America Line USA, Inc.</em>)</td></tr>
</tbody>
</table>

<h2>Notice and Filing Deadlines</h2>
<div class="key-takeaways">
<h2>Key Takeaways</h2>
<ul>
<li>Federal law (46 U.S.C. &sect; 30508) lets a cruise line set a written notice-of-claim deadline as short as <strong>6 months (180 days)</strong> from the injury.</li>
<li>The same law lets a cruise line set a lawsuit-filing deadline as short as <strong>1 year</strong> from the injury -- well under the multi-year deadlines that apply to an ordinary land-based injury claim.</li>
<li>Most major lines' ticket contracts use exactly that legal minimum. Missing either deadline can bar a claim entirely.</li>
</ul>
</div>
<p>Our guide comparing <a href="/cruise-line-accident-claims-by-brand">claims requirements across cruise lines</a> looks at how individual brands' contracts handle this.</p>

<h2>Federal Safety and Reporting Requirements</h2>
<p>The Cruise Vessel Security and Safety Act of 2010 (CVSSA) imposes specific federal safety and reporting requirements on large passenger vessels calling at U.S. ports, including minimum railing heights, peepholes on cabin doors, dedicated security staff, and a duty for the cruise line to report certain serious crimes — including homicide, suspicious death, and sexual assault — to the FBI. Separately, the Federal Maritime Commission requires cruise lines departing from U.S. ports to demonstrate financial responsibility for passenger injury and for a cancelled voyage. These federal rules apply alongside, not instead of, the general maritime negligence principles that govern injuries at sea.</p>

<h2>Liability for Shore Excursions and Tender Boats</h2>
<p>Whether a cruise line can be held responsible for an injury during a shore excursion often turns on whether the excursion operator was the cruise line's own employee or an independent contractor the line merely arranged and marketed — cruise lines frequently argue the latter to limit their own liability under an independent-contractor defense, and the ticket contract's fine print on this point matters. A related but distinct question comes up on tender vessels -- the smaller boats used to ferry passengers to shore at ports without a docking berth -- where an injury during the transfer itself can raise the same employee-vs-contractor question about who operates the tender. See our guide on <a href="/tender-boat-excursion-dinner-cruise-accidents">tender boat, excursion, and dinner cruise accidents</a> for how that distinction plays out.</p>

<h2>If You're Injured Onboard: Immediate Steps</h2>
<ol>
<li>Report the injury to the onboard medical center and get a copy of the official medical/incident report.</li>
<li>Photograph the hazard itself before ship staff cleans or alters the scene.</li>
<li>Get the names of any onboard security staff who take your statement, and request a copy of it.</li>
<li>Be cautious about signing liability release forms or giving a recorded statement to the cruise line's risk-management staff before speaking with a lawyer.</li>
</ol>

<h2>Related Legal Areas</h2>
<p>For claims by maritime workers rather than passengers — a different legal framework entirely — see our <a href="/maritime-offshore-injury-law">Maritime &amp; Offshore Injury Law</a> hub. For contingency fees, choosing a lawyer, and deadlines that apply across accident types generally, see <a href="/what-is-a-personal-injury-lawyer">What Is a Personal Injury Lawyer?</a></p>

<h2>Explore the Guides</h2>
<p>The guides below cover pursuing a claim in specific cities and against specific cruise lines, and what happens during tender boat and shore excursion incidents.</p>

<h2>Frequently Asked Questions</h2>
<p><strong>How long do I have to report a cruise ship injury?</strong> Federal law lets a cruise line require written notice as soon as 6 months (180 days) after the injury -- check your own ticket contract for the exact window, since it can be shorter than an ordinary injury claim's deadline.</p>
<p><strong>Can I sue in my home state instead of where the ticket contract says?</strong> Generally no -- U.S. courts have upheld cruise ticket forum-selection clauses, so a passenger who wants to sue almost always has to do so in the single court the contract names.</p>
<p><strong>Is the cruise line responsible for a shore excursion injury?</strong> It depends on whether the excursion operator was the cruise line's own employee or an independent contractor the line merely arranged and marketed -- lines frequently argue the latter to limit liability.</p>
<p><strong>What if I signed something onboard after my injury?</strong> Whether a release or statement signed onboard is enforceable can depend heavily on the circumstances -- this is exactly the kind of document to have a lawyer review before treating it as final.</p>
`.trim(),
    authoritativeSources: [
      { label: 'Federal Maritime Commission (FMC)', href: 'https://www.fmc.gov/', note: 'passenger vessel financial responsibility requirements for cruise lines operating from U.S. ports.' },
      { label: 'United States Coast Guard', href: 'https://www.uscg.mil/', note: 'large passenger vessel safety oversight and incident reporting.' },
      { label: 'FBI — Crime Victims on Cruise Ships', href: 'https://www.fbi.gov/how-we-can-help-you/victim-services/additional-resources/crime-victims-on-cruise-ships', note: 'how CVSSA crime-reporting requirements work for passengers.' },
    ],
  },
  'personal-injury-lawyer': {
    id: 'cms-cat-personal-injury-lawyer',
    name: 'Personal Injury Law',
    slug: 'personal-injury-lawyer',
    description: 'Educational guides on personal injury law, including what personal injury lawyers do, how contingency fees and legal costs work, how to choose and work with an attorney, statutes of limitations, free legal aid resources, and maritime and accident-law terminology.',
    descriptionHtml: `
<p>Personal injury law covers claims for harm caused by another party's negligence or wrongful conduct — everything from a slip-and-fall to a car crash to a maritime injury — and the concepts that apply across nearly all of them: negligence, damages, contingency fees, and filing deadlines. This hub explains those cross-cutting concepts; for accident-type-specific rules, see the related hubs linked below. It is general legal information, not legal advice about any specific injury.</p>

<h2>How a Personal Injury Claim Typically Works</h2>
<p>A claim generally moves through the same handful of stages, whether or not it ever reaches a courtroom:</p>
<ol>
<li><strong>Documentation and medical treatment</strong> — the injury and its cause are documented (photos, accident reports, witness information) while treatment continues.</li>
<li><strong>Investigation and filing</strong> — evidence is compiled and a demand is submitted to the at-fault party's insurer.</li>
<li><strong>Negotiation</strong> — most claims settle here, based on liability and the calculated damages, before any lawsuit is filed.</li>
<li><strong>Litigation</strong>, only if the parties can't agree on liability or value.</li>
</ol>
<p>Our guide on <a href="/what-is-a-personal-injury-lawyer">what a personal injury lawyer does</a> walks through that process in more depth and when hiring one actually helps.</p>

<h2>Comparative and Contributory Negligence</h2>
<p>Most U.S. states use some form of comparative negligence, reducing an injured person's compensation by their own percentage of fault rather than barring recovery outright. A handful of jurisdictions go further and apply contributory negligence instead, under which a plaintiff found even slightly at fault can be barred from recovering anything:</p>
<ul>
<li>Alabama</li>
<li>Maryland</li>
<li>North Carolina</li>
<li>Virginia</li>
<li>District of Columbia</li>
</ul>
<p>Which rule applies is determined entirely by the state where the injury occurred, and being even 1% at fault in one of those five can be the difference between a full recovery and none.</p>

<h2>Contingency Fees, Costs, and Filing Deadlines at a Glance</h2>
<table style="width:100%; border-collapse:collapse; margin:1.5rem 0;">
<thead>
<tr>
<th style="text-align:left; padding:0.85rem 1rem; border:1px solid #e2e8f0; background:#f8fafc; color:#0f172a;">Question</th>
<th style="text-align:left; padding:0.85rem 1rem; border:1px solid #e2e8f0; background:#f8fafc; color:#0f172a;">Typical Answer</th>
</tr>
</thead>
<tbody>
<tr><td style="padding:0.85rem 1rem; border:1px solid #e2e8f0;"><strong>What does a lawyer charge?</strong></td><td style="padding:0.85rem 1rem; border:1px solid #e2e8f0;">Most work on contingency — roughly one-third to 40% of any settlement or verdict — with no fee generally owed if there's no recovery.</td></tr>
<tr><td style="padding:0.85rem 1rem; border:1px solid #e2e8f0;"><strong>Who pays case costs?</strong></td><td style="padding:0.85rem 1rem; border:1px solid #e2e8f0;">Filing fees, expert witnesses, and records requests are separate from the fee itself — how they're handled (often advanced by the attorney) is worth confirming before signing.</td></tr>
<tr><td style="padding:0.85rem 1rem; border:1px solid #e2e8f0;"><strong>How long do you have to file?</strong></td><td style="padding:0.85rem 1rem; border:1px solid #e2e8f0;">No single nationwide deadline — each state sets its own statute of limitations, commonly (not universally) one to six years depending on the state and claim type.</td></tr>
</tbody>
</table>
<div class="key-takeaways">
<h2>Key Takeaways</h2>
<ul>
<li>Missing your state's statute of limitations typically bars the claim permanently, regardless of its merits — some circumstances, such as the injured person being a minor, can pause or extend it.</li>
<li>A contingency fee means you generally owe nothing upfront and nothing at all if there's no recovery, but confirm how case costs are handled separately from the fee percentage.</li>
</ul>
</div>
<p>Our guides on <a href="/contingency-fee-agreements-explained">how contingency fees work</a>, <a href="/how-much-does-a-lawyer-cost">how much a lawyer actually costs</a>, <a href="/how-to-choose-a-personal-injury-lawyer">how to choose a personal injury lawyer</a>, and the <a href="/statute-of-limitations-in-the-us">statute of limitations in the U.S. by state</a> go into each of these in more depth.</p>

<h2>When Legal Aid Is an Option</h2>
<p>Not every injured person can afford — or needs — a private attorney. Free and low-cost legal help exists through legal aid organizations, law school clinics, and bar association referral services, particularly for people who meet income eligibility requirements. Our guide to <a href="/legal-aid-and-free-legal-help-in-the-us">legal aid and free legal help in the U.S.</a> covers where to start looking.</p>

<h2>Related Legal Areas</h2>
<p>For injuries to maritime workers under federal frameworks like the Jones Act, see <a href="/maritime-offshore-injury-law">Maritime &amp; Offshore Injury Law</a>. For injuries aboard a cruise ship, where a passenger's ticket contract adds its own rules, see <a href="/cruise-ship-passenger-vessel-accidents">Cruise Ship &amp; Passenger Vessel Accidents</a>.</p>

<h2>Explore the Guides</h2>
<p>The guides below cover what a personal injury lawyer does, contingency fees, choosing an attorney, filing deadlines, free legal aid, and accident-law terminology.</p>

<h2>Authoritative Sources &amp; Further Reading</h2>
<ul>
<li><a href="https://www.americanbar.org/groups/public_education/resources/law_issues_for_consumers/" target="_blank" rel="noopener noreferrer">American Bar Association — Legal Issues for Consumers</a> — consumer-facing guidance on working with a lawyer and understanding legal costs.</li>
<li><a href="https://www.lsc.gov/" target="_blank" rel="noopener noreferrer">Legal Services Corporation (LSC)</a> — the largest funder of civil legal aid for low-income Americans, with a directory of local grantee organizations.</li>
</ul>
`.trim(),
  },
  'boating-accidents': {
    id: 'cms-cat-boating-accidents',
    name: 'Boating Accidents',
    slug: 'boating-accidents',
    description: 'Guides covering boating accident claims, including liability, insurance, statutes of limitations, and what to do after an accident on the water.',
    descriptionHtml: `
<p>Boating accidents — collisions, capsizings, falls overboard, propeller strikes, and similar incidents involving a boat, jet ski, or other watercraft — sit at the intersection of federal boating-safety rules, U.S. Coast Guard reporting requirements, and state boating law, which varies more than many people expect. This hub explains how a boating accident claim generally works and links to our guides on liability, deadlines, and what to do right after an incident. It is general information, not legal advice about any specific accident.</p>

<h2>What to Do Immediately After an Accident</h2>
<p>The first hours after a boating accident affect both safety and any later claim: checking for injuries, exchanging information, and — where the incident meets state or federal reporting thresholds (generally involving death, disappearance, serious injury, or a set amount of property damage) — filing an official boating accident report. Our guide on <a href="/what-to-do-after-a-boating-accident">what to do after a boating accident</a> walks through the practical steps, including preserving evidence and notifying insurers.</p>

<h2>Liability and Fault on the Water</h2>
<p>Unlike car accidents, where every U.S. state has settled fault or no-fault rules, liability in a boating accident can turn on the operator's conduct (speed, lookout, alcohol use), the vessel owner's responsibility for who they let operate it, and in some cases the manufacturer, if a mechanical or design defect contributed. Federal Navigation Rules establish right-of-way on the water and are often central to establishing fault. See our guide on <a href="/boating-accident-liability-and-fault">who is liable in a boating accident</a> for how these pieces typically fit together.</p>

<h2>Deadlines and State Variation</h2>
<p>There is no single nationwide statute of limitations for boating accident claims — the filing deadline depends on the state, the type of claim (personal injury, wrongful death, or property damage), and sometimes on federal maritime law if the accident occurred on navigable waters. Missing the applicable deadline typically bars the claim entirely. Our guide on the <a href="/boating-accident-statute-of-limitations">boating accident statute of limitations</a> explains why there's no single answer and how to find the deadline that actually applies.</p>

<h2>Key Terms</h2>
<p><strong>Navigable waters</strong> — broadly, waters usable for interstate or foreign commerce, which can trigger federal maritime jurisdiction. <strong>BUI</strong> — boating under the influence, regulated similarly to DUI in most states. <strong>Negligence</strong> — the failure to operate with the care a reasonable boat operator would use, the usual legal basis for a liability claim.</p>

<h2>Related Legal Areas</h2>
<p>Boating accidents on recreational, personally owned vessels are generally handled differently from injuries to commercial maritime workers or cruise ship passengers, which involve their own federal statutory frameworks. See <a href="/maritime-offshore-injury-law">Maritime &amp; Offshore Injury Law</a> and <a href="/cruise-ship-passenger-vessel-accidents">Cruise Ship &amp; Passenger Vessel Accidents</a> for those areas, and <a href="/what-is-a-personal-injury-lawyer">Personal Injury Law</a> for concepts that apply across accident types generally.</p>

<h2>Explore the Guides</h2>
<p>The guides below cover what to do immediately after an accident, how liability and fault are typically assessed, filing deadlines, and what a boating accident lawyer does.</p>

<h2>Authoritative Sources &amp; Further Reading</h2>
<ul>
<li><a href="https://www.uscgboating.org/" target="_blank" rel="noopener noreferrer">U.S. Coast Guard — Boating Safety Division</a> — federal recreational boating safety standards, accident reporting requirements, and statistics.</li>
<li><a href="https://www.nasbla.org/" target="_blank" rel="noopener noreferrer">National Association of State Boating Law Administrators (NASBLA)</a> — state-by-state boating law resources and model legislation.</li>
</ul>

<p><em>Last updated August 11, 2026. This page provides general legal information about boating accident claims and does not constitute legal advice for any specific situation. Laws vary by state and change over time — read our full <a href="/terms-of-service#disclaimers">legal disclaimer</a>.</em></p>
`.trim(),
  },
  'car-accidents': {
    id: 'cms-cat-car-accidents',
    name: 'Car Accidents',
    slug: 'car-accidents',
    description: 'Guides covering car accident claims, including how car accident lawyers work and how to choose one.',
    descriptionHtml: `
<p>Car accidents are one of the most common reasons people first look for a lawyer, but "car accident law" isn't a single body of law — fault rules, insurance requirements, and filing deadlines are set state by state (and differ again outside the U.S.), so what applies to a claim depends heavily on where the crash happened. This hub is a starting point for understanding how car accident claims generally work and where to find a lawyer if you need one; it is general information, not legal advice about any specific crash.</p>

<h2>How a Car Accident Claim Typically Works</h2>
<p>Most car accident claims move through a similar sequence regardless of jurisdiction: the crash is reported to police and insurers, injuries and property damage are documented, medical treatment continues, and then a claim is negotiated with an insurance company — sometimes settling before any lawsuit is filed, sometimes escalating to litigation if the parties can't agree on liability or the value of the claim. A car accident lawyer's role across that process is explained in our guide on <a href="/what-does-a-car-accident-lawyer-do">what a car accident lawyer does</a>.</p>

<h2>Why the State (or Country) Matters</h2>
<p>Two features of the law vary enormously by jurisdiction and can change the outcome of an otherwise identical crash: <strong>fault rules</strong> — some U.S. states are "at-fault," where the driver responsible for the crash (or their insurer) pays; others are "no-fault," where each driver's own Personal Injury Protection (PIP) coverage pays for their own injuries regardless of fault, at least up to a point — and <strong>comparative or contributory negligence rules</strong>, which determine whether, and how much, a driver who was partly at fault can still recover. There is no single national rule for either, so a claim should always be evaluated under the law of the specific state (or country) where the crash occurred.</p>

<h2>Choosing a Lawyer</h2>
<p>Because most car accident lawyers work on contingency (no fee unless they recover money) and free initial consultations are standard, the real evaluation questions are usually about experience with similar cases, communication style, settlement-versus-trial track record, and how the fee agreement is structured. Our guide on <a href="/best-car-accident-lawyer">how to find the best car accident lawyer</a> walks through what to actually compare.</p>

<h2>Related Legal Areas</h2>
<p>Car accident claims sit inside the broader field of personal injury law. For the parts of that process that apply across accident types — contingency fees, statutes of limitations, and how to work with a lawyer generally — see our <a href="/what-is-a-personal-injury-lawyer">Personal Injury Law</a> hub. Crashes involving boats or watercraft instead of cars follow a different set of rules; see <a href="/boating-accidents">Boating Accidents</a>.</p>

<h2>Explore the Guides</h2>
<p>The guides below cover what a car accident lawyer actually does and how to evaluate one. This is a newer section of the site, and we'll add more car-accident-specific guides — on topics like fault determination, dealing with insurance adjusters, and filing deadlines — as they're published.</p>

<h2>Authoritative Sources &amp; Further Reading</h2>
<ul>
<li><a href="https://www.nhtsa.gov/" target="_blank" rel="noopener noreferrer">National Highway Traffic Safety Administration (NHTSA)</a> — federal crash data, vehicle safety standards, and recall information.</li>
<li><a href="https://www.naic.org/" target="_blank" rel="noopener noreferrer">National Association of Insurance Commissioners (NAIC)</a> — how auto insurance is regulated state by state in the U.S.</li>
</ul>

<p><em>Last updated August 11, 2026. This page provides general legal information about car accident claims and does not constitute legal advice for any specific situation. Laws vary by state and country and change over time — read our full <a href="/terms-of-service#disclaimers">legal disclaimer</a>.</em></p>
`.trim(),
  },
  'us-law-and-constitution': {
    id: 'cms-cat-us-law-and-constitution',
    name: 'U.S. Law & Constitution',
    slug: 'us-law-and-constitution',
    description: 'Explainers on how the U.S. Constitution, federal lawmaking, and the broader American legal system work.',
    descriptionHtml: `
<p>The U.S. legal system rests on a written Constitution that creates three branches of government, divides power between the federal government and the states, and sets out the process by which a bill becomes law. This hub is a plain-language starting point for understanding that structure — not a substitute for reading the Constitution itself or consulting a lawyer about how it applies to a specific situation.</p>

<h2>The Three Branches and How Laws Are Made</h2>
<p>Article I of the Constitution vests legislative power in Congress (the House of Representatives and the Senate), Article II vests executive power in the President, and Article III vests judicial power in the Supreme Court and the lower federal courts Congress establishes. A federal bill generally must pass both chambers of Congress in identical form and then be signed by the President — or, if vetoed, be repassed by a two-thirds vote in each chamber — before it becomes law. Our guide on <a href="/us-constitution-how-laws-are-made">the U.S. Constitution and how federal laws are made</a> walks through that process from committee to signature.</p>

<h2>Federal, State, and Local Law Together</h2>
<p>The United States doesn't have one legal system — it has more than fifty overlapping ones: federal law applies nationwide on matters within federal power, each state has its own constitution, legislature, and courts, and cities and counties add local ordinances on top. Which law governs a given question depends on which government has authority over that subject matter, and more than one level can apply to the same situation at once. Our guide on <a href="/how-the-us-legal-system-works">how the U.S. legal system works</a> covers how these layers relate, plus the basics of civil versus criminal cases and the role of courts, judges, and juries.</p>

<h2>Why "How Many Laws Are There?" Doesn't Have a Simple Answer</h2>
<p>People often expect a single number, but there is no authoritative count of "all U.S. laws": federal statutes, federal regulations, and the statutes and regulations of fifty states and thousands of local governments would all need to be counted using a consistent definition of "a law" that doesn't really exist. Our guide on <a href="/how-many-laws-are-there-in-the-us">how many laws there are in the U.S.</a> explains why the commonly repeated figures don't hold up and what can actually be measured.</p>

<h2>Key Terms</h2>
<p><strong>Statute</strong> — a law passed by a legislature. <strong>Precedent / stare decisis</strong> — the principle that courts generally follow prior decisions on the same legal question. <strong>Judicial review</strong> — the power of courts, established in <em>Marbury v. Madison</em> (1803), to strike down laws that conflict with the Constitution. <strong>Codified law</strong> — statutes organized by subject into a code, such as the U.S. Code.</p>

<h2>Related Legal Areas</h2>
<p>The First Amendment's religion clauses and how U.S. courts apply the Constitution to unusual legal disputes are covered in more depth in our <a href="/religion-law-and-weird-laws">Religion, Law &amp; Weird Laws</a> hub. For how lawyers are trained and licensed within this system, see <a href="/legal-education-and-history">Legal Education &amp; History</a>.</p>

<h2>Authoritative Sources &amp; Further Reading</h2>
<ul>
<li><a href="https://www.archives.gov/founding-docs/constitution" target="_blank" rel="noopener noreferrer">National Archives — The Constitution of the United States</a> — the full, official text.</li>
<li><a href="https://www.congress.gov/" target="_blank" rel="noopener noreferrer">Congress.gov</a> — the official record of federal bills, statutes, and legislative activity.</li>
<li><a href="https://www.uscourts.gov/" target="_blank" rel="noopener noreferrer">United States Courts (uscourts.gov)</a> — how the federal court system is organized and how cases move through it.</li>
<li><a href="https://www.govinfo.gov/" target="_blank" rel="noopener noreferrer">GovInfo (U.S. Government Publishing Office)</a> — official federal statutes, regulations, and the U.S. Code.</li>
</ul>

<p><em>Last updated August 11, 2026. This page provides general legal and civic information and does not constitute legal advice. Read our full <a href="/terms-of-service#disclaimers">legal disclaimer</a>.</em></p>
`.trim(),
  },
  'religion-law-and-weird-laws': {
    id: 'cms-cat-religion-law-and-weird-laws',
    name: 'Religion, Law & Weird Laws',
    slug: 'religion-law-and-weird-laws',
    description: 'Guides on religious law in the U.S. legal system, plus a look at unusual and rarely enforced state and local laws.',
    descriptionHtml: `
<p>This hub covers two related but distinct topics: how religious law and religious practice interact with the U.S. legal system, and a fact-checked look at unusual state and local laws. Both sit at the edge of what people commonly assume about American law, which is exactly why they benefit from a careful, source-checked explanation rather than a repeat of viral claims. This is general legal information, not legal advice.</p>

<h2>Religious Law Within the U.S. Legal System</h2>
<p>The First Amendment's Establishment Clause and Free Exercise Clause together shape how far religious law and practice can operate within the American legal system: courts generally cannot establish or favor a religion, but individuals and religious communities have broad freedom to practice their faith, including resolving disputes through private religious arbitration or tribunals — as long as the outcome doesn't require a court to violate someone's constitutional rights or enforce something contrary to public policy. Our guides on <a href="/is-sharia-law-legal-in-the-united-states">whether Sharia law is legal in the United States</a> and <a href="/muslim-law-and-legal-practices-in-the-us">Muslim law and legal practices in the U.S.</a> look at how this plays out in practice — including where religious arbitration is enforceable and where U.S. courts draw the line.</p>

<h2>"Weird" and Rarely Enforced Laws</h2>
<p>Lists of "crazy" state laws circulate constantly online, and a large share of them are exaggerated, outdated, or simply made up. Some genuinely unusual statutes and municipal ordinances do exist — often because a state or city legislature never repealed a narrow, once-relevant rule — but confirming one is real requires checking the current state code or municipal ordinance, not just a listicle. Our guide on <a href="/weird-silly-crazy-laws-in-the-usa">weird, silly, and crazy laws in the USA</a> distinguishes verified, still-on-the-books statutes from popular claims that don't check out.</p>

<h2>Key Terms</h2>
<p><strong>Establishment Clause</strong> — the First Amendment provision barring the government from establishing an official religion or favoring one religion over another. <strong>Free Exercise Clause</strong> — the companion provision protecting the right to practice (or not practice) a religion. <strong>Religious arbitration</strong> — private dispute resolution conducted under religious law, which U.S. courts can enforce like any other arbitration agreement if it meets ordinary contract and public-policy requirements. <strong>Dead-letter law</strong> — a statute still technically in force but no longer enforced in practice.</p>

<h2>Related Legal Areas</h2>
<p>For the constitutional structure behind these questions — including how the First Amendment fits into the Constitution as a whole — see our <a href="/us-law-and-constitution">U.S. Law &amp; Constitution</a> hub.</p>

<h2>Authoritative Sources &amp; Further Reading</h2>
<ul>
<li><a href="https://constitution.congress.gov/browse/essay/amdt1-5/ALDE_00000039/" target="_blank" rel="noopener noreferrer">Constitution Annotated (Library of Congress)</a> — the relationship between the Establishment and Free Exercise Clauses.</li>
<li><a href="https://www.uscourts.gov/about-federal-courts/educational-resources/about-educational-outreach/activity-resources/first-amendment-and-religion" target="_blank" rel="noopener noreferrer">United States Courts — The First Amendment and Religion</a> — federal judiciary educational resource.</li>
<li><a href="https://www.justice.gov/jm/1-15000-respect-religious-liberty-0" target="_blank" rel="noopener noreferrer">U.S. Department of Justice — Justice Manual, Respect for Religious Liberty</a>.</li>
</ul>

<p><em>Last updated August 11, 2026. This page provides general legal information and does not constitute legal advice. Read our full <a href="/terms-of-service#disclaimers">legal disclaimer</a>.</em></p>
`.trim(),
  },
  'legal-education-and-history': {
    id: 'cms-cat-legal-education-and-history',
    name: 'Legal Education & History',
    slug: 'legal-education-and-history',
    description: 'Guides on U.S. legal education and the history of American law enforcement and legal institutions.',
    descriptionHtml: `
<p>This hub covers two related but distinct topics: how U.S. legal education and attorney licensing actually work today, and the history of American law enforcement and legal institutions. Both help explain how the modern American legal profession and justice system came to look the way they do. This is general educational information, not legal or career advice.</p>

<h2>How U.S. Legal Education Works</h2>
<p>Becoming a lawyer in the U.S. generally requires a bachelor's degree, a Juris Doctor (J.D.) from a law school — most states require the school to be accredited by the American Bar Association (ABA) — and passing the bar exam in the state where the person intends to practice, along with a character-and-fitness review. Law school rankings, which weigh factors like bar passage rates, employment outcomes, and selectivity, are widely used but methodology varies between publishers and shouldn't be treated as a single objective ranking. Our guide on <a href="/best-law-schools-in-the-usa">evaluating the best law schools in the USA</a> covers ABA accreditation, how rankings actually work, and what to weigh beyond a school's rank.</p>

<h2>The History of American Law Enforcement</h2>
<p>Modern American policing developed unevenly through the 19th and early 20th centuries, growing out of a mix of English common-law traditions, city watch systems, county sheriff offices (an older office than municipal police departments in much of the country), and, in parts of the country, more troubling roots including slave patrols. By the early 1900s, city police departments and county sheriffs used patrol and investigation methods that look primitive by modern standards but set the pattern for a lot of what followed. Our guide on <a href="/law-enforcement-in-1900s-america">law enforcement in 1900s America</a> looks at that period specifically — how departments were organized, how they investigated crime, and how the system evolved from there.</p>

<h2>Why This History Matters</h2>
<p>Understanding how legal education and law enforcement developed helps explain present-day features of the system — from why the bar exam looks the way it does to why policing is organized locally (city and county) rather than as a single national force in most of the country. For the constitutional framework both sit inside, see our <a href="/us-law-and-constitution">U.S. Law &amp; Constitution</a> hub.</p>

<h2>Authoritative Sources &amp; Further Reading</h2>
<ul>
<li><a href="https://www.americanbar.org/" target="_blank" rel="noopener noreferrer">American Bar Association (ABA)</a> — law school accreditation standards and legal education resources.</li>
<li><a href="https://www.ncbex.org/" target="_blank" rel="noopener noreferrer">National Conference of Bar Examiners (NCBE)</a> — how the bar exam is developed and administered.</li>
<li><a href="https://bjs.ojp.gov/" target="_blank" rel="noopener noreferrer">Bureau of Justice Statistics (U.S. Department of Justice)</a> — federal data on law enforcement and the justice system.</li>
</ul>

<p><em>Last updated August 11, 2026. This page provides general educational information and does not constitute legal or career advice. Read our full <a href="/terms-of-service#disclaimers">legal disclaimer</a>.</em></p>
`.trim(),
  },
  'law-school-success': {
    id: 'cms-cat-law-school-success',
    name: 'Law School Success',
    slug: 'law-school-success',
    description: 'Practical, sourced guides for law students -- how to read a casebook, how many hours to actually study, and the study skills nobody explains clearly.',
    pillarTitle: 'Law School Success',
    metaTitle: 'Law School Success: Study Guides for Law Students',
    metaDescription: 'Sourced, practical guides for law students -- study hours, casebook reading, and the skills that actually matter, backed by real data instead of generic advice.',
    descriptionHtml: `
<p>Law school runs on a small set of structural facts that nobody explains clearly before it starts, and most of the stress of the first year comes from learning them the hard way instead of up front. This hub covers three things: how the first year is actually structured, the writing framework every exam answer is graded against, and the practical guides on studying, briefing, and outlining that follow from both. It is general educational information, not legal or academic advice for any specific program.</p>

<h2>Law School 101: How the First Year Actually Works</h2>
<p><strong>The case method and cold calling.</strong> Most 1L classes teach through the case method -- reading appellate court opinions rather than a textbook summary of the law -- and many professors call on students at random (the "Socratic method") to walk through a case's facts, holding, and reasoning aloud, whether or not that student volunteered. It's a teaching tool, not a test of whether you already know the answer.</p>
<p><strong>The single final exam.</strong> Most doctrinal 1L courses assign a single grade for the entire semester based on one final exam -- there's usually no midterm, and class participation rarely counts for much of the grade directly. That concentrates the entire semester's stakes into one sitting, which is why exam-writing technique (see CREAC below) matters as much as knowing the substantive law.</p>
<p><strong>The curve.</strong> Most law schools grade 1L courses on a mandatory curve, meaning a fixed distribution of grades is set in advance regardless of how the whole class performs -- your grade depends on your performance relative to your classmates, not against an absolute standard.</p>

<h2>The CREAC / IRAC Framework</h2>
<div class="key-takeaways">
<h2>Key Takeaways</h2>
<ul>
<li><strong>Issue</strong> -- the legal question being analyzed.</li>
<li><strong>Rule</strong> -- the legal rule that governs it.</li>
<li><strong>Explanation/Application</strong> -- how the rule applies to the specific facts.</li>
<li><strong>Conclusion</strong> -- the answer the analysis leads to.</li>
</ul>
</div>
<p>CREAC (Conclusion, Rule, Explanation, Application, Conclusion) and IRAC (Issue, Rule, Application, Conclusion) are the two standard structures for organizing legal analysis, on exams and in practice alike. Our <a href="/law-school-success/legal-writing-basics-before-and-after-creac-examples">legal writing basics: before-and-after CREAC examples</a> guide walks through what applying this actually looks like on the page.</p>

<h2>Frequently Asked Questions</h2>
<p><strong>What is cold calling and how do I prepare for it?</strong> It's when a professor calls on a student at random to discuss a case, regardless of whether they volunteered. Our <a href="/law-school-success/cold-calling-in-law-school-what-to-say-when-not-ready">cold calling guide</a> covers what to do when you're called on unprepared.</p>
<p><strong>How many hours should I actually be studying?</strong> It depends on the standard you're measuring against -- see our <a href="/law-school-success/how-many-hours-should-you-study-in-law-school">study hours guide</a>, which compares the ABA's formal credit-hour standard against real survey data on what students actually report studying.</p>
<p><strong>What's the difference between CREAC and IRAC?</strong> Both organize legal analysis the same way; CREAC leads with the conclusion up front and restates it at the end, while IRAC states the issue first. Which one to use often comes down to your professor's or firm's preference.</p>
<p><strong>When should I start outlining?</strong> Our <a href="/law-school-success/how-to-outline-for-law-school-exams">outlining guide</a> covers timing and working templates in more depth.</p>
`.trim(),
  },

  // Entertainment pillar (LEN master IA) -- new hubs, launched with the
  // category infrastructure live but no articles published under them yet.
  // Descriptions describe editorial scope only, not content that exists yet.
  movies: {
    id: 'cms-cat-movies',
    name: 'Movies',
    slug: 'movies',
    description: 'Film industry news, new releases, and notable productions.',
    metaTitle: 'Movies — Film News & Coverage',
    metaDescription: 'Movie industry news and coverage on Law Elite Network.',
    pillar: 'entertainment',
  },
  music: {
    id: 'cms-cat-music',
    name: 'Music',
    slug: 'music',
    description: 'Music industry news, releases, and artists.',
    metaTitle: 'Music — Industry News & Coverage',
    metaDescription: 'Music industry news and coverage on Law Elite Network.',
    pillar: 'entertainment',
  },
  television: {
    id: 'cms-cat-television',
    name: 'Television',
    slug: 'television',
    description: 'TV industry news, shows, and personalities.',
    metaTitle: 'Television — Industry News & Coverage',
    metaDescription: 'Television industry news and coverage on Law Elite Network.',
    pillar: 'entertainment',
  },
  streaming: {
    id: 'cms-cat-streaming',
    name: 'Streaming',
    slug: 'streaming',
    description: 'Streaming platforms, original series, and releases.',
    metaTitle: 'Streaming — Industry News & Coverage',
    metaDescription: 'Streaming industry news and coverage on Law Elite Network.',
    pillar: 'entertainment',
  },
  'celebrity-news': {
    id: 'cms-cat-celebrity-news',
    name: 'Celebrity News',
    slug: 'celebrity-news',
    description: 'News and coverage of actors, musicians, athletes, and other public figures.',
    metaTitle: 'Celebrity News',
    metaDescription: 'Celebrity news and coverage on Law Elite Network.',
    pillar: 'entertainment',
  },
};
