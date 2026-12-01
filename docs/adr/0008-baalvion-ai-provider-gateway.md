# ADR-0008: Baalvion AI multi-provider gateway

- **Status:** Accepted
- **Date:** 2026-11-29
- **Deciders:** Platform owner
- **Tags:** ai-service, providers, billing

## Context

Baalvion AI must serve models from several independent providers through one API and one credit
wallet, let administrators change models without a release, and keep providers replaceable.
Providers differ in request format, pricing, cost reporting, cancellation and webhooks, and their
terms restrict reselling.

## Decision

- **Models and providers are data** (`ai.providers`, `ai.models`); **adapters are code**. A model
  record holds its parameter form, a declarative input and output map and its price. A new model on
  a supported provider needs no release.
- **A family** groups the same model across providers. Routing only considers members that are
  available on the caller's channel and accept the caller's settings.
- **Three gates before a customer can use a model:** contractual permission for the channel (web
  app, developer API), recorded with its basis; a successful real generation (verification); and
  the ordinary switches (on, priced, credentials).
- **Money safety over availability:** a job is retried or moved to another provider only when the
  first provider certainly did not accept it. A timeout refunds the customer and is never resent.
- **Postgres stays the job queue** (`FOR UPDATE SKIP LOCKED` with leases). It is durable and already
  transactional with the wallet; a second queue in Redis would add a failure mode without a need.
  Redis is used only to share API-key rate limits between replicas.
- **Credits are priced from the registry**, not from the provider's invoice, so the customer's quote
  is stable; the provider's billed cost is stored separately where reported.

## Alternatives Considered

- **Models in code** (the first version): type-safe, but every price or model change is a release.
- **A table per concept** (`ai_model_capabilities`, `provider_usage`, `api_requests`): capabilities
  live on the model record as JSON; usage is derived from jobs; API requests already live in
  `ai.api_usage`. Separate tables would duplicate data that can disagree.
- **Cheapest-provider by default:** listed prices are estimates and speed data does not exist yet;
  default is an explicit priority until there is evidence.

## Consequences

### Positive
- Adding a provider is one adapter file plus a row; adding a model is a form.
- A provider can be switched off, or its permission withdrawn, without a deploy.

### Negative / Trade-offs
- A wrong input map is only caught by the verification run, which costs a real call.
- Equivalent models on different providers can differ in settings and output.
- The circuit breaker and per-provider concurrency are per database, which is sufficient for one
  region; multi-region would need more.

### Follow-ups
- Written permission from each provider; see `ai-service/PROVIDER_INTEGRATION_STATUS.md`.
- Evaluate priority 2 and 3 providers only after the first three are verified.
