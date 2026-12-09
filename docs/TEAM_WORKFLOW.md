# How we work in this repository (one repo, many people)

One GitHub repository: `baalvionservice/Baalvion-Project-Infra`. One working folder on a PC: `Baalvion-Project-Infra`, with `Frontend/` (every website) and `Backend/` (every server). No second copies of the repo.

## Adding a person
GitHub → repository **Settings → Collaborators → Add people** → choose **Write** (can push branches and open pull requests). Give **Admin** only to owners. Anyone you add can see everything in the repo, so never commit keys or passwords (see Secrets).

## Every change, the same way
1. `git checkout main && git pull`
2. New branch: `feat/<what>`, `fix/<what>` or `docs/<what>`.
3. Small commits with a message like `feat(research-site): short description` (the repo checks this format).
4. `git push -u origin <branch>` then open a pull request into `main` (`gh pr create` or the GitHub page).
5. Another person reads it (or the owner, if you work alone), then **Merge pull request**. Branches delete themselves after merging.
6. Never push straight to `main`. (GitHub cannot enforce this on a private repo on the free plan, so it is a habit, not a lock. Upgrading to GitHub Team or making an organization enables real branch protection.)

Two people working at once: keep branches short-lived and pull `main` often. If both touch the same file, the second person to merge resolves the conflict on their own branch.

## Where things live
- A website: `Frontend/<site>/`. A server: `Backend/services/<group>/<service>/` (migrations in its `migrations/`).
- Shared packages: `Backend/packages/`. The list of sites, their domains and payment rails: `Backend/packages/sites/src/registry.ts`.
- Deployment files: `deploy/`. Research platform notes, release record and launch checklist: `docs/research-platform/`.

## Secrets
Never in the repo. Keys and passwords live outside it: the owner's credentials folder, the server's env files, or the admin.baalvion.com vault (CMS → Integrations & Keys). The repo has secret scanning rules; a leaked key must be rotated, not just deleted from git.

## Checks before a pull request
- Backend service: `node --test test/` in the service folder (and its `e2e/` scripts if you changed routes).
- A website: `npx tsc --noEmit` in its folder.
- Note: GitHub's automatic checks are currently not running because of an account billing problem. Until that is fixed, run the checks above yourself and say so in the pull request.

## Releasing to the server
Only the owner, or someone they authorise, releases. The method (build here, copy images, tag a rollback, roll one service at a time, check, record) is in `deploy/baalvion-media/README.md` and the research example in `docs/research-platform/RELEASE_PLAN.md` section 7. Database changes only add tables or columns, are tested on a copy first, and are applied once.
