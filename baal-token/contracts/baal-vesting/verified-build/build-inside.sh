#!/bin/sh
# Runs inside the container. Source is mounted read-only at /src. Expects BAAL_VESTING_MINT_HEX and
# BAAL_VESTING_AUTHORITY_HEX in the environment. Prints the SHA-256 of the built program.
set -eu
: "${BAAL_VESTING_MINT_HEX:?set BAAL_VESTING_MINT_HEX}" "${BAAL_VESTING_AUTHORITY_HEX:?set BAAL_VESTING_AUTHORITY_HEX}"
rm -rf /work/* && cp -a /src/. /work/ && rm -rf /work/target /work/harness/node_modules /work/harness/out
cd /work && rustup show active-toolchain >/dev/null 2>&1 || rustup toolchain install
cd /work/programs/baal-vesting && cargo-build-sbf --sbf-out-dir /out >/dev/null 2>&1
rm -f /out/*-keypair.json
sha256sum /out/baal_vesting.so | cut -d' ' -f1
