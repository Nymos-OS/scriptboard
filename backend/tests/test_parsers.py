from pathlib import Path

from app.parsers import detect_format, parse_screenplay
from app.parsers.korean import parse_heading
from app.schema import ElementType, IntExt, TimeOfDay

SAMPLES = Path(__file__).parent / "samples"


def load(name: str) -> str:
    return (SAMPLES / name).read_text(encoding="utf-8")


# ---------- 한국어 ----------

def test_korean_detect():
    assert detect_format(load("korean_sample.txt")) == "korean"


def test_korean_scenes():
    sp = parse_screenplay(load("korean_sample.txt"))
    assert sp.title == "마지막 상영"
    assert [s.number for s in sp.scenes] == ["1", "2", "3"]

    s1, s2, s3 = sp.scenes
    assert s1.location == "단관 극장 앞"
    assert s1.int_ext == IntExt.EXT
    assert s1.time_of_day == TimeOfDay.DAY
    assert s1.time_raw == "늦은 오후"

    assert (s2.location, s2.time_of_day) == ("영사실", TimeOfDay.NIGHT)
    assert (s3.location, s3.time_of_day) == ("극장 객석", TimeOfDay.DAWN)


def test_korean_dialogue():
    sp = parse_screenplay(load("korean_sample.txt"))
    s1, s2, s3 = sp.scenes
    assert s1.characters == ["지연", "민수"]
    d = [e for e in s1.elements if e.type == ElementType.DIALOGUE]
    assert d[0].parenthetical == "혼잣말로"
    assert d[0].text == "내일이면 끝이네."
    assert d[1].extension == "E"

    d2 = [e for e in s2.elements if e.type == ElementType.DIALOGUE]
    assert d2[1].text == "응. 마지막.\n이번엔 끝까지 같이 보자."
    assert s2.elements[-1].type == ElementType.TRANSITION

    # '민수가 웃는다  그리고 운다.'는 대사가 아니라 지문
    assert s3.characters == []


def test_korean_heading_variants():
    assert parse_heading("카페 / 낮") == ("카페", None, "낮")
    assert parse_heading("카페 (밤)") == ("카페", None, "밤")
    assert parse_heading("경찰서 - 취조실 / 밤") == ("경찰서", "취조실", "밤")
    assert parse_heading("민수의 방 - 새벽") == ("민수의 방", None, "새벽")
    assert parse_heading("옥상") == ("옥상", None, None)


def test_korean_action_with_number_is_not_heading():
    sp = parse_screenplay("S#1. 방 / 낮\n씬 4개를 더 찍어야 한다.\n", fmt="korean")
    assert len(sp.scenes) == 1


# ---------- Fountain ----------

def test_fountain_detect():
    assert detect_format(load("fountain_sample.fountain")) == "fountain"


def test_fountain_scenes():
    sp = parse_screenplay(load("fountain_sample.fountain"))
    assert sp.title == "The Last Screening"
    assert sp.metadata["Author"] == "Jane Doe"
    assert len(sp.scenes) == 3

    s1, s2, s3 = sp.scenes
    assert (s1.number, s1.int_ext, s1.location) == ("1", IntExt.EXT, "OLD CINEMA")
    assert s1.time_of_day == TimeOfDay.DAY
    assert (s2.number, s2.int_ext, s2.time_of_day) == ("2", IntExt.INT, TimeOfDay.NIGHT)
    assert s3.heading == "FLASHBACK - CINEMA LOBBY"


def test_fountain_dialogue():
    sp = parse_screenplay(load("fountain_sample.fountain"))
    s1, s2, s3 = sp.scenes
    assert s1.characters == ["JIYEON", "MINSU"]
    d = [e for e in s1.elements if e.type == ElementType.DIALOGUE]
    assert d[0].parenthetical == "to herself"
    assert d[1].extension == "O.S."
    assert s1.elements[-1].type == ElementType.TRANSITION

    assert s2.characters == ["MINSU", "Jiyeon"]
    minsu = [e for e in s2.elements if e.character == "MINSU"]
    assert [e.text for e in minsu] == ["Is this really the last reel?", "For real?"]
    assert minsu[1].parenthetical == "beat"

    # 노트는 지워지고 지문만 남는다
    assert [e.text for e in s3.elements] == ["Kids run across the lobby."]


def test_screenplay_aggregates():
    sp = parse_screenplay(load("korean_sample.txt"))
    assert sp.characters == ["지연", "민수"]
    assert sp.locations == ["단관 극장 앞", "영사실", "극장 객석"]
