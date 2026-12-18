"""Fountain 시나리오 파서 (https://fountain.io/syntax).

1단계에 필요한 만큼만 구현한다: 타이틀 페이지, 씬 헤딩(강제 헤딩, 씬 번호 포함),
인물/대사/괄호 지시, 트랜지션, 지문. 노트([[ ]])와 보니야드(/* */)는 지운다.
"""

from __future__ import annotations

import re

from ..schema import Element, ElementType, IntExt, Scene, Screenplay
from .common import append_action, finish_scene, normalize_time, resolve_continuity, split_character

HEADING_RE = re.compile(r"^(INT\.?/EXT|INT/EXT|I/E|INT|EXT|EST)[\. ]\s*(.*)$", re.I)
SCENE_NUM_RE = re.compile(r"\s*#([\w.\-]+)#\s*$")
TRANSITION_RE = re.compile(r"^[A-Z\s]+ TO:$")
TITLE_KEY_RE = re.compile(r"^([A-Za-z][A-Za-z ]*):\s*(.*)$")
TIME_SPLIT_RE = re.compile(r"\s+[-–—]\s+")


def _strip_comments(text: str) -> str:
    # 줄 수가 바뀌지 않도록 지운 부분의 줄바꿈은 남긴다
    keep_newlines = lambda m: "\n" * m.group(0).count("\n")  # noqa: E731
    text = re.sub(r"/\*.*?\*/", keep_newlines, text, flags=re.S)
    return re.sub(r"\[\[.*?\]\]", keep_newlines, text, flags=re.S)


def _int_ext(prefix: str) -> IntExt:
    p = prefix.upper().replace(".", "")
    if p in ("INT/EXT", "I/E"):
        return IntExt.INT_EXT
    if p == "INT":
        return IntExt.INT
    if p in ("EXT", "EST"):
        return IntExt.EXT
    return IntExt.UNKNOWN


def _is_character_line(line: str) -> bool:
    if line.startswith("@"):
        return True
    name = re.sub(r"\(.*?\)", "", line).replace("^", "").strip()
    return bool(name) and name == name.upper() and any(c.isalpha() for c in name)


def parse_fountain(text: str) -> Screenplay:
    lines = _strip_comments(text.replace("\r\n", "\n")).split("\n")
    sp = Screenplay(format="fountain")
    i = 0

    # 타이틀 페이지: 첫 줄이 'Key: value' 형식이면 빈 줄까지
    if lines and TITLE_KEY_RE.match(lines[0]) and not HEADING_RE.match(lines[0]):
        key = None
        while i < len(lines) and lines[i].strip():
            m = TITLE_KEY_RE.match(lines[i])
            if m:
                key = m.group(1).strip()
                sp.metadata[key] = m.group(2).strip()
            elif key:  # 들여쓴 여러 줄 값
                sp.metadata[key] = (sp.metadata[key] + "\n" + lines[i].strip()).strip()
            i += 1
        sp.title = sp.metadata.get("Title")

    scene: Scene | None = None
    n = len(lines)
    while i < n:
        line = lines[i].strip()
        lineno = i + 1
        prev_blank = i == 0 or not lines[i - 1].strip()
        next_blank = i + 1 >= n or not lines[i + 1].strip()

        if not line:
            i += 1
            continue

        # 씬 헤딩 (앞뒤 빈 줄 필요, '.'으로 시작하면 강제)
        forced = line.startswith(".") and not line.startswith("..")
        hm = HEADING_RE.match(line)
        if prev_blank and (forced or (hm and next_blank)):
            if scene:
                scene.end_line = i
                sp.scenes.append(finish_scene(scene))
            heading = line[1:] if forced else line
            number = None
            nm = SCENE_NUM_RE.search(heading)
            if nm:
                number = nm.group(1)
                heading = heading[: nm.start()].strip()
            hm = HEADING_RE.match(heading)
            prefix, rest = (hm.group(1), hm.group(2)) if hm else ("", heading)
            parts = TIME_SPLIT_RE.split(rest)
            time_raw = parts[-1].strip() if len(parts) > 1 else None
            loc_parts = parts[:-1] if time_raw else parts
            scene = Scene(
                index=len(sp.scenes),
                number=number,
                heading=heading,
                int_ext=_int_ext(prefix) if prefix else IntExt.UNKNOWN,
                location=loc_parts[0].strip() or "(UNKNOWN)",
                sub_location=" - ".join(p.strip() for p in loc_parts[1:]) or None,
                time_of_day=normalize_time(time_raw),
                time_raw=time_raw,
                start_line=lineno,
                end_line=lineno,
            )
            i += 1
            continue

        if scene is None:  # 첫 씬 전의 지문은 버린다 (FADE IN: 등)
            i += 1
            continue

        # 트랜지션
        if (line.startswith(">") and not line.endswith("<")) or (
            TRANSITION_RE.match(line) and prev_blank and next_blank
        ):
            scene.elements.append(
                Element(type=ElementType.TRANSITION, text=line.lstrip("> ").strip(), line=lineno)
            )
            i += 1
            continue

        # 인물 + 대사 블록
        if prev_blank and not next_blank and not line.startswith("!") and _is_character_line(line):
            name, ext = split_character(line.lstrip("@").rstrip("^").strip())
            i += 1
            paren: str | None = None
            texts: list[str] = []
            first_line = i + 1
            while i < n and lines[i].strip():
                t = lines[i].strip()
                if t.startswith("(") and t.endswith(")"):
                    if texts:  # 대사 중간의 괄호 지시는 새 대사로 나눈다
                        scene.elements.append(Element(
                            type=ElementType.DIALOGUE, text="\n".join(texts), character=name,
                            extension=ext, parenthetical=paren, line=first_line,
                        ))
                        texts = []
                    paren = t[1:-1].strip()
                    first_line = i + 2
                else:
                    texts.append(t)
                i += 1
            if texts:
                scene.elements.append(Element(
                    type=ElementType.DIALOGUE, text="\n".join(texts), character=name,
                    extension=ext, parenthetical=paren, line=first_line,
                ))
            continue

        append_action(scene, line.lstrip("!"), lineno)
        i += 1

    if scene:
        scene.end_line = n
        sp.scenes.append(finish_scene(scene))
    return resolve_continuity(sp)
