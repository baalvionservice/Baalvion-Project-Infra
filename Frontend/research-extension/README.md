# Baalvion Research: YouTube Keyword & Niche Finder (browser extension)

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
- Reviewers' note: the extension runs on youtube.com and studio.youtube.com to show a button and a panel. It reads only the search text or the title of the video you are viewing to fill in the keyword, and sends a title only when you press a title or AI button. Full current listing text: `store/LISTING.md`.

## Version 0.3: connect to your account (optional)

The extension still works with no account. Connecting adds: saving a keyword straight to your account, your plan and how many saved keywords you have left, "your best openings" from the keywords you saved, and an upgrade link when you are near or at your plan's limit.

- **How it connects.** On the site, **Connect your browser** (`/extension`) shows a short code that works once for 10 minutes. Type it into the panel. The extension swaps it for a device token. This is not a login: it is a random token (only its hash is stored on the server) that can reach just four things: your plan summary, your saved keywords, saving a keyword, and suggestions from them. It cannot see your channel analytics, files, projects or billing, expires after 90 days, and can be removed from the site at any time (up to 5 browsers).
- **Where the token lives.** `chrome.storage.local`, read only by the background worker. Page scripts on YouTube never see it. It is sent only to the Baalvion Research address, never with cookies.
- **When anything is sent.** Opening the panel while connected asks for the plan summary and suggestions; Save and Connect and Disconnect send what they say. Nothing runs on a timer, there is no background sync, and checking a keyword is still anonymous and still happens only when you press Check.
- **New permissions: none.** `storage` already covers `storage.local`; the only host is research.baalvion.com.
- **Limits are the account's.** Saving past the plan limit is refused by the server with the same message as the site; the panel shows it with a link to the plans.
- **Not included:** suggestions are drawn only from keywords you saved (no guessing about your channel, no other people's data). Channel-specific opportunities that use your channel's analytics need the Google channel connection on the site and are not in the extension.

Tests: `node --test test/` (helpers) and `scripts/e2e-account.cjs` (runs the real background worker against a running service; instructions at the top of the file). The panel's on-page look was not exercised in a real browser for this version: load `dist-dev` and click through connect, save and disconnect once.

## Version 0.4: a plain verdict, proof, and your own channel

- **Plain verdict.** Above the numbers, a few sentences built only from the result: how many small channels already win, whether Shorts dominate, what holds the keyword back, and a next step.
- **Small channels that won.** Up to three real videos from channels under 100K subscribers with 10,000+ views, each opening on YouTube.
- **Your channel vs this keyword.** After connecting the browser and connecting a YouTube channel on the site, the panel sets your usual views and subscriber count beside the winners. It uses the channel's public YouTube figures, nothing private. New call: `GET /api/ext/channel`, sent when the panel opens while connected.
- **AI title help in Studio (Pro).** A button that sends the typed title and keyword to Baalvion and returns a short reading and up to three rewrites. Plans without AI see a locked card with a link to the plans. Sent only when the button is pressed: `GET /api/ext/ai/usage` (plan status) and `POST /api/ext/ai/title-check`.
- Permissions are unchanged (`storage`; host research.baalvion.com only). Update the store listing text: the extension now sends a title to Baalvion when the person presses the AI button.
