"""LLM 호출은 가짜 클라이언트로 대신한다 (API 키 없이 돌아간다)."""

from pathlib import Path
from types import SimpleNamespace

import pytest

from app.breakdown import (
    BreakdownError,
    BreakdownResult,
    SceneBreakdown,
    extract_breakdown,
    render_scene,
)
from app.parsers import parse_screenplay

SAMPLE = (Path(__file__).parent / "samples" / "korean_sample.txt").read_text(encoding="utf-8")


class FakeMessages:
    def __init__(self, stop_reason="end_turn"):
        self.calls = []
        self.stop_reason = stop_reason

    def parse(self, **kwargs):
        self.calls.append(kwargs)
        # 요청에 들어간 scene_index를 읽어서 그대로 돌려준다
        import re
        idx = [int(m) for m in re.findall(r"\[scene_index=(\d+)\]", kwargs["messages"][0]["content"])]
        parsed = BreakdownResult(scenes=[SceneBreakdown(scene_index=i, props=[f"소품{i}"], costumes=[], makeup=[], vehicles=[], sfx=[], extras=[], animals=[], notes=None, tension=i, mood="calm") for i in idx])
        return SimpleNamespace(stop_reason=self.stop_reason, parsed_output=parsed)


def fake_client(**kw):
    return SimpleNamespace(messages=FakeMessages(**kw))


def test_render_scene_includes_dialogue_and_parenthetical():
    sp = parse_screenplay(SAMPLE)
    text = render_scene(sp.scenes[0])
    assert text.startswith("[scene_index=0] S#1.")
    assert "지연 (혼잣말로): 내일이면 끝이네." in text


def test_extract_fills_every_scene_in_chunks():
    sp = parse_screenplay(SAMPLE)
    client = fake_client()
    out = extract_breakdown(sp, client=client, model="test-model", chunk_size=2)
    assert len(client.messages.calls) == 2  # 씬 3개 / 청크 2
    assert [s.breakdown.props for s in out.scenes] == [["소품0"], ["소품1"], ["소품2"]]
    assert all(s.breakdown is None for s in sp.scenes)  # 원본은 그대로


def test_refusal_raises():
    sp = parse_screenplay(SAMPLE)
    with pytest.raises(BreakdownError):
        extract_breakdown(sp, client=fake_client(stop_reason="refusal"), model="m")


def test_llm_schema_requires_every_field():
    # 선택 필드가 있으면 모델이 빼먹고 빈 브레이크다운이 나온다
    required = set(SceneBreakdown.model_json_schema()["required"])
    assert required == set(SceneBreakdown.model_fields)
