# Adding a website to the support desk

The same steps work for each of the sites already registered and for any future site. No code
change and no deploy is needed for a site that is already in the registry.

`<SUPPORT_API_BASE>` below means the public URL of admin-service's `/v1/support/public`. With the
existing gateway route that is
`https://admin.baalvion.com/api-bff/platform/admin/v1/support/public` **once this code is released**
(or a dedicated hostname, if you decide to create one).

Prerequisite, once for the whole platform (not per site): the database is migrated
([runbook](MIGRATION_RUNBOOK.md)).

## 0. Is the site in the registry?

The desk identifies a site from the browser's `Origin` through
`Backend/packages/sites/src/registry.ts`. A site that is not there is refused (`UNKNOWN_SITE`).

Registered today (23): `ctm`, `gti`, `community`, `proxy`, `amarise`, `baalvion`, `law`,
`imperialpedia`, `ir`, `insiders`, `canwemarry`, `ai`, `research`, `jobs`, `ships`, `signal`,
`about`, `admin` (internal), `mining`, `connect`, `dashboard`, `help`, `newaiskillsteam`.
`not_live` in the registry today: `ctm`, `ai`, `mining`, `connect`, `dashboard`, `help`.

**A brand-new website:** add one entry to `SITES` (id, name, domains, status, services). The id
is permanent — never rename it. Run the sites package tests. Deploy admin-service so it loads
the new registry. (Registry rules are in the file header; "never add a domain that does not exist".)

## 1. Switch the desk on for that site

Console → **Support → Sites** (platform administrators only):

1. Find the site. It is listed, switched **off**.
2. **Configure**:
   * *Support email address* — the address customers write to for **this** brand. Needed only for
     email. Each address can belong to one site. Leave empty to run web-form-only.
   * *First-response targets* — optional. Hours per priority, e.g. `urgent=4 high=8`.
     **If you leave it empty, no deadline is ever applied.** There is no default.
3. Flip **Accepting tickets** on.

Until step 3 the site's widget shows nothing and the API answers `SUPPORT_DISABLED`.

## 2. Give staff access to the site

Console → **Support → Team → Grant access**: pick the person, a role, and tick this site.
A manager can grant only sites they hold themselves; only a platform administrator can grant
"all sites" (which also covers sites added in future). For the first account, see
[FIRST_SUPPORT_EMPLOYEE.md](FIRST_SUPPORT_EMPLOYEE.md).

## 3. Add the widget to the site

One tag, in the site's layout, on every page where help should appear:

```html
<script src="<SUPPORT_API_BASE>/widget.js" defer></script>
```

Next.js (App Router), in `app/layout.tsx`:

```tsx
import Script from 'next/script';
// ...
<Script src="<SUPPORT_API_BASE>/widget.js" strategy="afterInteractive" />
```

Nothing identifies the brand in this tag — the server works it out from the page's origin.
That is deliberate: the same tag works on every site and cannot be edited to file tickets
under another brand.

If the site sets a **Content-Security-Policy**, allow the script host in `script-src` and the
same host in `connect-src`, and `'unsafe-inline'` in `style-src` (the widget adds one style block). If it sets `Cross-Origin-Embedder-Policy: require-corp`, the widget
response already sends `Cross-Origin-Resource-Policy: cross-origin`.

The widget stores the customer's ticket reference and access token in the browser's
`localStorage` (key `bv_support_tickets_v1`) so they can return to a request. **Your lawyer must
be told this** (LEGAL_EVIDENCE_PACK.md Part F). The widget currently shows no privacy notice;
the notice text and link are a legal decision and are not invented here.

Emailed links open on the site as `/#bv_ticket=…&bv_token=…`. The part after `#` is never sent to
the site's server or in a `Referer`, and the widget removes it as soon as it runs. **Load the
widget before analytics scripts**, which could otherwise read the address first. A site that routes
on the URL fragment should check the widget still opens. Links expire and can be revoked
([LINK_EXPIRY.md](LINK_EXPIRY.md)).

What the customer sees: right after submitting, only their own message; staff replies appear only
through the link in our email, because the form cannot prove who typed the address.

## 4. (Optional) Inbound email for the site

1. Choose the support address (step 1) and create/point its MX or mailbox rule.
2. Forward each received message to the webhook, as JSON:

```
POST <SUPPORT_API_BASE minus /public>/inbound/email      i.e. /v1/support/inbound/email
Authorization: Bearer <SUPPORT_INBOUND_SECRET>
Content-Type: application/json

{
  "messageId": "<the Message-ID header>",
  "from":      { "email": "customer@example.com", "name": "Customer" },
  "to":        ["<the site's support address>"],
  "subject":   "…",
  "text":      "plain-text body (or send \"html\")",
  "inReplyTo": "<In-Reply-To header, if any>",
  "references":["<References headers>"],
  "autoSubmitted": "<Auto-Submitted header, if any>",
  "precedence":    "<Precedence header, if any>",
  "authVerdict":   { "dmarc": "PASS" }
}
```

How the forwarder is built (SES inbound rule → Lambda/n8n, a mail gateway, etc.) is your
choice — the desk deliberately holds no mailbox credentials. Behaviour you can rely on:

* The **recipient** decides the brand. An address not set on an enabled site is held as
  *unrouted* (Support → Sites shows nothing; the held list is `GET /v1/support/inbound/held`
  for all-sites staff). It is never guessed into a brand.
* A reply joins an existing ticket only if it names the ticket number (`[BV-000123]` is in every
  subject we send) **or** answers a message we sent, **and** it is from the same sender, to the
  same brand, **and the sender is authenticated** (a **DMARC** pass; SPF and DKIM passes alone are not enough,
  because neither is tied to the From address). Otherwise it
  opens a new ticket.
* Auto-replies, bulk mail, bounces and `no-reply` senders are ignored; the same Message-ID is
  processed once; mail failing DMARC is rejected; empty mail is ignored.
* **Pass `authVerdict`** (SES receiving computes it). Without a passing verdict a message is still
  accepted, but as a new ticket marked `senderVerified: false`, and **no automatic reply is sent**.
* **Attachments are discarded**; only their number is recorded.
* The sender must be one plain mailbox; lists of addresses and internationalised addresses are
  rejected.
* Quoted reply history is **not** stripped; agents see the full text the customer sent.

## 5. Verify, in this order

```bash
# a) the widget is served, and cross-origin loadable
curl -sI <SUPPORT_API_BASE>/widget.js | grep -i -E "HTTP|content-type|cross-origin-resource-policy"

# b) the desk recognises the site (use the site's own origin)
curl -s <SUPPORT_API_BASE>/config -H "Origin: https://<the site's domain>"
#    expect {"success":true,"data":{"enabled":true,"brand":"<site name>"}}

# c) an unregistered origin is refused
curl -s <SUPPORT_API_BASE>/config -H "Origin: https://not-a-baalvion-site.example"
#    expect 400 UNKNOWN_SITE
```

Then in a browser on the site: open the widget → submit a request with your own address →
check it appears in Support → Tickets under the right site badge → reply → confirm the email
arrives and the reply shows through its link → resolve it → open the link in the feedback email → rate it → see it in Reports.

## Troubleshooting

| Symptom | Cause |
|---|---|
| Widget button never appears | Site not registered, desk not switched on, or the page's CSP blocks the script / API host. Browser console shows which |
| `400 UNKNOWN_SITE` | The page's origin is not in `@baalvion/sites`. Add it there |
| `403 SUPPORT_DISABLED` | Registered but **Accepting tickets** is off |
| `503 SUPPORT_UNCONFIGURED` | `SUPPORT_TOKEN_SECRET` (or `SUPPORT_INBOUND_SECRET`) not set |
| Staff sees "You are not on the support desk" | No active row in Support → Team (or suspended) |
| Staff sees the desk but no tickets | Not granted this site |
| `503 SUPPORT_DB_ROLE_UNUSABLE` | The service connects as a database role the desk cannot use (README #5) |
| Customer says they cannot see our reply on the website | Expected until they open the link in our email |
| Customer email says "could not be sent" in the console | SES not configured / sender not verified |
| Inbound mail never creates tickets | Check Support held list: address not set on an enabled site |
| `429` on submit | Per-address hourly ceiling (default 5, all sites together), or the per-IP limit — check `TRUST_PROXY_HOPS` |
| `503 SUPPORT_SCHEMA_NOT_MIGRATED` | The migration command has not been run on this database |

## Taking a site off the desk

Switch **Accepting tickets** off. Existing tickets and history stay; staff keep access; the
widget disappears on the next page load; inbound mail to its address is held as unrouted.
