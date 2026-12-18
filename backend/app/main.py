"""FastAPI 서버. 실행: uvicorn app.main:app --reload (backend 폴더에서)"""

from __future__ import annotations

from typing import Literal

from fastapi import FastAPI, File, HTTPException, Query, UploadFile
from fastapi.middleware.cors import CORSMiddleware

from .parsers import parse_screenplay
from .schema import Screenplay

app = FastAPI(title="Scriptboard", version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],  # Vite 개발 서버
    allow_methods=["*"],
    allow_headers=["*"],
)

MAX_BYTES = 2 * 1024 * 1024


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
        raise HTTPException(413, "파일이 너무 커요 (최대 2MB)")
    return parse_screenplay(_decode(data), fmt)
