# Lawyer workflow: runbook

For the founder **and for any future Claude session**. If the user says "give the lawyer the documents", "prepare the lawyer pack", "the lawyer sent changes" or "publish the privacy policy", follow this file. Updated 2026-10-06.

## 0. Rules that never change

1. **Nothing is approved until a lawyer says so in writing.** Never mark a document, claim or launch step "approved by counsel" on the project's own say-so. Gate 13 (`legal-approval-obtained`) stays unmet until a written approval exists and is referenced.
2. **Never publish a draft.** The website build refuses unapproved legal text on purpose.
3. **No wallet address, key, seed phrase or personal secret goes into the repository or the pack.**
4. **No sale, pre-sale, booking or payment** is built or described as available ([sale-and-booking-position.md](sale-and-booking-position.md)).
5. **Do not push or deploy without the user's explicit go-ahead** (standing rule). Deploying the website needs a server backup first.
6. State plainly what a lawyer can do in 24 hours (mark up drafts) and what needs longer (opinions, structure, approval).

## 1. What is already prepared

| What                                                                                                          | Where                                                                                                                                                    |
| ------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Brief to the lawyer (24-hour ask versus longer items, how to return work)                                     | [LAWYER-BRIEF.md](LAWYER-BRIEF.md)                                                                                                                       |
| Plain-language glossary for a non-crypto lawyer                                                               | [glossary-for-counsel.md](glossary-for-counsel.md)                                                                                                       |
| Facts sheet (every fact with status)                                                                          | [facts-sheet.md](facts-sheet.md)                                                                                                                         |
| Drafts to mark up: privacy policy, terms of use, waitlist consent, restricted jurisdictions, issuer statement | `drafts/`                                                                                                                                                |
| Risk disclosure, website claims review, marketing claims review                                               | [risk-disclosure.md](risk-disclosure.md), [website-claims-review.md](website-claims-review.md), [marketing-claims-review.md](marketing-claims-review.md) |
| Position papers: token purpose, tokenomics disclosure, sales and booking                                      | `token-purpose.md`, `tokenomics-disclosure.md`, `sale-and-booking-position.md`                                                                           |
| Longer questions: jurisdictions, liquidity and launch model, counsel checklist                                | `jurisdiction-questions.md`, `liquidity-and-launch-questions.md`, `legal-counsel-checklist.md`                                                           |
| Appendices pulled in from elsewhere                                                                           | supply and vesting (`docs/03-tokenomics/`), authority matrix, signer policy, liquidity and listing docs, known risks                                     |

## 2. Regenerate and send the pack (one command)

```bash
sh scripts/lawyer-pack.sh ~/Desktop/BAAL-lawyer-pack
```

It writes `BAAL-Counsel-Pack-Detailed.pdf` (about 110 pages, cover, contents, page numbers), the same pack as HTML, `Word-for-markup/*.docx` (17 files, decision markers highlighted) and a `README.txt`. It needs Node 24+, Google Chrome for the PDF (`CHROME=` overrides the path) and pandoc for Word (`PANDOC=` overrides; a standalone binary works: download it from the pandoc releases, no installer needed). It deploys nothing.

Before sending: regenerate (so it reflects the latest facts), check the PDF page count and that no `[[` markers are left raw, and confirm no wallet address is present. The website also has an **unlisted** copy at an unguessable address (an older, shorter edition); it is not private, and is removed by deleting its folder on the server. The generator for it is `node scripts/build-lawyer-pack.ts --site-dir website/dist --slug <32 random hex>`.

## 3. When the lawyer returns work

| The lawyer returns                                       | Put it here                                                             | How                                                                                                        | Then                                                  |
| -------------------------------------------------------- | ----------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| Final privacy policy                                     | `website/legal/approved/privacy.md`                                     | Add the front matter `title`, `approved-by`, `approved-on` (see `website/legal/approved/README.md`)        | Build, test, deploy (section 4)                       |
| Final terms of use                                       | `website/legal/approved/terms.md`                                       | Same                                                                                                       | Same                                                  |
| Restricted-jurisdictions wording and list                | `website/legal/approved/restricted-jurisdictions.md`                    | Same; if edge blocking is chosen, a human sets the Cloudflare country rule                                 | Same                                                  |
| Issuer and legal structure statement                     | `website/legal/approved/issuer.md`                                      | Same; also update the facts sheet and `docs/legal/drafts/issuer-and-legal-structure.md`                    | Same                                                  |
| Changes to website claims                                | `website/src/pages.ts` (and `render.ts` for the footer)                 | Edit the wording the lawyer gave; keep the tests green (they guard against price, listing and sale claims) | Build, test, deploy                                   |
| Risk disclosure wording                                  | The `/risks` page in `website/src/pages.ts`                             | Replace with the approved text                                                                             | Build, test, deploy                                   |
| Approved marketing statements                            | `docs/legal/marketing-claims-review.md`                                 | Replace the approved and forbidden lists                                                                   | Commit                                                |
| Waitlist consent text                                    | The form provider's settings (not in the repo)                          | The founder configures the provider; then set `BAAL_WAITLIST_URL` at build time                            | Build, test, deploy                                   |
| Classification memos, entity advice, launch-model advice | `docs/legal/memos/` (create it) as the lawyer's own documents, unedited | Never summarise a memo as approval; reference it                                                           | Update the facts sheet and the final-config blockers  |
| Written approval of the launch                           | A reference only, in `token/mainnet-approval.json` (`legalApprovalRef`) | The reference is a document id or date, never the document's contents                                      | Gate 13 evidence in `token/vesting-program-gate.json` |

## 4. Publish approved legal text (the exact steps)

1. Put the clean approved Markdown in `website/legal/approved/` with the front matter. A file without an approver and an ISO date, or with any `[[LABEL: ...]]` marker or the word DRAFT, makes the build fail (by design).
2. `pnpm run verify` (all tests must pass), then build with the real origin: `BAAL_SITE_URL=https://baal.baalvion.com pnpm run build`.
3. Read the generated page and the `/legal` page in the output; the placeholders for the approved documents should now be links and the footer should list them.
4. **With the user's explicit go-ahead:** back up the live folder on the server, then sync (see `website/DEPLOYMENT.md`), and check the pages on the live site. Wrap any email address in `email_off` (the shared helper does this) so Cloudflare does not inject a script that the site's security policy blocks.
5. Commit with a clear message. Do not push without a go-ahead.

## 5. Record it

Update `STATUS.md`, the facts sheet, the website claims review (mark each reviewed claim with the lawyer's decision and date), and, only if there is a written approval of the launch, gate 13. Regenerate the pack (section 2) so the next version shows the current facts.

## 6. Instructions for a future Claude session

1. Read `STATUS.md` and this file. Do not re-derive facts: use [facts-sheet.md](facts-sheet.md).
2. If asked to prepare documents: run section 2, verify the output, and report page count, what is in it, and what is not approved.
3. If asked to incorporate the lawyer's work: use section 3 and 4. If anything the lawyer wrote contradicts a fact in the repository, stop and tell the user before changing either.
4. If asked about listing on an exchange: use [../listings/binance-listing-readiness.md](../listings/binance-listing-readiness.md); the answer is never "quick".
5. Report honestly: drafts are not approvals; a lawyer's 24 hours is markup, not an opinion.
