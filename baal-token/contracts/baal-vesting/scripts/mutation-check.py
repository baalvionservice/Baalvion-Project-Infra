#!/usr/bin/env python3
"""Mutation check for the vesting core: break one rule at a time and confirm the suite fails.

Run from contracts/baal-vesting. Every mutant must print KILLED. One mutant is known to
survive (the vault-side half of the claim post-condition, which duplicates the
destination-side half; see the security spec, known limitation 12). The script restores
each file after every run and never touches anything outside crates/vesting-core/src.
"""
import subprocess
import sys

ROOT = "crates/vesting-core/src/"
EXPECTED_SURVIVORS = {"engine.rs vault_after.amount != vault.amount - amount ||"}
MUTANTS = [
    ("engine.rs", "if accts[BENEFICIARY].key != s.beneficiary {", "if false {"),
    ("engine.rs", "if accts[AUTHORITY].key != cfg.creation_authority {", "if false {"),
    ("engine.rs", "    s.claimed = new_claimed;\n", "    let _ = new_claimed;\n"),
    ("engine.rs", "if dest.mint != s.mint || dest.owner != s.beneficiary {", "if dest.mint != s.mint {"),
    ("engine.rs", "if !accts[BENEFICIARY].is_signer {", "if false {"),
    ("engine.rs", "if mint.has_mint_authority || mint.has_freeze_authority", "if false"),
    ("engine.rs", "    if accts[VAULT].key != s.vault {", "    if false {"),
    ("engine.rs", "if schedule.owner != *program_id {", "if false {"),
    ("engine.rs", "if params.start < now {", "if false {"),
    ("engine.rs", "if vault.amount < amount {", "if false {"),
    ("engine.rs", "vault_after.amount != vault.amount - amount ||", "false ||"),
    ("engine.rs", "if vault.amount != params.allocation", "if false"),
    ("math.rs", "if now >= p.end {", "if now > p.end {"),
    ("math.rs", "(p.allocation / d)\n        .checked_mul", "(p.allocation / d + 1)\n        .checked_mul"),
    ("math.rs", "if p.allocation < d {", "if false {"),
    ("math.rs", "if p.start < 0 || p.end <= p.start", "if p.end <= p.start"),
    ("state.rs", "if s.claimed > s.params.allocation {", "if false {"),
]

bad = 0
for name, old, new in MUTANTS:
    path = ROOT + name
    original = open(path).read()
    if old not in original:
        print("NOT FOUND (update the script):", name, old[:60])
        bad += 1
        continue
    open(path, "w").write(original.replace(old, new, 1))
    try:
        r = subprocess.run(["cargo", "test", "-p", "baal-vesting-core", "--quiet"], capture_output=True, text=True)
    finally:
        open(path, "w").write(original)
    label = f"{name} {old.strip()[:60]}"
    killed = r.returncode != 0
    expected_survivor = label in EXPECTED_SURVIVORS
    print(("KILLED  " if killed else "SURVIVED"), label)
    if killed == expected_survivor:
        bad += 1
sys.exit(1 if bad else 0)
