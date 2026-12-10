#!/usr/bin/env bash
# 数据服务冒烟测试：21 个 GET 接口 + 登录 + 错误日期
# 用法：bash scripts/api_smoke.sh [BASE] [DATE] [MONTH]
set -u
BASE="${1:-http://127.0.0.1:1881}"
DATE="${2:-2026-12-02}"
MONTH="${3:-2026-11}"
NODE="${4:-榆林变}"
fail=0

hit() {
  local path="$1" expect="${2:-200}"
  local code
  code=$(curl -s -m 20 -o /tmp/pi_smoke.json -w '%{http_code}' "$BASE$path")
  if [ "$code" = "$expect" ]; then
    printf 'ok   %-3s %s\n' "$code" "$path"
  else
    printf 'FAIL %-3s %s -> %s\n' "$code" "$path" "$(head -c 160 /tmp/pi_smoke.json)"
    fail=$((fail + 1))
  fi
}

hit "/api/health"
hit "/api/meta/dates?year=2026"
hit "/api/meta/day?date=$DATE"
hit "/api/meta/catalog"
hit "/api/map/overview?date=$DATE"
hit "/api/map/nodes?date=$DATE"
hit "/api/map/node/curve?date=$DATE&node=$(printf '%s' "$NODE" | od -An -tx1 | tr -d ' \n' | sed 's/../%&/g')"
hit "/api/price/spot?date=$DATE&points=96"
hit "/api/price/spot?date=$DATE&points=24"
hit "/api/price/spread?date=$DATE"
hit "/api/price/trade?month=$MONTH"
hit "/api/supply/overview?date=$DATE&dataType=%E6%97%A5%E5%89%8D"
hit "/api/supply/overview?date=$DATE&dataType=%E5%AE%9E%E6%97%B6"
hit "/api/supply/congestion?date=$DATE"
hit "/api/supply/weather?date=$DATE"
hit "/api/supply/load?date=$DATE"
hit "/api/forecast/multi"
hit "/api/forecast/ten"
hit "/api/forecast/month"
hit "/api/forecast/similar"
hit "/api/month/supply"
hit "/api/month/node?month=$MONTH"
hit "/api/month/coal?month=$MONTH"
hit "/api/node/heat?date=$DATE"
hit "/api/forecast/accuracy?runDate=2026-11-30"
hit "/api/report/daily?date=$DATE"

# 越界日期应为 404 NO_DATA
hit "/api/meta/day?date=2019-01-01" 404

# 登录：成功 200，错密码 401
code=$(curl -s -m 10 -o /tmp/pi_login.json -w '%{http_code}' -X POST \
  -H 'Content-Type: application/json' \
  -d '{"username":"admin","password":"'"${PI_ADMIN_PASSWORD:-Frozen ELSA 122159}"'"}' \
  "$BASE/api/auth/login")
[ "$code" = "200" ] && echo "ok   200 POST /api/auth/login" || { echo "FAIL $code POST /api/auth/login"; fail=$((fail + 1)); }

code=$(curl -s -m 10 -o /dev/null -w '%{http_code}' -X POST \
  -H 'Content-Type: application/json' -d '{"username":"admin","password":"x"}' \
  "$BASE/api/auth/login")
[ "$code" = "401" ] && echo "ok   401 错密码" || { echo "FAIL $code 错密码应为 401"; fail=$((fail + 1)); }

if [ "$fail" -eq 0 ]; then
  echo "\n全部通过"
else
  echo "\n$fail 项失败"
  exit 1
fi