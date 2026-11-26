#!/bin/sh
# Reproducible build of the vesting program in the pinned container. Usage:
#   BAAL_VESTING_MINT_HEX=<64 hex> BAAL_VESTING_AUTHORITY_HEX=<64 hex> sh verified-build/build.sh [out-dir]
# Prints the SHA-256 and leaves the binary in out-dir (default ./verified-out). Needs Docker.
set -eu
cd "$(dirname "$0")/.."
OUT="${1:-$PWD/verified-out}"; mkdir -p "$OUT"
docker build -q -t baal-verified-build:local verified-build >/dev/null
docker run --rm -e BAAL_VESTING_MINT_HEX -e BAAL_VESTING_AUTHORITY_HEX -v "$PWD":/src:ro -v "$OUT":/out baal-verified-build:local
