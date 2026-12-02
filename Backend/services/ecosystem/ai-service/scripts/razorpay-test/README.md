# Razorpay test-mode run of the platform's own billing code

Uses `billing/razorpay.js` and `billing/service.js` against Razorpay's **test** API. No real money. Refuses to run unless the key starts with `rzp_test_`.
Keys are read from `D:\Company Data\Baalvion Industries Pvt Ltd\Credentials\Razorpay\razorpay-test-mode.json` (never printed, never stored here).

Needs a local database with the AI migrations applied (`node migrate.js` with `DB_NAME=ai_local` etc.) and the dependencies installed.
1. `node 1-open-order.cjs`: checks Razorpay accepts the keys, makes a test customer and opens a real test order for the Rs 299 pack.
2. `node 2-pay-in-checkout.cjs`: opens Razorpay's real Checkout in a browser and pays with a Razorpay test card through the bank simulator.
3. `node 3-confirm-and-check.cjs`: confirms the payment with our code and checks: forged signature refused, other user refused, credits granted once, repeat confirm and webhook credit nothing more, webhook signature check, full refund takes the credits back.

First full run: 1 December 2026, all checks passed. Not covered: subscriptions and plans, a webhook delivered by Razorpay itself (needs a public address and the dashboard webhook secret), live mode.
