#!/usr/bin/env bash
# 打包 Web 版 release：dist/powerinsight-web-<版本>.zip
# 版本号取自 web/app.js 的 APP_VERSION。
set -euo pipefail
cd "$(dirname "$0")/.."

VER=$(grep -o "APP_VERSION = '[^']*'" web/app.js | sed "s/.*'\(.*\)'/\1/")
[ -n "$VER" ] || { echo "读不到 web/app.js 的 APP_VERSION"; exit 1; }

OUT="dist/powerinsight-web-$VER"
rm -rf "$OUT" "dist/powerinsight-web-$VER.zip"
mkdir -p "$OUT"
cp web/index.html web/app.js web/styles.css web/favicon.svg web/README.md "$OUT/"
cat > "$OUT/启动说明.txt" <<'TXT'
PowerInsight Web 版（本地数据库）

1. 确认本地库已建好：~/PowerInsightData/powerinsight.db
   （重建：python3 etl/build_db.py --fresh --lean）
2. 起数据服务：python3 server/app.py
3. 浏览器打开 http://127.0.0.1:1881
   默认账号 admin，密码见 docs/13-本地数据库与合体App.md

本目录是纯静态前端，也可以丢到任意静态服务器；
但接口必须同源（server/app.py 已内置托管本目录）。
TXT

( cd dist && zip -qr "powerinsight-web-$VER.zip" "powerinsight-web-$VER" )
echo "已生成 dist/powerinsight-web-$VER.zip"
ls -lh "dist/powerinsight-web-$VER.zip"