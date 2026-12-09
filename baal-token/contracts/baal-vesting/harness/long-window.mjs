// Long-window tests of the real founder schedule on the built .so, with a controllable clock (LiteSVM).
import { Keypair, PublicKey, SystemProgram, Transaction, TransactionInstruction } from '@solana/web3.js';
import { AccountLayout, MintLayout, TOKEN_PROGRAM_ID, AccountState } from '@solana/spl-token';
import { LiteSVM, Clock } from 'litesvm';
import { getTransactionDecoder, lamports } from '@solana/kit';
const b58 = (k) => k.toBase58();

import { authority, mint as mintKp, program } from './keys.mjs';
const PID = program.publicKey;
const beneficiary = Keypair.generate(), stranger = Keypair.generate();
const svm = new LiteSVM();
svm.addProgramFromFile(b58(PID), new URL('./out/baal_vesting.so', import.meta.url).pathname);

const ut = (y, mo, d) => BigInt(Date.UTC(y, mo, d) / 1000);
const T0 = ut(2027, 0, 1);                   // TGE (illustrative date)
const start = ut(2028, 0, 1);                // 12 calendar months after TGE: the cliff
const end = ut(2031, 0, 1);                  // 36 calendar months after the cliff: month 48
const ONE = 10n ** 9n, A = 150_000_000n * ONE;
const D = end - start, r = A / D, remainder = A - r * D;
console.log(`cliff ${start} end ${end} D=${D}s (${D / 86400n} days) rate=${r}/s remainder=${remainder}`);

let failures = 0;
const check = (n, ok, x = '') => { console.log(ok ? 'PASS' : 'FAIL', n, x); if (!ok) failures++; };
const setNow = (t) => { const c = svm.getClock(); svm.setClock(new Clock(c.slot, c.epochStartTimestamp, c.epoch, c.leaderScheduleEpoch, BigInt(t))); };

const rentFree = (len) => lamports(svm.minimumBalanceForRentExemption(BigInt(len)));
function putMint() {
  const data = Buffer.alloc(MintLayout.span);
  MintLayout.encode({ mintAuthorityOption: 0, mintAuthority: PublicKey.default, supply: 1_000_000_000n * ONE, decimals: 9, isInitialized: true, freezeAuthorityOption: 0, freezeAuthority: PublicKey.default }, data);
  svm.setAccount({ address: b58(mintKp.publicKey), lamports: rentFree(data.length), data: new Uint8Array(data), programAddress: b58(TOKEN_PROGRAM_ID), executable: false, space: BigInt(data.length) });
}
function putToken(addr, owner, amount) {
  const data = Buffer.alloc(AccountLayout.span);
  AccountLayout.encode({ mint: mintKp.publicKey, owner, amount, delegateOption: 0, delegate: PublicKey.default, state: AccountState.Initialized, isNativeOption: 0, isNative: 0n, delegatedAmount: 0n, closeAuthorityOption: 0, closeAuthority: PublicKey.default }, data);
  svm.setAccount({ address: b58(addr), lamports: rentFree(data.length), data: new Uint8Array(data), programAddress: b58(TOKEN_PROGRAM_ID), executable: false, space: BigInt(data.length) });
}
const tokenAmount = (addr) => AccountLayout.decode(Buffer.from(svm.getAccount(b58(addr)).data)).amount;

setNow(T0);
putMint();
const src = Keypair.generate().publicKey, benDest = Keypair.generate().publicKey, strangerDest = Keypair.generate().publicKey;
putToken(src, authority.publicKey, A);
putToken(benDest, beneficiary.publicKey, 0n);
putToken(strangerDest, stranger.publicKey, 0n);
for (const k of [authority, beneficiary, stranger]) svm.airdrop(b58(k.publicKey), lamports(5_000_000_000n));

const u64 = (n) => { const b = Buffer.alloc(8); b.writeBigUInt64LE(BigInt(n)); return b; };
const i64 = (n) => { const b = Buffer.alloc(8); b.writeBigInt64LE(BigInt(n)); return b; };
const id = 1n;
const [schedule] = PublicKey.findProgramAddressSync([Buffer.from('schedule'), mintKp.publicKey.toBuffer(), beneficiary.publicKey.toBuffer(), u64(id)], PID);
const [vault] = PublicKey.findProgramAddressSync([Buffer.from('vault'), schedule.toBuffer()], PID);

function send(ixs, signers) {
  svm.expireBlockhash();
  const tx = new Transaction().add(...ixs); tx.recentBlockhash = String(svm.latestBlockhash()); tx.feePayer = signers[0].publicKey; tx.sign(...signers);
  const res = svm.sendTransaction(getTransactionDecoder().decode(tx.serialize()));
  return typeof res.err === 'function' ? { ok: false } : { ok: true };
}
const createIx = (a, s, e, auth = authority) => new TransactionInstruction({ programId: PID, keys: [
  { pubkey: auth.publicKey, isSigner: true, isWritable: true }, { pubkey: src, isSigner: false, isWritable: true },
  { pubkey: beneficiary.publicKey, isSigner: false, isWritable: false }, { pubkey: schedule, isSigner: false, isWritable: true },
  { pubkey: vault, isSigner: false, isWritable: true }, { pubkey: mintKp.publicKey, isSigner: false, isWritable: false },
  { pubkey: TOKEN_PROGRAM_ID, isSigner: false, isWritable: false }, { pubkey: SystemProgram.programId, isSigner: false, isWritable: false } ],
  data: Buffer.concat([Buffer.from([0]), u64(id), u64(a), i64(s), i64(e)]) });
const claimIx = (signer = beneficiary, dest = benDest) => new TransactionInstruction({ programId: PID, keys: [
  { pubkey: signer.publicKey, isSigner: true, isWritable: false }, { pubkey: schedule, isSigner: false, isWritable: true },
  { pubkey: vault, isSigner: false, isWritable: true }, { pubkey: dest, isSigner: false, isWritable: true },
  { pubkey: TOKEN_PROGRAM_ID, isSigner: false, isWritable: false } ], data: Buffer.from([1]) });
const claim = (t, signer = beneficiary, dest = benDest) => { setNow(t); return send([claimIx(signer, dest)], [signer]); };

// Creation rules.
check('start in the past is rejected', !send([createIx(A, T0 - 1n, end)], [authority]).ok);
check('allocation smaller than duration (zero rate) is rejected', !send([createIx(D - 1n, start, end)], [authority]).ok);
check('non-authority cannot create', !send([createIx(A, start, end, stranger)], [stranger]).ok);
check('founder schedule created (150,000,000 BAAL, cliff 2028-01-01, end 2031-01-01)', send([createIx(A, start, end)], [authority]).ok);
check('vault holds the whole allocation', tokenAmount(vault) === A);
check('same schedule id cannot be created twice', !send([createIx(A, start, end)], [authority]).ok);

let claimed = 0n;
const expectVested = (t) => (t <= start ? 0n : t >= end ? A : r * (t - start));
async function okClaim(label, t) {
  const before = tokenAmount(benDest);
  const res = claim(t);
  const got = tokenAmount(benDest) - before;
  const want = expectVested(t) - claimed;
  check(label, res.ok && got === want, `got ${got} want ${want}`);
  if (res.ok) claimed += got;
}
const noClaim = (label, t) => { const b = tokenAmount(benDest); const res = claim(t); check(label, !res.ok && tokenAmount(benDest) === b); };

// Before and at the cliff: nothing.
noClaim('claim right after creation (TGE) releases nothing', T0 + 1n);
noClaim('claim 6 months in releases nothing', ut(2027, 6, 1));
noClaim('claim 1 second before the cliff releases nothing', start - 1n);
noClaim('claim exactly at the cliff releases nothing', start);
// After the cliff.
await okClaim('1 second after the cliff releases exactly one second of rate', start + 1n);
noClaim('second claim at the same instant releases nothing', start + 1n);
await okClaim('30 days after the cliff', start + 30n * 86400n);
await okClaim('across 2028-02-29 (day 59 after cliff)', start + 59n * 86400n);
check('stranger signature rejected', !claim(start + 60n * 86400n, stranger, strangerDest).ok && tokenAmount(strangerDest) === 0n);
check('beneficiary cannot redirect to a destination owned by someone else', !claim(start + 60n * 86400n, beneficiary, strangerDest).ok);
await okClaim('mid-schedule (month 24 from TGE, 12 months into vesting)', ut(2029, 0, 1));
check('rewinding the clock never pays twice', !claim(ut(2028, 6, 1)).ok && tokenAmount(benDest) === claimed);
await okClaim('month 36 from TGE', ut(2030, 0, 1));
await okClaim('1 second before the end', end - 1n);
check('before the end, vault still holds the remainder', tokenAmount(vault) === A - claimed && tokenAmount(vault) > 0n);
await okClaim('at the end the final remainder is released, total equals the allocation', end);
check('beneficiary holds exactly the full allocation', tokenAmount(benDest) === A, `${tokenAmount(benDest) / ONE} BAAL`);
check('vault is empty', tokenAmount(vault) === 0n);
noClaim('claim a year after the end releases nothing', end + 365n * 86400n);
check('total ever claimed never exceeded the allocation', tokenAmount(benDest) <= A);
console.log(failures ? `\n${failures} FAILED` : '\nALL LONG-WINDOW CHECKS PASSED');
process.exit(failures ? 1 : 0);
