# Human approval checkpoint: Mainnet mint

**Generated from `token/final-token-config.json` by `pnpm run build:final-config`. Do not edit by hand; edit the sources and regenerate.**

**Status: NOT-APPROVED-FOR-MAINNET. Nothing may be minted on Mainnet while any box below is unticked.** A person with authority signs this page's decisions; this file only lists them.

## What becomes permanent

| Id | Decision | Irreversible | State |
| -- | -------- | ------------ | ----- |
| total-supply | Fixed total supply of 1000000000 BAAL, never increased. | Yes | Decided |
| decimals | 9 decimals, never changed. | Yes | Decided |
| standard | Classic SPL Token program (no Token-2022 extensions). | Yes | Decided |
| mint-authority-revoked | Mint authority permanently removed immediately after the single mint. | Yes | Decided |
| freeze-authority-none | No freeze authority, ever. | Yes | Decided |
| allocation-percentages | Allocation split 15/20/30/12/10/8/5 across seven roles. | Yes | Decided |
| founder-schedule | 15% founder allocation: 12-month cliff, linear to month 48 (Option A), enforced by a custom program. | Yes | Decided |
| founder-beneficiary | The address that receives the founder allocation (permanent once the schedule is created). | Yes | **OPEN** |
| other-schedules | Vesting rules for the 6 allocations with no schedule. | Yes | **OPEN** |
| vesting-program-no-upgrade | The production vesting program is deployed with no upgrade authority (ADR-014 option A, still Proposed). | Yes | **OPEN** |
| creation-authority | The 3-of-5 multisig vault compiled into the program as the only schedule creator; it cannot be rotated. | Yes | **OPEN** |
| multisig-admin-policy | Time lock and member-change policy of the multisig. | No | **OPEN** |
| metadata | Name, symbol, image and update-authority handling (ADR-011/012). | No | **OPEN** |
| liquidity-plan | Pool venue, pair, amount, LP lock policy and opening price. | Yes | **OPEN** |

## Allocations (sum: 100%, 1000000000 BAAL, equals supply: yes)

| Allocation | Share | Tokens | Vesting schedule | Wallet role |
| ---------- | ----- | ------ | ---------------- | ----------- |
| Founder / team | 15% | 150000000 | Defined | founder-team-vesting |
| Treasury | 20% | 200000000 | **Undefined** | treasury |
| Community / ecosystem | 30% | 300000000 | **Undefined** | community-ecosystem |
| Future development / contributors | 12% | 120000000 | **Undefined** | contributors |
| Liquidity | 10% | 100000000 | **Undefined** | liquidity |
| Marketing / partnerships | 8% | 80000000 | **Undefined** | marketing |
| Operations / security / legal reserve | 5% | 50000000 | **Undefined** | operations-reserve |

## Authorities at the end of the launch sequence

- Mint authority: none (revoked in the same session as the single mint)
- Freeze authority: none (never set)
- Vesting program upgrade authority: none (read from the program-data account on chain)
- Vesting creation authority: 3-of-5 multisig vault, at least 3 independent signers
- Treasury: same multisig; no single-key control

## Blockers (every one must be cleared and evidenced)

- [ ] Vesting schedule for "treasury" (20%) is undefined (TBD).
- [ ] Vesting schedule for "community-ecosystem" (30%) is undefined (TBD).
- [ ] Vesting schedule for "future-development" (12%) is undefined (TBD).
- [ ] Vesting schedule for "liquidity" (10%) is undefined (TBD).
- [ ] Vesting schedule for "marketing-partnerships" (8%) is undefined (TBD).
- [ ] Vesting schedule for "operations-reserve" (5%) is undefined (TBD).
- [ ] No wallet address is recorded for any of the 7 allocation roles (token/mainnet-approval.json missing or incomplete).
- [ ] Treasury multisig has 0 of 3 required independent signers attested.
- [ ] Vesting program audit status is "NOT AUDITED".
- [ ] Release gate not met: independent-audit-complete.
- [ ] Release gate not met: build-reproduced.
- [ ] Release gate not met: program-identity-verified.
- [ ] Release gate not met: upgrade-authority-verified.
- [ ] Release gate not met: devnet-rehearsal-twice.
- [ ] Release gate not met: independent-operator-reproduces.
- [ ] Release gate not met: baal-mint-verified.
- [ ] Release gate not met: schedule-accounts-verified.
- [ ] Release gate not met: treasury-signers-approved.
- [ ] Release gate not met: legal-approval-obtained.
- [ ] Release gate not met: public-docs-match.
- [ ] No legal approval is recorded.

## Approval record (to be completed by humans, never by this repository)

| Role | Name | Date | Signature / evidence reference |
| ---- | ---- | ---- | ------------------------------ |
| Founder |  |  |  |
| Independent auditor (report reference) |  |  |  |
| Counsel (written approval reference) |  |  |  |
| Signer 1 to 5 (each confirms their hardware wallet and address) |  |  |  |
