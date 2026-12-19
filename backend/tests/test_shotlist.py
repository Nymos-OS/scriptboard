from pathlib import Path
from types import SimpleNamespace

from app.parsers import parse_screenplay
from app.shotlist import Shot, ShotList, _LLMShot, _LLMShotList, make_shotlist

SAMPLE = (Path(__file__).parent / "samples" / "korean_sample.txt").read_text(encoding="utf-8")


def shot(n, size):
    return _LLMShot(shot=n, size=size, angle="eye", movement="static", lens_mm=35,
                    subjects=["지연"], description="d", covers="c", seconds=4,
                    video_prompt="지연 looks up at the marquee")


class FakeMessages:
    def parse(self, **kwargs):
        self.kwargs = kwargs
        # 모델이 번호를 엉뚱하게 줘도 1부터 다시 매긴다
        parsed = _LLMShotList(approach="정적인 롱테이크", shots=[shot(7, "WS"), shot(3, "CU")])
        return SimpleNamespace(stop_reason="end_turn", parsed_output=parsed)


def test_make_shotlist_renumbers_and_keeps_scene_index():
    scene = parse_screenplay(SAMPLE).scenes[1]
    client = SimpleNamespace(messages=FakeMessages())
    sl = make_shotlist(scene, client=client, model="m")
    assert isinstance(sl, ShotList)
    assert sl.scene_index == 1
    assert [s.shot for s in sl.shots] == [1, 2]
    assert sl.shots[0].video_prompt == "지연 looks up at the marquee"
    assert type(sl.shots[0]) is Shot
    assert "S#2" in client.messages.kwargs["messages"][0]["content"]


def test_old_shot_without_video_prompt_still_loads():
    old = {"shot": 1, "size": "WS", "angle": "eye", "movement": "static", "lens_mm": 35,
           "subjects": [], "description": "d", "covers": "", "seconds": 3}
    assert Shot(**old).video_prompt == ""


def test_llm_schema_requires_video_prompt():
    assert "video_prompt" in _LLMShot.model_json_schema()["required"]
