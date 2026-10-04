#!/usr/bin/env node
// Mint guard: decides whether the Mainnet mint procedure may even be PRINTED. It executes nothing,
// holds no key, signs nothing and sends no transaction. It prints the command plan only when every
// condition below holds, and refuses forever once a mint is recorded or exists on chain.
//
//   node launch-tools/mint-guard.mjs --mint <PRE-GENERATED MINT ADDRESS> --vault <TREASURY VAULT> \
//        --rpc https://provider-one.example --rpc https://provider-two.example
//
// Exit code 0 only if the plan was printed. Any other exit code means: do not mint.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';

const MAINNET_GENESIS = '5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d';
const COMMIT_RE = /^[0-9a-f]{40}$/;
const BASE58_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

const { values } = parseArgs({
  options: {
    root: { type: 'string', default: resolve(import.meta.dirname, '..') },
    mint: { type: 'string' },
    vault: { type: 'string' },
    rpc: { type: 'string', multiple: true },
    'skip-git-check': { type: 'boolean', default: false },
  },
});

const refusals = [];
const refuse = (why) => refusals.push(why);
const read = (...p) => JSON.parse(readFileSync(join(values.root, ...p), 'utf8'));

// 1. The final configuration must say the launch is approved, with no blockers.
let config = null;
try {
  config = read('token', 'final-token-config.json');
} catch {
  refuse(
    'token/final-token-config.json is missing or unreadable (run: pnpm run build:final-config).',
  );
}
if (config) {
  if (config.approvedForMainnet !== true) refuse('final config: approvedForMainnet is not true.');
  if (!Array.isArray(config.blockers) || config.blockers.length > 0)
    refuse(`final config still lists ${config.blockers?.length ?? '?'} blocker(s).`);
  if (config.token?.decimals !== 9 || config.token?.totalSupplyTokens !== '1000000000')
    refuse('final config: decimals/supply are not 9 / 1,000,000,000.');
}

// 2. A complete human approval record must exist and name the commit being used.
let approval = null;
try {
  approval = read('token', 'mainnet-approval.json');
} catch {
  refuse('token/mainnet-approval.json is missing: no human approval is recorded.');
}
if (approval) {
  if (!COMMIT_RE.test(String(approval.commit)))
    refuse('approval: commit is not a 40-hex git hash.');
  if (!values['skip-git-check'] && COMMIT_RE.test(String(approval.commit))) {
    try {
      const head = execFileSync('git', ['-C', values.root, 'rev-parse', 'HEAD'], {
        encoding: 'utf8',
      }).trim();
      if (head !== approval.commit)
        refuse(`approval names commit ${approval.commit} but HEAD is ${head}.`);
    } catch {
      refuse('could not read git HEAD to compare with the approved commit.');
    }
  }
}

// 3. Re-execution: a recorded launch is final.
const recordPath = join(values.root, 'token', 'launch-record.json');
if (existsSync(recordPath)) {
  const rec = JSON.parse(readFileSync(recordPath, 'utf8'));
  if (rec.mint)
    refuse(
      `token/launch-record.json already records mint ${rec.mint}: the launch was executed; never run it again.`,
    );
}

// 4. Inputs.
if (!values.mint || !BASE58_RE.test(values.mint))
  refuse('--mint must be the address of the pre-generated, single-use mint keypair.');
if (!values.vault || !BASE58_RE.test(values.vault))
  refuse('--vault must be the treasury multisig vault address.');
const rpcs = values.rpc ?? [];
if (new Set(rpcs.map((u) => new URL(u).host)).size < 2)
  refuse('give --rpc from two different providers.');

// 5. Chain state (read-only): mainnet-beta on every provider and the mint address unused.
async function rpc(url, method, params) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
    signal: AbortSignal.timeout(20_000),
  });
  const body = await res.json();
  if (body.error) throw new Error(body.error.message);
  return body.result;
}
if (refusals.length === 0) {
  for (const url of rpcs) {
    const host = new URL(url).host;
    try {
      if ((await rpc(url, 'getGenesisHash', [])) !== MAINNET_GENESIS)
        refuse(`${host} is not Solana mainnet-beta.`);
      const acct = await rpc(url, 'getAccountInfo', [
        values.mint,
        { encoding: 'base64', commitment: 'finalized' },
      ]);
      if (acct.value)
        refuse(
          `${host}: an account already exists at ${values.mint}: the mint was already created.`,
        );
    } catch (e) {
      refuse(`${host}: could not be read (${e.message}).`);
    }
  }
}

if (refusals.length > 0) {
  console.error('MINT GUARD: REFUSED. Do not mint.\n');
  for (const r of refusals) console.error(`  - ${r}`);
  process.exit(1);
}

const [rpcA, rpcB] = rpcs;
console.log(`MINT GUARD: all conditions hold. This prints a plan; it executes nothing.

Run each step yourself, in order, on the offline-prepared machine with the hardware wallet. Stop at the
first unexpected output. Do not run any step twice. <LAUNCH_SIGNER> is the hardware-wallet keypair URI
(for example usb://ledger?key=0) of the one-session launch signer; <MINT_KEYPAIR> is the single-use mint
keypair file that corresponds to ${values.mint}.

 0. solana config set --url ${rpcA} --keypair <LAUNCH_SIGNER>
 1. spl-token --url ${rpcA} --fee-payer <LAUNCH_SIGNER> create-token <MINT_KEYPAIR> --decimals 9
 2. spl-token --url ${rpcA} --fee-payer <LAUNCH_SIGNER> create-account ${values.mint} --owner ${values.vault}
 3. spl-token --url ${rpcA} --fee-payer <LAUNCH_SIGNER> mint ${values.mint} 1000000000 <VAULT_TOKEN_ACCOUNT> --mint-authority <LAUNCH_SIGNER>
 4. spl-token --url ${rpcA} --fee-payer <LAUNCH_SIGNER> authorize ${values.mint} mint --disable --authority <LAUNCH_SIGNER>
 5. node launch-tools/verify-onchain.mjs --cluster mainnet-beta --mint ${values.mint} --program <VESTING_PROGRAM_ID> \\
      --expect-program-sha256 <AUDITED_BUILD_SHA256> --rpc ${rpcA} --rpc ${rpcB} --evidence-out <NEW_EVIDENCE_FILE>
 6. Only if step 5 printed ALL ON-CHAIN CHECKS PASSED: record the mint in token/launch-record.json and commit it.
    Then destroy <MINT_KEYPAIR>. Publish the address only after a second person re-runs step 5.

The mint keypair is single-use by construction: if step 1 is run again the account already exists and the
command fails. This guard also refuses once the mint exists or a launch record names it.`);
