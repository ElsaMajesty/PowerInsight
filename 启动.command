#!/bin/bash
# PowerInsight 一键启动（macOS 双击即可）
# 1) 库不存在就先建库  2) 起数据服务  3) 打开浏览器
set -u
cd "$(dirname "$0")" || exit 1

PORT="${PI_PORT:-1881}"
DB="${PI_DB:-$HOME/PowerInsightData/powerinsight.db}"
URL="http://127.0.0.1:$PORT"

echo "⚡ PowerInsight 启动中..."
echo "   仓库：$(pwd)"
echo "   数据库：$DB"

if [ ! -f "$DB" ]; then
  echo "   库里还没有数据，先建库（约 30 秒）…"
  python3 etl/build_db.py --fresh --lean || { echo "建库失败，终止"; read -r -p "按回车关闭"; exit 1; }
fi

if curl -s -m 2 -o /dev/null "$URL/api/health"; then
  echo "   服务已在运行：$URL"
  [ "${PI_NO_OPEN:-0}" = "1" ] || open "$URL"
  exit 0
fi

python3 server/app.py &
PID=$!
trap 'kill $PID 2>/dev/null' INT TERM

for _ in $(seq 1 60); do
  sleep 0.5
  if curl -s -m 2 -o /dev/null "$URL/api/health"; then break; fi
  if ! kill -0 "$PID" 2>/dev/null; then
    echo "❌ 服务启动失败，请看上面的报错"; read -r -p "按回车关闭"; exit 1
  fi
done

echo "   ✅ 已就绪：$URL"
echo "   账号：张宝琦    密码：Frozen ELSA 122159"
echo "   （关掉这个窗口或按 Ctrl+C 即停止服务）"
[ "${PI_NO_OPEN:-0}" = "1" ] || open "$URL"
wait "$PID"