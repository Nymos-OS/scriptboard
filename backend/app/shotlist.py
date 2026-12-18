"""씬 → 샷리스트. 씬 하나를 Claude에 보내 촬영용 샷 목록을 받는다.

비용을 아끼려고 씬 단위로, 사용자가 원할 때만 만든다.
"""

from __future__ import annotations

import os
from enum import Enum

import anthropic
from pydantic import BaseModel

from .breakdown import DEFAULT_MODEL, BreakdownError, render_scene
from .schema import Scene


class ShotSize(str, Enum):
    EWS = "EWS"   # 익스트림 와이드
    WS = "WS"     # 와이드 (풀샷)
    MS = "MS"     # 미디엄 (허리 위)
    MCU = "MCU"   # 미디엄 클로즈업 (가슴 위)
    CU = "CU"     # 클로즈업 (얼굴)
    ECU = "ECU"   # 익스트림 클로즈업 (눈, 손, 소품 디테일)
    INSERT = "INSERT"  # 소품 인서트


class Angle(str, Enum):
    EYE = "eye"           # 눈높이
    HIGH = "high"         # 하이 앵글 (내려다봄)
    LOW = "low"           # 로우 앵글 (올려다봄)
    OVERHEAD = "overhead"  # 부감 (수직)
    DUTCH = "dutch"       # 기울어진 앵글


class Movement(str, Enum):
    STATIC = "static"
    PAN = "pan"
    TILT = "tilt"
    DOLLY_IN = "dolly_in"
    DOLLY_OUT = "dolly_out"
    TRACK = "track"         # 인물 따라가기 (좌우)
    HANDHELD = "handheld"
    CRANE = "crane"


class Shot(BaseModel):
    shot: int                 # 1부터
    size: ShotSize
    angle: Angle
    movement: Movement
    lens_mm: int              # 예: 24, 35, 50, 85
    subjects: list[str]       # 화면에 잡히는 인물/대상 (인물 이름 또는 소품)
    description: str          # 무엇을 어떻게 찍는지 한두 문장
    covers: str               # 이 샷이 담당하는 대사/지문 구간 (짧게 인용)
    seconds: int              # 예상 길이(초)


class ShotList(BaseModel):
    scene_index: int
    approach: str             # 이 씬의 촬영 컨셉 한 문장
    shots: list[Shot]


class _LLMShotList(BaseModel):
    approach: str
    shots: list[Shot]


SYSTEM_PROMPT = """너는 영화 촬영감독(DP)이다. 씬 하나를 받아 실제 촬영에 쓸 샷리스트를 만든다.

- 씬의 극적 목적이 드러나도록 샷을 설계한다. 마스터 샷 하나와 커버리지(리버스, 클로즈업, 인서트)를 균형 있게.
- 샷 수는 씬 분량에 맞춘다: 짧은 씬 2~4개, 보통 5~8개, 긴 대화 씬 최대 12개.
- size: EWS, WS, MS, MCU, CU, ECU, INSERT 중 하나
- angle: eye, high, low, overhead, dutch 중 하나
- movement: static, pan, tilt, dolly_in, dolly_out, track, handheld, crane 중 하나
- lens_mm: 실제 쓰는 초점거리 (14~135)
- subjects: 화면에 잡히는 인물 이름(시나리오 표기 그대로) 또는 소품
- description, covers, approach는 시나리오와 같은 언어로 짧게 쓴다
- seconds: 편집본에서 쓰일 예상 길이"""


def make_shotlist(
    scene: Scene,
    client: anthropic.Anthropic | None = None,
    model: str | None = None,
) -> ShotList:
    client = client or anthropic.Anthropic()
    model = model or os.getenv("LLM_MODEL", DEFAULT_MODEL)
    response = client.messages.parse(
        model=model,
        max_tokens=16000,
        system=SYSTEM_PROMPT,
        output_config={"effort": "low"},
        messages=[{"role": "user", "content": render_scene(scene)}],
        output_format=_LLMShotList,
    )
    if response.stop_reason == "refusal":
        raise BreakdownError("모델이 이 씬의 샷리스트 작성을 거절했어요")
    if response.stop_reason == "max_tokens":
        raise BreakdownError("응답이 잘렸어요")
    parsed: _LLMShotList = response.parsed_output
    shots = [s.model_copy(update={"shot": i}) for i, s in enumerate(parsed.shots, start=1)]
    return ShotList(scene_index=scene.index, approach=parsed.approach, shots=shots)
