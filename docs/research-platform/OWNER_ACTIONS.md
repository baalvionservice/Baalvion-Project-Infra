# Owner actions: the few things only you can do

## START HERE: your consolidated list (2026-12-02)

Everything below is something only you (or a person you name) can do. The detailed steps are in sections G to J further down. Nothing here blocks unrelated work: I can keep building while you do these. Do them roughly in this order; items 1 to 4 take minutes.

**A. Five decisions (about 20 minutes in total; tell me the answers)**
1. **Revenue scope (G1).** Keep "Also show my revenue" in the Google submission? Recommended: **drop it for the first submission** (smaller scope list, faster review) and add it in a later review.
2. **Where staging runs (I1).** Recommended: **A, a separate small server.**
3. **YouTube quota extension (H4).** Apply? Recommended: **yes**, because about 100 users already need more than the default 10,000 units a day. The optional 36-month chart exception can wait.
4. **Currencies (J1).** Which currencies do you sell in, and set a price for every plan in each (staff console, Research platform, Plans).
5. **Refunds (I7).** Stay manual (staff set the plan to Free) or automatic?

**B. Accounts and credentials only you can create (put values in the vault or secret store, never in chat)**
6. **Google Cloud project, consent screen and OAuth client** from the company Google account, plus a YouTube Data API key (G2, I4). About 20 minutes.
7. **Razorpay:** test keys and a webhook secret now (I2); start the **live-account approval and Subscriptions activation today** because it can take days (I3).
8. **Anthropic API key** for the AI features (I4).
9. **Three mailboxes that are really read:** privacy, support, and grievance officer; set `SITE_CONTACT_EMAIL`, `SITE_SUPPORT_EMAIL`, `SITE_GRIEVANCE_EMAIL` when building the site (I4). The Google review needs a monitored contact.
10. **Staging inputs** (I4, G3, H2): server, DNS and TLS, an empty database, a staging sign-in service or permission to add the staging origin, `RESEARCH_TOKEN_KEY` (keep a safe copy), `RESEARCH_AUTO=true`. Then tell me "staging inputs are in" and give the go-ahead to deploy staging; I do not deploy without it.
11. **Monitoring** (I5): where alerts go, a name for each of 14 alerts, a read-only staff token for the probe.

**C. Company and legal (a lawyer or accountant; 1 to 3 weeks of calendar time)**
12. Lawyer sign-off on the privacy policy, terms and the Google pack (recorded with a date). The privacy page was rewritten on 2026-12-02 because the old text no longer matched the product.
13. Retention periods for feedback, enquiries, and payment and trial records (H5, I7); GST and invoice wording (I7); company address and grievance officer details for the policy.

**D. Things only a person can do**
14. **Record the demo video** (script: `GOOGLE_SUBMISSION_PACK.md` section 4). The same recording is used for the quota form.
15. **Real tests with real accounts:** Google round trip with one test account (G4, 15 minutes); Razorpay test-card scenarios (30 minutes); extension on real YouTube in Chrome (J3); screen-reader pass (J4); Safari and Firefox look (J5).
16. **Hindi review** by a native speaker (J2).
17. **Backup and approval for the production-copy migration rehearsal** (I6).

**E. External approvals (start as early as possible; nobody can speed them up)**
- Google OAuth verification (expected to need no CASA; item H1 confirms). Google quota audit. Optional: 36-month statistics exception. Razorpay live activation. CASA only if a scope shows as "restricted". Chrome Web Store review of the extension.

**F. Access note.** I tried to look at `D:\Company Data\Baalvion Industries Pvt Ltd\Credentials` to check for existing keys and was refused by the permission system, so I have not read it. If you want me to use stored keys for real-service tests, add a permission rule for that folder, or place values in the staging secret store. Otherwise I cannot run any real-service test.

Each agent added its own detailed section below. Steps are written to be followed without developer help.

## G. Google sign-in and channel connection (OAuth)

Everything in code is done and tested against a stand-in Google. These are the things only you can supply.

### G1. Decide: keep the optional "Also show my revenue" step? (decision, 1 minute)
- **Yes (default now):** Google verification will include the third scope `yt-analytics-monetary.readonly`; it draws the most review attention. Nothing else to do.
- **No / later:** tell me and I remove the "Also show my revenue" button and the third scope from the submission. Smaller scope list, faster review; revenue can be added in a later review.

### G2. Create the Google OAuth client (about 20 minutes, needs your company Google account)
1. Go to console.cloud.google.com, sign in with the **company** Google account, create a project named "Baalvion Research".
2. APIs and Services, Library: enable **YouTube Data API v3** and **YouTube Analytics API**.
3. OAuth consent screen: External; app name Baalvion Research; support email (the monitored mailbox, see the Google pack section 8); app logo 120x120; home page https://research.baalvion.com; privacy https://research.baalvion.com/privacy; terms https://research.baalvion.com/terms; authorised domain baalvion.com. Leave it in **Testing** for now.
4. Scopes: add exactly `.../auth/youtube.readonly` and `.../auth/yt-analytics.readonly` (and `.../auth/yt-analytics-monetary.readonly` only if G1 is Yes).
5. Credentials, Create credentials, OAuth client ID, Web application. Authorised redirect URI: `https://research.baalvion.com/api/connect/google/callback` (exact). For the real test below also add the temporary `http://127.0.0.1:53682/callback` to a **separate test client**, and delete it afterwards.
6. Send me nothing by chat. Put the client ID and secret in the admin vault / server settings as `GOOGLE_OAUTH_CLIENT_ID` and `GOOGLE_OAUTH_CLIENT_SECRET`, and save a copy in `D:\Company Data\Baalvion Industries Pvt Ltd\Credentials\Google\`.

### G3. Settings the service needs in staging and production (a person with server access)
- `RESEARCH_TOKEN_KEY`: 64 hex characters (`openssl rand -hex 32`). Keep a copy in the credentials folder. **If this is lost, every stored channel token becomes unreadable** and people must reconnect.
- `RESEARCH_STATE_KEY` (optional, 32+ characters): a separate key for signing the OAuth state. If not set it is derived from `RESEARCH_TOKEN_KEY` automatically, which is fine.
- `RESEARCH_SITE_URL=https://research.baalvion.com` (https makes the connect cookie `Secure`).
- The site proxy must keep the rewrite `/api/connect/*` and must **not strip `Set-Cookie`** on `/api/account/*` responses (the browser cookie that binds the connection to the browser is set there) and must not cache either path.

### G4. Real Google test (needs one test Google account that owns a YouTube channel; about 15 minutes)
1. In the consent screen, Test users: add that test account's email.
2. On your computer, in `Backend/services/ecosystem/brand-connector-service`, with `GOOGLE_OAUTH_CLIENT_ID` and `GOOGLE_OAUTH_CLIENT_SECRET` set (test client from G2.5):
   `node scripts/google-live-check.cjs --login` (add `--revenue` to also test the revenue scope). Open the address it prints, sign in as the test account, allow access. It saves a test refresh token in the credentials folder and prints no secret.
3. `node scripts/google-live-check.cjs` runs: token exchange, channels.list mine, a 28-day analytics report, then revokes. It prints PASS or FAIL per step. Use `--keep` to skip the revoke.
4. Paste the output into `docs/research-platform/OAUTH_SCOPE_AUDIT.md` section 6 with the date. Only then is the real flow "verified".
5. Also do the full browser flow once on staging with that account (Connect, Also show my revenue, Disconnect) while recording the demo video.

### G5. Nothing for you to do
Existing connected channels keep working: stored tokens still decrypt. No migration is needed for this change.

## H. YouTube policy, quota, CASA and data retention

All code, tests and documents for this are done (see `YOUTUBE_POLICY_AND_QUOTA.md`, `CASA_ASSESSMENT.md`, `DATA_RETENTION.md`). These are the things only you can do.

### H1. Confirm the scope class and CASA need (5 minutes, in G2 step 4)
When you add each scope in Cloud Console, Data access page, read the label beside it: **sensitive** or **restricted**. Write the result next to each scope in `CASA_ASSESSMENT.md` section 3 and tell me. All sensitive: no CASA. Any restricted: tell me and we plan a CASA lab assessment.

### H2. Turn on the retention job in staging and production (a person with server access)
1. Make sure `RESEARCH_AUTO=true` is set on the service. Without it nothing refreshes or trims YouTube data, which breaks YouTube's 30-day rule.
2. First run with `RESEARCH_RETENTION_DRY_RUN=true`, wait for the log line starting `[BaalvionMedia] retention` (about a minute after start), check the counts look sane, then remove the variable.
3. Leave `RESEARCH_DERIVED_METRICS_APPROVED` unset until Google approves in writing (H4).

### H3. Real quota figures (needs the staging run, 3 days)
Run staging with real keys for 3 days. Then open the staff health page and send me the "quota used" per day, and in Cloud Console, APIs and Services, YouTube Data API v3, Quotas: tell me whether `search.list` shows as its own quota and its daily limit (YouTube changed this on 1 June 2026). I will replace the assumptions in the quota table with measured numbers.

### H4. Quota extension form and the 36-month exception (needs you; decision plus about 1 hour)
1. Decide: apply for the extension and for the "statistics for up to 36 months" permission? If you do not, charts stay at 30 days and everything still works.
2. Open https://support.google.com/youtube/contact/yt_api_form with the company Google account.
3. Fill it from `YOUTUBE_POLICY_AND_QUOTA.md` section 5. Choose Section 5, Use Cases, then Analytics & Reporting if you want the 36-month exception. Request `search.list` quota on its own line.
4. Attach the screencast (720p or better, browser address bar visible, same recording as the OAuth demo video).
5. Send me Google's reply. Only after written approval will I set `RESEARCH_DERIVED_METRICS_APPROVED=true` and update the privacy text.

### H5. Decisions on retention periods (lawyer, 30 minutes)
Feedback messages, media-kit enquiries, billing and trial records have no stated retention period (`DATA_RETENTION.md` section D). Give me the periods and I will add deletion rules and update the privacy page.

### H6. Confirm two policy points on the live pages (10 minutes)
Open the Developer Policies and the guide (links in `YOUTUBE_POLICY_AND_QUOTA.md` section 1) and confirm (a) the deletion deadline after a user's own deletion request (we plan to 7 days) and (b) that our 30-day handling matches the current wording. Note the date you checked.

## I. Payments test mode, staging and monitoring

Everything in code and documents is done (see `RAZORPAY_TEST_MODE_RUNBOOK.md`, `STAGING_PLAN.md`, `MONITORING_AND_RUNBOOK.md` section 7, `alerts/research-alert-rules.yml`, `Backend/services/ecosystem/brand-connector-service/.env.staging.example`). Nothing was deployed, no server was touched, no payment was made. These are the things only you can do. Do them in this order; I1 and I2 do not need staging.

### I1. Decide where staging runs (decision, 5 minutes)
Pick one: **A** a separate small server (recommended: a bad build or the 3-day test cannot hurt the live sites); **B** the same VPS as production in its own compose project (only if free memory is proven first; never build on that box); **C** your laptop with a tunnel (enough for the Razorpay webhook test only). Tell me the letter. For A or B give me: the server address I may use, an SSH alias, and the hostname you want (for example `staging-research.<your domain>`). Details: `STAGING_PLAN.md` section 2.

### I2. Razorpay test keys (about 15 minutes, needs your Razorpay login)
1. Log in to the Razorpay dashboard and switch **Test Mode** on (toggle at the top).
2. Account & Settings, API Keys, **Generate Test Key**. Copy the Key Id (starts `rzp_test_`) and the Key Secret now: the secret is shown once.
3. Invent a long random webhook secret (for example run `openssl rand -hex 32`).
4. Do **not** send any of these in chat. Put the three values into the admin vault (admin.baalvion.com, Integrations & Keys, site `research`, provider razorpay) or into the staging secret store as `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`. Save a copy in `D:\Company Data\Baalvion Industries Pvt Ltd\Credentials\Razorpay\`.
5. Products, Subscriptions, **Get started** (switch Subscriptions on in test mode).
6. After staging exists (I1), Settings, Webhooks, Add New Webhook: URL `https://<staging host>/api/research/billing/webhook`, the secret from step 3, and tick exactly these ten events: subscription.activated, subscription.charged, subscription.updated, subscription.pending, subscription.halted, subscription.cancelled, subscription.completed, subscription.expired, subscription.resumed, payment.failed.
7. Tell me "keys are in". I then run `node scripts/razorpay-test-mode-check.cjs` (it refuses live keys) and walk you through the scenarios in `RAZORPAY_TEST_MODE_RUNBOOK.md` section 4. Scenarios 1 to 8 need **you** to pay on Razorpay's page with test cards, about 30 minutes in total; I tell you what to click.

### I3. Razorpay live account (external approval, start now, can take days)
Razorpay must approve your account for live payments and activate **Subscriptions for live mode** (KYC, bank account, business documents). Check in the dashboard under Account & Settings that activation shows complete. Nothing else about live payments can start before this. After the test-mode sign-off (`RAZORPAY_TEST_MODE_RUNBOOK.md` section 6) follow section 5 there; the one real small payment and its refund need **your** payment authorisation.

### I4. Staging services you must create or allow (needs someone with server access)
- DNS name and TLS certificate for the staging hostname (I1).
- A staging Postgres database (empty). I apply migrations 001 to 030.
- Sign-in service for staging: either a staging copy of the auth service, or permission from the auth owner to add the staging origin to the shared one. **Tell me which.** I will not point staging at production user data.
- A YouTube Data API key for staging (Google Cloud console, APIs and Services, Credentials, Create credentials, API key), restricted to the YouTube Data API and to the staging server's IP address. Put it in the vault as `YOUTUBE_API_KEY`. (The OAuth client in G2 is a different thing.)
- An Anthropic API key for the AI features (console.anthropic.com, API keys). Put it in the vault under category ai, provider anthropic, or as `ANTHROPIC_API_KEY`. Without it the AI pages say AI is not switched on.
- Two mailboxes that are really read, set when the site image is built: `SITE_CONTACT_EMAIL` (privacy) and `SITE_SUPPORT_EMAIL` (help). For India also `SITE_GRIEVANCE_EMAIL`. See the Google pack section 8; this is the same item.
Give me the values through the secret store, then say "staging inputs are in". I deploy staging (with your go-ahead) and the 3-day test starts. I do not deploy anything without your explicit go.

### I5. Monitoring: who gets told (decision plus 20 minutes)
1. Choose the delivery channel for alerts (an email address, a chat channel or a paging service) and write it in `alerts/research-alert-rules.yml` under `delivery.channel`.
2. For each of the 14 alerts in that file, write a person or rota in `owner`. Suggested split is already in `MONITORING_AND_RUNBOOK.md` section 2 (platform on-call, backend on-call, billing owner, product owner); confirm or change it.
3. Create a staff account with permission `research.read` for the probe (staff console, Staff, add), sign in as it once, and put its access token in the secret store as `probe_token`. The token expires; the probe says `monitoring_blind` when it does. Ask me for the renewal steps if your sign-in service has no long-lived service token.
4. Choose where the probe runs (a cron line is in `STAGING_PLAN.md` section 7, or any uptime tool that can run a command). Disk, memory, certificate and backup alerts are not covered by the probe; name the tool the platform team uses for those.

### I6. Approval for the migration rehearsal on production-shaped data (decision, 5 minutes)
The rehearsal restores a **copy** of the production `brand` schema into a separate staging database and applies migrations 019 to 030 to it. It never touches production. Say yes or no, and who may produce the backup (read access to the production backup tool or a `pg_dump`).

### I7. Finance and legal decisions for payments (30 minutes, needs your accountant or lawyer)
- GST/VAT: who handles tax on subscriptions and what the invoice must say. Baalvion does not generate invoices (the receipt number is Razorpay's).
- How long payment and subscription records are kept after an account is closed (also H5).
- Whether refunds stay a manual step (staff set the plan to Free by hand) or you want them recorded automatically; tell me and I build it.

### Awaiting external approval (nothing you can speed up except by starting early)
- Razorpay: live account approval and Subscriptions activation (I3).
- Google: OAuth verification and YouTube quota extension (see G and H above).

### Remaining blockers for this area
- Staging does not exist until I1 and I4 are done; the 3-day soak, the real Razorpay test and the production-copy rehearsal cannot start before it.
- Razorpay scenarios 2 (renewal) and 5 (plan change by UPI/eMandate) depend on what Razorpay's test mode lets us trigger; the runbook records what to do if it cannot be forced.

## J. Browser testing, accessibility and release checks

All the automated browser work is done and passes (see `LAUNCH_AND_VALIDATION.md`, section "Browser verification"). These are the few checks only a person can do, because they need a real person, a real device or a real third-party site.

### J1. Set a price for every plan in every currency you will sell in (decision, 5 minutes)
Today a plan that has no price in the buyer's currency shows "No <currency> price is set for this plan" and the plan picker shows "Not offered in <currency> yet". The service never converts prices, on purpose. Decide which currencies you sell in (for example INR and USD), then in the staff console open Research platform, then Plans, and set a monthly and a yearly price for each plan in each of those currencies. Prices on the public pricing page refresh within 5 minutes.

### J2. Have the Hindi reviewed by a native speaker (about 1 to 2 hours of their time)
1. Send the file `Frontend/research.baalvion.com/src/i18n/hi.ts` to a native Hindi speaker (a person, not a translation tool). It is a machine draft.
2. Ask them to correct only the text on the right of each colon and to tell you any line that sounds unnatural or wrong. They must not change the names on the left.
3. Give me the corrected file, or paste it into the repository yourself, and I set `reviewed: true` for Hindi. Until then it is honestly marked as not reviewed.
4. Pages that are not translated yet fall back to English by design; say so if you want more pages translated first.

### J3. Check the extension once on the real YouTube in your own Chrome (about 20 minutes)
The automated test used Edge and stand-in YouTube pages, so it proves the extension works but not that YouTube has not changed its page. Do this once on staging:
1. On your computer, in `Frontend/research-extension`, run `node scripts/make-dev.mjs https://<your staging host>` (use `http://localhost:3045` if testing on your own computer with the demo running).
2. In Chrome open `chrome://extensions`, switch **Developer mode** on, click **Load unpacked**, choose the `dist-dev` folder.
3. Open youtube.com, search for any phrase. You should see a button "Check opportunity" at the bottom right. Click it: a panel with a score appears.
4. Open YouTube Studio, edit a video title: the Baalvion Research button appears and fills in a keyword.
5. On the website open Browser extension, get a code, enter it in the panel, press Save to my account, then check the keyword is on the My keywords page.
6. Tell me "extension checked" or send a screenshot of anything that looks wrong.

### J4. Quick screen-reader pass (about 30 minutes; free tool NVDA on Windows)
1. Install NVDA from nvaccess.org and start it. Open the site in Chrome and sign in.
2. On the dashboard press Tab once: "Skip to content" is read. Keep pressing Tab: each menu button, "Go to tool", the language box and the plan buttons should each be read with a sensible name.
3. Press the **/** key: a dialog named "Go to tool" is read. Type "rank", press Down then Enter: you land on Rank tracking. Press Esc on any dialog: focus goes back to where you were.
4. Open **Share**: the dialog is read, Tab stays inside it, Esc closes it.
5. Write down any control that is read as just "button" or "link" with no name, or any chart that has no readable summary. Send me the list.

### J5. Quick look in Safari and Firefox (about 20 minutes, any computer or phone with them)
The automated tests ran in Chrome and Edge. Open the dashboard, Rank tracking, My reports and the public Pricing page in Safari and Firefox on desktop and on a phone. Check the layout looks right, nothing sticks out sideways, and **File, Print** on the dashboard shows the page content (not a blank page). Send me a screenshot of anything wrong.

### Awaiting external approval
Nothing new from this area.

### Remaining blockers from this area
None. The items above are confirmations, not blockers for staging.
