#!/bin/sh
# Downloads the free DB-IP "IP to Country Lite" file (CC BY 4.0, https://db-ip.com) used to tell which country a
# visitor is in. DB-IP publishes a new one each month; run this monthly. The old file is kept if anything is wrong.
set -eu
DIR="${1:-$(dirname "$0")/geoip}"
mkdir -p "$DIR"
chmod 755 "$DIR"
TMP="$DIR/.download.$$"
trap 'rm -f "$TMP"' EXIT
curl -fsSL --max-time 300 -o "$TMP" "https://download.db-ip.com/free/dbip-country-lite-$(date -u +%Y-%m).csv.gz"
gzip -t "$TMP"
LINES=$(gzip -dc "$TMP" | wc -l)
[ "$LINES" -gt 300000 ] || { echo "only $LINES lines, keeping the old file" >&2; exit 1; }
chmod 644 "$TMP"
mv "$TMP" "$DIR/dbip-country-lite.csv.gz"
echo "country file updated: $LINES ranges"
