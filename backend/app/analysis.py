"""시나리오 분석: 인물별 대사량, 장소/시간 분포, 씬 길이, 감정 곡선.

LLM 없이 Screenplay만으로 계산한다. 감정 곡선(tension)은 브레이크다운을
돌린 뒤에만 채워진다.
"""

from __future__ import annotations

from collections import Counter, defaultdict

from pydantic import BaseModel

from .schema import ElementType, Screenplay


class CharacterStat(BaseModel):
    name: str
    lines: int          # 대사 덩어리 수
    words: int          # 대사 단어(어절) 수
    scenes: int         # 대사가 있는 씬 수
    first_scene: int    # 처음 말하는 씬의 index


class CountItem(BaseModel):
    label: str
    count: int


class ScenePoint(BaseModel):
    index: int
    number: str | None
    heading: str
    length: int             # 씬 분량 (글자 수)
    position: float         # 전체 분량에서 씬이 시작하는 위치 (0~1)
    tension: int | None
    mood: str | None


class Analysis(BaseModel):
    scene_count: int
    character_count: int
    location_count: int
    dialogue_ratio: float           # 전체 글자 중 대사 비율 (0~1)
    characters: list[CharacterStat]  # 대사 많은 순
    locations: list[CountItem]       # 씬 많은 순
    time_of_day: list[CountItem]
    int_ext: list[CountItem]
    scenes: list[ScenePoint]
    has_tension: bool


def _words(text: str) -> int:
    return len(text.split())


def analyze(sp: Screenplay) -> Analysis:
    lines: Counter[str] = Counter()
    words: Counter[str] = Counter()
    scenes_with: dict[str, set[int]] = defaultdict(set)
    first: dict[str, int] = {}
    dialogue_chars = total_chars = 0
    lengths: list[int] = []

    for s in sp.scenes:
        length = 0
        for e in s.elements:
            n = len(e.text)
            length += n
            if e.type == ElementType.DIALOGUE and e.character:
                dialogue_chars += n
                lines[e.character] += 1
                words[e.character] += _words(e.text)
                scenes_with[e.character].add(s.index)
                first.setdefault(e.character, s.index)
        lengths.append(length)
        total_chars += length

    characters = sorted(
        (
            CharacterStat(
                name=name, lines=lines[name], words=words[name],
                scenes=len(scenes_with[name]), first_scene=first[name],
            )
            for name in lines
        ),
        key=lambda c: (-c.lines, -c.words, c.first_scene),
    )

    def counted(values) -> list[CountItem]:
        return [CountItem(label=k, count=v) for k, v in Counter(values).most_common()]

    points: list[ScenePoint] = []
    seen = 0
    for s, length in zip(sp.scenes, lengths):
        b = s.breakdown
        points.append(ScenePoint(
            index=s.index, number=s.number, heading=s.heading, length=length,
            position=seen / total_chars if total_chars else 0.0,
            tension=b.tension if b else None, mood=b.mood if b else None,
        ))
        seen += length

    return Analysis(
        scene_count=len(sp.scenes),
        character_count=len(characters),
        location_count=len({s.location for s in sp.scenes}),
        dialogue_ratio=dialogue_chars / total_chars if total_chars else 0.0,
        characters=characters,
        locations=counted(s.location for s in sp.scenes),
        time_of_day=counted(s.time_of_day.value for s in sp.scenes),
        int_ext=counted(s.int_ext.value for s in sp.scenes),
        scenes=points,
        has_tension=any(p.tension is not None for p in points),
    )
