"""두 파서가 같이 쓰는 정규화 함수들."""

from __future__ import annotations

import re

from ..schema import Element, ElementType, IntExt, Scene, Screenplay, TimeOfDay

# 표기 → 정규화 값. 긴 표기부터 검사하도록 정렬해서 쓴다.
_TIME_WORDS: dict[str, TimeOfDay] = {
    # 한국어
    "낮": TimeOfDay.DAY, "아침": TimeOfDay.DAY, "오전": TimeOfDay.DAY, "오후": TimeOfDay.DAY,
    "점심": TimeOfDay.DAY, "한낮": TimeOfDay.DAY, "늦은 오후": TimeOfDay.DAY,
    "밤": TimeOfDay.NIGHT, "심야": TimeOfDay.NIGHT, "한밤": TimeOfDay.NIGHT,
    "새벽": TimeOfDay.DAWN, "동틀녘": TimeOfDay.DAWN, "여명": TimeOfDay.DAWN,
    "저녁": TimeOfDay.DUSK, "해질녘": TimeOfDay.DUSK, "황혼": TimeOfDay.DUSK, "노을": TimeOfDay.DUSK,
    "연속": TimeOfDay.CONTINUOUS, "계속": TimeOfDay.CONTINUOUS,
    # English
    "DAY": TimeOfDay.DAY, "MORNING": TimeOfDay.DAY, "AFTERNOON": TimeOfDay.DAY, "LATER": TimeOfDay.UNKNOWN,
    "NIGHT": TimeOfDay.NIGHT, "MIDNIGHT": TimeOfDay.NIGHT, "EVENING": TimeOfDay.DUSK,
    "DAWN": TimeOfDay.DAWN, "SUNRISE": TimeOfDay.DAWN, "FIRST LIGHT": TimeOfDay.DAWN,
    "TWILIGHT": TimeOfDay.DUSK,
    "DUSK": TimeOfDay.DUSK, "SUNSET": TimeOfDay.DUSK, "MAGIC HOUR": TimeOfDay.DUSK,
    "CONTINUOUS": TimeOfDay.CONTINUOUS, "SAME": TimeOfDay.CONTINUOUS,
}
_TIME_KEYS = sorted(_TIME_WORDS, key=len, reverse=True)


def normalize_time(raw: str | None) -> TimeOfDay:
    if not raw:
        return TimeOfDay.UNKNOWN
    text = raw.strip().upper()
    for key in _TIME_KEYS:
        if key.upper() in text:
            return _TIME_WORDS[key]
    return TimeOfDay.UNKNOWN


def is_time_word(text: str) -> bool:
    t = text.strip().upper()
    return normalize_time(text) != TimeOfDay.UNKNOWN or t in INHERIT_TIME_RAW


_KO_INT = ("실내", "내부", "內")
_KO_EXT = ("실외", "외부", "야외", "外")


def detect_int_ext_ko(text: str) -> IntExt:
    has_int = any(w in text for w in _KO_INT)
    has_ext = any(w in text for w in _KO_EXT)
    if has_int and has_ext:
        return IntExt.INT_EXT
    if has_int:
        return IntExt.INT
    if has_ext:
        return IntExt.EXT
    return IntExt.UNKNOWN


_EXT_RE = re.compile(r"\s*\(\s*(V\.?O\.?|O\.?S\.?|O\.?C\.?|CONT'?D|E|F|N|목소리|소리|전화|내레이션|NA)\s*\)\s*$", re.I)


def split_character(raw: str) -> tuple[str, str | None]:
    """'민수(E)' → ('민수', 'E'), 'JOHN (V.O.)' → ('JOHN', 'V.O.')."""
    name = raw.strip()
    ext = None
    m = _EXT_RE.search(name)
    if m:
        ext = m.group(1).upper()
        name = name[: m.start()].strip()
    return name, ext


def finish_scene(scene: Scene) -> Scene:
    """대사 인물 목록을 채운다 (등장 순, 중복 제거)."""
    seen: dict[str, None] = {}
    for e in scene.elements:
        if e.type == ElementType.DIALOGUE and e.character:
            seen.setdefault(e.character, None)
    scene.characters = list(seen)
    return scene


def append_action(scene: Scene, text: str, line: int) -> None:
    """연속된 지문 줄은 한 덩어리로 합친다."""
    last = scene.elements[-1] if scene.elements else None
    if last and last.type == ElementType.ACTION and last.line + last.text.count("\n") + 1 == line:
        last.text += "\n" + text
    else:
        scene.elements.append(Element(type=ElementType.ACTION, text=text, line=line))


SAME_LOCATION = {"SAME", "SAME LOCATION", "같은 장소", "동 장소", "상동"}
INHERIT_TIME_RAW = {"LATER", "MOMENTS LATER", "SAME", "잠시 후", "잠시후", "조금 후"}


def resolve_continuity(sp: Screenplay) -> Screenplay:
    """'SAME' 장소와 'CONTINUOUS'/'LATER' 시간을 앞 씬 값으로 채운다.

    스케줄을 짤 때는 실제 장소와 낮/밤이 필요하기 때문. 원래 표기는 heading과
    time_raw에 그대로 남는다.
    """
    prev: Scene | None = None
    for s in sp.scenes:
        if prev is not None:
            if s.location.strip().upper() in SAME_LOCATION:
                s.location = prev.location
                s.sub_location = s.sub_location or prev.sub_location
                if s.int_ext == IntExt.UNKNOWN:
                    s.int_ext = prev.int_ext
            raw = (s.time_raw or "").strip().upper()
            if s.time_of_day == TimeOfDay.CONTINUOUS or raw in INHERIT_TIME_RAW:
                if prev.time_of_day not in (TimeOfDay.UNKNOWN, TimeOfDay.CONTINUOUS):
                    s.time_of_day = prev.time_of_day
        prev = s
    return sp
