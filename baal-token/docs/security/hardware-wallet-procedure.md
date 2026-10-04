# Hardware-wallet procedure

Updated 2026-10-04. **Draft; no wallet has been bought or set up.** Applies to each of the five signers and to the one-session launch signer. This is guidance for the signer to follow themselves; the project never receives a seed phrase.

## Purchase and setup

1. Buy the device directly from the manufacturer (Ledger or Trezor), never from a reseller or marketplace; keep the sealed packaging as evidence.
2. Initialise it yourself, offline from anything you do not control. **Generate the seed on the device.** Never use a seed that was given to you, pre-generated or shown on a screen you did not generate it on.
3. Write the recovery phrase on the supplied card or a steel plate, by hand. Do not photograph, type, scan, cloud-store or send it. No one else sees it, including the founder.
4. Set a PIN you do not reuse. Consider an optional passphrase only if you can manage it reliably (losing it loses access).
5. Install the Solana app and update firmware from the manufacturer's site. Note the firmware version.
6. Derive the Solana address on the device and **confirm it on the device screen**, not only on the computer. Record the public address only.

## Backup

Two copies of the recovery phrase in two physically separate, secure places you control; plus a plan for who can recover if you are unavailable that does not expose the phrase to the project (decided with counsel). Test recovery once on a spare device with **throwaway** funds before real use.

## Use

- Sign only on the device, reading the transaction details on its screen. If the screen cannot show what is being signed, do not sign.
- Use the device on a clean, updated computer; never on a machine with remote-access software; never approve a transaction because you were sent a link.
- Keep the device off when not in use. Do not lend it.
- Report loss, damage, theft or any suspicion immediately; follow [emergency-recovery-procedure.md](emergency-recovery-procedure.md).

## Devnet rehearsal (required before Mainnet)

Each signer, on their real device, connects it to Devnet only, signs a Devnet multisig proposal (approve, then a configuration change after the time lock), and confirms they can read each step on the device. Rehearse a lost-device recovery on a spare. Use only test SOL. The rehearsal never uses the Mainnet address set.

## The one-session launch signer

A **fresh** device used only for the mint session, never reused afterwards. It is mint authority and fee payer for steps 2 to 5 of the [deployment procedure](../audit/deployment-procedure.md), is witnessed, and is retired once the mint authority is removed and verified.

## What the repository will never contain

Seed phrases, recovery phrases, PINs, passphrases, keypair files or screenshots of any of them. The secret scanner and the key-management policy forbid it; a request to send one is fraud.
