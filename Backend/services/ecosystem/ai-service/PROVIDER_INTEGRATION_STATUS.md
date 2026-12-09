# Provider integration status

Last updated 2026-11-30. **No provider is production verified.** A provider is production verified
only after an authorised real API call succeeds; no credentials exist on this machine yet.

| Provider | Adapter | Models | Tested against stand-ins | Real API test | Credentials | Serve customers: app / API |
|---|---|---|---|---|---|---|
| fal.ai | `providers/fal.js` | 16 | yes | **not run** | missing | off / off |
| Replicate | `providers/replicate.js` | 3 | yes | **not run** | missing | off / off |
| Runware | `providers/runware.js` | 5 | yes | **not run** | missing | off / off |
| OpenAI | `providers/openai.js` | 6 | yes | **not run** | missing | off / off |
| Google AI | `providers/google.js` | 7 | yes | **not run** | missing | off / off |
| Runway | `providers/runway.js` | 4 | yes | **not run** | missing | off / off |
| Stability AI | `providers/stability.js` | 8 | yes | **not run** | missing | off / off |
| Black Forest Labs | `providers/bfl.js` | 3 | yes | **not run** | missing | off / off |
| ElevenLabs | `providers/elevenlabs.js` | 5 | yes | **not run** | missing | off / off |
| Anthropic | `providers/anthropic.js` | 1 | yes | **not run** | missing | off / off |
| Meshy | `providers/meshy.js` | 1 | yes | **not run** | missing | off / off |
| Deepgram | `providers/deepgram.js` | 2 | yes | **not run** | missing | off / off |

## The six added on 2026-11-30

Written from each company's documentation as read that day. **Their terms have not been read**, so
nothing here says they allow reselling. Things the documentation did not settle, to check on the
first real run:

- **OpenAI:** no price per image is published (billing is per token; the real cost is recorded from
  the reply). Image editing sends the picture as an inline link, which the reference does not
  clearly allow. Sora video and the speech voices are being shut down and are not built.
- **Google AI:** Imagen and Veo are shut down in this API; images, video and speech use the Gemini
  models. Image prices are from a summarised pricing page. No price found for video. A long video
  could exceed the 180 second limit.
- **Runway:** only one result host is shown in the documentation; if a run is refused for its
  download address, add it to `RUNWAY_OUTPUT_HOSTS`. Inline input images are limited to about
  3.3 MB, and links to private storage may be rejected, so image-to-video needs a real check.
- **Stability AI:** input images are limited to 9 MB here.
- **Black Forest Labs:** prices come from release notes, not the pricing table.
- **ElevenLabs:** only one default voice id is documented; add others from the account.

## Writing models and three more providers (2026-11-30)

Terms not read for any of these.

- **Writing models** (Claude Opus 5.5, GPT-6.1 Sol, GPT-6 Luna, Gemini 3.8 Flash, Gemini 3.1
  Flash-Lite): priced per token from each company's pricing page. The quote assumes the longest
  reply allowed; the charge uses what was counted. Gemini 3.8 Flash's price doubles on 1 January
  2027 and must be updated in Admin -> Models. Claude requests use the official SDK with the
  server-side refusal fallback.
- **Meshy:** no dollar price per credit is published. The download host is assumed
  (`assets.meshy.ai`); add others with `MESHY_OUTPUT_HOSTS`.
- **Deepgram:** only one voice id is documented. No per-minute price found for pre-recorded
  speech to text.
- **Not added:** Luma (its documentation says it is out of date) and Ideogram (the endpoint
  documented is marked legacy).

## Read this before enabling anyone: the terms

These are short quotations of the providers' terms as read on 2026-11-29, **not legal advice**.
None of the three clearly permits a gateway that resells their models through your own API.

- **fal.ai** ([terms](https://fal.ai/terms), updated 8 Sep 2026). 4(b) allows end users to access
  the services through your own "Customer Solution" via the API. The same terms say "Client will
  not expose any of the Services APIs directly to any End Users", 6(e)(xii) bars "resell …
  Customer's rights", and 6(e)(vi) bars building "a similar product or competitive product".
  Pass-through: end users must be 18+ and bound by terms at least as protective.
- **Replicate** ([terms](https://replicate.com/terms), 1 Apr 2026). 2.7(c)(iii) bars making the
  services "available to any person", including as software-as-a-service. No clause was found
  that permits serving your own customers. Third-party model terms (e.g. FLUX) add conditions and
  require end users to be informed.
- **Runware** ([terms](https://runware.ai/terms), 29 Sep 2026). Prohibits to "resell or provide the
  Services on a standalone basis (e.g. as a competing API/service) without Runware's written
  permission".

There are three permissions per provider, all off on a new install: **internal testing** (staff
runs, billed to us), **web app** and **developer API**. A model also needs its licence marked
`permitted` (Admin -> Models) before any customer can use it. Every change is kept in
`ai.provider_authorizations` with its basis and restrictions, and shown under Permission history.

**What to do:** ask each provider in writing whether you may offer their models to your customers
(a) in your web app and (b) through your developer API, and have a lawyer read the answer. Record
it in Admin -> Providers when you allow a channel; the platform refuses to turn a channel on
without that note, and records who did it.

Suggested wording: *"Baalvion Industries Private Limited runs ai.baalvion.com, where customers
generate media in our web app and through our own API using credits they buy from us. We would call
your API server-side with our key; customers never receive it. Please confirm in writing that this
is permitted for (a) our web app and (b) our developer API, or tell us which partner or reseller
agreement covers it."*

## What each integration does

| Operation | fal.ai | Replicate | Runware |
|---|---|---|---|
| Submit (asynchronous) | queue API | official-model predictions, `Prefer: wait=1` | `deliveryMethod: async` |
| Status / result | status and response URLs | prediction URL | `getResponse` |
| Cancel | yes | yes | not offered by Runware |
| Webhook | ED25519 signature | HMAC-SHA256 signature | per-job token in the URL (Runware signs nothing) |
| Output download | `*.fal.media` | `*.replicate.delivery`, with token | `im/vm/am.runware.ai` |
| Real cost per request | billing API (needs billing key) | not reported | returned with the result |
| Balance | billing API | not available | account API |
| Connection test | pricing API | account endpoint | account endpoint |

## Open points to settle with the first real call

- fal: its docs and OpenAPI schemas disagree on status URL form; we use the URLs it returns.
- Replicate: exact enum values for FLUX parameters (only names were published in what we read),
  and whether `safety_tolerance` takes a number or text.
- Runware: the `safety` field is documented on the FLUX1.1 pro schema; confirm schnell and dev
  accept it. Confirm data-URI inputs work for local storage (S3 uses presigned URLs).
- Runware output hosts come from example responses, not a stated list.

## How to verify a provider

1. Put its key in `.env` (`FAL_KEY`, `FAL_BILLING_KEY`, `REPLICATE_API_TOKEN`, `RUNWARE_API_KEY`)
   or save it in Admin -> Providers (stored encrypted).
2. `node scripts/provider-check.js` — connection and balance (free).
3. Admin -> Providers: switch on **Internal testing** for that provider.
4. `node scripts/provider-check.js --generate flux-schnell-runware` — one real generation (costs
   money; worker must be running). Models that take a file are tested from Admin -> Models.
5. Check the output, the cost shown, and fill in the table above.

## Not integrated

OpenAI, Google (Gemini), Runway, Stability AI, Black Forest Labs and ElevenLabs have **not been
evaluated**: no documentation, pricing or terms review, no adapter, no models. They are not listed
in the product.
