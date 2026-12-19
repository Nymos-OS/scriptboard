"""공개 배포용 보호 장치: 비밀번호, 무료 체험 횟수, 하루 AI 호출 한도, 씬 수 한도.

환경변수로 켠다. 로컬에서는 아무것도 설정하지 않으면 전부 꺼져 있다.
  APP_PASSWORD          설정하면 /api/* 요청에 X-App-Password 헤더가 맞아야 한다.
                        TRIAL_PER_VISITOR 를 켜면 비밀번호 없이도 들어오고,
                        비밀번호를 아는 사람(운영자)은 사람당 체험 한도를 받지 않는다
  TRIAL_PER_VISITOR     방문자 한 명(IP 기준)이 하루에 서버 키로 쓸 수 있는 AI 호출 수. 0 또는 미설정이면 끔
  DAILY_LLM_LIMIT       서버 키로 나가는 하루(한국 시간) 전체 AI 호출 수. 0 또는 미설정이면 무제한
  MAX_BREAKDOWN_SCENES  서버 키로 브레이크다운 한 번에 보낼 수 있는 씬 수. 0 또는 미설정이면 무제한
  ALLOW_USER_KEY        기본 켜짐. X-Anthropic-Key 헤더로 자기 API 키를 보낸 요청은
                        비밀번호와 한도 없이 그 키로 호출한다. "0"이면 끔
  UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN  (또는 KV_REST_API_URL / KV_REST_API_TOKEN)
                        있으면 횟수를 Redis에 센다. 없으면 서버 메모리에 세는데,
                        Vercel처럼 서버가 여러 개 뜨거나 새로 뜨는 곳에서는 정확하지 않다

사용자 키는 그 요청에만 쓰고 저장하거나 로그에 남기지 않는다.
방문자 IP는 소금을 친 해시로만 센다.
"""

from __future__ import annotations

import hashlib
import hmac
import os
import threading
from datetime import datetime, timedelta, timezone

import httpx
from fastapi import HTTPException

KST = timezone(timedelta(hours=9))
OPEN_PATHS = {"/api/health", "/api/config"}
TTL = 2 * 24 * 3600  # 날짜별 카운터는 이틀 뒤 저절로 지운다


def _int_env(name: str) -> int:
    try:
        return max(0, int(os.getenv(name, "0")))
    except ValueError:
        return 0


def _today() -> str:
    return datetime.now(KST).strftime("%Y-%m-%d")


# ── 카운터 저장소 ─────────────────────────────────────────────

class _Memory:
    def __init__(self) -> None:
        self.lock = threading.Lock()
        self.data: dict[str, int] = {}

    def get(self, key: str) -> int:
        with self.lock:
            return self.data.get(key, 0)

    def incr(self, key: str, by: int = 1) -> int:
        with self.lock:
            # 오늘 날짜가 아닌 키는 버린다
            today = _today()
            for k in [k for k in self.data if today not in k]:
                del self.data[k]
            self.data[key] = max(0, self.data.get(key, 0) + by)
            return self.data[key]

    def reset(self) -> None:
        with self.lock:
            self.data.clear()


class _Redis:
    """Upstash Redis REST API. 패키지 없이 httpx로 부른다."""

    def __init__(self, url: str, token: str) -> None:
        self.url = url.rstrip("/")
        self.headers = {"Authorization": f"Bearer {token}"}

    def _pipe(self, *cmds: list) -> list:
        r = httpx.post(f"{self.url}/pipeline", headers=self.headers, json=list(cmds), timeout=5)
        r.raise_for_status()
        return [x.get("result") for x in r.json()]

    def get(self, key: str) -> int:
        return int(self._pipe(["GET", key])[0] or 0)

    def incr(self, key: str, by: int = 1) -> int:
        return int(self._pipe(["INCRBY", key, by], ["EXPIRE", key, TTL])[0])

    def reset(self) -> None:
        pass


_memory = _Memory()


def _store():
    url = os.getenv("UPSTASH_REDIS_REST_URL") or os.getenv("KV_REST_API_URL")
    token = os.getenv("UPSTASH_REDIS_REST_TOKEN") or os.getenv("KV_REST_API_TOKEN")
    if url and token:
        return _Redis(url, token)
    return _memory


def _safe(fn, default):
    """저장소가 잠깐 안 될 때 서비스 전체가 멈추지 않게 한다."""
    try:
        return fn()
    except httpx.HTTPError:
        return default


# ── 설정 ─────────────────────────────────────────────────────

def user_key_allowed() -> bool:
    return os.getenv("ALLOW_USER_KEY", "1") != "0"


def user_key(given: str | None) -> str | None:
    """요청 헤더의 사용자 API 키. 허용 안 되거나 형식이 아니면 None."""
    key = (given or "").strip()
    if not user_key_allowed() or not key.startswith("sk-ant-") or len(key) > 300:
        return None
    return key


def password() -> str:
    return os.getenv("APP_PASSWORD", "")


def password_ok(given: str | None) -> bool:
    pw = password()
    return not pw or hmac.compare_digest((given or "").encode(), pw.encode())


def trial_per_visitor() -> int:
    return _int_env("TRIAL_PER_VISITOR")


def password_required() -> bool:
    """비밀번호 없이는 아예 못 들어오는지. 무료 체험이 켜져 있으면 누구나 들어온다."""
    return bool(password()) and not trial_per_visitor()


MAX_PW_FAILS = 10  # 방문자 한 명이 하루에 틀릴 수 있는 비밀번호 횟수


def _fail_key(vid: str) -> str:
    return f"pwfail:{_today()}:{vid}"


def locked_out(vid: str) -> bool:
    return _safe(lambda: _store().get(_fail_key(vid)), 0) >= MAX_PW_FAILS


def note_password(vid: str, given: str | None) -> None:
    """비밀번호를 보낸 요청을 검사한다. 하루에 많이 틀리면 그날은 막는다 (무차별 대입 방지).
    막힌 동안에는 맞는 비밀번호를 보내도 받지 않는다."""
    if not password() or given is None:
        return
    if locked_out(vid):
        raise HTTPException(429, "비밀번호를 너무 많이 틀렸어요. 내일 다시 시도해 주세요")
    if not password_ok(given):
        _safe(lambda: _store().incr(_fail_key(vid)), 0)


def is_owner(given_password: str | None) -> bool:
    """비밀번호를 설정했고 맞게 보낸 사람. 사람당 체험 한도를 받지 않는다.
    (note_password 를 먼저 거친 요청에만 쓴다)"""
    return bool(password()) and given_password is not None and password_ok(given_password)


def visitor_id(ip: str | None) -> str:
    salt = os.getenv("APP_PASSWORD", "") + os.getenv("VISITOR_SALT", "scriptboard")
    return hashlib.sha256(f"{salt}:{ip or '-'}".encode()).hexdigest()[:20]


def _global_key() -> str:
    return f"llm:{_today()}"


def _visitor_key(vid: str) -> str:
    return f"trial:{_today()}:{vid}"


# ── 남은 횟수 ────────────────────────────────────────────────

def llm_left() -> int | None:
    limit = _int_env("DAILY_LLM_LIMIT")
    if not limit:
        return None
    used = _safe(lambda: _store().get(_global_key()), 0)
    return max(0, limit - used)


def trial_left(vid: str, owner: bool = False) -> int | None:
    """이 방문자가 오늘 서버 키로 더 쓸 수 있는 횟수. 한도가 없으면 None."""
    left = llm_left()
    per = trial_per_visitor()
    if per and not owner:
        used = _safe(lambda: _store().get(_visitor_key(vid)), 0)
        mine = max(0, per - used)
        left = mine if left is None else min(left, mine)
    return left


def take_llm_call(vid: str = "-", owner: bool = False) -> list[str]:
    """서버 키로 AI 호출 한 번을 쓴다. 한도를 넘으면 429. 돌려줄 때 쓸 카운터 이름을 준다."""
    store = _store()
    limit = _int_env("DAILY_LLM_LIMIT")
    per = 0 if owner else trial_per_visitor()
    taken: list[str] = []
    try:
        if per:
            k = _visitor_key(vid)
            taken.append(k)
            if _safe(lambda: store.incr(k), 0) > per:
                raise HTTPException(429, {
                    "code": "trial_used",
                    "message": f"오늘 무료 체험 {per}번을 다 썼어요. 내 API 키를 넣으면 계속 쓸 수 있어요",
                })
        if limit:
            k = _global_key()
            taken.append(k)
            if _safe(lambda: store.incr(k), 0) > limit:
                raise HTTPException(429, {
                    "code": "server_limit",
                    "message": "오늘 이 서버의 무료 AI 사용량이 다 찼어요. 내 API 키를 넣으면 바로 쓸 수 있어요",
                })
    except HTTPException:
        for k in taken:
            _safe(lambda k=k: store.incr(k, -1), 0)
        raise
    return taken


def refund_llm_call(taken: list[str]) -> None:
    """호출이 실패하면 이 요청이 쓴 횟수를 돌려준다."""
    store = _store()
    for k in taken:
        _safe(lambda k=k: store.incr(k, -1), 0)


def check_scene_count(n: int) -> None:
    cap = _int_env("MAX_BREAKDOWN_SCENES")
    if cap and n > cap:
        raise HTTPException(413, f"이 서버에서는 브레이크다운을 씬 {cap}개까지만 할 수 있어요 (지금 {n}개). 내 API 키를 넣으면 한도 없이 쓸 수 있어요")


def reset() -> None:
    """테스트용."""
    _memory.reset()
