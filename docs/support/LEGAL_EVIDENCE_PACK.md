# Customer support desk — legal and technical evidence pack

**Prepared for:** Baalvion's legal counsel.
**Prepared from:** the source code and automated test results in this repository, on 2 December 2026.
**What this is:** a factual description of what the support system stores, who can see it, what
protections are built in, what is *not* built, and the decisions only counsel can make.
**What this is not:** legal advice, a privacy policy, a terms-of-service text, or a statement of
compliance with any law. **No policy wording, retention period, lawful basis, processor
agreement or jurisdiction has been decided or invented in this pack or in the software.**
Where a decision is needed it is listed in Part F and marked **[COUNSEL]**.

**Status of the software:** built and tested in a local development environment. **Not deployed.
No production database has been changed.** Everything below describes what the software will
do once the company chooses to deploy it.

---

## Part A — What the system is, in plain language

Baalvion operates many websites. Previously the admin console had a single-brand ticket list
used by platform administrators. It has been extended into **one shared support desk** for all
websites:

* A customer on any Baalvion website can send a request through a **Support button** (a small
  script on the site) or by **email** to the website's support address.
* The request becomes a **ticket**, labelled with the **website it came from**.
* **Support employees** answer from the admin console. Each employee is granted a **role** and a
  list of **websites**; they can see only those websites' tickets.
* Replies are emailed to the customer. Tickets can be **escalated** up three levels. Customers
  can **rate** the help they received.
* Every action on a ticket is written to a **permanent history**.
* Managers can **export** or **erase** a customer's data on the websites they manage.

The system reuses the company's existing login system, database, email sender and website
registry. It adds no new external service.

## Part B — Personal data the system stores

All of it is in the application's PostgreSQL database, schema `admin`, unless stated.

| Data | Where | Whose | Why | Who can see it | Notes |
|---|---|---|---|---|---|
| Name (as typed) | tickets, messages | Customer | Address the customer | Staff on that website | Free text; may be a pseudonym |
| Email address | tickets (as typed, and lower-cased copy) | Customer | Reply; match inbound email; find "their" tickets | Staff on that website | Also in outbound-email logs, see Part E |
| Account id | tickets | Customer, if signed in | Link to their account | Staff on that website | Public-form tickets carry none |
| Subject and message text | tickets, messages | Customer | The request itself | Staff on that website | **Free text — may contain anything the customer chooses to write**, including sensitive data. The system cannot detect or limit this |
| Staff replies | messages | Customer + staff | The answer | Staff on that website; the customer sees public replies | Staff text may repeat customer details |
| Internal notes | messages | Customer + staff | Staff coordination | Staff on that website only (never sent to the customer; excluded from customer export) | May contain customer details typed by staff |
| Rating (1–5) and comment | feedback | Customer | Service quality | Staff on that website (aggregate in reports) | |
| Website of origin | tickets | — | Route to the right team and staff | Staff | Derived by the server, not typed |
| Channel (web / email), timestamps, status, priority, category, tags | tickets | — | Operation, reporting | Staff on that website | |
| Inbound email metadata: sender, recipient, subject, outcome | inbound_emails | Sender | Detect duplicates; audit mail that could not be routed | All-sites staff (held items) | **Message bodies of mail that could not be routed are not stored at all** |
| Staff identity: id, email, display name, role, websites | support_agents, support_agent_sites | Employee | Authorise access | Managers (their sites), administrators | |
| Staff actions: who, what, when, which ticket | support_activity (permanent) and `auth.audit_logs` (existing platform log, includes the staff member's IP address) | Employee | Accountability, evidence | Staff with history access; administrators | Includes every *view* of a ticket |
| Customer's ticket references and access tokens | The customer's own browser (`localStorage`, key `bv_support_tickets_v1`) | Customer | Let them return to a request | Customer's device only | **Not a cookie. No cookies are set. No tracking or third-party script is loaded by the widget** |

**Deliberately not collected by the desk:** customer IP address or device details (the form
does not capture them; web-server/proxy logs outside this code may), passwords, payment card
data (no field exists for it; a customer could still type it into free text), file attachments
(not supported), cookies, analytics.

**Staff activity history contains no customer content.** It stores ids, field names and
status values only. This is by design, so that erasing a customer does not require editing the
history, and it is covered by an automated test (Part D, E-6).

## Part C — Who can see and do what

### C.1 Staff roles (generated from the code)

| Permission | read-only | agent | lead | manager | platform admin |
|---|:-:|:-:|:-:|:-:|:-:|
| View tickets and conversations | ✔ | ✔ | ✔ | ✔ | ✔ |
| View ticket history | ✔ | ✔ | ✔ | ✔ | ✔ |
| View reports (own websites) | ✔ | ✔ | ✔ | ✔ | ✔ |
| Download the ticket spreadsheet (CSV) |  |  | ✔ | ✔ | ✔ |
| Cancel a customer's access links for a ticket |  | ✔ | ✔ | ✔ | ✔ |
| Reply to customers; add internal notes |  | ✔ | ✔ | ✔ | ✔ |
| Change status/priority; take a ticket; escalate; close; reopen |  | ✔ | ✔ | ✔ | ✔ |
| Assign tickets to others |  |  | ✔ | ✔ | ✔ |
| View a customer's timeline; per-agent reports; team list |  |  | ✔ | ✔ | ✔ |
| Add/suspend support staff (below own role, own websites) |  |  |  | ✔ | ✔ |
| **Export / erase customer data** |  |  |  | ✔ | ✔ |
| Enable a website, set its support address and targets |  |  |  |  | ✔ |
| Grant the manager role or all-websites access |  |  |  |  | ✔ |

### C.2 Website scope

Every staff member also has a website scope: *all websites* (administrators only) or a named
list. A member with no websites sees nothing. A ticket on a website outside a person's scope
is, to them, **indistinguishable from a ticket that does not exist** (the system answers
"not found", not "forbidden"). Tickets created before this feature have no website and are
visible to all-websites staff only.

### C.3 Rules against privilege escalation

Nobody can grant a role equal to or above their own; only administrators can grant the manager
role or all-websites access; a manager can grant only websites they hold themselves and can
change only people below them whose websites they cover; **nobody can change their own
access**; suspending a person takes effect on their next request and returns their open
tickets to the queue.

### C.4 What is *not* staff

An organisation "owner" or "admin" account on the platform — a role every self-registered
user receives for their own organisation — **has no access** to the desk. Neither do the older role
names `super_admin`, `support` or `platform_support_admin` on their own. Access comes only from
the explicit global platform role `platform_admin` or from an active row in the support staff
table.

### C.5 Customers

A customer reaches **only their own ticket**, by a link containing a secret token tied to that
single ticket. The same token presented from a *different website's* page, a wrong token, and a
non-existent ticket number all return the identical "not found" response. Customers never see
staff names, internal notes, or other customers' tickets. A signed-in customer may list their
own tickets across websites.

## Part D — Technical evidence

Each claim below is backed by an automated test that ran against a real PostgreSQL 16 database
as a **non-superuser** role, with the company's row-level-security policy on the ticket table
applied. Full results: [TEST_REPORT.md](TEST_REPORT.md). Test names are quoted exactly so you can
find them in `Backend/services/platform/admin-service/test/`.

| # | Claim | Mechanism | Test |
|---|---|---|---|
| E-1 | Staff see only their websites' tickets, in lists, searches, statistics, reports, CSV, macros, by-id lookups and every action on a ticket | Brand filter is part of every SQL statement; single-ticket lookups answer "not found" for other websites | `isolation: a brand-A agent sees only brand-A tickets everywhere`; `isolation: stats, reports, CSV and macros are brand-scoped`; `isolation: no-site agent sees nothing; legacy un-branded rows are all-sites only` |
| E-2 | A ticket is filed under the website the request came from; the customer cannot choose it | The server derives the website from the browser-supplied `Origin`, through the company's site registry. Unregistered origins are refused, never defaulted | `domain: ticket is filed under the brand of the request ORIGIN, never a body field`; `domain: unregistered origin is rejected, not defaulted` |
| E-3 | A website takes tickets only after an administrator switches it on | Per-website setting, default off | `domain: registered site whose desk is switched off takes no tickets` |
| E-4 | A customer link opens only its own ticket | Per-ticket signed token, verified in constant time; identical 404 for all failures. (The website check is not a defence against a non-browser client — see F.1.15) | `customer: wrong token, other brand and unknown number are indistinguishable 404s`; `security: tokens are bound to one ticket…` |
| E-5 | Roles grant exactly the permissions in C.1, and no role can exceed its own | Central permission table; every route names its permission | `supportAccess.test.js`; `permissions: …`; `staff: grant rules hold end to end…` |
| E-6 | A permanent, tamper-resistant record of staff and customer actions exists, and holds no customer contact details | Append-only table; database triggers reject `UPDATE`, `DELETE` and `TRUNCATE` | `history: every action is recorded, in order, and the record cannot be changed`; `privacy: erase … leaves no address in the history` |
| E-7 | Every *opening* of a ticket by staff is recorded (not appearances in lists — see F.1.13) | "Viewed" entry on every read | same `history:` test |
| E-8 | Internal notes never reach the customer by email, view, or export | Separate message flag, excluded in each path | `workflow: public reply emails the customer…`; `customer: token + own brand reads the ticket…`; `privacy: export omits internal staff notes` |
| E-9 | A manager's export/erasure cannot touch another website's records of the same customer | Same brand filter | `privacy: erase is limited to the manager's brands…` |
| E-10 | Erasure replaces the customer's name, email, subject, and message text, clears their rating comment and the inbound-mail record of their address, marks the ticket read-only, and logs who did it with a one-way hash (not the address) | See `service/supportPrivacy.js` | same `privacy:` test |
| E-11 | Hostile input is stored as inert text and cannot alter queries | All queries are parameterised; search wildcards escaped | `security: hostile input is stored inertly…` |
| E-12 | The public web endpoints accept cross-site requests only from registered websites, without credentials | CORS allow-list from the site registry | `http: public endpoints allow only registered origins…` |
| E-13 | Inbound email cannot be added to a customer's ticket without passing sender authentication; loops and duplicates are stopped | Needs shared secret; reply must match ticket number/thread **and** sender **and** website **and** carry a passing DMARC result as reported by the mail forwarder; no auto-reply to unverified senders; auto-replies ignored; each Message-ID processed once | `inbound: …` tests |
| E-14 | The database changes only when an operator runs the command; the upgrade is additive, all-or-nothing, repeatable and keeps existing tickets | `scripts/migrateSupport.js` | `supportMigration.test.js` (10 tests, on an old-format database) |
| E-15 | Customer links always expire and can be cancelled; erasure cancels them | Signed expiry and per-ticket revocation counter | `links: …` (2 tests) |
| E-16 | File attachments are never accepted or stored | No upload path; inbound files discarded | `inbound and public: attachments are dropped and counted, never stored` |

**To reproduce:** see TEST_REPORT.md §1. The tests can be re-run by any engineer in a few
seconds against a throwaway database.

## Part E — Data flows and third parties

| Flow | Provider | What is sent | Notes |
|---|---|---|---|
| Outbound replies, acknowledgements, rating requests | **Amazon SES** (via the company's existing email package); region taken from configuration, defaulting to `ap-south-1` (Mumbai) in the package | Customer's email address, the message, the ticket link | **[COUNSEL]** processor agreement, transfer basis |
| Delivery log of outbound mail | Application log | The support service **redacts** recipient addresses from its log; other platform services using the same email package still record them | Retention of application logs is set outside this code and is **not known** to the author |
| Inbound email | **A forwarder the company has not yet chosen** | Whole message as seen by the forwarder | Forwarder and where it runs are open dependencies (README #2) |
| Staff access | The company's admin console, over whatever TLS and network controls the deployment provides | Everything staff are permitted to see | The author has not verified production TLS, network, or disk-encryption settings |
| Hosting | The company's own server(s) (per repository documentation, a VPS) | All data at rest | Location/provider terms not assessed here |
| Event stream | Company's internal Redis stream | Ticket id and website id only, no personal data | |

No data is sent to any analytics, advertising, or AI service by the desk.

## Part F — Limits, gaps, and decisions required **[COUNSEL]**

### F.1 What the software does *not* do (so nobody assumes it does)

1. **No automatic deletion.** Data is kept until a manager erases a customer manually.
   No retention period exists in the software and none has been invented.
2. **No legal-hold.** Erasure cannot be blocked for a customer who is in a dispute. If counsel
   needs a hold, it must be added; until then, managers need a procedure to ask legal first
   (the handbook says so).
3. **Erasure is not total.** It replaces the customer-authored text, the name/email, the
   subject and the rating comment, and any *staff* message that contains the customer's email
   address. It does **not** find other personal details a staff member typed into a reply or
   internal note (for example a customer's name or phone number written by staff). It does not
   touch the customer's platform account, the email provider's records, application logs,
   or **database backups** (erased data persists in backups until they rotate).
4. **Export is limited** to the customer's tickets, public messages and rating on the
   manager's websites. It is not a full data-subject-access response: it excludes their
   account data and records held by other services.
5. **The history is protected by the database, not by write-once storage.** A trigger blocks
   edits and deletions through the application and ordinary database sessions. A person with
   database-owner rights could still disable it, deliberately and traceably. The platform's
   existing audit log (`auth.audit_logs`) holds a parallel record of the same actions.
6. **Access links expire, but are bearer links while live.** Every customer link has a fixed
   expiry (provisionally 7 days, ceiling 90) and staff can cancel a ticket's links; see
   [LINK_EXPIRY.md](LINK_EXPIRY.md). Until then, anyone the customer forwards it to can read and
   reply to that ticket. Expiry deletes no data.
7. **No age check, no attachment scanning (attachments are unsupported), no content
   moderation, no automatic detection of sensitive data in free text.**
8. **No mandatory MFA enforcement in the desk** — it relies on the company's login system.
9. **The widget shows no privacy notice or consent text.** It exists only as a link-able
   behaviour; the wording is yours to decide.
10. **Quoted email history is not stripped**, so a customer's earlier thread may be stored in
    full inside a message.
11. **Sender authenticity of inbound email is only as good as what the forwarder reports.** The
    desk requires a passing result before adding mail to an existing ticket or replying
    automatically, but it cannot verify that result itself.
12. **Staff monitoring is built in** (every ticket view is logged with the staff member's
    identity). Employment-law notice may be required.
13. **What "every view" means.** Opening a ticket is logged. A customer's name and email
    appearing in a *list or search result* is not logged per ticket, and neither is reading
    reports. Customer details shown in a list are visible to anyone with access to that website.
14. **The web form does not verify email ownership.** Anyone can open a ticket under another
    person's address; that address receives an acknowledgement (limited per hour, containing none
    of the submitted text). The submitter sees only what they wrote themselves: staff replies and
    the address owner's messages are available only through the link emailed to that address.
15. **A website's identity is taken from the browser's `Origin` header.** Browsers enforce it; a
    custom program can imitate it and file tickets under any registered website. It grants no
    ability to read tickets.

### F.2 Decisions needed

| # | Decision | System hook |
|---|---|---|
| 1 | **Retention period(s)** for tickets, messages, ratings, inbound-mail metadata, history, and logs — and whether they differ by website or jurisdiction | None exists. A scheduled job would be added once the periods are set |
| 2 | **Lawful basis** for processing support data, per jurisdiction served | Documentation only |
| 3 | **Privacy notice** wording and where it is linked (widget, support email address footers, website footers) | The widget and the outbound email templates carry no notice; both are single places to add it |
| 4 | **`localStorage` disclosure** and whether consent is needed for it in the jurisdictions served | Widget stores ticket references/tokens (Part B) |
| 5 | **Processor / sub-processor list and agreements** (email provider, hosting, mail forwarder) and **international transfer** basis | Part E |
| 6 | **Handling of data-subject requests**: identity verification, deadlines, wording, exceptions to erasure, and who may approve | Manager tools exist; the procedure and replies do not |
| 7 | **Legal hold** requirement | Not implemented (F.1.2) |
| 8 | **Access-link lifetime** — approve the provisional 7 days or give another figure; also the other questions in LINK_EXPIRY.md §5 | `SUPPORT_LINK_TTL_HOURS` (F.1.6) |
| 9 | **Breach response**: what counts as a breach for this data, who is told, within what time | Outside the software |
| 10 | **Staff**: acceptable-use rules, confidentiality undertakings, monitoring notice, consequences for improper access | Handbook placeholders |
| 11 | **Children**: whether any Baalvion website is aimed at or used by minors; whether age handling is required | Not implemented (F.1.7) |
| 12 | **Customer-facing terms** for support (what we promise, response-time statements) | SLA settings are empty by default; nothing is promised by the software |
| 13 | **Which legal entity** is the controller for each website | The site registry has a field for this that is currently unassigned for every site |
| 14 | **Special categories** (health, biometric, etc.) that a particular website may receive in free text, and whether the desk should be barred from those websites | Per-website switch exists (off by default) |
| 15 | **Record of processing** entries and whether a DPIA is required | Documentation only |

## Part G — How the pack maps to the repository

| Topic | Location (under `Backend/services/platform/admin-service/` unless noted) |
|---|---|
| Schema | `migrations/010_support_multibrand.sql` (additions, and `.down.sql`); `migrations/003_support.sql` (original) |
| Migration command and schema check | `scripts/migrateSupport.js`, `service/supportSchema.js`, `docs/support/MIGRATION_RUNBOOK.md` |
| Security review | `docs/support/SECURITY_REVIEW.md` |
| Roles and website scope | `service/supportAccess.js` |
| Tickets, history, escalation | `service/supportService.js` |
| Customer intake, tracking, rating | `service/supportIntake.js`, `service/supportMail.js` |
| Inbound email | `service/supportInbound.js` |
| Export and erasure | `service/supportPrivacy.js` |
| Staff grants | `service/supportAgents.js` |
| Public web endpoints and widget | `routes/supportPublicRoutes.js`, `public/support-widget.js` |
| Tests | `test/supportAccess.test.js`, `test/supportDesk.integration.test.js`, `test/supportMigration.test.js`, `test/supportWidget.test.js` |
| Website registry (separate package) | `Backend/packages/sites/src/registry.ts` |
| Operational guides | `docs/support/` |

The author can walk counsel through any of these on request. Reading the code is not
required: Part D lists each claim with the test that proves it.
