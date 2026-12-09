# Website changes on launch day

**A checklist, not an automatic rewrite.** Many pages say things that stop being true when a launch event happens ("no token exists", "not trading", "TGE date to be announced"). Editing them by hand under pressure is how a site ends up contradicting the chain. Do this instead.

## Before each event

1. Run `pnpm run list:prelaunch-claims`. It prints, per event, every line in `website/src` that makes a pre-launch statement (about 40 today).
2. For each line, decide with the founder and counsel what the true wording is **after** the event, and write the new text in a branch. Do not publish it yet.
3. Prepare the edits for the **next** event only: do not describe a pool before one exists.

## At each event (after the on-chain facts are verified)

| Event                                                | Becomes true                  | The site may then say                                                                                                   | It must still say                                                            |
| ---------------------------------------------------- | ----------------------------- | ----------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| Token generation (mint exists and is verified)       | The mint and the supply exist | The mint address (on the verify page first), supply, authorities as verified by `verify-onchain.mjs` from two providers | Not trading; no liquidity; the vesting program's audit status as it truly is |
| Liquidity creation (a pool exists, counsel approved) | A pool exists                 | The pool address, amounts, LP holder and lock ([transparency policy](../liquidity/lp-transparency-policy.md))           | Opening price is the project's deposit ratio, not a market price             |
| Trading opens (a swap by someone else has happened)  | Trading exists                | That trading exists, with risks                                                                                         | No price promise, no listing claim, no volume claim                          |

## Rules

- The verify page gets the address first, then the other pages, then other channels.
- Build the site, run the tests, and have a second person read the diff against the chain facts before deploying.
- Never remove a risk statement because a milestone was reached.
- After deploying, run `pnpm run list:prelaunch-claims` again; every remaining line must still be true.
- Keep a dated record of what changed and which evidence file justified it.
