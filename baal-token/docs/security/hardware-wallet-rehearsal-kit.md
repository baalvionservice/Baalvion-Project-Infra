# Hardware-wallet rehearsal kit (Devnet)

Updated 2026-10-04. **This cannot be completed by anyone but the people holding the devices, and it has not been done.** It is the exact script for each signer, so the rehearsal takes an hour instead of a week of questions. Devnet only, test SOL only, never the Mainnet address set. Nothing here asks for a seed phrase, and none may ever be typed or sent.

## What you need

A hardware wallet from the manufacturer (Ledger or Trezor) set up per the [hardware-wallet procedure](hardware-wallet-procedure.md); a computer with the Solana CLI (`solana`, `spl-token`); a little Devnet SOL (the faucet, or a transfer).

## Part 1: prove the device signs on Devnet from the command line

1. Plug in the Ledger, unlock it, open the Solana app. Show the address on the device screen and compare:
   `solana-keygen pubkey usb://ledger?key=0`
2. Fund that address with Devnet SOL (`solana airdrop 1 <ADDRESS> --url devnet`, or send from another Devnet wallet).
3. Create a throwaway test mint, **approving on the device after reading its screen**. The mint authority defaults to the fee-paying signer, so no authority flag is needed (on this command `--mint-authority` takes an address, not a signer):
   `spl-token --url devnet --fee-payer usb://ledger?key=0 create-token --decimals 9`
   (Run `spl-token create-token --help` if your version differs. Global options such as `--url` and `--fee-payer` go before the subcommand.)
4. Create an account, mint a test amount, then remove the mint authority, approving each on the device:
   `spl-token --url devnet --fee-payer usb://ledger?key=0 create-account <MINT>`,
   `spl-token --url devnet --fee-payer usb://ledger?key=0 mint <MINT> 1000 --mint-authority usb://ledger?key=0`,
   `spl-token --url devnet --fee-payer usb://ledger?key=0 authorize <MINT> mint --disable --authority usb://ledger?key=0`
5. Run the repository verifier with the Devnet flag: `node launch-tools/verify-onchain.mjs --cluster devnet --mint <MINT> --rpc <A> --rpc <B>` and confirm it passes.

Record what the device screen showed for each step (for example whether it displayed readable instruction details or only a hash: if only a hash, note the "blind signing" setting and tell the founder, because the approval policy forbids signing what cannot be read).

## Part 2: approve a multisig proposal with the device

1. The coordinator creates a Devnet Squads multisig whose members include the signer's **Devnet** address (a throwaway or a Devnet-only account on the same device), threshold 3 of 5.
2. The coordinator proposes a harmless Devnet transaction. The signer approves it with the hardware wallet through the Squads app (app.squads.so, Devnet) or a compatible tool, reading the transaction details on the device.
3. Rehearse a rejection, a configuration change after the time lock, and being rotated out and replaced ([multisig procedure](multisig-procedure.md)).

## Part 3: failure drills

Disconnect the device mid-signing; enter a wrong PIN (do not exceed the device's limit); restore the device from a **test** seed on a spare device using a **throwaway** seed, never your real one; confirm you can reach the other signers through the out-of-band channel.

## Record (keep outside the repository; the repository stores only a reference)

Signer, device model and firmware, date, each step passed or failed, what the device displayed, problems found. A rehearsal that was not completed is not a pass.
