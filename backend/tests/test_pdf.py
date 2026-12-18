"""PDF 변환은 실제 PDF 대신 좌표가 붙은 줄(Line)로 시험한다."""

from app.parsers.common import resolve_continuity
from app.parsers.fountain import parse_fountain
from app.parsers.pdf import Line, to_fountain
from app.schema import ElementType, TimeOfDay

# 책 판형(폭 400pt) 시나리오 한 쪽을 흉내 낸다: 지문 x=34, 대사 x=56, 인물 x≈150
PAGE = [
    (34, 20, "INT. GREAT HALL, PALACE OF ITHACA –"),
    (34, 35, "NIGHT"),
    (34, 60, "BANG! The crowd falls silent."),
    (34, 75, "This is PENELOPE."),
    (162, 100, "PENELOPE"),
    (177, 115, "(quietly)"),
    (56, 130, "Not this song!"),
    (56, 145, "Not tonight."),
    (34, 170, ". . . some of the foam is RED."),
    (34, 195, "BANG!"),
    (152, 220, "TELEMACHUS (O.S.)"),
    (56, 235, "Mother."),
    (34, 260, "EXT. SAME – CONTINUOUS"),
    (34, 285, "Waves crash."),
]


def lines():
    return [Line(0, x, top, text) for x, top, text in PAGE]


def test_pdf_layout_to_scenes():
    sp = parse_fountain(to_fountain(lines(), 400))
    assert len(sp.scenes) == 2
    s1, s2 = sp.scenes
    assert s1.heading == "INT. GREAT HALL, PALACE OF ITHACA - NIGHT"  # 줄바꿈된 헤딩 합치기
    assert s1.location == "GREAT HALL, PALACE OF ITHACA"
    assert s1.characters == ["PENELOPE", "TELEMACHUS"]

    d = [e for e in s1.elements if e.type == ElementType.DIALOGUE]
    assert d[0].parenthetical == "quietly"
    assert d[0].text == "Not this song!\nNot tonight."
    assert d[1].extension == "O.S."

    actions = [e.text for e in s1.elements if e.type == ElementType.ACTION]
    assert ". . . some of the foam is RED." in actions  # 헤딩으로 오인하지 않음
    assert "BANG!" in actions  # 인물로 오인하지 않음

    # SAME / CONTINUOUS는 앞 씬 값을 이어받는다
    assert s2.location == "GREAT HALL, PALACE OF ITHACA"
    assert s2.time_of_day == TimeOfDay.NIGHT
    assert s2.time_raw == "CONTINUOUS"


def test_korean_same_location():
    from app.parsers import parse_screenplay

    sp = parse_screenplay("S#1. 카페 / 밤\n지문.\nS#2. 같은 장소 / 잠시 후\n지문.\n", fmt="korean")
    assert sp.scenes[1].location == "카페"
    assert sp.scenes[1].time_of_day == TimeOfDay.NIGHT
    assert resolve_continuity(sp) is sp
