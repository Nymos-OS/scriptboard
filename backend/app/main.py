"""FastAPI 서버. 실행: uvicorn app.main:app --reload (backend 폴더에서)"""

from __future__ import annotations

from typing import Literal

import os
from pathlib import Path

from fastapi import Body, FastAPI, File, HTTPException, Query, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles

import anthropic
from dotenv import load_dotenv

from . import guard, visitors
from .analysis import Analysis, analyze
from .shotlist import ShotList, make_shotlist
from .schedule import Schedule, build_schedule
from .breakdown import BreakdownError, extract_breakdown
from .parsers import parse_screenplay
from .parsers.pdf import parse_pdf
from .schema import Scene, Screenplay

load_dotenv()  # backend/.env의 ANTHROPIC_API_KEY, LLM_MODEL

app = FastAPI(title="Scriptboard", version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],  # Vite 개발 서버
    allow_methods=["*"],
    allow_headers=["*"],
)



def _client_ip(request: Request) -> str | None:
    # Vercel 등 프록시 뒤에서는 실제 방문자 IP가 헤더로 온다
    for h in ("x-real-ip", "x-vercel-forwarded-for", "x-forwarded-for"):
        v = request.headers.get(h)
        if v:
            return v.split(",")[0].strip()
    return request.client.host if request.client else None


@app.middleware("http")
async def require_password(request: Request, call_next):
    # 공개 배포에서 APP_PASSWORD 를 설정하면 API는 비밀번호가 있어야 쓸 수 있다
    path = request.url.path
    request.state.owner = False
    if path.startswith("/api/") and request.method != "OPTIONS":
        owner, locked = guard.check_password(guard.visitor_id(_client_ip(request)), request.headers.get("x-app-password"))
        request.state.owner = owner
        if path not in guard.OPEN_PATHS and guard.password_required() and not owner:
            if not guard.user_key(request.headers.get("x-anthropic-key")):
                if locked:
                    return JSONResponse({"detail": "비밀번호를 너무 많이 틀렸어요. 내일 다시 시도해 주세요"}, status_code=429)
                return JSONResponse({"detail": "비밀번호가 맞지 않아요"}, status_code=401)
    return await call_next(request)


MAX_BYTES = 20 * 1024 * 1024  # PDF 시나리오집도 받을 수 있게


def _decode(data: bytes) -> str:
    # 한국 시나리오는 아직 CP949(EUC-KR)로 저장된 파일이 많다
    for enc in ("utf-8-sig", "cp949"):
        try:
            return data.decode(enc)
        except UnicodeDecodeError:
            continue
    raise HTTPException(400, "텍스트 인코딩을 알 수 없어요 (UTF-8 또는 CP949만 지원)")


@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


def _visitor(request: Request) -> tuple[str, bool]:
    return guard.visitor_id(_client_ip(request)), bool(getattr(request.state, "owner", False))


@app.get("/api/config")
def config(request: Request) -> dict:
    """화면이 처음 뜰 때 묻는 서버 설정: 비밀번호 필요 여부, 이 방문자가 오늘 더 쓸 수 있는 AI 호출 수."""
    vid, owner = _visitor(request)
    if request.query_params.get("visit") == "1":  # 화면이 처음 뜰 때만 방문으로 센다
        visitors.record(_client_ip(request), request.headers, "visit", owner=owner)
    return {
        "password_required": guard.password_required(),
        "trial": guard.trial_on() and not owner,
        "owner": owner,
        "left_today": guard.trial_left(vid, owner),
        "user_key_allowed": guard.user_key_allowed(),
    }


@app.get("/api/admin/visitors")
def admin_visitors(request: Request) -> dict:
    """운영자(비밀번호를 맞게 보낸 사람)만 볼 수 있는 최근 방문 기록."""
    if not getattr(request.state, "owner", False):
        raise HTTPException(403, "운영자 비밀번호로 들어와야 볼 수 있어요")
    return {"enabled": visitors.enabled(), "days": visitors.days(), "visitors": visitors.recent()}


@app.post("/api/parse", response_model=Screenplay)
async def parse(
    file: UploadFile = File(...),
    fmt: Literal["fountain", "korean"] | None = Query(None, description="비우면 자동 감지"),
) -> Screenplay:
    data = await file.read()
    if len(data) > MAX_BYTES:
        raise HTTPException(413, "파일이 너무 커요 (최대 20MB)")
    if data[:5] == b"%PDF-":
        try:
            return parse_pdf(data)
        except Exception as e:  # 깨진 PDF, 암호 걸린 PDF 등
            raise HTTPException(400, "PDF를 읽지 못했어요. 텍스트가 들어 있는 PDF인지 확인해 주세요 (스캔 이미지는 안 돼요)") from e
    return parse_screenplay(_decode(data), fmt)


def _call_llm(request: Request, kind: str, fn, *args):
    """LLM 호출. 사용자가 자기 키를 보냈으면 그 키로, 한도 없이 부른다.
    아니면 서버 키로 부르고 하루 한도를 센다 (실패하면 돌려준다)."""
    own_key = guard.user_key(request.headers.get("x-anthropic-key"))
    if own_key:
        client = anthropic.Anthropic(api_key=own_key)
        result = _llm_errors(fn, *args, client=client, own_key=True)
        visitors.record(_client_ip(request), request.headers, kind, own_key=True)
        return result
    vid, owner = _visitor(request)
    taken = guard.take_llm_call(kind, vid, owner)
    try:
        result = _llm_errors(fn, *args)
    except BaseException:
        guard.refund_llm_call(taken)
        raise
    visitors.record(_client_ip(request), request.headers, kind, owner=owner)
    return result


def _llm_errors(fn, *args, client: anthropic.Anthropic | None = None, own_key: bool = False):
    try:
        return fn(*args, client=client) if client else fn(*args)
    except BreakdownError as e:
        raise HTTPException(502, str(e)) from e
    except anthropic.AuthenticationError as e:
        if own_key:
            raise HTTPException(400, "입력한 API 키가 맞지 않아요. Anthropic Console에서 키를 다시 확인해 주세요") from e
        raise HTTPException(500, "ANTHROPIC_API_KEY를 확인해 주세요") from e
    except anthropic.PermissionDeniedError as e:
        raise HTTPException(400 if own_key else 502, "이 API 키로는 이 모델을 쓸 수 없어요") from e
    except anthropic.RateLimitError as e:
        raise HTTPException(429, "요청이 너무 많아요. 잠시 후 다시 시도해 주세요") from e
    except anthropic.APIStatusError as e:
        msg = str(e).lower()
        out_of_money = e.status_code == 400 and ("credit" in msg or "usage limit" in msg)
        if own_key and out_of_money:
            raise HTTPException(400, "API 크레딧이 부족해요. Anthropic Console의 Billing에서 충전해 주세요") from e
        if out_of_money:  # 서버 키의 월 사용 한도나 크레딧이 다 됐다: 자기 키를 넣으면 계속 쓸 수 있다
            raise HTTPException(429, {
                "code": "server_limit",
                "message": "이번 달 이 서버의 무료 AI 사용량이 다 찼어요. 내 API 키를 넣으면 바로 쓸 수 있어요",
            }) from e
        raise HTTPException(502, f"LLM 호출 실패 ({e.status_code})") from e
    except anthropic.APIConnectionError as e:
        raise HTTPException(502, "LLM 서버에 연결하지 못했어요") from e


@app.post("/api/breakdown", response_model=Screenplay)
def breakdown(screenplay: Screenplay, request: Request) -> Screenplay:
    """/api/parse 결과를 그대로 보내면 씬마다 breakdown을 채워서 돌려준다."""
    if not guard.user_key(request.headers.get("x-anthropic-key")):
        guard.check_scene_count(len(screenplay.scenes))  # 자기 키면 씬 수 한도 없음
    return _call_llm(request, "breakdown", extract_breakdown, screenplay)


@app.post("/api/shotlist", response_model=ShotList)
def shotlist(scene: Scene, request: Request) -> ShotList:
    """씬 하나의 샷리스트 (샷 사이즈, 앵글, 렌즈, 카메라 무빙)."""
    return _call_llm(request, "shotlist", make_shotlist, scene)


@app.post("/api/analysis", response_model=Analysis)
def analysis(screenplay: Screenplay) -> Analysis:
    """인물별 대사량, 장소/시간 분포, 감정 곡선 (브레이크다운 후에 채워짐)."""
    return analyze(screenplay)


@app.post("/api/schedule", response_model=Schedule)
def schedule(
    screenplay: Screenplay = Body(...),
    pages_per_day: float = Query(5.0, gt=0, le=20, description="하루 촬영 분량 (표준 시나리오 쪽수)"),
) -> Schedule:
    """같은 장소를 몰아 찍고 배우 대기일을 줄이는 촬영 순서 초안."""
    return build_schedule(screenplay, pages_per_day)


# 배포용: 빌드한 화면(frontend/dist)이 있으면 같은 주소에서 띄운다 (Docker 이미지에서 STATIC_DIR 지정)
_static = os.getenv("STATIC_DIR")
if _static and Path(_static).is_dir():
    app.mount("/", StaticFiles(directory=_static, html=True), name="web")
