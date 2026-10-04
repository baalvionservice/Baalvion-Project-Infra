#!/usr/bin/env python3
"""Glue mutation check: break the on-chain glue one way at a time, in a throwaway copy of the
program, rebuild, and confirm the runtime suites (long-window.mjs, hostile.mjs) fail.
Run from harness/ with the Solana toolchain installed. The repository is never modified."""
import os, shutil, subprocess, sys, tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.dirname(HERE)  # contracts/baal-vesting
MUTANTS = [
    ("claimed counter is never saved (flush is a no-op)",
     "d.copy_from_slice(&view.data);", "let _ = &view.data;"),
    ("transfers ignore the PDA signer seeds",
     "invoke_signed(&ix, &infos, &[signer_seeds])", "invoke(&ix, &infos)"),
    ("clock is read as zero",
     "Clock::get().map(|c| c.unix_timestamp).unwrap_or(-1)", "0"),
    ("account owner is not refreshed after a CPI (EXPECTED to survive: every owner check precedes the first CPI)",
     "view.owner = info.owner.to_bytes();", "let _ = &info.owner;"),
    ("lamports are not refreshed after a CPI (EXPECTED to survive: the core never reads lamports)",
     "view.lamports = info.lamports();", "view.lamports = view.lamports;"),
]
EXPECTED_SURVIVORS = {"account owner is not refreshed after a CPI (EXPECTED to survive: every owner check precedes the first CPI)",
                     "lamports are not refreshed after a CPI (EXPECTED to survive: the core never reads lamports)"}
survived = 0
for name, old, new in MUTANTS:
    tmp = tempfile.mkdtemp(prefix="baal-glue-mut-")
    try:
        work = os.path.join(tmp, "baal-vesting")
        shutil.copytree(SRC, work, ignore=shutil.ignore_patterns("target", "node_modules", "out", "harness"))
        shutil.copytree(HERE, os.path.join(work, "harness"), ignore=shutil.ignore_patterns("out", "node_modules"), dirs_exist_ok=True)
        os.symlink(os.path.join(HERE, "node_modules"), os.path.join(work, "harness", "node_modules"))
        lib = os.path.join(work, "programs", "baal-vesting", "src", "lib.rs")
        text = open(lib).read()
        if old not in text:
            print("SKIPPED ", name, "(pattern not found: update this script)"); survived += 1; continue
        open(lib, "w").write(text.replace(old, new, 1))
        b = subprocess.run(["sh", "build.sh"], cwd=os.path.join(work, "harness"), capture_output=True, text=True)
        if b.returncode != 0:
            print("KILLED   ", name, "(does not compile)"); continue
        failed = False
        for t in ("long-window.mjs", "hostile.mjs"):
            r = subprocess.run(["node", t], cwd=os.path.join(work, "harness"), capture_output=True, text=True)
            if r.returncode != 0:
                failed = True
        print("KILLED   " if failed else "SURVIVED ", name)
        survived += 0 if failed or name in EXPECTED_SURVIVORS else 1
    finally:
        shutil.rmtree(tmp, ignore_errors=True)
sys.exit(1 if survived else 0)
