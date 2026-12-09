# Razorpay test-mode runbook (research.baalvion.com subscriptions)

Purpose: prove, in Razorpay **test mode** (no real money), the payment assumptions that the stand-in could not prove, then switch to live safely. Nothing in this repository has been run against real Razorpay yet. Everything below is preparation. Read `SUBSCRIPTIONS_AND_BILLING.md` first for how billing works.

Dashboard menu names below are from Razorpay's documentation as we know it; the dashboard changes, so if a name differs, search for the feature by its name. Test card numbers and UPI test IDs change rarely but are Razorpay's to define: copy them from Razorpay's "Test card and UPI details" documentation page at the time of testing, not from this file.

## 1. What you need to provide (owner)

| Variable | What it is | Where to get it |
|---|---|---|
| `RAZORPAY_KEY_ID` | Test key id, starts with `rzp_test_` | Dashboard (Test Mode on) > Account & Settings > API Keys > Generate Test Key |
| `RAZORPAY_KEY_SECRET` | Test key secret, shown **once** when generated | Same screen. Save it in the password vault immediately. |
| `RAZORPAY_WEBHOOK_SECRET` | A string **you choose** (long and random) that Razorpay uses to sign webhooks | You invent it when creating the webhook (section 2, step 3) |
| A public HTTPS webhook URL | `https://<staging host>/api/research/billing/webhook` | Needs the staging site (see `STAGING_PLAN.md`). A tunnel to your laptop also works for a one-off test, but it is yours to set up. |

Never paste these into chat, a ticket or the repository. Give them to whoever deploys staging through the secret store, or put the three values into the staff vault (admin.baalvion.com, Integrations & Keys, site `research`, provider razorpay).

## 2. One-time dashboard set-up (about 15 minutes)

1. Log in to Razorpay and switch the toggle at the top to **Test Mode**. Everything below is done in test mode.
2. Switch on **Subscriptions** (Products > Subscriptions, "Get started"). Plans themselves are **not** created by hand: Baalvion creates them when staff save a price in the catalog.
3. Settings > **Webhooks** > Add New Webhook:
   - URL: the staging webhook URL above.
   - Secret: the value you chose for `RAZORPAY_WEBHOOK_SECRET`.
   - Active events (tick exactly these ten): `subscription.activated`, `subscription.charged`, `subscription.updated`, `subscription.pending`, `subscription.halted`, `subscription.cancelled`, `subscription.completed`, `subscription.expired`, `subscription.resumed`, `payment.failed`.
   - Save. The webhook must be Active.
4. (Only for the coupon scenario) Offers > Create Offer in test mode, note its id (`offer_...`).
5. Create the test plan prices inside Baalvion: staff console > Research > Billing/Plans, set a monthly INR price for Creator, save. The price must show **synced** (a Razorpay plan id appears). If it says "not for sale", read the reason shown; it is Razorpay's own message.

## 3. Automatic checks (run these first)

Start a local or staging service with the same three variables (and `RAZORPAY_API_BASE` **unset**, so it calls real Razorpay), then:

```
cd Backend/services/ecosystem/brand-connector-service
RAZORPAY_KEY_ID=rzp_test_xxx RAZORPAY_KEY_SECRET=xxx RAZORPAY_WEBHOOK_SECRET=xxx \
CHECK_BASE=http://localhost:3006/api/v1 node scripts/razorpay-test-mode-check.cjs
```

What it does: refuses live keys (`rzp_test_` only) and refuses a non-local `CHECK_BASE` unless `CHECK_ALLOW_STAGING=yes`; never reads the vault; creates a monthly and a yearly test plan and one **unpaid** test subscription through the app's own code; sends a signed copy of each of the ten events to the instance; and prints PASS, FAIL or MANUAL per assumption. The banner says whether it reached the **real** Razorpay test API or a stand-in. It makes no payment.

| Result | Meaning |
|---|---|
| `RESULT: NOT RUN` | A variable is missing. Nothing was tested. |
| `PASS (automatic checks only)` | Everything it can check by itself passed. MANUAL lines are **not** passed. |
| `FAIL` | Fix before going on. A 400 on a correctly signed event means the service was started with a different webhook secret. |

Automatic checks, and what each proves: keys accepted; plan payload accepted for monthly and yearly (`period`, amount, currency); subscription payload accepted (`total_count`, `notes`); hosted payment page URL returned over https; `notes.user_id` and `notes.plan` come back (the webhook relies on them); a new subscription is `created` (so the plan cannot change before the webhook); forged and unsigned webhooks refused; each of the ten events accepted and its effect on the plan (activated, updated, pending, charged, failed, halted, resumed, cancelled, completed, expired); duplicate event ids ignored; payment history shows the receipt; a `payment.failed` without `subscription_id` is handled safely.

Local proof that the script itself works (stand-in, 2026-12-02): 24 PASS, 0 FAIL, 2 MANUAL, and a wrong webhook secret gives 14 FAIL. That shows the script works. It is **not** a Razorpay test.

## 4. Scenarios to run by hand (the MANUAL items)

Use a test account in the staging site (verified email). Keep a table of results with dates; section 6 is the sign-off record.

| # | Scenario | Steps | Expected result | Settles which assumption |
|---|---|---|---|---|
| 1 | Subscribe | Pricing > Creator (INR) > checkout. On Razorpay's page pay with Razorpay's **success** test card/UPI. | Page returns to the site. Within seconds of the webhook: Plan page shows Creator Pro, status active, correct amount and period end. Before the webhook, the plan was still Free. History shows one captured payment with a receipt number. | Plan creation and subscription payloads in real conditions |
| 2 | Renew | Razorpay test mode renews on its own schedule. Wait for the first renewal, or use any test-mode way Razorpay offers to trigger the next charge. | A `subscription.charged` arrives; a second captured payment appears; period end moves forward. If you cannot trigger it, record "not tested"; the signed-event simulation in section 3 covers our handling only. | Charge event carries the payment and current_end |
| 3 | Failed payment | Subscribe with Razorpay's **failure** test method, or let a renewal fail. | The person keeps the plan during grace (`billing_grace_days`, default 3), sees a past-due warning; a failed payment appears in history with Razorpay's reason. Open the webhook delivery in the Razorpay dashboard and **record whether `payment.failed` contained `subscription_id`.** If it did not, failed attempts are not linked to a person; `subscription.pending` still marks past due. | `payment.failed` carries `subscription_id` |
| 4 | Cancel | Plan page > Cancel. Then in Razorpay cancel the subscription immediately to simulate the period ending. | After cancel: "cancelling" shown, plan stays until period end. After the cancelled webhook: plan returns to Free. | Cancel at cycle end behaviour |
| 5 | Change plan | (a) Upgrade Creator to Premium: expect it to start now. (b) Downgrade: expect it at period end. Try once paying by card and once by UPI/eMandate. | Upgrade: new plan appears only after Razorpay's `subscription.updated`/charged webhook. Downgrade: pending next plan shown; the plan id reported by Razorpay changes only at renewal. If Razorpay refuses the change for UPI/eMandate, the person sees Razorpay's message and nothing changes. **Record the exact refusal text.** | `PATCH /subscriptions/:id`, UPI/eMandate refusal, scheduled downgrade timing |
| 6 | Refund | Razorpay dashboard > Transactions > Payments > the test payment > Refund. | Money returns at Razorpay. **Baalvion does not record refunds and does not change the plan** (no refund event is handled; `refunded` is reserved). Expected manual follow-up: staff set the person's plan to Free. Record this as accepted behaviour or open a task to automate it. | Refund handling is manual |
| 7 | Coupon | Staff attach the test offer to a coupon (`POST /staff/research/coupons/:id/offer`); person checks out with the code. | Discount shown on Razorpay's page; coupon counted as used only after the first payment succeeds, once per person. A coupon without an offer is refused. | Razorpay Offers path |
| 8 | Bad actors | Open the webhook URL with a forged signature (curl) and with Razorpay's "resend" on an old event. | Forged: HTTP 400 and no change. Resend: harmless duplicate. | Signature and de-duplication on the real route |

## 5. Switching to live (only after section 6 is signed off)

1. Razorpay account: KYC complete, **Subscriptions activated for live mode**, settlement account set. These are Razorpay's approvals and can take days; start early.
2. Live keys: generate in Live Mode and store them in the vault (site `research`). Do **not** reuse test keys or the test webhook secret.
3. Live webhook: create a separate webhook in Live Mode with the production URL, a **new** secret and the same ten events.
4. Live plans: test-mode plans do not exist in live mode. Staff re-save each price in the catalog; confirm each shows **synced** with a live plan id.
5. Tax and invoices: Baalvion does not generate invoices (the receipt is Razorpay's). Finance/legal must confirm GST handling and the invoice wording before charging.
6. Dry run in production with the owner's own card: one real small payment, confirm plan, history and receipt, then refund it in the dashboard and set the plan to Free by hand.
7. Watch for an hour: staff health page `payments_24h`, `errors.last_15_min.webhook_server_errors` = 0, Razorpay's webhook delivery log has no failures.
8. Rollback: remove the live keys from the vault (payments switch off, existing subscribers keep their plan until their period ends) and tell people to retry later. Do not delete the plan rows.

## 6. Sign-off record (fill in, with dates)

| Item | Result | Date | By |
|---|---|---|---|
| Automatic script against real test API: PASS count / FAIL count |  |  |  |
| Scenario 1 Subscribe |  |  |  |
| Scenario 2 Renew (or "not tested") |  |  |  |
| Scenario 3 Failed payment: `subscription_id` present on `payment.failed`? |  |  |  |
| Scenario 4 Cancel |  |  |  |
| Scenario 5 Change plan: card result / UPI result / exact refusal text |  |  |  |
| Scenario 6 Refund (accepted as manual?) |  |  |  |
| Scenario 7 Coupon |  |  |  |
| Scenario 8 Forged webhook |  |  |  |
| Live: one real payment and refund |  |  |  |

Until the rows above are filled in, `LAUNCH_AND_VALIDATION.md` item 3 stays open.
