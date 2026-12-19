"""공개 배포용 보호 장치: 비밀번호, 하루 AI 호출 한도, 브레이크다운 씬 수 한도.

환경변수로 켠다. 로컬에서는 아무것도 설정하지 않으면 전부 꺼져 있다.
  APP_PASSWORD          설정하면 /api/* 요청에 X-App-Password 헤더가 맞아야 한다
  DAILY_LLM_LIMIT       하루(한국 시간) AI 호출 횟수 한도. 0 또는 미설정이면 무제한
  MAX_BREAKDOWN_SCENES  브레이크다운 한 번에 보낼 수 있는 씬 수. 0 또는 미설정이면 무제한
  ALLOW_USER_KEY        기본 켜짐. X-Anthropic-Key 헤더로 자기 API 키를 보낸 요청은
                        비밀번호와 한도 없이 그 키로 호출한다. "0"이면 끔

사용자 키는 그 요청에만 쓰고 저장하거나 로그에 남기지 않는다.
"""

from __future__ import annotations

import hmac
import os
import threading
from datetime import datetime, timedelta, timezone

from fastapi import HTTPException

KST = timezone(timedelta(hours=9))
OPEN_PATHS = {"/api/health", "/api/config"}

_lock = threading.Lock()
_day = ""
_used = 0


def _int_env(name: str) -> int:
    try:
        return max(0, int(os.getenv(name, "0")))
    except ValueError:
        return 0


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


def _today() -> str:
    return datetime.now(KST).strftime("%Y-%m-%d")


def llm_left() -> int | None:
    limit = _int_env("DAILY_LLM_LIMIT")
    if not limit:
        return None
    with _lock:
        used = _used if _day == _today() else 0
    return max(0, limit - used)


def take_llm_call() -> None:
    """AI 호출 한 번을 쓴다. 한도를 넘으면 429."""
    global _day, _used
    limit = _int_env("DAILY_LLM_LIMIT")
    if not limit:
        return
    with _lock:
        today = _today()
        if _day != today:
            _day, _used = today, 0
        if _used >= limit:
            raise HTTPException(429, "오늘 AI 사용 한도를 다 썼어요. 내일 다시 시도해 주세요")
        _used += 1


def refund_llm_call() -> None:
    """호출이 실패하면 한도를 돌려준다."""
    global _used
    with _lock:
        if _used > 0:
            _used -= 1


def check_scene_count(n: int) -> None:
    cap = _int_env("MAX_BREAKDOWN_SCENES")
    if cap and n > cap:
        raise HTTPException(413, f"이 서버에서는 브레이크다운을 씬 {cap}개까지만 할 수 있어요 (지금 {n}개)")


def reset() -> None:
    """테스트용."""
    global _day, _used
    with _lock:
        _day, _used = "", 0
