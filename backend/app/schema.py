"""씬 데이터 스키마.

모든 기능(브레이크다운, 분석, 스케줄, 샷리스트)은 이 구조 위에서 동작한다.
파서는 Fountain이든 한국어 시나리오든 결국 Screenplay 하나를 만들어낸다.
"""

from __future__ import annotations

from enum import Enum
from typing import Literal

from pydantic import BaseModel, Field, computed_field


class IntExt(str, Enum):
    INT = "INT"          # 실내
    EXT = "EXT"          # 실외
    INT_EXT = "INT/EXT"  # 실내외 겸용
    UNKNOWN = "UNKNOWN"


class TimeOfDay(str, Enum):
    DAY = "DAY"          # 낮, 아침, 오후
    NIGHT = "NIGHT"      # 밤, 저녁 늦게
    DAWN = "DAWN"        # 새벽
    DUSK = "DUSK"        # 해질녘, 저녁
    CONTINUOUS = "CONTINUOUS"  # 연속
    UNKNOWN = "UNKNOWN"


class ElementType(str, Enum):
    ACTION = "action"            # 지문
    DIALOGUE = "dialogue"        # 대사
    TRANSITION = "transition"    # CUT TO:, 디졸브 등


class Element(BaseModel):
    """씬 안의 한 줄(또는 한 덩어리)."""

    type: ElementType
    text: str
    character: str | None = None        # 대사일 때 말하는 인물 (정규화된 이름)
    extension: str | None = None        # V.O., O.S., E(소리만) 등
    parenthetical: str | None = None    # (작게), (웃으며) 같은 연기 지시
    line: int                           # 원본 파일에서의 줄 번호 (1부터)


class Breakdown(BaseModel):
    """제작 브레이크다운. 1단계에서는 LLM이 채운다. 파서는 비워둔다."""

    props: list[str] = Field(default_factory=list)          # 소품
    costumes: list[str] = Field(default_factory=list)       # 의상
    makeup: list[str] = Field(default_factory=list)         # 분장
    vehicles: list[str] = Field(default_factory=list)       # 차량
    sfx: list[str] = Field(default_factory=list)            # 특수효과
    extras: list[str] = Field(default_factory=list)         # 보조출연
    animals: list[str] = Field(default_factory=list)        # 동물 (애니멀 랭글러가 따로 관리)
    notes: str | None = None
    # 분석용: 씬의 긴장도(0~10)와 정서를 한 단어로. 감정 곡선에 쓴다
    tension: int | None = None
    mood: str | None = None


class Scene(BaseModel):
    index: int                      # 파일 내 순서 (0부터)
    number: str | None = None       # 시나리오에 적힌 씬 번호 ("12", "12A")
    heading: str                    # 원본 씬 헤딩 그대로
    int_ext: IntExt = IntExt.UNKNOWN
    location: str                   # "카페", "민수의 방"
    sub_location: str | None = None  # "카페 - 화장실"이면 "화장실"
    time_of_day: TimeOfDay = TimeOfDay.UNKNOWN
    time_raw: str | None = None     # 원본 시간 표기 ("늦은 오후")
    characters: list[str] = Field(default_factory=list)  # 대사가 있는 인물 (등장 순)
    elements: list[Element] = Field(default_factory=list)
    start_line: int
    end_line: int
    breakdown: Breakdown | None = None

    @computed_field  # type: ignore[prop-decorator]
    @property
    def dialogue_count(self) -> int:
        return sum(1 for e in self.elements if e.type == ElementType.DIALOGUE)


class Screenplay(BaseModel):
    format: Literal["fountain", "korean"]
    title: str | None = None
    metadata: dict[str, str] = Field(default_factory=dict)  # 타이틀 페이지 정보
    scenes: list[Scene] = Field(default_factory=list)

    @computed_field  # type: ignore[prop-decorator]
    @property
    def characters(self) -> list[str]:
        seen: dict[str, None] = {}
        for s in self.scenes:
            for c in s.characters:
                seen.setdefault(c, None)
        return list(seen)

    @computed_field  # type: ignore[prop-decorator]
    @property
    def locations(self) -> list[str]:
        seen: dict[str, None] = {}
        for s in self.scenes:
            seen.setdefault(s.location, None)
        return list(seen)
