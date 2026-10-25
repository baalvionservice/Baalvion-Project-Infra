# PayPal final testing — 5 live sites

Written for: the owner and whoever runs the live payment tests (no code knowledge needed for steps 1–5).

These are **real payments on the live PayPal account**. Pay, check, refund, then move on. Do one site at a time and
record the result before starting the next. Order: cheapest first, so a problem shows up before an expensive test.

## Before you start (all sites)

- [ ] Use a PayPal **personal** account as the buyer. The business account cannot pay itself.
- [ ] `ssh baalvion-prod uptime` shows load **under ~8**, and `app-payments` is `(healthy)`.
- [ ] Note the time (with timezone) before each payment so the server logs can be matched.
- [ ] Refund from PayPal → Activity → the payment → Refund. PayPal normally keeps its fixed fee, so each test costs a little.
- [ ] Do not retry a failed payment more than once. Each attempt can leave a pending PayPal order.

## Test 1 — Signal (signal.baalvion.com)

| | |
|---|---|
| Where | `/pricing`, signed in, **Starter** plan → "Pay with PayPal" |
| Amount | $19 (or **$9.50** while the founding offer lasts) |
| Success | Returns to `/dashboard/billing?paypal=success`; "Payment received"; plan quota rises (Starter = 333/day) |
| Server check | `ssh baalvion-prod 'docker logs --since 15m baalvion-app-platform-1 2>&1 \| grep -i paypal'` |
| Watch out | The 50% offer has **10 slots in total**. A test at $9.50 uses one slot permanently, even after a refund. Say if you'd rather skip it. |

## Test 2 — Proxy (proxy.baalvionstack.com)

| | |
|---|---|
| Where | `/app/billing/checkout` → **Pay-As-You-Go** → gateway **PayPal** |
| Amount | **$5** (the minimum top-up) |
| Success | Returns to `/app/billing/checkout?paypal=return…`, shows "Payment Successful"; $5 credit appears on the balance |
| Server check | `docker logs --since 15m baalvion-app-payments-1 2>&1 \| grep -i paypal` and `… baalvion-app-edge-realtime-1 …` |
| Watch out | The credit is applied by the server after PayPal confirms, so it can lag the success screen by a few seconds. |

## Test 3 — Amarise (www.amarisemaisonavenue.com)

| | |
|---|---|
| Where | **US market**: `/us/shop` → add the cheapest item → checkout → **PayPal** |
| Amount | The item's price (the cheapest may be well above $1) |
| Success | Returns to `/us/checkout?order=…&paypal=success`; order shows **paid**; confirmation email arrives |
| Server check | `docker logs --since 15m baalvion-app-commerce-1 2>&1 \| grep -i paypal` |
| Watch out | **Use the US (USD) or UK (GBP) market.** India (INR) and UAE (AED) cannot be paid with PayPal and will show an error — that is expected, not a bug. |

## Test 4 — Insiders (www.marketunderworld.com)

| | |
|---|---|
| Where | `/membership`, signed in → **Pay with PayPal** |
| Amount | **$299** (check the price shown on the page; it is the full founder price) |
| Success | Returns to `/membership?paypal=return…`; "Payment confirmed"; membership shows **active** |
| Server check | `docker logs --since 15m baalvion-app-payments-1 2>&1 \| grep -i paypal` and `… baalvion-app-insiders-1 …` |
| Watch out | Largest test. Do it last of the four unless you are happy to move $299 and refund it. |

## Test 5 — GTI (trade.baalvion.com)

| | |
|---|---|
| Where | Log in → **Orders** → an unpaid order → **Pay by Gateway** → **PayPal** |
| Amount | The order total (needs an existing unpaid order in a PayPal currency, e.g. USD) |
| Success | Returns to `/orders/<id>?paypal=success`; order shows payment **confirmed** |
| Server check | `docker logs --since 15m baalvion-app-trade-1 2>&1 \| grep -i paypal` |
| Watch out | If there is no suitable unpaid order, skip this one and say so. |

## What to record for each test

| Site | Time paid | Amount | Page showed success? | Order/plan updated? | Refunded? | Notes |
|---|---|---|---|---|---|---|
| Signal | | | | | | |
| Proxy | | | | | | |
| Amarise | | | | | | |
| Insiders | | | | | | |
| GTI | | | | | | |

Send that table (plus a screenshot of any error page) and the server check output; it is enough to diagnose.

## Failure triage

| What you see | Meaning | Do |
|---|---|---|
| PayPal button missing | Frontend or gateway list not loaded | Hard refresh; tell me which site |
| "Could not initialise payment" / 402 | Order creation failed (often an unsupported currency) | Note the market/currency; do not retry more than once |
| Paid on PayPal but order **not** paid | Capture happened but the amount/currency check refused it | Refund in PayPal at once, send me the time |
| Success page but order still unpaid after ~1 min | Webhook/fulfilment lag | Wait 2 min, refresh; if unchanged, send me the time |
| Stuck on PayPal after approving | Return URL problem | Send the URL in the address bar (hide nothing secret; it holds only an order token) |

## Known limits (not failures)

- PayPal settles 24 currencies; **INR and AED are not among them** and are refused with a clear error.
- A refund made in the PayPal dashboard does **not** automatically change the order status on Amarise, GTI or Signal.
  Record refunds by hand for the test orders.
- The unified payments panel will not list PayPal payments until the `@baalvion/sites` package is rebuilt and deployed.
- Law Elite has the PayPal backend but **no button** (on hold until AdSense). Community is not wired by design.
- Webhook for Law is not created yet (needs its ID); it only matters once Law's frontend ships.

## Rollback (if a site misbehaves after a test)

Each deploy printed its own one-line rollback. Pattern: `ssh baalvion-prod 'docker tag <image>:pre-paypal-<time> <image>:local'`
then `docker compose … up -d --no-deps <service>`. Ask before running; do not roll back the payment-service or backend
image on a quiet suspicion.
