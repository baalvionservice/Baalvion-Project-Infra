#!/bin/sh
# Builds the program with the harness test constants into harness/out/. Not a release build.
set -eu
cd "$(dirname "$0")"
eval "export $(node keys.mjs hex | tr '\n' ' ')"
(cd ../programs/baal-vesting && cargo-build-sbf --sbf-out-dir "$OLDPWD/out")
rm -f out/*-keypair.json
shasum -a 256 out/baal_vesting.so
