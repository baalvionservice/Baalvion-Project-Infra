# Security review, 6 December 2026

Own review of this code by its author. It is not an independent audit; get one before large numbers
of strangers use the service.

## Found and fixed (each has a test in `__tests__/integration/security.test.js`)

| Weakness | Fix |
|---|---|
| Failed free checks did not count, so one visitor could run them without limit | A place is taken before the check runs |
| Simultaneous requests got past the daily number | Places are taken one at a time; one running check per visitor |
| Repeating a recent address let one visitor send unlimited made-up enquiries and use up a business's month | Every enquiry costs a place |
| The request limit counted network addresses, shared behind the gateway, so one account could block all | Each account has its own limit |

## Tried and refused

Addresses pointing at this machine or private networks (IPv4, IPv6, hexadecimal and public names
resolving inward) given to the free check. Redirects are checked hop by hop by the vendored fetcher;
this was read in the code, not exercised against a live redirecting host.

Cross-customer access, plan changes by customers and unsigned payment confirmations are covered by
`isolation.test.js` and `billing.test.js`.

## Remaining risks

- Script rendering runs strangers' code in a headless browser. Its requests are answered by our
  fetcher and it has no network of its own (`test_render.py`), but a flaw in the browser itself
  would be exposed. Keep the sandbox on, update the browser, and run it away from other services.

- `pnpm audit` reports advisories in shared packages the service pulls in: `zod` (high, through
  `@baalvion/payment-consistency`), `cross-spawn` (high) and others through `@baalvion/telemetry`.
  They belong to the whole platform and were not changed here.
- A visitor with many network addresses can still use the free check up to the platform's daily total.
- Enquiry email addresses are typed by the visitor and are not confirmed.
- The per-visitor limit trusts the address header our proxy sets (`CLIENT_IP_HEADER`).
- The web pages allow inline scripts.
- Anyone who has a report's address can read it.
