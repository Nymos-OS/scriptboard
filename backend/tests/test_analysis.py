from pathlib import Path

from app.analysis import analyze
from app.parsers import parse_screenplay
from app.schema import Breakdown

SAMPLE = (Path(__file__).parent / "samples" / "korean_sample.txt").read_text(encoding="utf-8")


def test_character_and_distribution_stats():
    a = analyze(parse_screenplay(SAMPLE))
    assert a.scene_count == 3
    assert a.location_count == 3
    # 지연: S#1에서 1번, S#2에서 1번(두 줄 이어진 대사) / 민수: S#1, S#2에서 1번씩
    by_name = {c.name: c for c in a.characters}
    assert by_name["지연"].lines == 2 and by_name["지연"].scenes == 2
    assert by_name["민수"].first_scene == 0
    assert {i.label: i.count for i in a.time_of_day} == {"DAY": 1, "NIGHT": 1, "DAWN": 1}
    assert 0 < a.dialogue_ratio < 1
    assert a.scenes[0].position == 0.0
    assert a.scenes[1].position > 0
    assert a.has_tension is False


def test_tension_comes_from_breakdown():
    sp = parse_screenplay(SAMPLE)
    for i, s in enumerate(sp.scenes):
        s.breakdown = Breakdown(tension=i * 4, mood="calm")
    a = analyze(sp)
    assert a.has_tension
    assert [p.tension for p in a.scenes] == [0, 4, 8]
