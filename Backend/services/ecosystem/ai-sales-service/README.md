# ai-sales-service

Backend for the AI sales and operations platform (`ai-sales` is a working name). A bounded
context in the **ecosystem** domain that owns the `ai_sales` Postgres schema.

## What works today

- Customer workspaces (for example one property developer) with `owner`, `manager` and `sales` members
- Projects
- CSV lead import with preview, duplicate handling and a per-row report
- Consent records per channel (voice, WhatsApp, email, SMS), append-only
- Lead stages with a full history
- Do-not-contact lists, per customer and platform-wide
- Calling hours, retry limits and a queue that hands out the next lead that may be contacted
- Phone-call compliance: company declaration, review and approval by platform staff,
  do-not-disturb register checks and a complaints register
- Cost and margin calculator for platform staff, from provider rates that staff enter
- Voice agent setup from templates, with published versions that never change
- Call records: results from the call desk and from agent calls
- Appointment calendars with working hours, free times, bookings and closed days
- A knowledge library per business, searchable, and handed to the agent at the start of a call
- Actions during a call (look up, free times, book, move, cancel, message, stop calling) and a message list
- Calls to people whose appointment has to change, when the business asks for them
- A daily report: calls, bookings, messages, unanswered questions and who comes next
- Booking requests from the public home page (`POST /public/bookings`, called only by the website's
  server), with a list for Baalvion staff and a record of advances received by other means. No money is
  collected online
- Emails to a business about urgent messages, switched off until configured. **Tested only with a
  pretend mail sender; no real email has been sent**
- Information a salesperson writes down during a visit, moved into the business's library when it joins,
  switched off until the business has read it
- For Baalvion staff: each business’s sector, set-up and activity, as counts only (`/platform/activity`)
- Email follow-up for property buyers: the team can email a buyer the approved, free homes that suit
  them, only if the buyer agreed to email and the usual contact rules allow it, at most once a day,
  with a way to say STOP. Sent through the shared email hub; **no real email has been sent**
- Campaigns: a manager uploads a list, picks leads on file, or points a campaign at a lead source so
  that each new enquiry is rung as it arrives. The dialler keeps up to the set number of calls going
  (`VOICE_LINES` for the whole platform), applies every contact rule to each person at the moment of
  dialling, retries, pauses itself if the phone provider keeps refusing, and reports each result
  with a CSV download. **Tried only against pretend providers (300 people on 50 lines)**
- Campaign outcomes: during a call the assistant records how it went (interested, not interested,
  asked to be rung back, wrong person). The campaign page lists who is coming on which day and who
  is to be rung back, and the assistant rings those people again at the time they asked, up to four
  tries. A file of only names and numbers is rung only if the business declares, with a source and a
  date, that everyone agreed; that declaration is kept with the campaign. **Tried only against pretend
  providers**
- Keys and switches for Exotel, ElevenLabs and email, entered in the owner panel, stored encrypted
  with `AI_SALES_DATA_KEY` and never sent back. They take precedence over the server's own
  settings. Provider web addresses and `VOICE_RELEASED` stay on the server. **The connection tests
  have only been run against pretend services**
- Lead sources: a business gets an address for a ready enquiry form, its own website, Google lead
  forms, Zapier or Make; enquiries become leads, and a ticked box records consent in the words the
  business wrote (`/public/enquiries/:key`, reached through the website at `/hooks/enquiry/:key`).
  **Not yet tried with a real Google, Zapier or Make account**; there is no direct Meta connection
- Medical safety for dentists, clinics and hospitals, fixed in code (`domain/medical.js`): no medical
  advice, emergency and self-harm handling with the country’s emergency number, privacy on shared
  phones, an urgent message when warning words are heard in a request or the transcript, and no
  booking in India or Nepal to learn an unborn baby’s sex. Word lists in English, Hindi and Hinglish;
  **not yet reviewed by a doctor or native speakers**
- Real estate: homes for sale with prices a manager approves before the assistant may quote them
  (typed in or uploaded as CSV), what each buyer is looking for, a priority list that gives its
  reasons, homes that suit a buyer, handover to a salesperson, holds and bookings with price, token
  money and a paperwork list, after-sale requests, and results by lead source. Money is only written
  down. API under `/workspaces/:id/property` (see `routes/property.js`)
- Agent calls through Exotel and ElevenLabs, outgoing and incoming, switched off until configured.
  **Tested only against stand-ins; no real call has been made**

The team screen is `Frontend/sales.baalvion.com`. Not built yet: direct feeds from Meta and
property portals, live transfer of a call to a person, online payments.
Nothing is dialled unless voice calling is configured and switched on (see below). The only thing
sent to anyone is the urgent-message email, which is off by default.

## Run it locally

```bash
pnpm run infra:up
cp Backend/services/ecosystem/ai-sales-service/.env.example Backend/services/ecosystem/ai-sales-service/.env
# set DB_PASSWORD, JWT_PUBLIC_KEY (auth-service/keys/public.pem) and AI_SALES_DATA_KEY
pnpm --filter ai-sales-service run migrate
pnpm --filter ai-sales-service run seed:demo        # invented data, marked as demo
pnpm --filter ai-sales-service run dev              # :3120
pnpm --filter ai-sales-service test                 # unit
pnpm --filter ai-sales-service run test:integration # needs the compose Postgres
```

## API (`/v1`, bearer token)

| Method | Path | Who |
| --- | --- | --- |
| GET | `/workspaces` | any signed-in user (own workspaces) |
| POST | `/workspaces` | platform staff |
| GET | `/workspaces/:id/members` | workspace owner |
| PUT | `/workspaces/:id/members` | workspace owner, platform staff |
| GET, POST | `/workspaces/:id/projects` | members; owner/manager to add |
| GET, POST | `/workspaces/:id/imports` | owner, manager |
| GET | `/workspaces/:id/imports/:importId` | owner, manager |
| GET | `/workspaces/:id/leads` (`stage`, `review=pending`, `search`, `projectId`, `page`), `/leads/:leadId` | members |
| GET | `/workspaces/:id/summary` | members |
| POST | `/workspaces/:id/leads/:leadId/consents` | opt-out: any member; grant: owner, manager |
| PATCH | `/workspaces/:id/settings` | owner |
| PATCH | `/workspaces/:id/leads/:leadId` (time zone) | members |
| GET | `/workspaces/:id/leads/:leadId/contactability?channel=` | members |
| POST | `/workspaces/:id/leads/:leadId/stage`, `/queue` | members; reopening a lost lead: owner, manager |
| POST | `/workspaces/:id/leads/:leadId/duplicate-review`, `/recheck` | owner, manager |
| GET, POST | `/workspaces/:id/outreach/tasks`, `/outreach/claim` | members |
| POST | `/workspaces/:id/outreach/attempts/:attemptId/result` | members |
| GET, POST | `/workspaces/:id/suppressions` | members |
| POST | `/workspaces/:id/suppressions/:id/remove` | owner, manager |
| GET, POST | `/platform/suppressions`, `/platform/suppressions/:id/remove` | platform staff |
| GET | `/workspaces/:id/compliance` | members; sales staff see the status and approval only |
| PUT, POST | `/workspaces/:id/compliance`, `/compliance/submit` | owner |
| GET, POST | `/workspaces/:id/preference-checks` | owner, manager |
| GET, POST | `/workspaces/:id/complaints` | members |
| POST | `/workspaces/:id/complaints/:id/resolve` | owner, manager |
| GET, POST | `/platform/compliance`, `/platform/compliance/:id`, `/:id/decisions` | platform staff |
| GET, POST | `/platform/costs/rates`, `/rates/:id/retire`, `/tiers`, `/tiers/:id/retire`, `/quote` | platform staff |
| GET, POST | `/workspaces/:id/agent-templates`, `/agents` | owner, manager |
| GET, PUT, POST | `/workspaces/:id/agents/:agentId`, `/publish`, `/archive`, `/restore` | owner, manager |
| GET | `/workspaces/:id/calls` (`status`, `page`), `/calls/:callId` | members |
| GET, POST | `/workspaces/:id/voice`, `/calls/dial` | members |
| GET, POST | `/platform/voice`, `/platform/voice/lines`, `/lines/:id/remove` | platform staff |
| GET | `/me` | any signed-in user |
| POST | `/invitations/preview`, `/invitations/accept` | any signed-in user holding a link |
| GET, POST, PATCH | `/sales/options`, `/sales/customers`, `/sales/customers/:id`, `/:id/invitation`, `/sales/demo` | sales team (own businesses), platform staff (all) |
| GET, POST, PUT | `/platform/sales`, `/platform/sales/invitations`, `/platform/sales/people/:userId/areas`, `/remove` | platform staff |
| GET, POST | `/workspaces/:id/invitations`, `/invitations/:id/revoke` | workspace owner |
| GET | `/workspaces/:id/plan` | workspace owner |
| GET, POST | `/platform/overview`, `/platform/plans`, `/platform/plans/:id/retire` | platform staff |
| GET, POST | `/platform/accounts/:id`, `/subscriptions`, `/subscriptions/:sid/payments`, `/cancel` | platform staff |
| GET | `/platform/voice/accounts/:id` | platform staff |
| GET, PUT | `/workspaces/:id/alerts` | members read; owner sets the addresses |

Requests are limited to `RATE_LIMIT_MAX` a minute per signed-in person. Failed requests are also
limited by address.

Import body: `{ "filename", "csv", "projectId"?, "mapping"?, "dryRun"? }`. Up to 2,000 rows per file.

## Import rules

- Columns: `phone` and/or `email`; optional `name`, `source`, `notes`. `mapping` handles other headings.
- Ten-digit and `0`/`91`-prefixed Indian numbers are understood; other countries need `+<code>`.
- The phone number identifies a person. A shared email with a different phone creates a new lead
  flagged as a possible duplicate.
- An import fills blank fields and never overwrites existing ones.
- Consent columns: `consent_voice|whatsapp|email|sms` (yes/no), `consent_date`, `consent_source`.
  A "yes" counts only with both date and source. A "no" always counts.
- An import cannot opt someone back in after a withdrawal.

## Contact rules

Anything that dials or sends must take its work from `/outreach/claim`, which re-checks every rule
at that moment. A lead is blocked by any of: demo workspace, either do-not-contact list, no consent
or an opt-out for that channel, a duplicate not yet reviewed, a closed lead, a missing phone or email,
an unknown time zone, or being outside calling hours.

- **Stages:** `new → consent_pending → eligible → queued → contacting → connected → qualified →
  follow_up → visit_booked → visit_completed → won | lost`, plus `do_not_contact`.
- **Added to the plan's diagram:** `follow_up → queued` (call again), `qualified → visit_booked`,
  `visit_booked → follow_up` (visit missed), a manager reopening `lost`, and `lost` from
  `connected`, `qualified` or `follow_up`.
- **Calling hours:** default 10:00–19:00 Monday to Saturday on the person's clock; a workspace may set
  anything between 09:00 and 21:00. These defaults are product choices, not legal advice.
- **Retries:** default 4 attempts, waiting 1, 2 then 4 hours; after the last one the lead goes to
  `follow_up`. A claim that reports nothing within 15 minutes counts as an attempt.
- **Never twice:** one open task per lead; repeating a result is harmless; a stage change must name
  the stage it starts from.
- **Stop requests** (`opted_out`, `invalid_contact`) take effect even if they arrive late.

## Phone-call compliance

Phone calls, including calls dialled by hand from the call desk, are refused until platform staff
have recorded an approval for the workspace. Demo workspaces never call at all. The approval does
not cover SMS, WhatsApp or email.

- **Statuses:** `not_submitted → under_review → approved`, with `documents_pending`, `rejected` and
  `suspended`. Every decision is kept with its note and the revision that was read.
- **Edits:** saving a change to approved details switches calling off until they are approved again.
- **Register checks:** when the approval asks for them, each number needs a recent `clear` result.
  A `blocked` result does not expire.
- **Complaints:** recording one stops further contact unless the caller says otherwise.
- The service records what an administrator checked. It does not decide what the law requires, and
  it does not yet tie each call to one of the approved kinds of call.
- The company PAN is encrypted with `AI_SALES_DATA_KEY`. Losing the key makes it unreadable.

## Voice agents

An agent is a draft that owners and managers edit, plus numbered published copies. Calls must use a
published copy, so each call can be traced to the exact wording it ran with.

- New agents are named Lakshmi and greet in Hindi, English and Hinglish; the name and wording can be
  changed. Business details and prices are left for the customer.
- Publishing needs a greeting for every chosen language, business information, instructions and
  handover rules; an agent that answers calls also needs an out-of-hours message.
- The instructions are assembled from what was typed, followed by platform rules the customer cannot
  edit: introduce itself by name as the assistant, admit to being automated when asked, never claim to
  be human, invent nothing, accept a request to stop, never ask for
  passwords or card numbers, and hand over when asked.
- No voice provider is connected, so nothing has been spoken by an agent. Quality in Hindi, Marathi
  and Hinglish is untested.

## Call records

Recording a result for a phone attempt creates a call record without a duration, since nobody timed
it. A provider connection must call `register` before dialling, which re-checks the contact rules and
that the published agent's kind of call is approved, then pass each verified callback to
`applyEvent`. Repeated, late and out-of-order callbacks change nothing. Transcripts and summaries
have storage; audio does not. No provider is connected, and no retention period has been decided.

## Connecting real calls

Settings are listed in `.env.example`. Until `VOICE_RELEASED=true`, only the numbers in
`VOICE_TEST_NUMBERS` are rung.

- **Exotel:** a call flow with a Voicebot applet pointing at `wss://USER:PASSWORD@host/voice/stream`
  (AgentStream must be enabled on the account). Status reports go to a signed address under `/webhooks/exotel`.
- **ElevenLabs:** an agent set to `pcm_8000` input and output that allows the prompt, first message and
  language to be overridden, with a post-call transcription webhook to `/webhooks/elevenlabs`.
- `/voice/stream` and `/webhooks/*` must be reachable from the internet directly; they do not go
  through the sign-in gateway.
- **Incoming calls:** platform staff attach a rented number to a published agent with
  `/platform/voice/lines`.

To confirm with real accounts, because the public documents did not settle them: the `.json` form of
Exotel's connect address, 16-bit little-endian audio on both sides, the override permission in
ElevenLabs, and its webhook signature (taken from its SDK source).

`testing/standins.js` imitates both providers for tests and local runs.

## Sales team and invitations

Platform staff invite salespeople and give them areas. A salesperson keeps the list of businesses they
visit and sends a business a link; accepting it creates that business's account with the accepting
person as owner. The salesperson gets no access to it. Workspace owners invite their own staff the same
way.

- A link works once, for seven days, and only its hash is stored. A newer link to the same business
  replaces the older one. Whoever holds a link can use it, so it should be sent only to its recipient.
- The name typed when accepting is a label for colleagues, not proof of identity.
- A phone number can be on the sales list once.
- A demo account holds a published assistant and invented contacts without phone numbers. Being a demo,
  it can contact nobody.
- Listing a country lets a business be recorded there. It does not permit calling there.

A business can carry a planned next visit (`nextVisitAt`, cleared with `null`). The list also says
when an unused sign-up link ran out (`linkLapsedAt`) and when a business joined (`joinedAt`).

## Plans and payments

Plans have a price, are paid yearly or once, and include a number of call minutes each plan year, also
when permanent. No prices are built in. A subscription copies the plan's terms, so later changes do not
reach it. `/platform/overview` also returns agent minutes for each of the last 30 days, every plan not paid
in full with its totals per currency, and the 50 latest payments; the owner panel
(`Frontend/sales-admin.baalvion.com`) is built on it.

**No money is collected:** platform staff record payments received another way, and a
reference can be used once per business.

- Minutes count finished agent calls with a measured length, each rounded up to a whole minute.
  Hand-dialled, unanswered and failed calls do not count. Incoming agent calls do.
- Extra minutes are shown and valued if a price is set, but nothing is charged or blocked.
- Once calling is released (`VOICE_RELEASED=true`), agent calls to leads need a current plan.
  Incoming calls are not blocked.
- Cancelling keeps recorded payments. Refunds and taxes are not handled.

## Appointments

A calendar is one doctor, room or person who sees one visitor at a time, with an appointment length and
weekly working hours in the workspace's timezone. Owners and managers change calendars; any member books,
moves and closes appointments. Free times are worked out from the hours, minus bookings, closed days and
times already past.

- Two bookings cannot take the same time: booking and moving hold a per-workspace lock.
- Closing a day marks its bookings `needs_new_time`. Nobody is told until someone asks for calls (below).
- A calendar with coming bookings cannot be removed.
- An agent books, moves and cancels only in calendars that have `agentBooks` switched on.

## Knowledge library

Each workspace keeps documents (text, or a comma-separated table). Owners and managers change them; any
member reads and searches. Documents are cut into passages under their headings and searched with
PostgreSQL full-text search (`/knowledge/search?q=`).

- At the start of an agent call, whole documents that are switched on are added to the brief, oldest
  first, up to 12,000 characters. A document that does not fit is left out, never cut.
- The search matches words, with a short list of Hindi, Marathi and Hinglish synonyms. It does not
  understand meaning: a Hindi question will not find an English-only note unless a synonym covers it.
  Meaning-based search needs an embeddings provider, which is not set up.
- PDF and Word files are not read.

## Actions during a call

The voice provider sends `client_tool_call` over the conversation socket and gets `client_tool_result`
back. `node scripts/voice-tools.js` prints the eight tools, which **must be created on the ElevenLabs
agent as client tools that wait for a response**, with the same names. This follows ElevenLabs'
published message format and has been tested only against `testing/standins.js`.

- A request is carried out once per `tool_call_id`, under the workspace lock, and recorded in
  `agent_actions` with exactly what the agent was told.
- Appointments can be seen or changed only under the number on the call. Caller numbers can be faked,
  so treat that as weak proof of identity.
- Limits per call: 60 actions, 3 bookings. A number can hold 6 coming appointments.
- There is no live transfer. A request for a person becomes a message on the Messages page. Only
  urgent ones are emailed, and only when alerts are switched on (below).

## Urgent message emails

An owner gives up to three addresses in Settings. When the assistant takes a message marked urgent,
a round every 20 seconds (`service/alerts.js`) emails them through `@baalvion/email` (Amazon SES).

- Off unless `ALERT_EMAILS_ENABLED=true` and the SES account is configured (see `.env.example`).
  While off, nothing is queued, the assistant tells the caller nobody is alerted, and the screens say so.
- The email names only the business and links to the Messages page. It never carries the caller's
  name, number or words.
- One reminder after 30 minutes if the message is not marked done. One email covers everything due,
  and emails to one business are at least 10 minutes apart.
- Passing faults are retried (2, 4, 8 minutes); after four tries, or 24 hours, it is shown as not sent.
  A sender that stops half way can cause one repeat email.
- Sample accounts send nothing.
- Addresses are not confirmed by their owners, so a mistyped one receives these emails.
- SMS and WhatsApp alerts are not built.

## Calls about a changed appointment

An owner or manager asks the assistant to ring the people waiting for a new time. A round every 20
seconds (`voice/dialler.js`) places the calls that are due. The assistant is told who and which
appointment, never the reason the day was closed.

- The same rules as other calls, asked again just before dialling: recorded agreement (what was said
  at booking; a later "stop" wins), do-not-contact lists, compliance approval for service calls,
  register checks, calling hours, a current plan once released, test numbers only before that.
- The assistant needs a published service or transactional agent that makes calls, and a calendar it
  may book into.
- Unanswered, busy and failed calls are retried by the workspace's retry settings. Someone who was
  spoken to is not rung again; a person takes over. At most 3 such calls run at once per workspace.
- The opening line is fixed per language. **The Hindi and Marathi lines need checking by native
  speakers.**
- Tested against stand-ins only.

## Daily report

`/workspaces/:id/report?day=` counts one day on the workspace's clock from stored calls, appointments and
assistant actions, with questions the library could not answer over the last 7 days, the next day's
bookings and what still needs a person. Nothing is estimated, and the report is not emailed.

## Costs

No provider rates are built in. Platform staff enter each rate with its source and whether it comes
from a signed quote or invoice, group rates into price tiers, and price a call of a given length.
Rates and tiers are retired, not edited.

## Isolation

Every query filters by workspace, and every customer table also has row-level security. RLS is
**ignored for superuser database roles**, so production must connect this service as a
`NOSUPERUSER NOBYPASSRLS` role.
