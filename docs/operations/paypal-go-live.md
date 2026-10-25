# PayPal go-live

PayPal (Orders v2, redirect flow) is wired into every site that takes payments except `community`
(see "Not wired"). The buyer approves on PayPal, comes back to our server, and **we** capture and verify
amount + currency before anything is marked paid. A browser-supplied status is never trusted.

## Where each site charges

| Site | Service | Return / capture | Webhook |
|---|---|---|---|
| amarise | order-service | `GET /api/v1/orders/webhooks/paypal/return` | `POST /api/v1/orders/webhooks/paypal` |
| gti | order-execution-service | `GET /api/v1/webhooks/paypal/return` | `POST /api/v1/webhooks/paypal` |
| proxy | proxy-service → payment-service (JVM) | SPA calls `POST /v1/billing/paypal/capture` | `POST /v1/gateway/webhooks/paypal?site=proxy-baalvionstack` |
| insiders | insiders-service → payment-service (JVM) | SPA calls `POST /billing/paypal/capture` | `POST /v1/gateway/webhooks/paypal?site=baalvion-elite-circle` |
| law | law-service | `GET /api/v1/payments/paypal/return` | `POST /api/v1/payments/paypal-webhook` |
| signal | developer-service | `GET /v1/billing/paypal-return` | `POST /v1/billing/paypal-webhook` |
| ctm | ctm-service | `GET /api/v1/payments/return/paypal` | `POST /api/v1/payments/webhook` (auto-detected) |

Paths are as mounted in each service; the public host/prefix depends on the Caddy route for that service
(confirm with the existing PayU/Razorpay return URL for the same service).

## Steps

1. **Keys.** Put the Client ID / Secret in the CMS vault per site (admin panel → Integrations & Keys →
   PayPal), or with `cms-service/scripts/loadPaymentProvider.cjs` (`PAYMENT_PROVIDER=paypal`,
   `PAYMENT_MODE=live`). Vault entry with `mode=live` and no base URL = production PayPal; any other
   mode = sandbox. Env fallback: `PAYPAL_CLIENT_ID`, `PAYPAL_CLIENT_SECRET`, `PAYPAL_WEBHOOK_ID`,
   `PAYPAL_BASE_URL` (unset = production). Never commit these.
2. **Return URL env.** Set `PAYPAL_RETURN_URL` on order-service, order-execution-service, law-service,
   developer-service and ctm-service to the **public https** URL in the table. The code defaults to
   localhost, which is only right for development.
3. **Webhook.** In the PayPal dashboard create a webhook per URL above for events
   `PAYMENT.CAPTURE.COMPLETED`, `PAYMENT.CAPTURE.DENIED`, `PAYMENT.CAPTURE.REFUNDED`. Store the webhook ID
   as `webhookId` (vault) or `PAYPAL_WEBHOOK_ID`. Webhooks fail closed without it. The buyer-return
   capture works without a webhook; the webhook is the backstop for a buyer who never returns.
4. **Database.** Run the payment-consistency migrations (`003_pcl_rail_paypal.sql`) before the first
   capture, or the spine's rail CHECK rejects `paypal`.
5. **Rebuild** `@baalvion/sites` (registry + rail type changed) and the Java payment-service image.
6. **Sandbox test.** Needs a *personal* sandbox buyer (the business account cannot pay itself). Create one
   at developer.paypal.com → Testing tools → Sandbox accounts, then pay a small order on each site.

## Currencies

PayPal settles 24 currencies: AUD BRL CAD CNY CZK DKK EUR GBP HKD HUF ILS JPY MXN MYR NOK NZD PHP PLN SEK
SGD THB TWD USD CHF. JPY/HUF/TWD are whole units. **INR (and every other currency) is refused up front** with
a clear error — there is no conversion, because inventing a rate would mean charging the wrong amount.
Law Elite hides the PayPal button for INR bookings; Signal, Proxy and Insiders are priced in USD.

## Not wired

- `community` (crypto-only). Left out on purpose: PayPal's acceptable-use policy restricts some
  marketplace categories and a violation can freeze the whole Business account, including the sites above.
  Decide before enabling.
