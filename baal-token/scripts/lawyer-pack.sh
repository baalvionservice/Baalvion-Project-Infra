#!/bin/sh
# One command to regenerate everything the founder sends to a lawyer:
#   sh scripts/lawyer-pack.sh <output-dir>
# Writes: BAAL-Counsel-Pack-Detailed.pdf (and .html), Word-for-markup/*.docx, README.txt.
# Needs Node 24+, Google Chrome (override with CHROME=...) for the PDF, and pandoc (PANDOC=...) for Word.
# Read-only with respect to the website and the chain: nothing is deployed.
set -eu
cd "$(dirname "$0")/.."
OUT="${1:?usage: sh scripts/lawyer-pack.sh <output-dir>}"
mkdir -p "$OUT"
node scripts/build-lawyer-pack.ts --out "$OUT"
mv -f "$OUT/BAAL-lawyer-pack.html" "$OUT/BAAL-Counsel-Pack-Detailed.html"
CHROME="${CHROME:-/Applications/Google Chrome.app/Contents/MacOS/Google Chrome}"
if [ -x "$CHROME" ]; then
  "$CHROME" --headless=new --disable-gpu --no-pdf-header-footer \
    --print-to-pdf="$OUT/BAAL-Counsel-Pack-Detailed.pdf" "file://$OUT/BAAL-Counsel-Pack-Detailed.html" >/dev/null 2>&1
  echo "wrote $OUT/BAAL-Counsel-Pack-Detailed.pdf"
else
  echo "Chrome not found (set CHROME=...): PDF skipped"
fi
if command -v "${PANDOC:-pandoc}" >/dev/null 2>&1; then
  node scripts/build-lawyer-word.ts --out "$OUT/Word-for-markup"
else
  echo "pandoc not found (set PANDOC=...): Word files skipped"
fi
cat > "$OUT/README.txt" <<'EOT'
BAAL: PACK FOR COUNSEL

SEND TO THE LAWYER:  BAAL-Counsel-Pack-Detailed.pdf  (numbered pages, contents list; start at item 1, the brief).
ALSO:  Word-for-markup/  (same documents as .docx for tracked changes; yellow highlights are decisions for the lawyer)
       BAAL-Counsel-Pack-Detailed.html  (same pack as a web page)

TELL THE LAWYER: nothing is approved; BAAL does not exist (no token, no sale, no pool, no trading).
Mark up items 10-17 first (about a day); items 30-32 need a time-and-fee quote.
Ask for marked-up documents plus the final clean text and the date of approval.

The pack is confidential. It contains no wallet address, key or seed phrase, and none should ever be added.
EOT
echo "done: $OUT"
