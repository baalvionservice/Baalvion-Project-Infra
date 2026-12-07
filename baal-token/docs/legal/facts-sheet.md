# Facts sheet

One place for every fact counsel is likely to need, with its **status as of 6 October 2026**. "True now" means observed in the repository or on the live site; "Design" means planned but not done; "Open" means undecided. Nothing here is approved or legal advice.

## 1. The company

| Fact                                            | Value                                                                                            | Status                                                                |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------- |
| Name                                            | Baalvion Industries Private Limited                                                              | True now                                                              |
| Type                                            | Private limited company, unlisted, India                                                         | True now                                                              |
| CIN                                             | U43121OD2025PTC048479                                                                            | True now                                                              |
| Incorporated                                    | 11 March 2025                                                                                    | True now                                                              |
| Registered office                               | C/o Dilip Kumar Kuldeep, Upper Mania, PO Pakjhola, Semiliguda, Koraput, Odisha 764036, India     | True now                                                              |
| Operating address                               | Yeshwant Avenue Building, NX Road, Y K Nagar, Virar West, Vasai-Virar, Maharashtra 401303, India | True now                                                              |
| Contact                                         | founder@baalvion.com, +91 89512 84770                                                            | True now                                                              |
| Company social accounts                         | X: x.com/baalvion; LinkedIn: in.linkedin.com/company/baalvion. No BAAL-specific account yet      | True now                                                              |
| Domain baalvion.com and the BAAL subdomain      | Used by the company [[LAWYER: confirm registrant and ownership of the domain]]                   | To confirm                                                            |
| Directors, shareholders, authorised signatories | Not recorded in this pack                                                                        | [[LAWYER: needed for board resolutions and authority to hold tokens]] |

## 2. What BAAL is today

| Fact                                                                                                          | Status                      |
| ------------------------------------------------------------------------------------------------------------- | --------------------------- |
| No token exists. Nothing is for sale. There is no liquidity pool and no trading                               | True now                    |
| No public sale, pre-sale, booking, deposit or airdrop exists or is planned without counsel's written approval | Decision made               |
| BAAL carries no equity, ownership or revenue rights                                                           | Design and public statement |
| No price, return, listing or launch date is promised                                                          | Public statement            |
| The vesting program is **not independently audited**                                                          | True now                    |
| No legal advice has been taken; nothing is approved                                                           | True now                    |

## 3. The token design

| Item                 | Value                                                  | Status        |
| -------------------- | ------------------------------------------------------ | ------------- |
| Network and standard | Solana, classic SPL Token (no extensions)              | Design        |
| Total supply         | 1,000,000,000, fixed                                   | Design        |
| Decimals             | 9                                                      | Design        |
| Mint authority       | Removed permanently, immediately after the single mint | Design        |
| Freeze authority     | None, ever                                             | Design        |
| Public sale          | None                                                   | Decision made |

## 4. Allocations

| Allocation                            | Share | Tokens      | Release schedule                                                                                                                        | Controlled by (design)                          |
| ------------------------------------- | ----- | ----------- | --------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| Founder / team                        | 15%   | 150,000,000 | **Defined**: nothing for 12 months, then constant per-second release to month 48, remainder at the end; enforced by an on-chain program | Founder beneficiary address, fixed once created |
| Treasury                              | 20%   | 200,000,000 | **Not defined**                                                                                                                         | Treasury multisig                               |
| Community / ecosystem                 | 30%   | 300,000,000 | **Not defined**                                                                                                                         | Treasury multisig until distributed             |
| Future development / contributors     | 12%   | 120,000,000 | **Not defined**                                                                                                                         | Treasury multisig                               |
| Liquidity                             | 10%   | 100,000,000 | **Not defined** (seeds the pool)                                                                                                        | Treasury multisig                               |
| Marketing / partnerships              | 8%    | 80,000,000  | **Not defined**                                                                                                                         | Treasury multisig                               |
| Operations / security / legal reserve | 5%    | 50,000,000  | **Not defined**                                                                                                                         | Treasury multisig                               |

Consequences (computed by the project's model; see the vesting options appendix): **85% of supply has no on-chain lock at launch**, and **45% is unlocked and held by the project** (treasury, development, marketing, operations). Circulating supply therefore cannot be stated. The founder has not decided the six undefined schedules.

## 5. Control and custody (the "who can do what" answer)

| Power                                 | Holder in the design                                                      | Status                                        |
| ------------------------------------- | ------------------------------------------------------------------------- | --------------------------------------------- |
| Create tokens                         | Nobody after launch (authority removed)                                   | Design                                        |
| Freeze or seize tokens                | Nobody (no authority exists)                                              | Design                                        |
| Replace the vesting program's code    | Nobody (upgrade authority removed after deployment)                       | Design                                        |
| Create vesting schedules              | Only the treasury multisig (compiled into the program, cannot be changed) | Design                                        |
| Change or cancel an existing schedule | Nobody, including the founder and the multisig                            | Design                                        |
| Claim the founder's vested tokens     | The founder beneficiary address, and only that                            | Design; the beneficiary is permanent once set |
| Move treasury tokens                  | The 3-of-5 multisig                                                       | Design                                        |
| Multisig membership changes           | The multisig itself, with a time lock (recommended 48 hours)              | Design                                        |

**Signers:** five people, at least three independent of the team. **None is chosen.** No signer agreement exists. No hardware wallet has been bought. The founder has a Phantom wallet for small amounts and fees; because no hardware device has been bought it is treated as a software wallet [[FOUNDER: confirm]] and is not to be the account that can mint. The one-session "launch signer" that creates the token must be a new hardware wallet.

**Loss and recovery:** a lost founder-beneficiary key means the unvested stream is lost forever; a lost signer is replaced by the other signers; losing three signers permanently locks the treasury allocation. These are accepted by design and must be disclosed.

## 6. The launch sequence (each step separate, each needing a human signature)

| Step | What happens                                                                                                   | Status                                         |
| ---- | -------------------------------------------------------------------------------------------------------------- | ---------------------------------------------- |
| 1    | Independent audit, legal approval, signers and hardware in place; final written approval                       | Not started                                    |
| 2    | Mint 1,000,000,000 BAAL once into the treasury; remove the mint authority; verify from two independent sources | Not started (rehearsed on Devnet)              |
| 3    | Deploy the vesting program, remove its upgrade authority, create the founder schedule, verify                  | Not started (rehearsed on Devnet)              |
| 4    | Publish the real token address on the website first                                                            | Not started                                    |
| 5    | Create a liquidity pool from the liquidity allocation; lock or hold the position publicly                      | Not started (three venues rehearsed on Devnet) |
| 6    | Trading exists once anyone has traded; then price trackers can index                                           | Not started                                    |
| 7    | Exchange and tracker submissions                                                                               | Not started; not possible before trading       |

## 7. Liquidity (undecided)

Venue (Raydium, Orca or Meteora), pair (BAAL/SOL or BAAL/USDC), amount, opening price and lock policy are **open founder decisions**. Raydium and Meteora offer permanent locks (rehearsed on Devnet); Orca has no lock. The opening price would be set by the project's own deposit ratio, not by a market.

## 8. Third parties and data flows

| Party                                     | Role                                       | Data                            | Status                                               |
| ----------------------------------------- | ------------------------------------------ | ------------------------------- | ---------------------------------------------------- |
| Cloudflare                                | Proxy and security in front of the website | Technical request data          | True now                                             |
| Hostinger                                 | Virtual server hosting the website         | Technical request data and logs | True now [[LAWYER: data-centre location to confirm]] |
| X and LinkedIn                            | Company accounts linked from the site      | None collected by the site      | True now                                             |
| Waitlist form provider                    | Would store waitlist emails                | Email addresses                 | Not chosen; waitlist is closed                       |
| Email provider for founder@baalvion.com   | Delivers email                             | Message content                 | [[LAWYER/ENGINEERING: confirm provider]]             |
| Auditor, signers, market maker, exchanges | Future                                     | Various                         | None engaged                                         |

The website runs Google Analytics only after the visitor accepts (added 7 December 2026), shows no advertising, does not connect to wallets, and takes no payments or data other than emails sent voluntarily.

## 9. The website

Online at https://baal.baalvion.com since 4 October 2026: 16 informational pages, each showing a PRE-LAUNCH notice. It states plainly that BAAL does not exist and is not for sale. The privacy policy, terms of use, restricted jurisdictions and issuer statement are **placeholders** pending counsel. The full text of every page is in the last appendix of this pack, as currently published.

## 10. Brand and intellectual property

| Item                | Fact                                                                                               | Status                                                                                      |
| ------------------- | -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| Name "BAAL"         | Also the name of an ancient Near Eastern deity and a figure in later demonology                    | No trademark search or filing [[LAWYER: advise on clearance and cultural-sensitivity risk]] |
| Logo                | An inverted pentagram in a ring with horns, created with AI assistance and approved by the founder | Ownership and registrability uncertain; no search done                                      |
| Tone and reputation | The occult-themed brand may affect banks, payment processors, exchanges and ad networks            | [[LAWYER: advise]]                                                                          |

## 11. What has been done to reduce technical risk (not a substitute for an audit)

The on-chain program has 50 unit tests, an in-process runtime suite with 26 long-window and 47 hostile-input checks, mutation testing, an internal self-review that found no defects (weak evidence: it is by the authors), and Devnet rehearsals including a multisig and three liquidity venues. A pinned container build was tested. **No independent audit exists. Nothing has happened on Mainnet.** A read-only verification tool was tested on real Mainnet data from two providers using unrelated tokens.

## 12. Decisions the founder has made, and not made

| Made                                                     | Not made                                                     |
| -------------------------------------------------------- | ------------------------------------------------------------ |
| Fixed supply, decimals, no freeze authority, classic SPL | The six undefined vesting schedules                          |
| No public sale, pre-sale or booking                      | The five signers, their independence terms, recovery process |
| Founder schedule: 12-month cliff, linear to month 48     | The founder beneficiary and its custody and recovery         |
| Logo approved                                            | Issuing and holding entity                                   |
| Informational website live                               | Liquidity venue, pair, amount and lock                       |
|                                                          | Metadata authority and hosting                               |
|                                                          | Restricted jurisdictions                                     |
|                                                          | Whether to proceed to launch at all                          |

## 13. Dependencies and realistic timing (the project's estimates, not commitments)

Audit with fixes and re-review: about 6 to 12 weeks. Counsel's memos and approvals: about 3 to 8 weeks. Signer selection and hardware: about 2 to 4 weeks. These run in parallel; the audit is the critical path. Exchange or tracker submissions cannot start until real trading exists.
