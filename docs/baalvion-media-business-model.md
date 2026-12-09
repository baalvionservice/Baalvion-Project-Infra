# Baalvion Media: what we are building and what YouTube provides

Written 2026-11-30 from the YouTube Help pages linked below. Re-read them before relying on this.

## The business

A creator services company with four lines: channel management, rights and safety support, brand
partnerships, and (only if YouTube grants it) a multi-channel network.

| Line | Needs YouTube's approval? | How money is made | Built here |
|---|---|---|---|
| Channel management | No | Share or fee in the creator agreement | Applications, ownership check, agreements, schedule, support, statements |
| Brand partnerships | No | Margin or fee on a campaign | Brand accounts, briefs, invitations, approvals, report |
| Rights and safety support | No | Fee or part of management | Rights records and cases |
| Multi-channel network | Yes | Share of linked channels' YouTube revenue | Channel link and release records, revenue import, payment approval |
| Content ID | Yes, separately | Revenue from claimed uses of content we hold exclusive rights to | Not built; needs YouTube's tools |

## What YouTube provides to an approved network

- A Content Manager, to link channels and see to their monetisation.
- Affiliate channels stay in the Partner Program and contract with YouTube on its terms.
  https://support.google.com/youtube/answer/6335810
- For linked channels YouTube pays the network, and the network pays creators.
  https://support.google.com/youtube/answer/72902
- Responsibility: the network answers for linked channels following policy, can be warned, can lose
  Content Manager features and can be terminated. https://support.google.com/youtube/answer/9142671
- By default, up to 10 invitations in 30 days. https://support.google.com/youtube/answer/106934

Approval does not give: views, sales, guaranteed income, Content ID (separate) or any badge we have
not been told we may use.

## How other networks present themselves

air.io and yoola.com were read on 2026-11-30. Their claims are their own and were not checked.

| They show | Our position |
|---|---|
| Years in business, channel counts, award buttons | Add real figures in `lib/media/network.ts` |
| Named creators and results | Only with written permission and real data |
| Platform partner badges | Only after written approval |
| Published joining thresholds (Yoola) | Decide whether to publish ours |
| Advances on earnings | Do not offer: lending needs legal and licence advice |
| Dubbing, translation, live streaming, music | Open since 2026-11-30: the owner confirmed the team delivers them. Keep partner and consent records |

## Order of work

1. Sign agreements with the first channels and prove ownership of each.
2. Deliver management and brand work, and keep monthly records.
3. Lawyer approves privacy, terms and creator agreement.
4. Apply with the intake form in the January or July review that follows real records.
   See `baalvion-media-youtube-application.md`.
5. Consider Content ID only for content we hold exclusive rights to.
