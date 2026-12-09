# CASA and Google OAuth verification: what applies to us

Prepared 2026-12-02 from web-search excerpts of Google and App Defense Alliance (ADA) pages, not from opening each page in full. Prices and timelines from vendors are unverified and may have changed. Not legal or assessor advice.

## 1. Sources

| Topic | URL |
|---|---|
| Restricted scope verification (CASA requirement) | https://developers.google.com/identity/protocols/oauth2/production-readiness/restricted-scope-verification |
| OAuth API verification FAQs | https://support.google.com/cloud/answer/9110914 |
| Submitting your app for verification | https://support.google.com/cloud/answer/13461325 |
| Unverified apps (100-user cap) | https://support.google.com/cloud/answer/7454865 |
| ADA CASA assurance levels | https://appdefensealliance.dev/casa/casa-tiering |
| ADA CASA assessors (authorised labs) | https://appdefensealliance.dev/casa/casa-assessors |
| ADA CASA self start | https://appdefensealliance.dev/casa/casa-self-start |
| OAuth 2.0 scopes list | https://developers.google.com/identity/protocols/oauth2/scopes |

## 2. What the sources say

- Google sorts scopes into non-sensitive, **sensitive** and **restricted**. Restricted scopes are described as currently being those of Gmail, Drive and Google Fit (and Health) APIs. Google's own FAQ warns it can reclassify scopes at any time.
- **Sensitive scopes** need Google's app verification (consent screen, privacy policy, justification, often a demo video) and **no third-party audit**. Typical review time quoted: up to about 10 days, longer if Google asks questions.
- **Restricted scopes** need verification **plus** an annual security assessment by a Google-empanelled lab under the CASA framework (based on OWASP ASVS) when the app can access that data from or through a third-party server. A pass gives a Letter of Validation; reverification and a new assessment are needed at least every 12 months.
- Unverified apps requesting sensitive or restricted scopes are limited to **100 new users** and show an "unverified app" warning; if rejected, the scope stops working.
- ADA now names its levels "Assurance Levels"; a lab-verified AL2 is described as the successor to the older Tier 3 and lab-scan Tier 2. Quoted timelines: 2 to 6 weeks end to end; quoted prices range from about $500 to $4,500 per assessment and one blog cites $540 at a negotiated rate. **Prices and tier names conflict between sources and could not be verified against Google.**
- The ADA assessor page lists nine labs and says onboarding of new labs is paused during a move to the Linux Foundation.

## 3. Which category our three scopes fall in

| Scope | Expected class | Evidence | Confidence |
|---|---|---|---|
| `youtube.readonly` | Sensitive | Not on the restricted list found (Gmail, Drive, Fit/Health) | Medium: the excerpts did not state it outright |
| `yt-analytics.readonly` | Sensitive | same | Medium |
| `yt-analytics-monetary.readonly` | Sensitive (money data draws closer review) | same | Medium |

**Ambiguity, stated plainly:** none of the pages we could read said "YouTube scopes are sensitive". The conclusion rests on YouTube scopes not being in the restricted list. **Certain answer:** when the owner adds each scope in Google Cloud Console (Data Access page), Console prints "sensitive" or "restricted" beside it. Record that result in `OWNER_ACTIONS.md`.

## 4. Our likely path

- **Most likely: Google sensitive-scope verification only, no CASA.** Our scopes are not on the restricted list.
- **If Console shows any scope as restricted:** CASA applies because we store tokens and YouTube analytics on our own servers. The likely level is the lab-verified assessment (AL2, formerly Tier 3). Budget 2 to 6 weeks and the lab's fee. Choose the lab early; Google sends an email after submission naming the next step.
- Reducing risk either way: request the fewest scopes (consider dropping the monetary scope in the first submission), keep the open security findings closed (`SECURITY_REVIEW.md`), and keep the retention job and token encryption in place.
- Our `SECURITY_REVIEW.md` is internal evidence only. It is not a CASA assessment and no lab has seen it.

## 5. Things we can show an assessor today

Authentication and IDOR e2e (`research-security.js`, `research-idor.js`), encrypted refresh tokens, hashed share and extension tokens, parameterised SQL, rate limits, CSV injection guard, dependency audit with express upgraded, backup and restore drill, retention job with tests.

## 6. Not yet in place for an assessment

Independent penetration test; OAuth `state` browser binding (needs a real Google round trip); production CSP without `unsafe-inline`; a written incident response and data breach procedure; secrets management evidence for production; logging and monitoring evidence from a real deployment.
