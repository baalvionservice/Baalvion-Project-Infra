# launch-tools

Read-only helpers for launch day. **Nothing here signs, holds a key, sends a transaction or touches a wallet.** It sits outside the deployment code on purpose (the deployment guard still forbids an RPC client or signer there).

## verify-onchain.mjs

Proves, from the chain and not from the project's say-so, that the mint and program are what the website says. No dependencies (Node 24+).

```bash
node launch-tools/verify-onchain.mjs --cluster mainnet-beta \
  --mint <MINT> --program <VESTING_PROGRAM_ID> \
  --rpc https://provider-one.example --rpc https://provider-two.example
```

Checks, per provider: genesis hash matches the named cluster (so a Devnet address cannot pass as Mainnet), the mint is owned by the classic Token program, is initialised, has 9 decimals, supply 1,000,000,000 x 10^9, no mint authority, no freeze authority; and for the program, that it exists, is executable and has **no upgrade authority**. Then it requires two or more distinct providers and that they agree. Exit code 0 only if everything passes. `--allow-upgradeable` is for rehearsals only; `--json` prints a record to attach to the release gate.

Release-gate use: conditions `program-identity-verified`, `upgrade-authority-verified` and `baal-mint-verified` need this output (from two independent readers) as evidence. It does not prove the audit, the build reproduction, or legal approval.

Tested on 2026-10-04 against the Devnet rehearsal records: it passes the sealed rehearsal mint, flags the rehearsal program's upgrade authority, rejects a wrong cluster, a missing mint, a non-mint account and a wrong supply, and, through a local relay, passes two agreeing providers and fails when one tampers. It was not run against two real independent providers (no free second Devnet provider was found), and never against Mainnet.

## Updates (2026-10-04)

`verify-onchain.mjs` now also supports `--expect-program-sha256 <hex>` (the deployed program bytes must hash to the audited build; correct for a program deployed with default settings, whose data account is allocated exactly) and `--evidence-out <file>` (a machine-readable record with the tool's own hash, the providers, the observed state and every check; written with exclusive-create, so it never overwrites an existing record). Rehearsed on Devnet: [mint rehearsal](../docs/07-deployment/mint-rehearsal-2026-10-04.md).

## mint-guard.mjs

Decides whether the Mainnet mint procedure may be **printed**. It executes nothing, signs nothing and holds no key.

```bash
node launch-tools/mint-guard.mjs --mint <PRE-GENERATED MINT ADDRESS> --vault <TREASURY VAULT> \
  --rpc https://provider-one.example --rpc https://provider-two.example
```

It prints the command plan only if all of these hold, and refuses (exit code 1, reasons on stderr) otherwise:

1. `token/final-token-config.json` says `approvedForMainnet: true`, lists no blockers, and states decimals 9 and supply 1,000,000,000.
2. `token/mainnet-approval.json` exists, is complete, and names the git commit currently checked out.
3. `token/launch-record.json` does not already record a mint (a recorded launch is final).
4. Two different RPC providers are given, both are Solana mainnet-beta, and no account exists yet at the mint address.

Today it refuses: the config has blockers and no approval record exists (tested). The approval file is written by humans; its fields are `approvedBy`, `approvedAt`, `commit`, `legalApprovalRef`, `auditReportRef`, `walletRolesRecordedRef` and five `signerAttestationRefs` (references only: no names, addresses or keys). After a real launch a human records `{ "mint": "<ADDRESS>", ... }` in `token/launch-record.json`, which makes the guard refuse forever.
