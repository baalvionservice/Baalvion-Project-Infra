# Customer access links — expiry and revocation

**For:** the owner and legal counsel (for approval), and engineers operating the desk.
**Status:** implemented and tested. **The lifetime below is a provisional technical default, not a
legal position.** It needs your approval or a different number (§5).

## 1. What a "customer access link" is

Every email the desk sends about a ticket (acknowledgement, a staff reply, the rating request)
contains a link back to the brand's own website, for example
`https://<brand-site>/#bv_ticket=BV-000123&bv_token=…`. The brand's support widget reads it, shows
that one ticket, lets the customer reply or rate, and then removes the token from the address bar.
The token is the customer's only credential for that ticket; there is no customer account.

There are **two kinds**. The **emailed** one shows the whole conversation. The one handed to the
person who just submitted the web form shows **only what was written with it** — not staff replies
or anything sent from the mailbox — because the form cannot prove who typed the address. Both
expire and are revoked in the same way.
The widget also remembers the token in that browser's `localStorage` so the customer can reopen the
ticket.

## 2. How it behaves now

| Question | Answer |
|---|---|
| Does a link expire? | **Always.** Every token carries an absolute expiry time, covered by the signature, so it cannot be extended or edited. |
| How long? | `SUPPORT_LINK_TTL_HOURS`. If unset, `0`, negative, empty or not a number: **168 hours (7 days)**. Minimum 1 hour. Maximum **2160 hours (90 days)**: larger values are capped. |
| Can it be made permanent? | **No.** There is no setting, value or code path that produces a token without an expiry. A token in the old, expiry-less format is refused. |
| Does a customer in conversation get locked out? | No. **Every email we send carries a freshly minted link**, with a new expiry. A customer can also simply reply to the email; inbound email threading does not use the link. |
| Can staff cancel links early? | **Yes — "Revoke links"** on the ticket (agents and above; recorded in the ticket history as `access.revoked`). It invalidates every link ever issued for that ticket at once. The next email sent carries a new working link. |
| Is anything revoked automatically? | **Erasing a customer** revokes the links of every ticket erased. Rotating `SUPPORT_TOKEN_SECRET` invalidates **all** links of **all** tickets (use after a suspected secret leak). |
| What does the customer see for an expired / revoked / wrong link? | The same as for a ticket that does not exist: "no longer valid; it may have expired. Use the link in our most recent email, reply to that email, or start a new request." The system deliberately gives no hint which of the reasons applied. The widget also forgets the stale link in that browser. |
| What does the widget on the form-submission page receive? | A limited token for the new ticket and its expiry time (`accessExpiresAt`). |
| Where is it stored? | **Not stored by us**: the token is computed from the ticket id, the expiry, a per-ticket revocation counter (`access_epoch`) and the secret. A database leak yields no usable links. |

How it works, for engineers: token = `<expiryEpochSeconds>.<epoch>.<HMAC-SHA256(secret,
kind|ticketId|expiry|epoch)>`, kind being `mailbox` or `form`; sent as
`Authorization: SupportToken <token>`. A request is accepted only if the signature matches one kind
(constant-time), the expiry is in the future, and `epoch` equals the ticket's current
`access_epoch`. Code: `service/supportMail.js`; tests: `links: …` and `identity: …` in
`supportDesk.integration.test.js`.

## 3. What expiry does **not** do (so nobody over-relies on it)

* While a link is live, **anyone holding it can read and reply to that ticket** — including
  someone the customer forwarded the email to, or who uses the same computer. Expiry limits the
  window; revocation closes it early.
* The token is in the URL **fragment** when the customer lands on the brand's site: it is not sent
  to the server, but it is in the browser history for a moment and a script that runs before the
  widget could read it (`SECURITY_REVIEW.md` L-5).
* Expired links do not delete any data. Tickets stay until a manager erases the customer
  (`LEGAL_EVIDENCE_PACK.md` F.1.1).
* A closed ticket can still be **read** with a live link; it cannot be replied to.

## 4. Configuration to approve

| Setting | Variable | Provisional value in the code | Allowed range | Approved value |
|---|---|---|---|---|
| Lifetime of every customer access link | `SUPPORT_LINK_TTL_HOURS` | 168 h (7 days) | 1 – 2160 h | **[ ]** |

Deployment: set the variable in the server's environment (names only in the repository;
`.env.example` documents it). Changing it affects links created **after** the change; links
already emailed keep the lifetime they were created with.

## 5. Decisions required from you / counsel

1. **The lifetime.** Seven days is a common web-security order of magnitude and is *not* derived
   from any law or contract. Consider: how long customers typically take to answer; whether
   shorter is justified because tickets may contain sensitive data; whether the rating link in the
   "resolved" email should live longer (it uses the same lifetime today).
2. **Resolved/closed tickets:** should their links stop working earlier than open ones? (Not
   built; would be one rule.)
3. **A "send me a fresh link" form** on the widget for customers whose link expired. Not built:
   customers recover by replying to the email or by the next staff reply. If wanted, it must
   avoid revealing whether a ticket exists (always say "if it matches, we sent an email") and be
   rate-limited.
4. **Per-website lifetimes** (e.g. a shorter one for a sensitive brand). Not built; the lifetime
   is global.
5. **Secret rotation policy** for `SUPPORT_TOKEN_SECRET` — rotating invalidates every live link
   (customers use the next email or reply by email). How often, and who is authorised.
6. **Wording** of the expired-link message and any notice that links are personal and should not
   be forwarded (the widget and emails carry no such notice today).
