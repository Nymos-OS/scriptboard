"""시나리오 형식 자동 감지."""

from __future__ import annotations

import re
from typing import Literal

from ..schema import Screenplay
from .fountain import parse_fountain
from .korean import HEADING_RE as KO_HEADING_RE
from .korean import parse_korean

FOUNTAIN_HEADING_RE = re.compile(r"^\s*\.?(INT|EXT|EST|I/E)[\./ ]", re.I | re.M)

Format = Literal["fountain", "korean"]


def detect_format(text: str) -> Format:
    ko = sum(1 for line in text.splitlines() if KO_HEADING_RE.match(line))
    fountain = len(FOUNTAIN_HEADING_RE.findall(text))
    if ko == fountain == 0:
        hangul = len(re.findall(r"[가-힣]", text))
        return "korean" if hangul > len(text) * 0.1 else "fountain"
    return "korean" if ko > fountain else "fountain"


def parse_screenplay(text: str, fmt: Format | None = None) -> Screenplay:
    text = text.lstrip("\ufeff")  # BOM 제거 (윈도우 메모장 저장 파일)
    fmt = fmt or detect_format(text)
    return parse_korean(text) if fmt == "korean" else parse_fountain(text)
