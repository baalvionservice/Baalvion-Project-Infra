# Creator business and media kit (research.baalvion.com/business, /kit/[handle])

Built 2 December 2026. Phase 5.

## Decision: reuse the marketplace that exists, do not build a second one
`media.baalvion.com` and the brand-connector service already run a staff-verified marketplace: brands (reviewed by staff), briefs (reviewed by staff), brand-to-creator invitations, creator responses, deliverable submission and review, creator earnings and payout batches recorded by staff, support tickets. A second brand marketplace here would duplicate it and would lose the trust controls (brand and brief review). So this phase builds only what was missing, on the creator's side, and links to the existing system.

| Phase 5 item | Where it lives |
|---|---|
| Brand discovery, campaign listings, invitations, deliverables, collaboration communication, payouts | **Existing** (media.baalvion.com + brand-connector). Unchanged |
| Brand-to-creator matching | Existing brand-side "discover creators". Not extended |
| Creators applying to open campaign listings | **Not built.** Today brands invite creators; applications would change that flow and need staff and brand-side decisions |
| Public creator profile and media kit | **New**, research site, creator-controlled |
| Collaboration enquiries from brands | **New**: a form on the kit, an inbox for the creator. Senders are unverified |
| Sponsorship deal tracking, invoices, payment records, revenue report, business dashboard | **New**, creator's own records |
| Collaboration history | Deal list (manual, from kit enquiries, or imported from accepted Baalvion Media invitations) |
| Estimated valuation | **New**, a calculator on numbers the creator types; clearly labelled |

## Verified versus estimated versus self-reported (the rule)
- **Recorded by the creator**: deals, invoices, payments. The report calls it "recorded by you" and says Baalvion has not checked it against a bank.
- **Recorded by Baalvion**: only the creator's earnings and payout state from the existing Baalvion Media finance tables, shown in a separate section and never added to the creator's own figures.
- **Quoted, not income**: deal fees appear as "pipeline" until a payment is recorded.
- **Estimate**: arithmetic on views and CPM the creator types. Labelled "not a quote, not a market rate, not revenue". No benchmark numbers are supplied by us.
- Currencies (USD, EUR, GBP, INR) are never added together or converted.
- The public kit shows only what the owner typed, plus 28-day channel views for channels the owner ticked from channels they connected through Google. It never shows revenue, deals, email or audience demographics (we do not collect demographics). Past work and rates are labelled as declared by the creator.

## Rules that protect people
- Invoices: numbered per creator (INV-0001…), numbers allocated under a lock, totals computed on the server in whole cents, seller details frozen at creation, drafts editable, sent invoices immutable (void and reissue), invoices with payments cannot be voided, deals with invoices or payments cannot be deleted.
- Payments: cannot be future-dated, must match the invoice's currency, only against sent invoices. Invoice and deal status follow the payments both ways.
- Public kit: not indexed by search engines (noindex), links must be https and are marked nofollow/ugc, handle rules and reserved words, closed availability refuses enquiries.
- Enquiry form (open to anyone): length and format checks, markup refused, hidden honeypot field, 5 per connection per day overall and 2 per creator per day, inbox cap of 300, route rate limits, sender IP stored only as a one-way hash. The inbox says senders are unverified.
- Everything is per user; other users get "not found". "Delete everything" removes the business records, kit and enquiries; "download my data" includes them.

## Not built
- Brand accounts on the research site, brand-side campaign listing, applications and matching (see table; use Baalvion Media).
- Email or in-app notification of a new enquiry (the inbox is checked on the page).
- Payment collection, payment links, bank or accounting integrations, tax calculation beyond one flat rate.
- Verified audience demographics.
- Retention schedule for enquiry senders' emails (kept until the creator deletes them or the account is erased): needs a policy decision and a line in the privacy policy.
- Legal review of the invoice layout (jurisdictions require different fields).

Tests: `node --test test/researchBusiness.test.js` (8); `e2e/research-business.js` (about 90 checks; start the service with `RESEARCH_BUSINESS_DEALS=4 TRUST_PROXY_HOPS=2`, migrations 001-022).
