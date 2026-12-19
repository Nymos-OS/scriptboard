"""방문 기록: 누가 언제 들어와서 AI를 얼마나 썼는지 운영자가 볼 수 있게 IP 단위로 남긴다.

  LOG_VISITORS       기본 켜짐. "0"이면 아무것도 남기지 않는다
  VISITOR_LOG_DAYS   보관 기간 (기본 30일). 지나면 저절로 지워진다

남기는 것: IP, 나라·도시(Vercel이 주는 대략적인 위치), 처음·마지막 방문 시각, 방문 수,
브레이크다운·샷리스트 횟수, 자기 API 키를 썼는지. 시나리오 내용이나 API 키는 남기지 않는다.
"""

from __future__ import annotations

import json
import os
import re
import time
from datetime import datetime
from urllib.parse import unquote

import httpx

from . import guard

INDEX = "visits"

# 사람이 아닌 접속: 검색·미리보기 봇, 헤드리스 브라우저, 배포 확인 봇
_BOT = re.compile(
    r"bot|crawl|spider|slurp|headless|preview|vercel|lighthouse|pagespeed|facebookexternalhit|embedly|"
    r"curl|wget|python-requests|httpx|go-http|node-fetch|axios|playwright|puppeteer|phantom",
    re.I,
)


def is_bot(user_agent: str | None) -> bool:
    return not user_agent or bool(_BOT.search(user_agent))


def enabled() -> bool:
    return os.getenv("LOG_VISITORS", "1") != "0"


def days() -> int:
    try:
        return max(1, int(os.getenv("VISITOR_LOG_DAYS", "30")))
    except ValueError:
        return 30


def _now_kst() -> str:
    return datetime.now(guard.KST).strftime("%Y-%m-%d %H:%M")


def record(ip: str | None, headers, event: str, *, own_key: bool = False, owner: bool = False) -> None:
    """event: "visit" | "breakdown" | "shotlist". 실패해도 서비스는 계속 돈다."""
    if not enabled() or not ip or is_bot(headers.get("user-agent")):
        return
    store = guard._store()
    key = f"visit:{ip}"
    try:
        raw = store.get_doc(key)
        doc = json.loads(raw) if raw else {
            "ip": ip, "first": _now_kst(), "visits": 0, "breakdown": 0, "shotlist": 0, "own_key": False, "owner": False,
        }
        doc["last"] = _now_kst()
        doc["country"] = headers.get("x-vercel-ip-country") or doc.get("country") or ""
        city = headers.get("x-vercel-ip-city")
        doc["city"] = unquote(city) if city else doc.get("city", "")
        if event == "visit":
            doc["visits"] = doc.get("visits", 0) + 1
        else:
            doc[event] = doc.get(event, 0) + 1
        doc["own_key"] = doc.get("own_key", False) or own_key
        doc["owner"] = doc.get("owner", False) or owner
        ttl = days() * 24 * 3600
        store.set_doc(key, json.dumps(doc, ensure_ascii=False), ttl)
        now = time.time()
        store.zadd(INDEX, ip, now, now - ttl)
    except (httpx.HTTPError, ValueError):
        pass


def recent(limit: int = 300) -> list[dict]:
    store = guard._store()
    try:
        ips = store.zrecent(INDEX, limit)
        docs = store.get_docs([f"visit:{ip}" for ip in ips])
    except httpx.HTTPError:
        return []
    return [json.loads(d) for d in docs if d]
