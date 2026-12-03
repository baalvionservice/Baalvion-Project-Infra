# Content risk checker and creator protection (research.baalvion.com/protect)

Built 2 December 2026. Rule-based: no AI provider, no credits, no cost per check. Plan limits: Free 10, Creator 100, Agency 500 checks a month (`RESEARCH_RISK_MONTHLY_CHECKS` sets Free).

## What it does
- **Pre-publish check** (`POST /media/me/research/risk/check`): reads the title, description, script, tags and thumbnail *text* the person pastes, plus yes/no declarations (AI script, human editing, commentary, third-party footage, music, images, other voices) and the disclosure questions.
- **Findings** each carry: category, severity, classification (Verified / Potential risk / Recommendation / Unknown), evidence, explanation, official policy link, recommended action, confidence. The report carries the policy version date and whether staff have confirmed the links.
- **Checks**: field limits (verified), misleading or clickbait titles and a title-vs-content word match, metadata and hashtag spam, scam wording, engagement bait, sensitive-topic wording (advertiser suitability, low confidence, context-blind), repeated sentences and phrases, similarity to the person's *own* earlier checked scripts (min-hash fingerprint, only the fingerprint is stored), declared AI-only scripts and unchanged third-party footage, rights records versus declared music/images/footage/voices (missing and expired), upload-rate pattern, synthetic-content disclosure.
- **Rights records**: per-user list of music, image, footage, voice, font items with source, licence, link, expiry and proof.
- **Policy log**: self-reported claims, strikes, warnings, limited ads; status tracking, guidance text, and recurring concerns from the last 20 checks. It is labelled as what the person tells us.
- **Disclosure assistant** (`POST /risk/disclosure`): plain-language outcome; says using AI is not itself a violation.

## What it deliberately does not do
- Does not read video, audio or thumbnail images; does not fingerprint or match copyrighted works; does not compare with anyone else's content (not a plagiarism or copyright scan).
- Does not read strikes, claims or Partner Program status: YouTube gives these to nobody but the channel owner in Studio. (Channel-level strike/claim tracking "through authorised access" is therefore not possible; the policy log is manual.)
- Does not predict YouTube decisions, terminate-risk, or monetisation approval. It never says a video or channel is safe.
- Does not call an AI model. An AI "explain and rewrite" layer can be added later through `service/aiText` with the existing credit accounting.

## Keeping policy references current (the update process)
Policy links and summaries live in `service/riskPolicies.js` with a `VERSION` date. They are paraphrases, not YouTube's wording, and the links were written from knowledge, **not yet opened and confirmed**. Process:
1. A named person opens every link in `POLICIES` on the live YouTube pages, fixes any URL or summary that changed, and edits the rule wording in `service/researchRisk.js` if a policy changed meaning.
2. Bump `VERSION` to that day's date and deploy.
3. A staff member with `research.manage` calls `POST /media/staff/research/policies/reviewed` with a note. Until then, every report says the references are unconfirmed. Changing `VERSION` resets this to unconfirmed on purpose.
4. Repeat at least quarterly and whenever YouTube announces a policy change.

## Needs outside help to go further
- Audio/video/image analysis and copyright matching: a third-party recognition provider (agreement and cost model needed).
- Real strike/claim status: not available from any API; manual only.
- Text-model explanations and rewrites: an AI provider key (see RS-009).
- Legal review of the wording of findings and disclaimers.

Tests: `node --test test/researchRisk.test.js` (12), `e2e/research-protect.js` (API, privacy between users, limits, staff review flag; needs migrations 001-020 and `RESEARCH_RISK_MONTHLY_CHECKS=3`).
