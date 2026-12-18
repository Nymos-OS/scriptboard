"""FastAPI 서버. 실행: uvicorn app.main:app --reload (backend 폴더에서)"""

from __future__ import annotations

from typing import Literal

from fastapi import Body, FastAPI, File, HTTPException, Query, UploadFile
from fastapi.middleware.cors import CORSMiddleware

import anthropic
from dotenv import load_dotenv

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


def _call_llm(fn, *args):
    """LLM 호출 에러를 사용자에게 보여줄 메시지로 바꾼다."""
    try:
        return fn(*args)
    except BreakdownError as e:
        raise HTTPException(502, str(e)) from e
    except anthropic.AuthenticationError as e:
        raise HTTPException(500, "ANTHROPIC_API_KEY를 확인해 주세요") from e
    except anthropic.RateLimitError as e:
        raise HTTPException(429, "요청이 너무 많아요. 잠시 후 다시 시도해 주세요") from e
    except anthropic.APIStatusError as e:
        raise HTTPException(502, f"LLM 호출 실패 ({e.status_code})") from e
    except anthropic.APIConnectionError as e:
        raise HTTPException(502, "LLM 서버에 연결하지 못했어요") from e


@app.post("/api/breakdown", response_model=Screenplay)
def breakdown(screenplay: Screenplay) -> Screenplay:
    """/api/parse 결과를 그대로 보내면 씬마다 breakdown을 채워서 돌려준다."""
    return _call_llm(extract_breakdown, screenplay)


@app.post("/api/shotlist", response_model=ShotList)
def shotlist(scene: Scene) -> ShotList:
    """씬 하나의 샷리스트 (샷 사이즈, 앵글, 렌즈, 카메라 무빙)."""
    return _call_llm(make_shotlist, scene)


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
