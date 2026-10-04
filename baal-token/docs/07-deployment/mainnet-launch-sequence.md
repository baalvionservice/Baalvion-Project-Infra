# Mainnet launch sequence (draft)

**Draft for review. Not approved, not executable from this repository.** Nothing here is done; this package has no signer and no mainnet capability, by design (ADR-005). Every step marked HUMAN is signed by people on hardware wallets, outside CI, and each needs the founder's explicit go-ahead at that time. Event definitions follow [ADR-010](../01-architecture/adr/ADR-010-tge-definition-and-event-separation.md); upgrade policy follows [ADR-014](../01-architecture/adr/ADR-014-vesting-program-upgrade-authority.md) (recommended, not yet accepted).

## Phase A: before any mainnet transaction (all must be true)

| #   | Condition                                                                                                                                 | Evidence                                    | Owner             |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------- | ----------------- |
| A1  | All 14 conditions in `token/vesting-program-gate.json` are `met` with evidence                                                            | gate file + audit report                    | founder / auditor |
| A2  | Independent audit of the exact commit, no open high or critical finding                                                                   | signed report naming commit and binary hash | auditor           |
| A3  | Second Devnet rehearsal by another operator, plus a rehearsal using the real treasury product as the creation authority (see open item 1) | records in `docs/07-deployment/`            | second operator   |
| A4  | Counsel approval, entity to mint and hold decided, trademark search done                                                                  | written sign-off                            | counsel           |
| A5  | 3-of-5 treasury formed, at least three independent signers, hardware wallets, recovery tested on Devnet                                   | signer policy checklist                     | founder           |
| A6  | Beneficiary custody decided for the founder schedule (who can claim, how keys are recovered)                                              | recorded decision                           | founder           |
| A7  | Metadata decision (ADR-011/012) and the final logo and image published at a stable URL                                                    | recorded decision                           | founder           |
| A8  | Remaining six allocation schedules defined, or a recorded decision that those allocations stay in the treasury unscheduled                | `token/allocation.json`                     | founder           |

## Phase B: preparation (no mainnet transaction yet)

1. Generate the production mint keypair and the multisig on hardware wallets (HUMAN). Record only public addresses.
2. Build the production vesting binary with `BAAL_VESTING_MINT_HEX` = the real mint and `BAAL_VESTING_AUTHORITY_HEX` = the treasury signing address. Two independent operators build and compare SHA-256 hashes. Search the binary for both constants and for nothing key-like.
3. Archive the exact artifact and hash for the audit record.
4. Freeze the commit. Any source change restarts A2.

## Phase C: token generation (TGE part 1, HUMAN, mainnet)

Verify the RPC genesis hash is mainnet-beta before each signing session.

1. Create the mint (classic SPL, 9 decimals, no freeze authority).
2. Create the treasury's token account; mint exactly 1,000,000,000 BAAL once.
3. Attach metadata (name, symbol, image) per ADR-012; decide update-authority handling and record it.
4. Revoke the mint authority. Verify from two independent RPC providers: supply, mint authority none, freeze authority none, decimals 9.
5. Do not announce anything yet.

## Phase D: vesting and allocation (TGE part 2, HUMAN, mainnet)

1. Deploy the production binary as final (upgrade authority removed, ADR-014 option A). Read the program-data account from two RPC providers: authority empty. Compare deployed bytes with the audited build hash. Only now may the program be called "immutable", and only about the program.
2. Create the founder schedule from the treasury creation authority. Check the vault holds exactly 150,000,000 BAAL and the schedule shows the approved cliff and end.
3. Create schedules for any other allocation that has an approved vesting rule; move unscheduled allocations to their approved wallets.
4. Run `Inspect` on every schedule; record the values.
5. Publish the verification page: mint, program id, schedule addresses, how to check authorities. TGE is complete only when ADR-010's prerequisites are true.

## Phase E: public announcement (HUMAN)

Publish the mint address on the official site and accounts, from accounts that were set up and secured before the announcement. Update the website from PRE-LAUNCH to the true state; remove each "does not exist" statement only when it is no longer true. No price, no listing claim.

## Phase F: liquidity and trading (separate events, HUMAN)

1. Counsel confirms the pool plan. Fund a pool from the 10% liquidity allocation on the chosen Solana DEX; record the pool address, amounts, and who holds the LP position and for how long. State openly whether liquidity is locked and how.
2. Trading is open only once the pool exists; do not describe it earlier.
3. DEX Screener and GeckoTerminal index the pool after the first trade; submit GeckoTerminal token info.

## Phase G: tracker listings (after trading exists)

Submit to CoinGecko, CoinMarketCap, CoinCodex, CoinPaprika and CryptoRank using [discovery-eligibility.md](../10-roadmap/discovery-eligibility.md), re-reading each platform's live rules first. Add a dedicated BAAL X account and logo before submitting.

## Open items before this can be approved

1. **Multisig as creation authority is untested.** The program requires the creation authority to sign. A Squads-style multisig signs through a program-derived address, which should work, but nothing has proved it. Rehearse on Devnet with the real product before Phase B.
2. **Beneficiary custody** (A6): the founder's schedule pays the beneficiary named at creation, and that choice is permanent.
3. **Cliff-scale tests**: validator tests with a warped clock for the 12-month cliff and the full 36-month window, and leap-day vectors.
4. **Fees and funds**: SOL for deployment (about 0.5 SOL for rent at this program size, to be confirmed on the day) and for pool seeding.
5. **Incident plan**: what happens if a signer's key is lost or compromised during or after launch ([12-incident-response](../12-incident-response/README.md)).

## Never

Autonomous signing, keys in the repository or CI, announcing a launch date before A1 to A8, a pre-sale, and any "audited", "trustless" or "immutable" claim before the evidence exists.
