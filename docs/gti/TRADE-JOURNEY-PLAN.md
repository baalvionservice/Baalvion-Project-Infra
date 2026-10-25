# One connected trade journey — plan

Written 2026-10-13. Facts below were checked in the code and on a local copy; the "to build"
parts are proposals.

## The idea
Today each role has its own screens. A real trade is one story with many people in it. The plan is
**one shared "order journey" page** that every party to an order sees, each with their own next step:

| Step | Who acts | What happens |
|---|---|---|
| 1. Request and offer | Buyer, seller | Quote request -> offers -> a deal |
| 2. Order confirmed | Buyer, seller | The deal becomes an order; payment terms agreed |
| 3. Documents | Seller (+ buyer) | Invoice, packing list, certificate of origin, bill of lading |
| 4. Book transport | Seller or buyer, freight forwarder | Freight quote -> container booking -> shipment on a sailing |
| 5. Customs | Customs broker, customs authority | Export clearance, then import clearance, with the documents attached |
| 6. In transit | Everyone | Live tracking, delays, alerts |
| 7. Delivery and payment | Buyer, bank | Proof of delivery, escrow released, invoice paid |

Each step shows: its state, who must act next, the documents attached, and one clear button for
the person whose turn it is. A seller never has to ask "did the buyer pay?"; a forwarder never has
to ask "are the documents ready?".

## What already exists (checked)
- **Real backend routes for every step:** rfqs, quotations, deals, orders (order-execution service),
  escrows, payments, shipments, containers, carriers/freight (quotes, bookings), bills_of_lading,
  certificates_of_origin, customs_entries, customs_submissions, documents, tracking, insurance.
- **The database already links the steps:** shipments, freight bookings, customs entries,
  bills of lading, containers, documents, escrows, payments, insurance and disputes all carry an
  order or shipment id. Sailing schedules, customs filing through a broker (#765), HS codes and
  sanctions screening (#764) are built.
- **The first link works:** a seller can see a buyer's open quote request across organisations
  (verified with real accounts).

## What is missing
1. **The connected view.** No screen shows one order across all steps. Each module is a separate page.
2. **Cross-party visibility.** Every row belongs to one organisation (tenant isolation), which is
   right for privacy but means a forwarder or customs broker cannot see an order unless they are
   made a party to it. There is no "parties to this order" model yet.
3. **Hand-offs.** Nothing says "documents ready -> tell the forwarder" or "booking confirmed -> start
   customs". Steps do not trigger the next.
4. **Steps backed by nothing real:** settlements, contracts, approvals, letters of credit and trade
   finance are the generic JSON bucket (QA-REPORT H1) and must become real before they sit in a journey.
5. **The other role dashboards** are still in the old style (see below).

## Dashboards: how many
There are **10 role dashboards**, one per organisation type. Two are done.

| Dashboard | Home | State |
|---|---|---|
| Buyer | /buyer/dashboard | **done** |
| Seller | /seller/dashboard | **done** |
| Trade agent | /agent/dashboard | to do |
| Logistics provider | /logistics-shipment/control-tower | to do (needs the container-booking view) |
| Customs authority | /governance/customs | to do |
| Bank | /governance/bank-admin | to do |
| Insurance provider | /insurance | to do |
| Compliance agency | /governance/compliance-admin | to do |
| Regulator | /governance/regulatory | to do |
| Platform owner | /executive/command | to do |

Beyond the 10 homes there are about 225 signed-in screens, of which about 175 still use the old
all-caps style. The journey screens (orders, shipments, booking, customs, documents, payments)
come first; the rest follow.

## Build order
1. **Parties model** (backend, about 2 days): `order_parties(order_id, org_id, role, since)`, with row
   access for each party and tests that a non-party sees nothing. Everything else depends on it.
2. **Journey read endpoint** (about 2 days): `GET /orders/:id/journey` returns the 7 steps with state,
   next actor and linked records, filtered to what the caller may see.
3. **Order journey page** (about 3 days): one page, plain words, works on phone and iPad, a single
   "your next step" button per role.
4. **Hand-offs** (about 3 days): events that move one step to the next and notify the next party
   (documents ready -> forwarder; booking confirmed -> customs; customs cleared -> carrier release;
   delivered -> escrow release).
5. **Replace the unbacked steps** that sit in the journey (settlements, contracts, approvals).
6. **The other 8 dashboards**, each reading from the journey so they stay consistent.

## Decisions I need from you
1. **Who is a party to an order?** My proposal: buyer, seller, the forwarder holding the booking,
   the customs broker on the entry, the buyer's and seller's banks, and the insurer.
2. **What may a forwarder or customs broker see?** My proposal: only that order's logistics and
   documents, never price or payment terms.
3. **Real forwarders and brokers:** can we onboard them as organisations on the platform, or is the
   first release "seller books through a partner" with the platform tracking it?
4. **Which corridor first** for the pilot journey (I suggested India <-> UAE).
