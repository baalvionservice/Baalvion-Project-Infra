# Baalvion Media: YouTube application pack

Prepared 2026-11-30. Form fields were read from YouTube's own page on that day. Read it again before
sending, because it can change.

- Overview: https://support.google.com/youtube/answer/2737059
- Form ("CSP Intake Form"): https://support.google.com/youtube/contact/partner_intake_form
- Reviewed twice a year, in January and July. Not for music partners.
- No minimum figures are published.

## Answers

Fill every blank from records you can show. Leave nothing estimated.

| Field on the form | Answer |
|---|---|
| Company representative email | ______ (use an address on baalvion.com that a person reads) |
| Legal entity name | Baalvion Industries Private Limited |
| Website | https://media.baalvion.com |
| Name and title | ______ |
| City, country, postal code | ______ (must match company records; see below) |
| Years in business | ______ (company incorporated 11 March 2025) |
| Channel IDs you work with or have committed | ______ (only channels with a signed agreement) |
| Area of focus | ______ |
| Revenue, last 12 months, USD | ______ (match your accounts) |
| Main revenue source | ______ |
| Anyone with Content ID experience? | Yes / No |
| Already have a content owner? | No |
| What you offer that is different | ______ |
| How the rollup tool would help | ______ |
| Value to creators and to YouTube | ______ |
| A YouTube point of contact? | Yes / No, and their email |

## Evidence to hold for each channel

- [ ] Signed agreement, with share and term
- [ ] Ownership proved (code in the channel description) and the date
- [ ] Channel is in the YouTube Partner Program and in good standing
- [ ] Rights records for music and footage the channel relies on
- [ ] Log of claims and strikes and how each was handled
- [ ] Monthly record of work done and money recorded

## Settle before sending

- [ ] The CIN shows Odisha while the site gives a Maharashtra office address. Confirm the registered
      office with your company secretary, and that the company's objects cover media services.
- [ ] A lawyer approves the privacy policy, terms and creator agreement; then remove the draft notice
      and `noIndex` in `app/legal/[slug]/page.tsx`.
- [ ] A person reads the public email address every day.
- [ ] Every service shown as open can really be delivered (`lib/media/service-details.ts`).
- [ ] Team names and network figures added in `lib/media/network.ts`, if they can be proved.

## Content ID

Separate from the network application. It needs exclusive rights to original material, with evidence:
https://support.google.com/youtube/answer/1311402. Managing a channel does not give you those rights.
