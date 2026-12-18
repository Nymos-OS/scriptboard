from app.parsers import parse_screenplay
from app.schedule import build_schedule, estimate_eighths, fmt_pages

SCRIPT = """S#1. 카페 / 낮
민수: 안녕.
S#2. 공원 / 밤
지연: 여기야.
S#3. 카페 / 밤
민수: 또 왔네.
지연: 응.
S#4. 공원 / 낮
지연: 아침이다.
S#5. 카페 / 낮
민수: 마지막.
"""


def test_fmt_pages():
    assert fmt_pages(8) == "1"
    assert fmt_pages(3) == "3/8"
    assert fmt_pages(13) == "1 5/8"


def test_eighths_grows_with_length():
    short = parse_screenplay("S#1. 방 / 낮\n짧은 지문.\n").scenes[0]
    long = parse_screenplay("S#1. 방 / 낮\n" + "긴 지문이 계속된다. " * 500 + "\n").scenes[0]
    assert estimate_eighths(short) >= 1
    assert estimate_eighths(long) > 8


def test_same_location_shot_together_day_before_night():
    sch = build_schedule(parse_screenplay(SCRIPT), pages_per_day=10)
    assert sch.total_days == 1
    order = [s.index for s in sch.days[0].strips]
    locs = [s.location for s in sch.days[0].strips]
    # 장소가 섞이지 않고 한 번만 바뀐다
    assert sch.days[0].locations in (["카페", "공원"], ["공원", "카페"])
    assert sch.location_moves == 1
    # 카페 안에서는 낮(1, 5) 다음 밤(3)
    cafe = [i for i, l in zip(order, locs) if l == "카페"]
    assert cafe == [0, 4, 2]


def test_day_capacity_and_cast_days():
    sch = build_schedule(parse_screenplay(SCRIPT), pages_per_day=0.25)  # 2/8쪽씩
    assert sch.total_days > 1
    assert all(d.eighths <= 2 or len(d.strips) == 1 for d in sch.days)
    names = {c.name for c in sch.cast}
    assert names == {"민수", "지연"}
    for c in sch.cast:
        assert c.hold_days == c.last - c.first + 1 - len(c.work_days)
