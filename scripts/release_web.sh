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
mkdir -p "$OUT/server" "$OUT/etl"
cp server/app.py "$OUT/server/"
cp etl/build_db.py etl/schema.sql "$OUT/etl/"
cp 启动.command "$OUT/Start PowerInsight.command"
chmod +x "$OUT/Start PowerInsight.command"
cat > "$OUT/START-HERE.txt" <<'TXT'
PowerInsight Web 版（本地数据库，macOS）

最快：双击本目录里的「启动.command」
（终端会自动建库、起服务、打开浏览器；关窗口即停服务）

手动三步：
1. cd 到本目录
2. python3 server/app.py        # 默认 http://127.0.0.1:1881
3. 浏览器打开 http://127.0.0.1:1881

账号：张宝琦      密码：Frozen ELSA 122159
数据库：~/PowerInsightData/powerinsight.db（缺失时启动脚本会自动建）

注意：不要双击 index.html（file:// 打不开接口，页面会提示你先启动服务）。
TXT

( cd dist && zip -qrX "powerinsight-web-$VER.zip" "powerinsight-web-$VER" -x '*.DS_Store' )
echo "已生成 dist/powerinsight-web-$VER.zip"
ls -lh "dist/powerinsight-web-$VER.zip"