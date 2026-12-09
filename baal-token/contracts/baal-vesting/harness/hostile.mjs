// Hostile-account and malformed-input tests against the built .so. Each case must be rejected
// with a specific program error code (see crates/vesting-core/src/error.rs) without moving tokens; a few positive controls prove the harness can succeed.
import { Keypair, SystemProgram, TOKEN_PROGRAM_ID, PID, ONE, authority, mint, b58, ut, newSvm, setNow, putMint, putToken, tokenAmount, fund, send, pdas, createIx, claimIx, inspectIx, rawIx } from './lib.mjs';

let failures = 0;
// The program's own error number from a failed send (see crates/vesting-core/src/error.rs), else -1.
const errCode = (r) => (r.ok ? -1 : Number(/code: (\d+)/.exec(String(r.res.err()))?.[1] ?? -1));
const check = (n, ok, x = '') => { console.log(ok ? 'PASS' : 'FAIL', n, x); if (!ok) failures++; };

const T0 = ut(2027, 0, 1), start = ut(2028, 0, 1), end = ut(2031, 0, 1);
const A = 150_000_000n * ONE;
function world() {
  const svm = newSvm(); setNow(svm, T0);
  putMint(svm, mint.publicKey);
  const ben = Keypair.generate(), other = Keypair.generate();
  const src = Keypair.generate().publicKey, benDest = Keypair.generate().publicKey, otherDest = Keypair.generate().publicKey;
  putToken(svm, src, { owner: authority.publicKey, amount: 2n * A });
  putToken(svm, benDest, { owner: ben.publicKey }); putToken(svm, otherDest, { owner: other.publicKey });
  for (const k of [authority, ben, other]) fund(svm, k);
  const base = { src, beneficiary: ben.publicKey, id: 1n, alloc: A, start, end, ...pdas(ben.publicKey, 1n) };
  return { svm, ben, other, src, benDest, otherDest, base };
}
const noTokensMoved = (w, before) => tokenAmount(w.svm, w.src) === before;

// ---- CreateSchedule ----
{
  const w = world(); const before = tokenAmount(w.svm, w.src);
  const fake = Keypair.generate(); putMint(w.svm, fake.publicKey);
  check('create with a different mint account is rejected', errCode(send(w.svm, [createIx({ ...w.base, mintKey: fake.publicKey })], [authority])) === 6);
  const live = Keypair.generate(); putMint(w.svm, live.publicKey, { mintAuthority: authority.publicKey });
  check('create with a mint that still has a mint authority is rejected', errCode(send(w.svm, [createIx({ ...w.base, mintKey: live.publicKey })], [authority])) === 6);
  const wrongDec = world(); putMint(wrongDec.svm, mint.publicKey, { decimals: 6 });
  check('create with the right mint address but 6 decimals is rejected', errCode(send(wrongDec.svm, [createIx(wrongDec.base)], [authority])) === 6);
  const frozen = world(); putMint(frozen.svm, mint.publicKey, { freezeAuthority: authority.publicKey });
  check('create when the mint has a freeze authority is rejected', errCode(send(frozen.svm, [createIx(frozen.base)], [authority])) === 10);
  const notToken = world(); putMint(notToken.svm, mint.publicKey, { owner: SystemProgram.programId });
  check('create when the mint is not owned by the token program is rejected', errCode(send(notToken.svm, [createIx(notToken.base)], [authority])) === 7);
  check('create with a fake token program id is rejected', errCode(send(w.svm, [createIx({ ...w.base, tokenProgram: Keypair.generate().publicKey })], [authority])) === 5);
  check('create with a fake system program id is rejected', errCode(send(w.svm, [createIx({ ...w.base, systemProgram: Keypair.generate().publicKey })], [authority])) === 5);
  check('create with the schedule address of a different beneficiary is rejected', errCode(send(w.svm, [createIx({ ...w.base, ...pdas(w.other.publicKey, 1n) })], [authority])) === 8);
  check('create with a vault that is not the derived vault is rejected', errCode(send(w.svm, [createIx({ ...w.base, vault: Keypair.generate().publicKey })], [authority])) === 8);
  const ownerless = world(); putToken(ownerless.svm, ownerless.src, { owner: ownerless.other.publicKey, amount: 2n * A });
  check('create from a source token account the authority does not own is rejected', errCode(send(ownerless.svm, [createIx(ownerless.base)], [authority])) === 8);
  const poor = world(); putToken(poor.svm, poor.src, { owner: authority.publicKey, amount: A - 1n });
  check('create with an insufficient source balance is rejected', errCode(send(poor.svm, [createIx(poor.base)], [authority])) === 14);
  check('create with a zero beneficiary is rejected', errCode(send(w.svm, [createIx({ ...w.base, beneficiary: new (w.base.beneficiary.constructor)(new Uint8Array(32)), ...pdas(new (w.base.beneficiary.constructor)(new Uint8Array(32)), 1n) })], [authority])) === 4);
  check('create with the program id as beneficiary is rejected', errCode(send(w.svm, [createIx({ ...w.base, beneficiary: PID, ...pdas(PID, 1n) })], [authority])) === 4);
  check('create with the source account also used as vault is rejected', errCode(send(w.svm, [createIx({ ...w.base, vault: w.src })], [authority])) === 8);
  check('create with an extra trailing account is rejected', errCode(send(w.svm, [createIx({ ...w.base, extra: [{ pubkey: Keypair.generate().publicKey, isSigner: false, isWritable: false }] })], [authority])) === 1);
  check('no tokens moved by any rejected create', noTokensMoved(w, before) && tokenAmount(w.svm, w.src) === 2n * A);
}
{
  const w = world();
  // Positive control with an attacker pre-funding the PDAs (griefing): creation must still work.
  const lamportsIn = 1_000_000n;
  for (const k of [w.base.schedule, w.base.vault]) w.svm.airdrop(b58(k), BigInt(lamportsIn));
  const r = send(w.svm, [createIx(w.base)], [authority]);
  check('create still succeeds when both PDAs were pre-funded by an attacker', r.ok);
  check('vault holds exactly the allocation after pre-funded creation', r.ok && tokenAmount(w.svm, w.base.vault) === A);
}
{
  const w = world();
  const created = send(w.svm, [createIx(w.base)], [authority]);
  check('positive control: normal create succeeds', created.ok);
  const cuCreate = created.ok ? Number(created.res.computeUnitsConsumed()) : -1;
  check('create stays well inside the default 200,000 compute-unit budget', cuCreate > 0 && cuCreate < 100_000, `${cuCreate} CU`);
  const dup = send(w.svm, [createIx({ ...w.base, alloc: 1n * ONE * 100_000n })], [authority]);
  check('re-creating the same schedule id with other terms is rejected', errCode(dup) === 11);
}

// ---- Claim ----
{
  const w = world(); send(w.svm, [createIx(w.base)], [authority]);
  const w2 = { ...w.base, id: 2n, ...pdas(w.ben.publicKey, 2n) };
  send(w.svm, [createIx(w2)], [authority]);
  setNow(w.svm, start + 100n * 86400n);
  const claimOk = (over = {}) => claimIx({ signer: w.ben.publicKey, schedule: w.base.schedule, vault: w.base.vault, dest: w.benDest, ...over });
  const snap = () => [tokenAmount(w.svm, w.benDest), tokenAmount(w.svm, w.base.vault), tokenAmount(w.svm, w2.vault)].join();
  const s0 = snap();
  check('claim using the vault of a different schedule is rejected', errCode(send(w.svm, [claimOk({ vault: w2.vault })], [w.ben])) === 8);
  check('claim with a forged schedule account (a plain token account) is rejected', errCode(send(w.svm, [claimOk({ schedule: w.benDest })], [w.ben])) === 7);
  check('claim with a fake token program is rejected', errCode(send(w.svm, [claimOk({ tokenProgram: Keypair.generate().publicKey })], [w.ben])) === 5);
  check('claim paying into the schedule vault itself is rejected', errCode(send(w.svm, [claimOk({ dest: w.base.vault })], [w.ben])) === 8);
  check('claim paying into the other schedule vault is rejected', errCode(send(w.svm, [claimOk({ dest: w2.vault })], [w.ben])) === 20);
  check('claim paying into someone else\'s token account is rejected', errCode(send(w.svm, [claimOk({ dest: w.otherDest })], [w.ben])) === 20);
  check('claim signed by a stranger is rejected', errCode(send(w.svm, [claimOk({ signer: w.other.publicKey })], [w.other])) === 4);
  check('claim naming the beneficiary without their signature is rejected', errCode(send(w.svm, [claimOk({ signed: false })], [w.other])) === 2);
  const frozenDest = Keypair.generate().publicKey; putToken(w.svm, frozenDest, { owner: w.ben.publicKey, state: 2 });
  check('claim into a frozen token account is rejected', errCode(send(w.svm, [claimOk({ dest: frozenDest })], [w.ben])) === 15);
  const wrongMintDest = Keypair.generate().publicKey; putToken(w.svm, wrongMintDest, { mint: Keypair.generate().publicKey, owner: w.ben.publicKey });
  check('claim into a token account of another mint is rejected', errCode(send(w.svm, [claimOk({ dest: wrongMintDest })], [w.ben])) === 20);
  check('claim with an extra trailing account is rejected', errCode(send(w.svm, [claimOk({ extra: [{ pubkey: Keypair.generate().publicKey, isSigner: false, isWritable: false }] })], [w.ben])) === 1);
  check('no tokens moved by any rejected claim', snap() === s0);
  const claimed = send(w.svm, [claimOk()], [w.ben]);
  check('positive control: correct claim succeeds', claimed.ok);
  const cuClaim = claimed.ok ? Number(claimed.res.computeUnitsConsumed()) : -1;
  check('claim stays well inside the default 200,000 compute-unit budget', cuClaim > 0 && cuClaim < 100_000, `${cuClaim} CU`);
  check('claim of schedule 1 did not touch schedule 2', tokenAmount(w.svm, w2.vault) === A);
}

// ---- Malformed instruction data and Inspect ----
{
  const w = world(); send(w.svm, [createIx(w.base)], [authority]);
  const k = (p, s, wr) => ({ pubkey: p, isSigner: s, isWritable: wr });
  const rejects = [
    ['empty instruction data', []], ['unknown tag 3', [3]], ['unknown tag 255', [255]],
    ['claim with trailing bytes', [1, 0]], ['inspect with trailing bytes', [2, 0]], ['create with short data', [0, 1, 2, 3]],
  ];
  for (const [name, data] of rejects) check(`${name} is rejected (InvalidInstruction)`, errCode(send(w.svm, [rawIx(data, [k(authority.publicKey, true, true)])], [authority])) === 1);
  setNow(w.svm, start + 10n * 86400n);
  const r = send(w.svm, [inspectIx(w.base.schedule)], [authority]);
  check('inspect on a real schedule succeeds', r.ok);
  const rd = r.ok ? Buffer.from(r.res.returnData().data()) : Buffer.alloc(0);
  check('inspect returns 56 bytes with allocation, start and end', rd.length === 56 && rd.readBigUInt64LE(24) === A && rd.readBigInt64LE(32) === start && rd.readBigInt64LE(40) === end);
  check('inspect reports vested = rate x 10 days and nothing claimed', rd.length === 56 && rd.readBigUInt64LE(0) === (A / (end - start)) * (10n * 86400n) && rd.readBigUInt64LE(8) === 0n);
  check('inspect on a non-schedule account is rejected', errCode(send(w.svm, [inspectIx(w.benDest)], [authority])) === 7);
}

console.log(failures ? `\n${failures} FAILED` : '\nALL HOSTILE-ACCOUNT CHECKS PASSED');
process.exit(failures ? 1 : 0);
