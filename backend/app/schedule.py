"""촬영 스케줄: 씬 분량 추정, 촬영일 배치, 배우 출연표(DOOD).

현장 관례:
- 분량은 표준 시나리오 쪽수의 1/8 단위로 센다 (1쪽 = 8/8).
- 같은 장소를 한 번에 몰아 찍고(장소 이동은 반나절이 날아간다),
  같은 날 안에서는 낮 씬을 먼저, 밤 씬을 나중에 찍는다.
- 배우는 첫 촬영일부터 마지막 촬영일까지 계약에 묶이므로,
  그 사이 쉬는 날(대기일, Hold)이 적을수록 돈이 덜 든다.

정답이 하나인 문제가 아니라서, 규칙 기반으로 초안을 만든 뒤
날짜 순서를 바꿔보며 배우 대기일을 줄이는 지역 탐색을 한다.
"""

from __future__ import annotations

import math
from collections import defaultdict

from pydantic import BaseModel

from .schema import ElementType, IntExt, Scene, Screenplay, TimeOfDay

LINES_PER_PAGE = 55
ACTION_WIDTH = 60     # 표준 시나리오 지문 한 줄 글자 수
DIALOGUE_WIDTH = 35   # 대사 한 줄 글자 수


def estimate_eighths(scene: Scene) -> int:
    """표준 시나리오 레이아웃으로 찍었을 때의 분량을 1/8쪽 단위로 추정한다."""
    lines = 2  # 씬 헤딩 + 빈 줄
    for e in scene.elements:
        if e.type == ElementType.DIALOGUE:
            lines += 1 + (1 if e.parenthetical else 0)
            lines += sum(max(1, math.ceil(len(t) / DIALOGUE_WIDTH)) for t in e.text.split("\n"))
        else:
            lines += sum(max(1, math.ceil(len(t) / ACTION_WIDTH)) for t in e.text.split("\n"))
        lines += 1  # 요소 사이 빈 줄
    return max(1, round(lines / LINES_PER_PAGE * 8))


def fmt_pages(eighths: int) -> str:
    whole, part = divmod(eighths, 8)
    if not part:
        return str(whole)
    return f"{whole} {part}/8" if whole else f"{part}/8"


def is_night(s: Scene) -> bool:
    return s.time_of_day in (TimeOfDay.NIGHT, TimeOfDay.DUSK)


class Strip(BaseModel):
    index: int
    number: str | None
    heading: str
    location: str
    int_ext: IntExt
    time_of_day: TimeOfDay
    eighths: int
    pages: str
    cast: list[str]


class ShootDay(BaseModel):
    day: int
    strips: list[Strip]
    eighths: int
    pages: str
    locations: list[str]


class CastDays(BaseModel):
    name: str
    work_days: list[int]   # 촬영하는 날 (1부터)
    first: int
    last: int
    hold_days: int         # 첫날~마지막날 사이 안 찍는 날


class Schedule(BaseModel):
    days: list[ShootDay]
    total_days: int
    total_pages: str
    location_moves: int     # 날짜 안에서 장소가 바뀌는 횟수
    cast: list[CastDays]    # 촬영일 많은 순
    total_hold_days: int


def _strip(s: Scene) -> Strip:
    e = estimate_eighths(s)
    return Strip(
        index=s.index, number=s.number, heading=s.heading, location=s.location,
        int_ext=s.int_ext, time_of_day=s.time_of_day, eighths=e, pages=fmt_pages(e),
        cast=list(s.characters),
    )


def _pack(strips: list[Strip], cap: int) -> list[list[Strip]]:
    """장소별로 묶은 뒤 하루 분량(cap)에 맞춰 날짜에 채운다.

    한 장소의 씬은 붙어서 들어가고, 하루에 남는 자리가 있으면 다음 장소로
    넘어간다 (장소 이동 1회). 남는 자리가 1/4 미만이면 그냥 다음 날로 넘긴다.
    """
    by_loc: dict[str, list[Strip]] = defaultdict(list)
    for s in strips:
        by_loc[s.location].append(s)
    # 분량 큰 장소부터: 큰 세트를 먼저 잡고 작은 장소로 빈 곳을 메운다
    groups = sorted(by_loc.values(), key=lambda g: -sum(s.eighths for s in g))

    days: list[list[Strip]] = []
    cur: list[Strip] = []
    used = 0
    for g in groups:
        # 장소 안에서는 낮 → 밤, 그다음 시나리오 순서
        g = sorted(g, key=lambda s: (is_night(s), s.index))
        if cur and cap - used < cap // 4:
            days.append(cur)
            cur, used = [], 0
        for s in g:
            if cur and used + s.eighths > cap:
                days.append(cur)
                cur, used = [], 0
            cur.append(s)
            used += s.eighths
    if cur:
        days.append(cur)
    # 하루 안에서는 장소별로 붙여두고, 같은 장소 안에서 낮 씬 먼저
    def order_day(d: list[Strip]) -> list[Strip]:
        loc_rank = {loc: i for i, loc in enumerate(dict.fromkeys(s.location for s in d))}
        return sorted(d, key=lambda s: (loc_rank[s.location], is_night(s)))

    return [order_day(d) for d in days]


def _hold_cost(order: list[list[Strip]]) -> int:
    first: dict[str, int] = {}
    last: dict[str, int] = {}
    work: dict[str, set[int]] = defaultdict(set)
    for i, d in enumerate(order):
        for s in d:
            for c in s.cast:
                first.setdefault(c, i)
                last[c] = i
                work[c].add(i)
    return sum(last[c] - first[c] + 1 - len(work[c]) for c in first)


def _improve(days: list[list[Strip]], rounds: int = 3) -> list[list[Strip]]:
    """날짜 순서를 옮겨보며 배우 대기일 합을 줄인다 (한 날을 다른 위치로 옮기기)."""
    best = list(days)
    best_cost = _hold_cost(best)
    n = len(best)
    for _ in range(rounds):
        improved = False
        for i in range(n):
            for j in range(n):
                if i == j:
                    continue
                cand = best[:i] + best[i + 1:]
                cand.insert(j, best[i])
                c = _hold_cost(cand)
                if c < best_cost:
                    best, best_cost, improved = cand, c, True
        if not improved:
            break
    return best


def build_schedule(sp: Screenplay, pages_per_day: float = 5.0) -> Schedule:
    cap = max(1, round(pages_per_day * 8))
    strips = [_strip(s) for s in sp.scenes]
    days = _improve(_pack(strips, cap)) if strips else []

    out_days: list[ShootDay] = []
    moves = 0
    for i, d in enumerate(days, start=1):
        locs: list[str] = []
        for s in d:
            if not locs or locs[-1] != s.location:
                locs.append(s.location)
        moves += len(locs) - 1
        e = sum(s.eighths for s in d)
        out_days.append(ShootDay(day=i, strips=d, eighths=e, pages=fmt_pages(e), locations=locs))

    work: dict[str, list[int]] = defaultdict(list)
    for d in out_days:
        for c in dict.fromkeys(c for s in d.strips for c in s.cast):
            work[c].append(d.day)
    cast = sorted(
        (CastDays(name=c, work_days=w, first=w[0], last=w[-1], hold_days=w[-1] - w[0] + 1 - len(w))
         for c, w in work.items()),
        key=lambda c: (-len(c.work_days), c.first),
    )
    total = sum(s.eighths for s in strips)
    return Schedule(
        days=out_days, total_days=len(out_days), total_pages=fmt_pages(total),
        location_moves=moves, cast=cast, total_hold_days=sum(c.hold_days for c in cast),
    )
