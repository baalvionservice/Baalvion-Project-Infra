# The master directive, line by line

State on 2026-11-30, branch `feat/ai-admin-ops-and-launch`. Local only: not pushed, not deployed.

- **Works** — runs today with no outside account; covered by tests, most also clicked through in a
  real browser with a real sign-in.
- **Untried** — built and tested against stand-ins only. No real call has been made.
- **Needs you** — waiting on an account, a key, an approval or a decision.
- **Missing** — not built.

## Part 2: multi-provider gateway

| Asked for | State | Note |
|---|---|---|
| fal, Runware, Replicate, OpenAI, Google AI, Runway, Stability AI, Black Forest Labs, ElevenLabs | Untried | |
| Other valuable providers | Untried | Added Anthropic (writing), Meshy (3D), Deepgram (speech). Name any others you want |
| Central management, adapters, registry, one API, comparison | Works | 12 providers, 61 models listed |
| Health monitoring, routing, error handling, fallback, usage and cost tracking | Works | Figures stay empty until real runs |
| Verified model pricing | Needs you | Listed prices only. Several have no published per-item price and need one set after a test |
| Add providers without rebuilding | Works | A new model is a row; a new provider is one adapter file |
| Never expose provider keys | Works | |

## Part 3: intelligent engine

| Asked for | State | Note |
|---|---|---|
| Auto, best quality, lowest cost, budget, preferences, reasons | Works | |
| Speed and reliability in the choice | Untried | Used only once real runs have measured them |
| Recommendations validated with real data and benchmarks | Missing | No data yet. Quality is ranked by catalogue tier and says so |
| Fallback without double billing | Works | |

## Part 4: wallet, billing, developer API

| Asked for | State | Note |
|---|---|---|
| Accounts, wallet, ledger, history, receipts, billing details, spend | Works | |
| API keys, hashing, permissions, spending limits, rate limits, idempotency, refunds | Works | Permissions and monthly limits added |
| One key for every model; webhooks; documentation; SDKs | Works | JavaScript and Python files; not published to npm or PyPI |
| Razorpay packs and subscriptions | Untried | |
| International payments | Untried | PayPal, one-off packs in US dollars. No dollar subscriptions |
| Sign in with Google | Needs you | Built through the gateway; needs Google keys |

## Part 5: studio

| Asked for | State | Note |
|---|---|---|
| Image, video, audio, music, voice, speech to text, 3D generation | Untried | |
| Image editing, upscaling, background removal, inpainting with mask painter | Untried | The painter works |
| AI video editing models | Missing | None registered. Cutting clips and extracting sound work |
| Product photography, adverts, social content | Untried | Through templates and workflows |
| Prompt help, uploads, history, earlier prompts, projects, templates, batch, estimates, download | Works | Prompt help needs a writing model |
| 3D preview | Works | |

## Part 6: social

| Asked for | State | Note |
|---|---|---|
| Instagram, Facebook Pages, YouTube, TikTok, LinkedIn, X, Pinterest sign-in | Needs you | Built; each platform must give you an app and approve it |
| Publish now, schedule, queues, retry, validation, status | Untried | Publishing by hand works today |
| Several accounts at once | Untried | One account per platform per post. A second account on the same platform needs a copy of the post |
| Analytics | Untried | Only what each platform returns. LinkedIn gives none |
| Library, folders, previews, drafts, reuse, editing, calendar | Works | |
| Captions, titles, descriptions, hashtags, variations, translation, brand copy | Untried | Needs a writing model |
| Thumbnails | Untried | Headline text and image models; no one-button thumbnail maker |

TikTok was **not** built from TikTok's own pages: they refused automated reading.

## Part 7: brands

| Asked for | State |
|---|---|
| Name, logo, colours, voice, language, descriptions, prompts, templates, accounts, preferences; used when generating | Works |

## Part 8: workflows

| Asked for | State | Note |
|---|---|---|
| Visual builder, save, reuse, configure, monitor, retry, costs, templates | Works | |
| Conditions and schedules | Works | |
| Product photo to scheduled post (your first example) | Untried | AI steps need providers |
| Long video to clips and captions (your second example) | Untried | Clips are spread evenly or timed by hand; highlights are not detected automatically, and captions are not burned into the video |

## Part 9: business

| Asked for | State | Note |
|---|---|---|
| Teams, members, roles, shared projects, budgets, limits, central billing, audit, reports, isolation | Works | |
| Enterprise API access | Works | Inviting and removing members is on screen only |
| Single sign-on | Missing | |

## Part 10: competitors

Done as desk research: [COMPETITIVE_ANALYSIS.md](COMPETITIVE_ANALYSIS.md). Which edge to build the
business on still needs your choice and real customers.

## Part 11: admin

| Asked for | State |
|---|---|
| Providers, models, pricing, permissions, customers, subscriptions, packs, API keys, social platforms, publishing activity, workflows, revenue, cost, margin, refunds, failed jobs, health, audit, reports by customer, provider, model and product | Works |

Dollar sales are listed under Payments but are not added into the rupee totals.

## Part 12: compliance and security

| Asked for | State | Note |
|---|---|---|
| Three permissions per provider, off by default, written authorisation recorded | Works | Social platforms follow the same pattern |
| Encrypted keys and tokens, isolation, uploads, signed links, rate limits, webhook checks, audit | Works | |
| Content check | Untried | OpenAI's free check; off until switched on |
| Malware scanning | Needs you | Hook built; no scanner running |
| Read each provider's and platform's terms | Needs you | Only fal, Replicate and Runware were read |
| Backup and recovery | Works | Scripts, rehearsed on the laptop; not scheduled on a server |
| Penetration test, legal review | Needs you | |

## Part 13 and 14: production

| Asked for | State | Note |
|---|---|---|
| Docker, migrations, storage, SSL example, logs, health checks, worker check, deploy and rollback guide | Untried | Images **not rebuilt** since these changes |
| Monitoring and alerts on a server | Missing | `scripts/check.js` is ready for a cron or monitor |
| Load testing with real work | Missing | Needs providers and a server |
| Staging, private beta, public launch | Needs you | |

## Rules in part 15

No provider pricing or permission was invented, no key is shown, no paid call was made, nothing is
served to customers without a recorded permission, nothing was pushed or deployed.

## Not in the directive, and not built

Referrals, a blog, languages other than English, and public marketing pages describing the newer
features.
