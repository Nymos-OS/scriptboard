"""데모용 데이터(frontend/public/demo.json)를 만든다.

  python -m scripts.build_demo          # demo/demo_ai.json 에 저장된 브레이크다운/샷리스트로 만들기
  python -m scripts.build_demo --llm    # Claude API로 브레이크다운/샷리스트를 새로 뽑아 demo_ai.json 갱신 (API 키 필요, 몇십 원)

데모(GitHub Pages)는 백엔드 없이 돌아가므로 파싱, 분석, 스케줄 결과를 미리 계산해 둔다.
"""

from __future__ import annotations

import argparse
import json
import os
from pathlib import Path

from dotenv import load_dotenv

from app.analysis import analyze
from app.parsers import parse_screenplay
from app.schedule import build_schedule
from app.schema import Breakdown, Screenplay

ROOT = Path(__file__).resolve().parents[2]
SCRIPT = ROOT / "demo" / "last_screening.txt"
AI_FILE = ROOT / "demo" / "demo_ai.json"
OUT = ROOT / "frontend" / "public" / "demo.json"
SHOT_SCENES = [0, 7, 11, 12]          # 샷리스트를 미리 만들어 둘 씬 (S#1, 8, 12, 13)
PAGES_PER_DAY = [x / 2 for x in range(2, 25)]  # 1 ~ 12쪽, 0.5 단위


def generate_ai(sp: Screenplay) -> dict:
    from app.breakdown import DEFAULT_MODEL, extract_breakdown
    from app.shotlist import make_shotlist

    full = extract_breakdown(sp)
    shots = {str(i): make_shotlist(full.scenes[i]).model_dump(mode="json") for i in SHOT_SCENES}
    return {
        "generatedBy": os.getenv("LLM_MODEL", DEFAULT_MODEL),
        "breakdowns": {str(s.index): s.breakdown.model_dump(mode="json") for s in full.scenes if s.breakdown},
        "shots": shots,
    }


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--llm", action="store_true", help="Claude API로 새로 생성")
    args = ap.parse_args()
    load_dotenv()

    plain = parse_screenplay(SCRIPT.read_text(encoding="utf-8"))
    if args.llm:
        ai = generate_ai(plain)
        AI_FILE.write_text(json.dumps(ai, ensure_ascii=False, indent=2), encoding="utf-8")
        print(f"{AI_FILE.name} 갱신 ({ai['generatedBy']})")
    else:
        ai = json.loads(AI_FILE.read_text(encoding="utf-8"))

    full = plain.model_copy(deep=True)
    for s in full.scenes:
        b = ai["breakdowns"].get(str(s.index))
        s.breakdown = Breakdown(**b) if b else None

    data = {
        "fileName": SCRIPT.name,
        "generatedBy": ai["generatedBy"],
        "plain": plain.model_dump(mode="json"),
        "full": full.model_dump(mode="json"),
        "analysisPlain": analyze(plain).model_dump(mode="json"),
        "analysisFull": analyze(full).model_dump(mode="json"),
        "schedules": {f"{p:g}": build_schedule(plain, p).model_dump(mode="json") for p in PAGES_PER_DAY},
        "shots": ai["shots"],
    }
    OUT.write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")
    print(f"{OUT.relative_to(ROOT)} 작성: 씬 {len(plain.scenes)}개, 스케줄 {len(PAGES_PER_DAY)}종, 샷리스트 {len(ai['shots'])}씬")


if __name__ == "__main__":
    main()
