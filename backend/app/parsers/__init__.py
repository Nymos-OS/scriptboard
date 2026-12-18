"""시나리오 파서 모음. parse_screenplay()가 형식을 자동 감지해서 알맞은 파서를 고른다."""

from .detect import detect_format, parse_screenplay

__all__ = ["detect_format", "parse_screenplay"]
