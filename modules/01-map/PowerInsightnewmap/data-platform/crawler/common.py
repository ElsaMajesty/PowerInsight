# -*- coding: utf-8 -*-
"""灵狐平台采集公共层：会话、鉴权、分页、落盘。

凭证只从环境变量读，不写死在脚本里。抓包拿到 token 后填到 .env。
"""
import json
import os
import random
import time
from datetime import datetime, timedelta
from pathlib import Path

import requests
from dotenv import load_dotenv
from requests.adapters import HTTPAdapter
from urllib3.util.retry import Retry

load_dotenv()

BASE_URL = os.getenv("SPIRITFOX_BASE_URL", "https://business.spiritfox.cn").rstrip("/")
TOKEN = os.getenv("SPIRITFOX_TOKEN", "")
CLIENT_ID = os.getenv("SPIRITFOX_CLIENT_ID", "")
TIMEOUT = int(os.getenv("SPIRITFOX_TIMEOUT", "30"))
RETRY = int(os.getenv("SPIRITFOX_RETRY", "3"))
SLEEP = float(os.getenv("SPIRITFOX_SLEEP", "0.4"))


def _headers(referer: str) -> dict:
    if not TOKEN:
        raise RuntimeError("缺少 SPIRITFOX_TOKEN，请先抓包填入 .env")
    return {
        "accept": "application/json, text/plain, */*",
        "accept-language": "zh-CN,zh;q=0.9",
        "authorization": TOKEN if TOKEN.startswith("Bearer ") else f"Bearer {TOKEN}",
        "clientid": CLIENT_ID,
        "content-language": "zh_CN",
        "content-type": "application/json;charset=UTF-8",
        "origin": BASE_URL,
        "referer": f"{BASE_URL}/{referer}",
        "user-agent": (
            "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) "
            "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36"
        ),
    }


def make_session() -> requests.Session:
    s = requests.Session()
    retry = Retry(total=RETRY, backoff_factor=0.5, status_forcelist=[429, 500, 502, 503, 504])
    adapter = HTTPAdapter(max_retries=retry, pool_maxsize=16)
    s.mount("https://", adapter)
    s.mount("http://", adapter)
    return s


def request(sess: requests.Session, method: str, api_path: str, referer: str,
            params=None, payload=None) -> dict:
    """统一请求：校验 code==200，401/403 直接抛出，避免把登录失效写成空数据。"""
    url = f"{BASE_URL}{api_path}"
    for attempt in range(RETRY):
        time.sleep(SLEEP + random.uniform(0.05, 0.35))
        try:
            resp = sess.request(
                method, url, params=params, json=payload,
                headers=_headers(referer), timeout=TIMEOUT,
            )
        except requests.RequestException as exc:
            if attempt == RETRY - 1:
                raise
            print(f"[retry {attempt + 1}] {api_path} {exc}")
            continue

        if resp.status_code in (401, 403):
            raise PermissionError(f"凭证失效 {resp.status_code}，重新抓 token 更新 .env")
        resp.raise_for_status()

        body = resp.json()
        code = body.get("code")
        if code == 500:
            # 平台对无数据日期返回 500，交给调用方当作 nodata 处理
            return body
        if code != 200:
            raise RuntimeError(f"{api_path} code={code} msg={body.get('msg')}")
        return body
    raise RuntimeError(f"{api_path} 重试耗尽")


def date_range(start: str, end: str):
    cur = datetime.strptime(start, "%Y-%m-%d")
    stop = datetime.strptime(end, "%Y-%m-%d")
    while cur <= stop:
        yield cur.strftime("%Y-%m-%d")
        cur += timedelta(days=1)


def dump(path: Path, body: dict):
    path.parent.mkdir(parents=True, exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        json.dump(body, f, ensure_ascii=False, separators=(",", ":"))


def append_log(log_path: Path, line: str):
    log_path.parent.mkdir(parents=True, exist_ok=True)
    with open(log_path, "a", encoding="utf-8") as f:
        f.write(line.rstrip() + "\n")


def run_days(days, worker: int, fetch_one):
    """并发跑按天采集。fetch_one(date) 自己负责落盘与日志。"""
    from concurrent.futures import ThreadPoolExecutor, as_completed

    with ThreadPoolExecutor(max_workers=worker) as pool:
        futures = {pool.submit(fetch_one, d): d for d in days}
        for fut in as_completed(futures):
            day = futures[fut]
            try:
                print(f"{day} {fut.result()}")
            except Exception as exc:
                print(f"{day} fail {exc}")
