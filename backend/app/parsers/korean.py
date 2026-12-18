"""한국어 시나리오 파서.

지원하는 씬 헤딩 예:
    S#1. 카페 / 낮
    S# 12A. 민수의 방 (밤)
    #3. 지하철 안 - 새벽
    씬 4. 학교 운동장 (실외) / 늦은 오후
    S#5 경찰서 - 취조실 / 밤

지원하는 대사 예:
    민수: 안녕.
    민수 : (작게) 안녕.
    민수(E)   어디야?          ← 이름 뒤 탭이나 공백 2칸 이상
"""

from __future__ import annotations

import re

from ..schema import Element, ElementType, Scene, Screenplay
from .common import (
    append_action,
    detect_int_ext_ko,
    finish_scene,
    is_time_word,
    normalize_time,
    resolve_continuity,
    split_character,
)

HEADING_RE = re.compile(
    r"^\s*(?:S\s*#|씬|SCENE|#)\s*(\d+[A-Za-z]?)(?:\s*[.):]\s*|\s+)(.*?)\s*$", re.I
)
# 이름(최대 10자, 공백 1개까지) + 선택적 (E)/(V.O.) + 구분자(콜론, 탭, 공백 2칸 이상) + 대사
DIALOGUE_RE = re.compile(
    r"^\s*([가-힣A-Za-z0-9]{1,10}(?: [가-힣A-Za-z0-9]{1,10})?(?:\s*\([^)]{1,8}\))?)"
    r"(?:\s*[:：]\s*|\t+|\s{2,})(\S.*)$"
)
PAREN_RE = re.compile(r"^\(([^)]*)\)\s*(.*)$")
TRANSITION_RE = re.compile(
    r"^\s*\(?(CUT TO|DISSOLVE TO|SMASH CUT TO|F\.?\s?I|F\.?\s?O|페이드\s?인|페이드\s?아웃|디졸브|컷\s?투|암전|O\.?L)\)?\s*[.:]?\s*$",
    re.I,
)
INT_EXT_PAREN_RE = re.compile(r"\((실내|실외|내부|외부|야외|실내외)\)")
TITLE_KEY_RE = re.compile(r"^\s*(제목|작가|각본|원작|버전|날짜|Title|Author)\s*[:：]\s*(.+)$", re.I)


def parse_heading(rest: str) -> tuple[str, str | None, str | None]:
    """'카페 - 화장실 (실내) / 낮' → (location, sub_location, time_raw)."""
    text = INT_EXT_PAREN_RE.sub("", rest).strip()
    time_raw: str | None = None

    # 1) 슬래시나 쉼표 뒤 마지막 덩어리가 시간이면 시간
    for sep in ("/", ","):
        if sep in text:
            head, tail = text.rsplit(sep, 1)
            if is_time_word(tail):
                text, time_raw = head.strip(), tail.strip()
                break
    # 2) 괄호 안 시간: '카페 (낮)'
    if time_raw is None:
        m = re.search(r"\(([^)]*)\)\s*$", text)
        if m and is_time_word(m.group(1)):
            time_raw = m.group(1).strip()
            text = text[: m.start()].strip()
    # 3) 대시 뒤 시간: '카페 - 낮'
    if time_raw is None and " - " in text:
        head, tail = text.rsplit(" - ", 1)
        if is_time_word(tail):
            text, time_raw = head.strip(), tail.strip()

    location, sub = text, None
    if " - " in text:
        location, sub = (p.strip() for p in text.split(" - ", 1))
    location = location.strip(" .") or "(장소 미상)"
    return location, sub, time_raw


def _looks_like_dialogue_name(name: str) -> bool:
    # 문장 끝 표현이면 지문일 확률이 높다 ("민수가 웃는다  ..." 같은 경우 방지)
    return not re.search(r"(다|요|며|고|서)$", name.split("(")[0].strip())


def parse_korean(text: str) -> Screenplay:
    lines = text.splitlines()
    sp = Screenplay(format="korean")
    scene: Scene | None = None
    preamble: list[str] = []

    for i, raw in enumerate(lines, start=1):
        line = raw.rstrip()
        stripped = line.strip()

        m = HEADING_RE.match(line)
        if m and m.group(2):
            if scene:
                scene.end_line = i - 1
                sp.scenes.append(finish_scene(scene))
            location, sub, time_raw = parse_heading(m.group(2))
            scene = Scene(
                index=len(sp.scenes),
                number=m.group(1),
                heading=stripped,
                int_ext=detect_int_ext_ko(m.group(2)),
                location=location,
                sub_location=sub,
                time_of_day=normalize_time(time_raw),
                time_raw=time_raw,
                start_line=i,
                end_line=i,
            )
            continue

        if scene is None:
            if stripped:
                preamble.append(stripped)
                km = TITLE_KEY_RE.match(stripped)
                if km:
                    sp.metadata[km.group(1)] = km.group(2).strip()
            continue

        if not stripped:
            continue

        if TRANSITION_RE.match(stripped):
            scene.elements.append(Element(type=ElementType.TRANSITION, text=stripped, line=i))
            continue

        dm = DIALOGUE_RE.match(line)
        if dm and _looks_like_dialogue_name(dm.group(1)):
            name, ext = split_character(dm.group(1))
            body = dm.group(2).strip()
            paren = None
            pm = PAREN_RE.match(body)
            if pm:
                paren, body = pm.group(1).strip(), pm.group(2).strip()
            scene.elements.append(
                Element(
                    type=ElementType.DIALOGUE,
                    text=body,
                    character=name,
                    extension=ext,
                    parenthetical=paren,
                    line=i,
                )
            )
            continue

        # 들여쓰기된 줄이 바로 앞 대사에 이어지면 대사의 연속으로 본다
        last = scene.elements[-1] if scene.elements else None
        if (
            last
            and last.type == ElementType.DIALOGUE
            and raw[:1] in (" ", "\t")
            and last.line + last.text.count("\n") + 1 == i
        ):
            last.text += "\n" + stripped
            continue

        append_action(scene, stripped, i)

    if scene:
        scene.end_line = len(lines)
        sp.scenes.append(finish_scene(scene))

    sp.title = sp.metadata.get("제목") or sp.metadata.get("Title") or (
        preamble[0] if preamble and not TITLE_KEY_RE.match(preamble[0]) else None
    )
    return resolve_continuity(sp)
