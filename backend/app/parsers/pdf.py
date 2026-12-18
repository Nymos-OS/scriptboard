"""PDF 시나리오 → Fountain 텍스트 변환.

시나리오 PDF는 들여쓰기로 요소를 구분한다:
    왼쪽 끝          지문, 씬 헤딩
    조금 들여쓴 곳    대사
    가운데쯤          인물 이름, (괄호 지시)
책마다 여백이 달라서 x 좌표를 고정값으로 두지 않고, 문서에서 가장 많이 쓰인
들여쓰기 두 개를 찾아 지문/대사 열로 정한다. 그다음 Fountain 텍스트를 만들어
기존 Fountain 파서에 넘긴다.
"""

from __future__ import annotations

import io
import re
from collections import Counter
from dataclasses import dataclass

import pdfplumber

from ..schema import Screenplay
from .fountain import parse_fountain

HEADING_START_RE = re.compile(r"^(INT\.?/EXT|INT/EXT|I/E|INT|EXT|EST)[\. ]", re.I)
SPACES_RE = re.compile(r"\s+")


@dataclass
class Line:
    page: int
    x: float
    top: float
    text: str


def extract_lines(data: bytes) -> tuple[list[Line], float, str | None]:
    lines: list[Line] = []
    width = 612.0
    with pdfplumber.open(io.BytesIO(data)) as pdf:
        title = (pdf.metadata or {}).get("Title") or None
        for pn, page in enumerate(pdf.pages):
            width = float(page.width)
            rows: dict[int, list[dict]] = {}
            for w in page.extract_words(keep_blank_chars=True, x_tolerance=2, y_tolerance=2):
                rows.setdefault(round(w["top"]), []).append(w)
            for top in sorted(rows):
                ws = sorted(rows[top], key=lambda w: w["x0"])
                text = SPACES_RE.sub(" ", " ".join(w["text"] for w in ws)).strip()
                if text:
                    lines.append(Line(pn, float(ws[0]["x0"]), float(top), text))
    return lines, width, title


def _columns(lines: list[Line], width: float) -> tuple[float, float, float]:
    """(지문 x, 대사 x, 가운데 기준 x)를 문서에서 추정한다."""
    center = width * 0.3
    left = Counter(round(l.x) for l in lines if l.x < center)
    if not left:
        return 0.0, 0.0, center
    action_x = min(x for x, _ in left.most_common(3))
    dialogue = [(x, c) for x, c in left.most_common() if x > action_x + 8]
    dialogue_x = dialogue[0][0] if dialogue else action_x + 22
    return float(action_x), float(dialogue_x), center


def _is_upper(text: str) -> bool:
    letters = [c for c in text if c.isalpha()]
    return bool(letters) and all(c.isupper() for c in letters)


def _looks_like_heading_tail(text: str) -> bool:
    return _is_upper(text) and len(text) <= 40


def to_fountain(lines: list[Line], width: float) -> str:
    action_x, dialogue_x, center = _columns(lines, width)
    out: list[str] = []
    mode: str | None = None  # 'action' | 'dialogue' | 'heading'
    prev: Line | None = None
    i = 0

    def blank():
        if out and out[-1] != "":
            out.append("")

    while i < len(lines):
        l = lines[i]
        gap = (l.top - prev.top) if prev and prev.page == l.page else None
        new_para = gap is None or gap > 19 or (prev and prev.page != l.page)

        if l.x >= center:
            if l.text.startswith("("):
                out.append(l.text)  # 괄호 지시: 대사 블록 안
            elif _is_upper(l.text):
                blank()
                out.append(l.text)  # 인물 이름
                mode = "dialogue"
            else:  # 가운데 정렬된 기타 텍스트는 지문으로
                blank()
                out.append("!" + l.text)
                mode = "action"
        elif abs(l.x - dialogue_x) <= 6 and mode == "dialogue":
            out.append(l.text)
        elif l.x <= action_x + 6 and HEADING_START_RE.match(l.text):
            heading = l.text
            # 줄바꿈된 헤딩 합치기: 'INT. 궁전 –' + 'NIGHT'
            while i + 1 < len(lines):
                nxt = lines[i + 1]
                if nxt.page == l.page and nxt.x <= action_x + 6 and nxt.top - l.top < 19 and (
                    heading.endswith(("–", "-", "—")) or _looks_like_heading_tail(nxt.text)
                ):
                    heading = f"{heading} {nxt.text}"
                    l = nxt
                    i += 1
                else:
                    break
            blank()
            out.append("." + heading.replace(" – ", " - ").replace(" — ", " - "))
            out.append("")
            mode = "heading"
        else:
            if mode != "action" or new_para:
                blank()
                # '!'는 Fountain의 강제 지문 표시. 대문자 지문(BANG!)이 인물 이름으로,
                # '. . . some foam'처럼 점으로 시작하는 지문이 씬 헤딩으로 오인되는 것을 막는다
                out.append("!" + l.text)
            else:
                out.append(l.text)
            mode = "action"
        prev = l
        i += 1
    return "\n".join(out) + "\n"


def parse_pdf(data: bytes) -> Screenplay:
    lines, width, title = extract_lines(data)
    sp = parse_fountain(to_fountain(lines, width))
    if title and not sp.title:
        sp.title = title
    return sp
