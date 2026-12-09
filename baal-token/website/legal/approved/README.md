# Lawyer-approved legal pages

Put **final, counsel-approved** text here and it is published on the website at the next build and deploy. Nothing else is published from this folder: a file that is not complete makes the build fail, so a draft can never go live by accident.

## File names (one file per page)

| File                          | Published at                |
| ----------------------------- | --------------------------- |
| `privacy.md`                  | `/privacy`                  |
| `terms.md`                    | `/terms`                    |
| `restricted-jurisdictions.md` | `/restricted-jurisdictions` |
| `issuer.md`                   | `/issuer`                   |

## Format

```
---
title: Privacy Policy
approved-by: Name of the lawyer or firm
approved-on: 2026-10-12
---
# Privacy Policy
...the final text in Markdown...
```

The build refuses the file if `title`, `approved-by` or `approved-on` is missing, if the date is not `YYYY-MM-DD`, or if the text still contains `[[LAWYER` or the word DRAFT. The page shows "Approved by ... on ..." and the `/legal` page and footer link to it. Starting points (drafts, not approved): `docs/legal/drafts/`.
