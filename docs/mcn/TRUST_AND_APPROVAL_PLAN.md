# Baalvion Media network: trust and approval plan

Written 1 December 2026 for Baalvion Industries Private Limited. Facts about YouTube's rules come from YouTube's own help pages (linked at the end); anything marked *confirm* must be checked on the live page before relying on it.

## 1. Where the network stands today
- **Public position (media.baalvion.com, `lib/media/story.ts`):** "Baalvion Media is not yet an approved YouTube multi-channel network and does not have YouTube Content Manager or Content ID access. Our work today is management, support and brand partnerships under written agreements." **Keep this sentence exactly as long as it is true.** It is the single best trust asset the network has: creators and brands are used to MCNs that overstate.
- **No application has been made to YouTube yet.**
- Legal pages are marked draft awaiting legal review. The earlier invented testimonials were already removed.

## 2. How YouTube approval actually works (confirm on the live pages)
- Affiliate channels in an MCN must be in the **YouTube Partner Program (YPP)**. A channel must reach YPP thresholds and be reviewed; meeting the numbers does not guarantee approval, and active Community Guidelines strikes or monetization-policy violations are common reasons for rejection.
- The YPP thresholds are being raised; reports conflict (older: 1,000 subscribers plus 4,000 watch hours or 10 million Shorts views; newer reports: 8,000 watch hours). *Confirm the current numbers on YouTube's eligibility page.*
- A **network seeking to partner with YouTube fills in YouTube's Enterprise Intake Form.** YouTube decides; there is no fixed checklist that guarantees a yes. Content Manager and Content ID access are separate, harder permissions and should not be promised to anyone.
- Channels in a network are either **affiliate** (managed at scale, in an affiliate content owner) or **owned and operated** (the partner's own).

**What this means:** approval is earned by showing YouTube a real business: real creators under written contracts, clean channels, a compliance process, and a track record. It cannot be bought or rushed, and nobody outside YouTube can promise it.

## 3. What to build so the application is strong (in order)
1. **Clean house first.** Every channel the company runs (Hackers Code Academy, Allen Gets Paid, Gatha Yug, The War Archivist, Plot Twist Remy) must follow YouTube's rules: AI-content disclosure, no reused or templated content, no spam. Reused-content and AI-content policy problems are the common reasons for demonetisation. Record each channel's rules checklist (the publishing tool already does this).
2. **Written agreements.** A creator contract (fees, term, exit, rights, payments), a brand contract, and a data-processing and privacy position. Needs a lawyer.
3. **A real roster, small and genuine.** Ten creators with clean channels and signed contracts is a stronger application than a large list. Do not count anyone who has not signed.
4. **Compliance and support.** Named people for rights/claims, a copyright process, a support desk with response times, payout records that reconcile. The admin panel already has these modules; prove they are used.
5. **Track record.** Months of paid, on-time creator payouts and delivered brand campaigns, with figures that can be audited.
6. **Then apply** through the Enterprise Intake Form, truthfully, with the above attached.

## 4. Creator trust (what creators look for, and what to show)
- **Plain contract terms** before sign-up: fee percentage, payment dates, how to leave, who owns what.
- **Payment proof:** a public payout policy, and a creator dashboard that shows only real earnings (not demo numbers).
- **No guarantees you cannot keep:** no promises of views, brand deals or monetisation.
- **Real references:** named creators who agree to be quoted. Never invent or composite testimonials.
- **Data control:** creators see exactly what they connected and can disconnect and delete it (Google sign-in revocation, data deletion). The research platform's deletion controls are the model.
- **Useful from day one:** the research tools (keyword opportunity, trending, best times, saved keywords) are free value to creators before any contract.

## 5. Brand trust
- **Verified audience data only.** Use creators' own YouTube Analytics (with their permission through Google sign-in) rather than screenshots; label anything estimated as an estimate.
- **No fake engagement.** The brands page already states: "We do not promise views or sales, and we do not buy engagement." Keep it, and back it with a creator-vetting process written down.
- **Escrow and payments:** the site and creator wallet describe an escrow guarantee. **Do not keep this wording until a payment provider is live and the escrow process exists and is tested.** A promise of escrow that is not real is the fastest way to lose a brand's trust.
- **Case studies with permission**, real numbers, real names.

## 6. Marketing that builds trust (not hype)
- **Lead with the free research product.** It earns attention honestly and shows competence; the network sits behind it.
- **Methodology and transparency pages** (already built for research) are the credibility engine. Add a public "how we vet creators" and "how creators are paid" page.
- **Publish what is true and checkable:** number of signed creators, total paid out, average payment time, once real.
- **Educational content** (guides on YPP, monetisation, AI-content rules) already in `lib/media/articles.ts`. Keep them current; the YPP figures in them must be updated to YouTube's current numbers.
- **Never** claim to be the biggest, number one, or "official" anything until it is verifiably true.

## 7. Findings from the audit of media.baalvion.com (fix before launch)
| # | Where | Problem | Fix |
|---|---|---|---|
| MN-1 | `src/app/dashboard/creator/page.tsx:101` | "Your profile is visible to 1,500+ brands." Hard-coded, unverified | **Removed in this change** |
| MN-2 | `src/app/dashboard/creator/wallet/page.tsx:503` | "You're in the top 5% of creators this month!" hard-coded | Show only when computed from real data, else remove |
| MN-3 | `.../wallet/page.tsx:527`, `campaigns/[id]/page.tsx:372` | Promises escrow ("Escrow Guarantee", "secured in Baalvion Escrow") but no payment provider has ever been called | Remove or reword until escrow is real and tested |
| MN-4 | `src/app/leaderboard/page.tsx:202`, `components/creator/ScoreCard.tsx:93` | "#14", "TOP 2%", "TOP 1%" shown as facts | Compute from real data or remove |
| MN-5 | `src/app/admin/revenue|ai|analytics/page.tsx` | Hard-coded chart numbers and fake activity logs | Replace with real queries or label as demo and hide in production |
| MN-6 | `src/lib/mockData.ts` | Deprecated mock generator (only used by the seed script) | Keep out of production builds |
| MN-7 | `src/lib/media/articles.ts:36-49` | YPP thresholds out of date or unconfirmed | Update to YouTube's current page |
| MN-8 | `src/app/legal/[slug]` | Pages marked "Draft awaiting legal review" | Lawyer review, then remove the draft label |

## 8. How the research platform helps the network
- Free, honest tools that creators actually use are the best top-of-funnel for signing real creators.
- Own-channel analytics (after Google verification) gives the network verified audience data for brand deals.
- Shared sign-in means a creator has one account across research, media and AI products.

## Sources (YouTube help)
- YouTube Partner Program for MCN affiliates: https://support.google.com/youtube/answer/6335810
- Multi-Channel Network (MCN) overview: https://support.google.com/youtube/answer/2737059
- YouTube Partner Program overview and eligibility: https://support.google.com/youtube/answer/72851
