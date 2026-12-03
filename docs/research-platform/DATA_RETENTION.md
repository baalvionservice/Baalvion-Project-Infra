# Data retention: every table of the research product

Prepared 2026-12-02. Source column: **YT-public** = fetched from the YouTube Data API without the creator's login; **YT-auth** = from the creator's own account via OAuth; **User** = typed or created by the user; **Derived** = computed by us from YouTube data; **System** = ours. YouTube rule = "refresh or delete within 30 days; statistics up to 36 months only after Google approves our use case" (see `YOUTUBE_POLICY_AND_QUOTA.md`). The job is `service/researchRetention.js`, run every 6 hours when `RESEARCH_AUTO=true`.

## A. Tables that hold YouTube data (retention enforced by the job)

| Table | Data | Source | Before 2026-12-02 | Now (default) | If Google approves statistics | Action |
|---|---|---|---|---|---|---|
| `media_research_channels` | channel id, title, handle, country | YT-public | kept forever, never refreshed | refreshed with each daily snapshot; if not refreshed for 30 days: deleted when nobody tracks it, otherwise title/handle/country masked | same (text is never extended) | Job + refresh added |
| `media_research_snapshots` | subscribers, views, video count; `recent` = last 50 videos with titles, tags, counts | YT-public | kept forever | `recent` (titles, tags) emptied after 30 days; whole row deleted after 30 days | rows kept up to 36 months, `recent` still emptied after 30 days | Job added |
| `media_research_scans` | staff niche scans: counts plus `top` list of video titles | YT-public | kept forever | `top` emptied after 30 days; row deleted after 30 days | row kept up to 36 months | Job added |
| `media_research_explores` | cached explorer and trending results (full result JSON with titles) | YT-public | deleted after 30 days (already) | deleted after 30 days | unchanged | Existing purge plus job |
| `media_research_saved_checks` | score, small wins, median views per check | Derived from YT-public | kept forever | deleted after 30 days | up to 36 months | Job added |
| `media_research_rank_checks` | daily search position | Derived from YT-public | kept forever | deleted after 30 days | up to 36 months | Job added |
| `media_research_rank_tracks` | keyword, target id, `target_label` (title from YouTube) | User plus YT-public text | label never refreshed | label refreshed whenever the target is seen in a check; masked to the id after 30 days without refresh | same | Job and refresh added |
| `media_research_connections` | channel id, title, encrypted refresh token, scopes, last sync | YT-auth | kept until disconnect | same, plus deleted (token revoked best-effort) if no successful sync for 30 days | same | Job added |
| `media_research_connection_days` | daily views, watch minutes, subs gained and lost, revenue | YT-auth | kept forever | deleted after 30 days | up to 36 months | Job added |
| `media_research_user_tracks` | which user follows which channel | User | until removed | unchanged (the follow stays; channel text may be masked) | unchanged | None |

## B. Tables with user-entered or system data (no YouTube rule applies)

| Table | Data | Source | Retention | Notes |
|---|---|---|---|---|
| `media_research_saved` | saved keywords (text, country, language) | User | until user deletes | |
| `media_research_projects`, `_project_items` | projects and links to channels, keywords, workspaces | User | until deleted | |
| `media_research_reports` | report layouts (no data) | User | until deleted | Widgets read live data at view time |
| `media_research_shares` | share link hash, expiry | System | until revoked or expired; user erase deletes | |
| `media_research_feedback` | feedback messages | User | **no deletion rule today** | Needs a stated retention (owner/lawyer) |
| `media_research_profiles` | role, experience, focus, channel name | User | until erased | |
| `media_research_ai_usage` | AI credits used per feature | System | until erased | No prompt text stored (to confirm in review) |
| `media_research_risk_reports` | title, word count, fingerprint, findings | User/derived | until erased | Text itself not stored |
| `media_research_policy_events`, `_rights` | policy and rights records | User | until erased | |
| `media_research_workspaces`, `_members`, `_invites`, `_content`, `_comments`, `_blocks` | planner items and collaboration | User | until erased | |
| `media_research_business`, `_deals`, `_invoices`, `_payments`, `_kits`, `_kit_enquiries` | creator business records and public media-kit enquiries | User and third parties | until erased | Enquirers' emails are personal data of third parties; retention to be stated |
| `media_research_extension_codes`, `_tokens` | one-time codes; hashed device tokens | System | codes expire; tokens until removed or erased | |
| `media_research_waitlist` | email, plan asked | User | until emailed or removed | |
| `media_research_settings`, `_niches`, `_quota` | configuration, staff niche list, daily unit counter | System | indefinite | No personal data |

## C. Billing and compliance records (kept after erase, by design)

| Table | Data | Retention |
|---|---|---|
| `media_research_plans`, `_plan_prices` | catalog | indefinite, no personal data |
| `media_research_subscriptions`, `_subscription_payments`, `_billing_events`, `_grants` | subscription and payment references | **As long as the law requires accounting records. The period is not stated anywhere yet: owner and lawyer must decide.** |
| `media_research_coupons`, `_coupon_redemptions`, `_referral_codes`, `_referrals`, `_trial_claims` | promotions and trial abuse prevention (trial claims include a hashed IP) | Same open question; the privacy page does not yet name them individually |

## D. Open items needing a human decision

1. Retention periods for feedback, media-kit enquiries and billing records.
2. Whether to apply to Google for the 36-month statistics exception (then set `RESEARCH_DERIVED_METRICS_APPROVED=true` **only after** written approval, and update the privacy page text).
3. Confirm with Google, on the live policy pages, the deletion deadline after a user's own deletion request (7 or 30 days); we plan to 7.

## Access applications (waiting list)

`brand.media_research_access`: name, country, subject, short description, social profile links, follower and view figures, status and the team's note. Kept until the person uses "Delete my application" or "Delete everything", and included in "Download my data". YouTube subscriber counts in it are read from the YouTube Data API at the time of applying.
