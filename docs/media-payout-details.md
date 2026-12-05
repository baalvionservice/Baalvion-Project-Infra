# Creator payout details: release notes

Creators enter where they want to be paid (Indian bank, UPI, international bank or PayPal) and,
optionally, a tax ID such as a PAN. Finance staff check each one before money is sent.

## How the details are protected

- Account numbers, UPI IDs, PayPal emails and tax IDs are encrypted (AES-256-GCM) by the API
  before they are stored. The database holds only the sealed text and a masked summary
  ("HDFC Bank •••• 9012").
- Each sealed value is bound to its creator, so it cannot be copied onto another creator's record.
- Ordinary queries never load the sealed columns. Lists, exports and the creator's own screen show
  the masked summary only.
- Seeing the full details needs `finance.approve` and a written reason. Each look is recorded in
  the audit log with that reason.
- Any change by the creator puts the record back to "To check", and the creator is emailed so a
  change they did not make is noticed.
- A check is refused if the creator changed the details after the checker loaded the list.
- Payout batches show how many of their creators have no checked details.

## Before release

1. Migration `036_payout_accounts.sql` (after 035). Rollback: `036_payout_accounts.down.sql`.
2. A new key, different from `MEDIA_UPLOAD_KEY`:
   `openssl rand -hex 32`, saved as `MEDIA_PAYOUT_KEY` in the media env file, with a copy kept
   somewhere safe. If it is lost, every creator must enter their details again.
   Without the key the API runs, but creators see "cannot be saved yet" and Reports shows
   `payout_details: off`.
3. Release the service, admin and web images together.

## Checks after release

1. Reports and system: `payout_details` is `on`.
2. Studio (test creator), Earnings tab: save a UPI ID; it shows masked, "Waiting for our finance team to check".
3. Admin, Payout details: the record shows masked; "Show full details" asks for a reason; the audit
   log has `payout_account.revealed`; "Mark checked" turns it green.
4. Delete the test record afterwards.
