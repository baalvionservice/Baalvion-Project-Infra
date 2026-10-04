import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, describe, it } from 'node:test';
import { REPO_ROOT } from '../token/src/guards.ts';

const GUARD = join(REPO_ROOT, 'launch-tools', 'mint-guard.mjs');
const MAINNET_GENESIS = '5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d';
const MINT = '2UTZTUPMnzqcoZmqkkHmYX3bUVGFqYkyTh2MJfprvjQU';
const VAULT = 'Duq11Yvqc2FqS1CeMZnqxnjCxDgU8pasos1e5yov7BS7';
const COMMIT = 'a'.repeat(40);

interface Run {
  readonly code: number | null;
  readonly out: string;
  readonly err: string;
}

function run(args: string[]): Promise<Run> {
  return new Promise((resolve) => {
    const child = spawn('node', [GUARD, ...args], { cwd: REPO_ROOT });
    let out = '';
    let err = '';
    child.stdout.on('data', (d: Buffer) => {
      out += d.toString();
    });
    child.stderr.on('data', (d: Buffer) => {
      err += d.toString();
    });
    child.on('close', (code) => {
      resolve({ code, out, err });
    });
  });
}

function fixture(opts: { approved?: boolean; approval?: boolean; record?: string | null }): string {
  const root = mkdtempSync(join(tmpdir(), 'baal-guard-'));
  mkdirSync(join(root, 'token'), { recursive: true });
  const approved = opts.approved ?? true;
  writeFileSync(
    join(root, 'token', 'final-token-config.json'),
    JSON.stringify({
      approvedForMainnet: approved,
      blockers: approved ? [] : ['something is open'],
      token: { decimals: 9, totalSupplyTokens: '1000000000' },
    }),
  );
  if (opts.approval ?? true)
    writeFileSync(join(root, 'token', 'mainnet-approval.json'), JSON.stringify({ commit: COMMIT }));
  if (opts.record)
    writeFileSync(join(root, 'token', 'launch-record.json'), JSON.stringify({ mint: opts.record }));
  return root;
}

/** A fake JSON-RPC node: mainnet genesis, and either no account or an existing one at the mint. */
function fakeRpc(accountExists: boolean): Promise<{ server: Server; url: string }> {
  return new Promise((resolve) => {
    const server = createServer((req, res) => {
      let body = '';
      req.on('data', (c: Buffer) => {
        body += c.toString();
      });
      req.on('end', () => {
        const { method } = JSON.parse(body) as { method: string };
        const result =
          method === 'getGenesisHash'
            ? MAINNET_GENESIS
            : { value: accountExists ? { lamports: 1 } : null };
        res.setHeader('content-type', 'application/json');
        res.end(JSON.stringify({ jsonrpc: '2.0', id: 1, result }));
      });
    });
    server.listen(0, '127.0.0.1', () => {
      resolve({
        server,
        url: `http://127.0.0.1:${String((server.address() as AddressInfo).port)}`,
      });
    });
  });
}

describe('mint guard', () => {
  const servers: Server[] = [];
  const roots: string[] = [];
  after(() => {
    for (const s of servers) s.close();
    for (const r of roots) rmSync(r, { recursive: true, force: true });
  });

  it('refuses on the real repository today and prints no command', async () => {
    const r = await run(['--mint', MINT, '--vault', VAULT]);
    assert.equal(r.code, 1);
    assert.match(r.err, /REFUSED/);
    assert.match(r.err, /blocker/);
    assert.match(r.err, /no human approval is recorded/);
    assert.doesNotMatch(r.out + r.err, /create-token/);
  });

  it('refuses when the config is not approved, even with an approval record', async () => {
    const root = fixture({ approved: false });
    roots.push(root);
    const r = await run(['--root', root, '--skip-git-check', '--mint', MINT, '--vault', VAULT]);
    assert.equal(r.code, 1);
    assert.match(r.err, /approvedForMainnet is not true/);
  });

  it('refuses without an approval record', async () => {
    const root = fixture({ approval: false });
    roots.push(root);
    const r = await run(['--root', root, '--skip-git-check', '--mint', MINT, '--vault', VAULT]);
    assert.equal(r.code, 1);
    assert.match(r.err, /mainnet-approval\.json is missing/);
  });

  it('refuses when the approved commit is not the commit in use', async () => {
    const root = fixture({});
    roots.push(root);
    const r = await run(['--root', root, '--mint', MINT, '--vault', VAULT]);
    assert.equal(r.code, 1);
    assert.match(r.err, /could not read git HEAD|but HEAD is/);
  });

  it('refuses forever once a launch record names a mint (no re-execution)', async () => {
    const root = fixture({ record: MINT });
    roots.push(root);
    const a = await fakeRpc(false);
    const b = await fakeRpc(false);
    servers.push(a.server, b.server);
    const r = await run([
      '--root',
      root,
      '--skip-git-check',
      '--mint',
      MINT,
      '--vault',
      VAULT,
      '--rpc',
      a.url,
      '--rpc',
      b.url,
    ]);
    assert.equal(r.code, 1);
    assert.match(r.err, /already records mint/);
    assert.doesNotMatch(r.out, /create-token/);
  });

  it('refuses with a single RPC provider or unreachable providers', async () => {
    const root = fixture({});
    roots.push(root);
    const a = await fakeRpc(false);
    servers.push(a.server);
    const one = await run([
      '--root',
      root,
      '--skip-git-check',
      '--mint',
      MINT,
      '--vault',
      VAULT,
      '--rpc',
      a.url,
    ]);
    assert.equal(one.code, 1);
    assert.match(one.err, /two different providers/);
    const dead = await run([
      '--root',
      root,
      '--skip-git-check',
      '--mint',
      MINT,
      '--vault',
      VAULT,
      '--rpc',
      'http://127.0.0.1:1',
      '--rpc',
      'http://127.0.0.1:2',
    ]);
    assert.equal(dead.code, 1);
    assert.match(dead.err, /could not be read/);
  });

  it('refuses when the mint account already exists on chain', async () => {
    const root = fixture({});
    roots.push(root);
    const a = await fakeRpc(true);
    const b = await fakeRpc(true);
    servers.push(a.server, b.server);
    const r = await run([
      '--root',
      root,
      '--skip-git-check',
      '--mint',
      MINT,
      '--vault',
      VAULT,
      '--rpc',
      a.url,
      '--rpc',
      b.url,
    ]);
    assert.equal(r.code, 1);
    assert.match(r.err, /already exists/);
    assert.doesNotMatch(r.out, /create-token/);
  });

  it('prints the plan only when every condition holds, and the plan executes nothing', async () => {
    const root = fixture({});
    roots.push(root);
    const a = await fakeRpc(false);
    const b = await fakeRpc(false);
    servers.push(a.server, b.server);
    const r = await run([
      '--root',
      root,
      '--skip-git-check',
      '--mint',
      MINT,
      '--vault',
      VAULT,
      '--rpc',
      a.url,
      '--rpc',
      b.url,
    ]);
    assert.equal(r.code, 0);
    assert.match(r.out, /executes nothing/);
    assert.match(r.out, /create-token <MINT_KEYPAIR> --decimals 9/);
    assert.match(r.out, /authorize .* mint --disable/);
    assert.match(r.out, /verify-onchain\.mjs --cluster mainnet-beta/);
    assert.match(r.out, /1000000000/);
    // The plan names only public addresses; nothing key-sized (a base58 secret key is 87-88 characters).
    assert.doesNotMatch(r.out, /[1-9A-HJ-NP-Za-km-z]{60,}/);
  });
});
