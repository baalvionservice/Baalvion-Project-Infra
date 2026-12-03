# Creating the first dedicated support employee

Who does this: a platform administrator — an account whose **platform role is `platform_admin`**.
Do it on **staging first**. Nothing here has been run on production.

## Before you start

1. **The database is migrated** ([runbook](MIGRATION_RUNBOOK.md)). Until then the desk answers 503.
2. **Your own account has the platform role.** `super_admin`, `admin` or `owner` are **not**
   enough: you will see "You are not on the support desk". The platform role lives in
   `auth.users.platform_role`; it is granted deliberately by whoever administers the database, as
   described at the end of
   `Backend/services/identity/auth-service/migrations/006_user_platform_role.sql`. Grant it only to
   vetted platform operators — it also lifts tenant isolation elsewhere on the platform. After the
   grant, sign out and in again so your token carries it.

   If someone should run the desk **without** platform-wide power, make them a support
   **manager** (a platform admin does this once, with the sites they cover).

A support employee is an ordinary Baalvion account (login, sessions, MFA — all auth-service)
plus a **desk role and brand scope** that you grant. They do not need, and must not be given,
any platform-admin or organisation-admin role.

## What you need decided first

| Decision | Why |
|---|---|
| The person's work email | The account identity. Use a company address, not a personal one |
| Their role | Start the very first person as **agent** (or **lead** if they will run the desk). Only a platform admin can later create a **manager** |
| Which site(s) they cover | One or more sites, or "all sites" (platform admin only). No sites = they see nothing |
| Who their escalation contact is | Fill in the handbook's placeholders |

## Step 1 — Create their account

Use the existing staff invitation flow (it creates the account through auth-service, so the
password is hashed correctly and MFA setup is available):

1. Console → **Staff → Invitations → Send invitation**.
2. Email = their work email. **Role = `member`.**
   **Do not choose `admin`, `owner` or `super_admin`** — those are console powers, not support
   powers, and are not needed for the desk.
3. They open the emailed link, set a password, and the account is created and attached to the
   staff organisation.

(Invitation acceptance depends on `AUTH_SERVICE_URL` and working outbound mail. If mail is not
configured on staging you can register the account through the normal auth sign-up instead; the
next step only needs the account to exist.)

## Step 2 — Grant desk access

Console → **Support → Team → Grant access**:

* Account email = the same address. Role = `agent` (or `lead`). Sites = tick their site(s).
* Save. It takes effect on their next request; they do not need to sign out.

Or by API (as a platform admin; replace the placeholders):

```bash
curl -X POST "<ADMIN_API>/v1/support/agents" \
  -H "Authorization: Bearer <your token>" -H "Content-Type: application/json" \
  -d '{"email":"<their email>","role":"support_agent","siteIds":["<site id>"]}'
```

`404 No account exists for that person` means Step 1 is not finished. `403` on a manager grant
means you are not a platform admin.

## Step 3 — Have them secure the account

From the staff onboarding checklist: enable MFA and review the security training item. The
desk does not enforce MFA itself — it relies on auth-service. Whether MFA is *mandatory* for
support staff is a policy decision for you.

## Step 4 — Verify (as them, ideally in a private window)

| Check | Expected |
|---|---|
| Sign in to the console → **Support** | The desk opens. Header shows their role and "1 site" |
| The site picker / ticket list | Only their site's tickets |
| Ask a platform admin to create a ticket on a **different** site, then search for its number | Not found |
| Try **Team** / **Sites** tabs as an agent | Not shown |
| Try **Reports** | Own site(s) only |
| Open any ticket → **History** | A "Viewed" entry with their name appears |

If they see "You are not on the support desk", Step 2 did not save, or they are suspended.
If the whole desk is empty on production but works on staging, see README external dependency #5.

Known gap to confirm on staging: the console's dashboard and some other sections show empty
widgets to anyone below the admin tier (noted in `lib/authz/backendGates.ts`). The Support
section itself was opened to any signed-in user precisely so this does not block support staff.

## Changing or removing access

* **Change role/sites:** Grant access again for the same email with the new values.
* **Suspend (leave, investigation):** Team → Suspend. Effect is immediate on their next
  request, and their open tickets are returned to the queue (unassigned).
* **Reactivate:** Team → Reactivate.
* **Offboarding:** Suspend on the desk **and** disable the account in the console (Users) —
  the desk role does not disable the login, and the login does not remove the desk role.
  Their past actions stay in the ticket history under their id.

Nobody can change their own access. A manager can only change people below them on sites the
manager also holds.
