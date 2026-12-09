// Shared runtime helpers for the harness tests (LiteSVM, controllable clock).
import { Keypair, PublicKey, SystemProgram, Transaction, TransactionInstruction } from '@solana/web3.js';
import { AccountLayout, MintLayout, TOKEN_PROGRAM_ID, AccountState } from '@solana/spl-token';
import { LiteSVM, Clock } from 'litesvm';
import { getTransactionDecoder, lamports } from '@solana/kit';
import { authority, mint, program } from './keys.mjs';

export { Keypair, PublicKey, SystemProgram, TransactionInstruction, TOKEN_PROGRAM_ID, authority, mint, program };
export const PID = program.publicKey;
export const ONE = 10n ** 9n;
export const b58 = (k) => k.toBase58();
export const u64 = (n) => { const b = Buffer.alloc(8); b.writeBigUInt64LE(BigInt(n)); return b; };
export const i64 = (n) => { const b = Buffer.alloc(8); b.writeBigInt64LE(BigInt(n)); return b; };
export const ut = (y, mo, d) => BigInt(Date.UTC(y, mo, d) / 1000);

export function newSvm() {
  const svm = new LiteSVM();
  svm.addProgramFromFile(b58(PID), new URL('./out/baal_vesting.so', import.meta.url).pathname);
  return svm;
}
export const setNow = (svm, t) => { const c = svm.getClock(); svm.setClock(new Clock(c.slot, c.epochStartTimestamp, c.epoch, c.leaderScheduleEpoch, BigInt(t))); };
const rent = (svm, len) => lamports(svm.minimumBalanceForRentExemption(BigInt(len)));

export function putMint(svm, address, { mintAuthority = null, freezeAuthority = null, decimals = 9, supply = 1_000_000_000n * ONE, owner = TOKEN_PROGRAM_ID } = {}) {
  const data = Buffer.alloc(MintLayout.span);
  MintLayout.encode({ mintAuthorityOption: mintAuthority ? 1 : 0, mintAuthority: mintAuthority ?? PublicKey.default, supply, decimals, isInitialized: true, freezeAuthorityOption: freezeAuthority ? 1 : 0, freezeAuthority: freezeAuthority ?? PublicKey.default }, data);
  svm.setAccount({ address: b58(address), lamports: rent(svm, data.length), data: new Uint8Array(data), programAddress: b58(owner), executable: false, space: BigInt(data.length) });
}
export function putToken(svm, address, { mint: m = mint.publicKey, owner, amount = 0n, state = AccountState.Initialized } = {}) {
  const data = Buffer.alloc(AccountLayout.span);
  AccountLayout.encode({ mint: m, owner, amount, delegateOption: 0, delegate: PublicKey.default, state, isNativeOption: 0, isNative: 0n, delegatedAmount: 0n, closeAuthorityOption: 0, closeAuthority: PublicKey.default }, data);
  svm.setAccount({ address: b58(address), lamports: rent(svm, data.length), data: new Uint8Array(data), programAddress: b58(TOKEN_PROGRAM_ID), executable: false, space: BigInt(data.length) });
}
export const tokenAmount = (svm, address) => AccountLayout.decode(Buffer.from(svm.getAccount(b58(address)).data)).amount;
export const fund = (svm, k, sol = 5) => svm.airdrop(b58(k.publicKey), lamports(BigInt(sol) * 1_000_000_000n));

export function send(svm, ixs, signers) {
  svm.expireBlockhash();
  const tx = new Transaction().add(...ixs);
  tx.recentBlockhash = String(svm.latestBlockhash()); tx.feePayer = signers[0].publicKey; tx.sign(...signers);
  const res = svm.sendTransaction(getTransactionDecoder().decode(tx.serialize()));
  return { ok: typeof res.err !== 'function', res };
}
export const pdas = (beneficiary, id) => {
  const [schedule] = PublicKey.findProgramAddressSync([Buffer.from('schedule'), mint.publicKey.toBuffer(), beneficiary.toBuffer(), u64(id)], PID);
  const [vault] = PublicKey.findProgramAddressSync([Buffer.from('vault'), schedule.toBuffer()], PID);
  return { schedule, vault };
};
const m = (pubkey, isSigner, isWritable) => ({ pubkey, isSigner, isWritable });
export const createIx = ({ auth = authority.publicKey, src, beneficiary, schedule, vault, mintKey = mint.publicKey, tokenProgram = TOKEN_PROGRAM_ID, systemProgram = SystemProgram.programId, id, alloc, start, end, extra = [] }) =>
  new TransactionInstruction({ programId: PID, keys: [m(auth, true, true), m(src, false, true), m(beneficiary, false, false), m(schedule, false, true), m(vault, false, true), m(mintKey, false, false), m(tokenProgram, false, false), m(systemProgram, false, false), ...extra], data: Buffer.concat([Buffer.from([0]), u64(id), u64(alloc), i64(start), i64(end)]) });
export const claimIx = ({ signer, schedule, vault, dest, tokenProgram = TOKEN_PROGRAM_ID, extra = [], signed = true }) =>
  new TransactionInstruction({ programId: PID, keys: [m(signer, signed, false), m(schedule, false, true), m(vault, false, true), m(dest, false, true), m(tokenProgram, false, false), ...extra], data: Buffer.from([1]) });
export const inspectIx = (schedule) => new TransactionInstruction({ programId: PID, keys: [m(schedule, false, false)], data: Buffer.from([2]) });
export const rawIx = (data, keys = []) => new TransactionInstruction({ programId: PID, keys, data: Buffer.from(data) });
