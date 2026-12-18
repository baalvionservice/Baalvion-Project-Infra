# GTI: what to build and connect next

Written 2026-12-18. Plain notes for the owner. No keys or passwords are written here, only the names of the variables.

## 1. Where we are

| Part | State |
|---|---|
| Items 1 to 6 (honest screens, "Who are you?", order screen with messages, documents, truck and container requests, customs broker requests and product rules) | Live on trade.baalvion.com. Checked by tests and a fake-backend browser check. Not yet tried by real buyer and seller accounts |
| Payment on an order (seller asks, buyer pays through the central gateway, Razorpay test mode) | Built and tested on the Mac only. Branch `feat/gti-order-payments`, commit 7a00469b3c. Not pushed, not merged, not deployed. Waiting for the owner |
| Maersk connection | Not built. The Maersk form needs a Customer / Price Owner code |
| Ship positions on a map | Not built. AISStream closes on 31 Dec 2026 and gives no new keys |
| Real partners (logistics companies, customs brokers) | None registered, so requests get no prices yet |

## 2. The goal

A flight-booking experience for cargo: type from, to and date, see real sailings with price and days at sea, book in one click, then follow the ship. Container, truck, customs and documents already sit on one order screen. What is missing is the front of it: search and instant booking, and live tracking.

Today the buyer or seller sends a request and waits for partners to answer. That works like email, and it only works when partners are registered.

## 3. Build next, in this order

1. **Search sailings page.** From port, to port, container type, date. Show sailing date, days at sea, shipping line and price. Start with one route, India to Dubai. Needs one working data source first (section 4). We already have 388 real ports loaded.
2. **Book from a sailing.** One click creates the booking with the shipping line and attaches it to the order. Needs booking access from the line or a provider.
3. **Container tracking.** A status page like a flight status, with events from the shipping line. Needs a tracking provider (Terminal49, Vizion or ShipsGo) or Maersk Track and Trace with a customer code.
4. **Ship on a map.** Needs a paid ship position provider.
5. **Payment go-live.** Push, merge and deploy the payment branch after the owner approves. Test mode first.
6. **Partner alerts and a partner list.** Today a request goes to every active logistics company. Partners get no alert. Add an email or message alert and a proper partner directory.
7. **Customs filing link.** A broker's work on the order should connect to the customs filing screens.
8. **More product rules.** UAE import rules for rice and onion rules. Load a rule only when it can be checked against an official page.
9. **Real tests.** The owner tests buyer and seller accounts end to end. Fix what they find.
10. **Safe deploy of backend files.** The backend files for items 3 to 6 were copied by hand into running containers. Rebuild the identity, commerce and trade images with the new code, so a container restart does not bring back old files.

## 4. Connect next (accounts and keys)

Save each key in the credentials folder (`D:\Company Data\Baalvion Industries Pvt Ltd\Credentials`). Tell the assistant only the variable name. Never paste a key in chat. Never accept a password from the owner.

| What | Needed for | Variable names | Notes |
|---|---|---|---|
| Maersk developer account and app | Sailings, price, booking, tracking from Maersk | `MAERSK_API_KEY`, `MAERSK_ENDPOINT` | The form chose "Customer of Maersk" and Ocean Transport. The Details step needs a Customer / Price Owner code. If Baalvion has no Maersk account, write to Maersk sales for one. Without the code, tracking and some booking products will not return data |
| SeaRates Ship Schedules and Logistics Explorer | Sailings from many shipping lines, quotes | to be decided | Subscription from a SeaRates manager. Ask: can we book an exact price through the API? |
| Terminal49 | Container tracking | `TERMINAL49_API_KEY` | Free developer key. They list two different free limits (100 and 10 containers). Ask which is right |
| Datalastic (or VesselFinder, MyShipTracking) | Ship on a map | `DATALASTIC_API_KEY` | Datalastic has a 2-week trial and published credit plans |
| Razorpay keys for site `gti` | Payments | `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` | Start in Test Mode. Save in the admin "Integrations & Keys" page. Point the Razorpay dashboard webhook at the central gateway |
| Trade service settings | Payments | `INTERNAL_SERVICE_SECRET`, `PAYMENT_SERVICE_URL` | Must be set for the trade service before payment goes live |
| `JOURNEY_INTERNAL_SECRET` | Opening an order journey from the order service | `JOURNEY_INTERNAL_SECRET` | Copy it from `/opt/baalvion/stack/.env` on the server into the credentials folder |
| Document storage and scanner | Real file uploads on orders | `DOC_STORAGE_PROVIDER=s3`, `DOC_S3_*`, `DOCUMENT_ENCRYPTION_KEY`, a ClamAV scanner | Uploads are test-only until this exists. The assistant can generate the encryption key, the owner must save it, because losing it makes stored files unreadable |
| Alerts | Downtime and error alerts | `NTFY_TOPIC` | A private topic name |

Prices for all providers were not verified. Most say "contact sales". Get a quote before choosing.

## 5. Owner to-do list

1. Decide: does Baalvion have a Maersk account and customer code? If not, ask the assistant for the email to Maersk sales.
2. Get the free keys: Terminal49 and the Datalastic trial. Contact SeaRates.
3. Test the live site with a buyer account and a seller account. Tell the assistant what breaks.
4. Register real logistics companies and customs brokers (one in India, one in the UAE).
5. Decide the first products and countries, with their official rule sources.
6. Approve or hold the payment branch. Approve any real payment or refund separately.
7. Check old local branches and 14 stashes (about 40 branches show commits not in `main`; many are probably squash-merged). Nothing has been deleted.

## 6. Rules to remember

- Keys live only in the credentials folder, never in the repo, chat, docs, commits or logs.
- Never share a login or password with the assistant.
- No invented figures, no simulated data on screens a trader sees. If a connection is missing, the screen says "Not connected yet".
- Maersk placeholder code in `service/freight/connectors/maerskConnector.js` falls back to a simulator when no key is set. Remove it from anything a trader sees, or label it clearly.
- Local only until the owner says push, merge or deploy. Ask each time.
- Never build web images on the server. Build on the Mac, then copy over.
- Do not recreate the app-commerce, app-trade or app-identity containers.
- Ask before any real payment, and before restoring anything on production.
- Do not promise "book anywhere in the world in seconds" until shipping line and provider accounts are real.

## 7. Open questions

- Join the old `/orders` Razorpay flow with the new seller-asks-for-payment flow, or keep them separate?
- Which sailing data source first: Maersk only, SeaRates, or another provider?
- Holding money until delivery (escrow) and cross-border payouts need Razorpay international approval and a bank or partner agreement. Decide with a lawyer.
- A letter of credit needs a bank partner. Later.
