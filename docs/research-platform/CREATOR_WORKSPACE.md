# Creator workspace (research.baalvion.com/workspace)

Built 2 December 2026. Customer-facing planner; separate from the staff-only production module in the admin panel (that one is for the company's own channels and is untouched).

## What it does
- **Workspaces:** each user gets a personal workspace on first visit; team workspaces can be created within plan limits (Free 1 total, Creator 3, Agency 10) with seats per workspace (Free 1, Creator 3, Agency 15) and items per workspace (Free 100, Creator 2,000, Agency 20,000).
- **Planner:** items move idea, scripting, production, review, scheduled, published, archived. Each has type (video, short, post), notes, script, description, tags, checklist, work-due and publish dates, assignee, link to a connected channel, per-platform plans (caption, date, status).
- **Views:** board, calendar (by month), library (ideas, scripts, published videos, templates), report.
- **Templates:** save any item as a template; "use" makes a fresh idea with the checklist unticked, and no dates, approval or publishing details copied.
- **Team:** roles owner, editor, reviewer, viewer. Invite links work once and expire in 7 days. Owner can change roles, remove people, require approval. Anyone can leave.
- **Approvals:** editors ask, reviewers or the owner approve or ask for changes (with a note); editors cannot approve their own work. With "require approval" on, scheduling or publishing is blocked until approved. Editing approved text or the plan removes the approval. Everything is recorded in the item's comment history.
- **Reminders:** overdue, today and next 3 days, for items assigned to you (or unassigned items you made). In-app only: email reminders are not built.
- **Report:** counts from the workspace's own rows (published in period, on-time rate against planned dates, overdue, pipeline, per week) plus real 28-day numbers for the caller's own connected channels. On-time rate shows "n/a" with no planned dates rather than 0%.
- **Privacy:** access is by membership only; non-members get "not found" for every route. Account "download my data" and "delete everything" now cover the planner, the content risk checker (Phase 3) and rights/policy log. Delete removes owned workspaces completely, removes the person from other workspaces, clears their assignments, anonymises their comments and items in others' workspaces. Trial, referral and coupon ledger rows are kept (no content; they stop repeat free access).

## Social platforms: honest status
No platform can be published to or scheduled from here. YouTube upload needs Google's upload permission and app verification; Instagram, Facebook, TikTok, LinkedIn, Pinterest and X each need approved API access and an authorised account connection. None exists. The planner saves captions and dates and the person marks "I posted it" themselves. `GET /planner/platforms` states this per platform and the UI never shows an item as published unless the person says so.

## Not built (and why)
- Email or push reminders (needs mail templates and a scheduler; the existing mailer can be used).
- Real names for team members: members choose a display name when they join; there is no user directory to look up.
- Drag-and-drop board and file attachments (video files, thumbnails): needs storage with scanning; nothing is uploaded here.
- Per-video performance from YouTube: not linked per item yet; only channel-level analytics from connected channels.

Tests: `node --test test/researchPlanner.test.js` (7); `e2e/research-workspace.js` (about 75 checks: privacy, roles, invites, approvals, limits, templates, reminders, report, export, erase; start the service with `RESEARCH_PLANNER_ITEMS=3 TRUST_PROXY_HOPS=2`).
