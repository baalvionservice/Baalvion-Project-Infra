// Public, deterministic TEST keys derived from fixed labels. They are not secrets and must
// never hold value on any real network; the harness binary is built with their public halves.
import { createHash } from 'node:crypto';
import { Keypair } from '@solana/web3.js';

const derive = (label) =>
  Keypair.fromSeed(createHash('sha256').update(`baal-vesting-harness:${label}`).digest());

export const authority = derive('creation-authority');
export const mint = derive('mint');
export const program = derive('program');

export const toHex = (pubkey) => Buffer.from(pubkey.toBytes()).toString('hex');

if (process.argv[2] === 'hex') {
  console.log(`BAAL_VESTING_MINT_HEX=${toHex(mint.publicKey)}`);
  console.log(`BAAL_VESTING_AUTHORITY_HEX=${toHex(authority.publicKey)}`);
}
