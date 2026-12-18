"""LLM 브레이크다운: 씬마다 소품, 의상, 분장, 차량, 특수효과, 보조출연을 뽑는다.

씬 여러 개를 한 번에 보내서(청크) 호출 수를 줄이고, 구조화 출력(messages.parse)으로
Pydantic 모델을 그대로 받는다.
"""

from __future__ import annotations

import os
from concurrent.futures import ThreadPoolExecutor

import anthropic
from pydantic import BaseModel

from .schema import Breakdown, ElementType, Scene, Screenplay

DEFAULT_MODEL = "claude-opus-5-5"
CHUNK_SIZE = 15  # 한 번에 보낼 씬 수
MAX_PARALLEL = 4  # 동시에 보낼 요청 수

SYSTEM_PROMPT = """너는 영화 조감독(1st AD)이다. 시나리오 씬을 읽고 촬영 준비용 브레이크다운을 작성한다.

각 씬마다 아래 항목을 뽑아라:
- props: 인물이 만지거나 화면에서 눈에 띄는 소품 (예: 35mm 필름 릴, 휴대폰)
- costumes: 지문이나 대사로 드러나는 의상 (특별한 언급이 없으면 비워둔다)
- makeup: 분장, 상처, 피, 노화 분장 등
- vehicles: 화면에 나오는 차량
- sfx: 특수효과 (비, 연기, 폭발, 불 등). 조명 연출은 넣지 않는다
- extras: 대사 없는 보조출연 (예: "관객 20명", "행인")
- animals: 화면에 나오는 동물 (예: "사냥개 강아지들", "멧돼지"). 동물은 props에 넣지 않는다
- notes: 제작팀이 미리 준비해야 할 실무 사항만 한 문장으로 (예: "영사기 실제 구동 필요", "우천 대비"). 대부분의 씬은 null이다. 시나리오 표기, 씬 번호, 편집 전환, 해석에 대한 의견은 쓰지 않는다

분석용으로 두 가지를 더 매긴다:
- tension: 이 씬의 극적 긴장도. 0(평온, 일상) ~ 10(절정, 생사가 걸린 순간) 정수
- mood: 씬의 정서를 시나리오와 같은 언어의 한 단어로 (예: 불안, 그리움, 분노 / dread, longing, rage)

규칙:
- 시나리오에 적혀 있거나 강하게 암시된 것만 쓴다. 추측해서 채우지 않는다.
- 항목은 짧은 명사구로 쓰고, 시나리오와 같은 언어로 쓴다.
- 대사가 있는 인물은 extras에 넣지 않는다.
- 입력으로 받은 모든 scene_index에 대해 정확히 하나씩 결과를 낸다."""


class SceneBreakdown(BaseModel):
    """LLM 응답 형식. 기본값이 있는 필드는 구조화 출력에서 '선택'이 되어
    모델이 통째로 빼먹을 수 있으므로, 여기서는 모든 필드를 필수로 둔다."""

    scene_index: int
    props: list[str]
    costumes: list[str]
    makeup: list[str]
    vehicles: list[str]
    sfx: list[str]
    extras: list[str]
    animals: list[str]
    notes: str | None
    tension: int
    mood: str


class BreakdownResult(BaseModel):
    scenes: list[SceneBreakdown]


class BreakdownError(RuntimeError):
    pass


def render_scene(scene: Scene) -> str:
    """LLM에 보낼 씬 텍스트."""
    out = [f"[scene_index={scene.index}] {scene.heading}"]
    for e in scene.elements:
        if e.type == ElementType.DIALOGUE:
            paren = f" ({e.parenthetical})" if e.parenthetical else ""
            out.append(f"{e.character}{paren}: {e.text}")
        else:
            out.append(e.text)
    return "\n".join(out)


def _chunks(scenes: list[Scene], size: int) -> list[list[Scene]]:
    return [scenes[i : i + size] for i in range(0, len(scenes), size)]


def extract_breakdown(
    screenplay: Screenplay,
    client: anthropic.Anthropic | None = None,
    model: str | None = None,
    chunk_size: int = CHUNK_SIZE,
) -> Screenplay:
    """screenplay의 각 씬에 breakdown을 채워서 돌려준다 (원본은 바꾸지 않는다)."""
    client = client or anthropic.Anthropic()
    model = model or os.getenv("LLM_MODEL", DEFAULT_MODEL)
    result = screenplay.model_copy(deep=True)
    by_index = {s.index: s for s in result.scenes}

    def run(chunk: list[Scene]) -> BreakdownResult:
        body = "\n\n---\n\n".join(render_scene(s) for s in chunk)
        response = client.messages.parse(
            model=model,
            max_tokens=16000,
            system=SYSTEM_PROMPT,
            output_config={"effort": "low"},
            messages=[{"role": "user", "content": body}],
            output_format=BreakdownResult,
        )
        if response.stop_reason == "refusal":
            raise BreakdownError("모델이 이 씬들의 분석을 거절했어요")
        if response.stop_reason == "max_tokens":
            raise BreakdownError("응답이 잘렸어요. chunk_size를 줄여보세요")
        return response.parsed_output

    # 장편은 청크가 10개 넘게 나오니 몇 개씩 동시에 보낸다
    with ThreadPoolExecutor(max_workers=MAX_PARALLEL) as pool:
        for parsed in pool.map(run, _chunks(result.scenes, chunk_size)):
            for sb in parsed.scenes:
                scene = by_index.get(sb.scene_index)
                if scene is not None:
                    scene.breakdown = Breakdown(**sb.model_dump(exclude={"scene_index"}))

    return result
