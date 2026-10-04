#!/usr/bin/env node
// Read-only on-chain verifier for the BAAL mint and vesting program. It sends only JSON-RPC
// read calls (getGenesisHash, getAccountInfo). It holds no key, signs nothing and sends no
// transaction. Production checks need two different RPC providers that must agree.
//
//   node launch-tools/verify-onchain.mjs --cluster mainnet-beta --mint <MINT> --program <PROGRAM> \
//        --rpc https://provider-one.example --rpc https://provider-two.example
//
// Exit code 0 only when every check passes. Nothing here proves an audit or legal approval.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';

const GENESIS = {
  'mainnet-beta': '5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d',
  devnet: 'EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG',
};
const TOKEN_PROGRAM = 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA';
const EXPECTED = { decimals: 9, supply: '1000000000000000000' };

const { values } = parseArgs({
  options: {
    cluster: { type: 'string' },
    mint: { type: 'string' },
    program: { type: 'string' },
    rpc: { type: 'string', multiple: true },
    'allow-upgradeable': { type: 'boolean', default: false },
    'expect-supply': { type: 'string', default: EXPECTED.supply },
    json: { type: 'boolean', default: false },
    'expect-program-sha256': { type: 'string' },
    'evidence-out': { type: 'string' },
  },
});
const need = (k) => {
  if (!values[k]) {
    console.error(`missing --${k}`);
    process.exit(2);
  }
  return values[k];
};
const cluster = need('cluster');
if (!GENESIS[cluster]) {
  console.error('--cluster must be mainnet-beta or devnet');
  process.exit(2);
}
const mint = need('mint');
const rpcs = values.rpc ?? [];
if (rpcs.length < 1) {
  console.error('give at least one --rpc (two different providers for production)');
  process.exit(2);
}

const results = [];
const check = (name, ok, detail = '') => results.push({ name, ok: Boolean(ok), detail });

async function rpc(url, method, params) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) throw new Error(`${new URL(url).host}: HTTP ${res.status}`);
  const body = await res.json();
  if (body.error) throw new Error(`${new URL(url).host}: ${body.error.message}`);
  return body.result;
}
// The program-data account is a 45-byte loader header followed by the program bytes.
// A program deployed with default settings is allocated exactly, so the bytes after the header
// are the binary. A deploy with --max-len would pad it; then pass the raw hash another way.
const PROGRAM_DATA_HEADER = 45;
async function programBinarySha256(url, programData) {
  const r = await rpc(url, 'getAccountInfo', [
    programData,
    { encoding: 'base64', commitment: 'finalized' },
  ]);
  if (!r.value) return null;
  const bytes = Buffer.from(r.value.data[0], 'base64').subarray(PROGRAM_DATA_HEADER);
  return createHash('sha256').update(bytes).digest('hex');
}
const account = async (url, address) =>
  (await rpc(url, 'getAccountInfo', [address, { encoding: 'jsonParsed', commitment: 'finalized' }]))
    .value;

const hosts = new Set(rpcs.map((u) => new URL(u).host));
check(
  'two or more distinct RPC providers',
  hosts.size >= 2,
  `${hosts.size} provider(s): ${[...hosts].join(', ')}`,
);

const views = [];
for (const url of rpcs) {
  const host = new URL(url).host;
  try {
    const genesis = await rpc(url, 'getGenesisHash', []);
    check(`${host}: genesis hash is ${cluster}`, genesis === GENESIS[cluster], genesis);
    const m = await account(url, mint);
    if (!m) {
      check(`${host}: mint account exists`, false);
      continue;
    }
    const info = m.data?.parsed?.info;
    const view = {
      host,
      mint: {
        owner: m.owner,
        type: m.data?.parsed?.type,
        decimals: info?.decimals,
        supply: info?.supply,
        mintAuthority: info?.mintAuthority ?? null,
        freezeAuthority: info?.freezeAuthority ?? null,
        initialized: info?.isInitialized,
      },
    };
    if (values.program) {
      const p = await account(url, values.program);
      const pdata = p?.data?.parsed?.type === 'program' ? p.data.parsed.info.programData : null;
      const d = pdata ? await account(url, pdata) : null;
      view.program = {
        exists: Boolean(p),
        loader: p?.owner,
        executable: p?.executable,
        upgradeAuthority: d?.data?.parsed?.info?.authority ?? null,
        programData: pdata,
        slot: d?.data?.parsed?.info?.slot,
        binarySha256: pdata ? await programBinarySha256(url, pdata) : null,
      };
    }
    views.push(view);
    check(
      `${host}: mint owned by the classic Token program`,
      view.mint.owner === TOKEN_PROGRAM,
      view.mint.owner,
    );
    check(
      `${host}: account is an initialized mint`,
      view.mint.type === 'mint' && view.mint.initialized === true,
    );
    check(
      `${host}: decimals ${EXPECTED.decimals}`,
      view.mint.decimals === EXPECTED.decimals,
      String(view.mint.decimals),
    );
    check(
      `${host}: supply ${values['expect-supply']} base units`,
      view.mint.supply === values['expect-supply'],
      String(view.mint.supply),
    );
    check(
      `${host}: mint authority removed`,
      view.mint.mintAuthority === null,
      String(view.mint.mintAuthority),
    );
    check(
      `${host}: freeze authority removed`,
      view.mint.freezeAuthority === null,
      String(view.mint.freezeAuthority),
    );
    if (values.program) {
      const pr = view.program;
      check(`${host}: program exists and is executable`, pr.exists && pr.executable === true);
      if (values['expect-program-sha256'])
        check(
          `${host}: deployed program bytes hash to the audited build`,
          pr.binarySha256 === values['expect-program-sha256'].toLowerCase(),
          `onchain=${pr.binarySha256 ?? 'none'}`,
        );
      check(
        `${host}: program has no upgrade authority${values['allow-upgradeable'] ? ' (not required: --allow-upgradeable)' : ''}`,
        values['allow-upgradeable'] || (pr.programData !== null && pr.upgradeAuthority === null),
        `upgradeAuthority=${pr.upgradeAuthority ?? 'none'}`,
      );
    }
  } catch (e) {
    check(`${host}: reachable and readable`, false, e.message);
  }
}
if (views.length >= 2) {
  const [a, ...rest] = views;
  for (const v of rest) {
    check(
      `${a.host} and ${v.host} agree on the mint`,
      JSON.stringify(a.mint) === JSON.stringify(v.mint),
    );
    if (values.program)
      check(
        `${a.host} and ${v.host} agree on the program`,
        JSON.stringify({ ...a.program, slot: 0 }) === JSON.stringify({ ...v.program, slot: 0 }),
      );
  }
}

const failed = results.filter((r) => !r.ok);
const evidence = {
  schema: 'baal-onchain-verification/1',
  tool: {
    file: 'launch-tools/verify-onchain.mjs',
    sha256: createHash('sha256')
      .update(readFileSync(new URL(import.meta.url)))
      .digest('hex'),
    node: process.version,
  },
  checkedAt: new Date().toISOString(),
  cluster,
  mint,
  program: values.program ?? null,
  expected: {
    decimals: EXPECTED.decimals,
    supplyBaseUnits: values['expect-supply'],
    programSha256: values['expect-program-sha256'] ?? null,
    upgradeAuthority: values['allow-upgradeable'] ? 'any (rehearsal)' : 'none',
  },
  providers: [...hosts],
  observed: views,
  results,
  passed: failed.length === 0,
};
// 'wx' refuses to overwrite: an evidence file is a record, never edited in place.
if (values['evidence-out'])
  writeFileSync(values['evidence-out'], `${JSON.stringify(evidence, null, 2)}\n`, { flag: 'wx' });
if (values.json) console.log(JSON.stringify(evidence, null, 2));
else {
  for (const r of results)
    console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.name}${r.detail ? `  [${r.detail}]` : ''}`);
  console.log(
    failed.length ? `\n${failed.length} CHECK(S) FAILED` : '\nALL ON-CHAIN CHECKS PASSED',
  );
}
process.exit(failed.length ? 1 : 0);
