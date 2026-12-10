#!/usr/bin/env bash
# Build the web release: dist/powerinsight-web-<version>.zip
# Version comes from APP_VERSION in web/app.js.
set -euo pipefail
cd "$(dirname "$0")/.."

VER=$(grep -o "APP_VERSION = '[^']*'" web/app.js | sed "s/.*'\(.*\)'/\1/")
[ -n "$VER" ] || { echo "cannot read APP_VERSION from web/app.js"; exit 1; }

OUT="dist/powerinsight-web-$VER"
rm -rf "$OUT" "dist/powerinsight-web-$VER.zip"
mkdir -p "$OUT"
cp web/index.html web/app.js web/styles.css web/favicon.svg web/README.md "$OUT/"
mkdir -p "$OUT/server" "$OUT/etl"
cp server/app.py "$OUT/server/"
cp etl/build_db.py etl/schema.sql "$OUT/etl/"
cp "Start PowerInsight.command" "$OUT/Start PowerInsight.command"
chmod +x "$OUT/Start PowerInsight.command"
cat > "$OUT/START-HERE.txt" <<'TXT'
PowerInsight Web (local database, macOS)

Quickest: double-click "Start PowerInsight.command" in this folder.
(The terminal builds the database, starts the service and opens the browser; close the window to stop it.)

Manual three steps:
1. cd into this folder
2. python3 server/app.py        # default http://127.0.0.1:1881
3. open http://127.0.0.1:1881

Account: 张宝琦      Password: Frozen ELSA 122159
TXT

( cd dist && zip -qrX "powerinsight-web-$VER.zip" "powerinsight-web-$VER" -x '*.DS_Store' )
echo "built dist/powerinsight-web-$VER.zip"
ls -lh "dist/powerinsight-web-$VER.zip"