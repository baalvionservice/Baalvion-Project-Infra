# Baalvion Research for YouTube (browser extension)

Adds a small panel to YouTube and YouTube Studio. On a YouTube search page a chip offers to check the keyword searched for; in Studio the panel
suggests a keyword from the title being typed. Pressing **Check** sends only the keyword and country to Baalvion Research and shows the opportunity
score, tags and hashtags winners share, and when winners posted. Nothing is read or sent before Check. No account, tracking or advertising.

## Try it locally
1. Start the site and service (`Frontend/research.baalvion.com` on port 3045).
2. `node scripts/make-dev.mjs` builds `dist-dev/` pointed at http://localhost:3045.
3. In Chrome or Edge open `chrome://extensions` (or `edge://extensions`), turn on Developer mode, choose **Load unpacked**, select `dist-dev`.
4. `node scripts/e2e-live.cjs` runs the whole path in a real browser (real YouTube search page, stand-in Studio page).
Unit tests: `node --test test/`.

## What it asks for, and why (for the store review)
- `storage`: remembers the country you choose.
- Host access to `https://research.baalvion.com/*`: the only server it talks to.
- It runs on `studio.youtube.com` and `www.youtube.com` to show its panel. It reads the search keyword from the address, the title text on a video page or in Studio, and nothing else.
- No remote code, no `<all_urls>`, no tabs/history/cookies permissions.

## Before publishing
1. `src/config.js` must point at the real site address (it does by default: https://research.baalvion.com). Change `host_permissions` in `manifest.json` to match if the address differs.
2. Chrome Web Store: a developer account (one-time registration fee, paid by the company), the listing text above, the privacy policy URL (https://research.baalvion.com/privacy), screenshots (see `shots/`), and a short video if asked. Expect a review of a few days; Edge Add-ons and Firefox are separate submissions (Firefox needs a small manifest change).
3. Zip the folder contents (not the folder): `manifest.json`, `src/`, `icons/`.
4. Keep the Studio selectors in `src/shared.js` current. YouTube changes Studio's page often; if none match, the panel still works with a typed keyword.

## Limits (be honest in the listing)
- It uses the same public service as the website, so the daily YouTube allowance and per-visitor limits apply.
- It does not read your channel's analytics. That would need a Google sign-in and Google's app verification, and is a later step.

## Version 0.2 additions

- **Title check in Studio.** The title being typed is read and judged on the person's computer only (length, keyword placement, capitals, punctuation). Nothing from this check is sent anywhere. The panel says plainly that these are good habits, not ranking rules.
- **Save to my account.** After a check, "Save this keyword to my account" opens `research.baalvion.com/account?save=…`; the site asks the person to sign in if needed and adds it to their saved keywords (subject to their plan's limit).
- **`node scripts/pack.mjs`** builds `dist-store/` for the Chrome Web Store and refuses to build if a local address, extra permission, wrong manifest version or missing icon is found. Zip the contents of `dist-store/` and upload it.

### Chrome Web Store listing (needs the owner's developer account)

- Single purpose: show whether a YouTube keyword is open to a small channel, with tags, hashtags and posting times from public search results.
- Permission justification: `storage` remembers the chosen country; host access to research.baalvion.com sends only the keyword the person presses Check on.
- Data: no personal data collected by the extension; no remote code; see https://research.baalvion.com/privacy.
- Reviewers' note: the extension runs on youtube.com and studio.youtube.com to show a button; it does not read video or account data.
