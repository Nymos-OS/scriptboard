"""데모 데이터(demo/)가 시나리오와 어긋나지 않는지 확인한다."""

import json
from pathlib import Path

from app.parsers import parse_screenplay
from app.schema import Breakdown
from app.shotlist import ShotList

ROOT = Path(__file__).resolve().parents[2]


def test_demo_data_matches_script():
    sp = parse_screenplay((ROOT / "demo" / "last_screening.txt").read_text(encoding="utf-8"))
    ai = json.loads((ROOT / "demo" / "demo_ai.json").read_text(encoding="utf-8"))
    assert sp.format == "korean" and len(sp.scenes) == 15
    assert set(ai["breakdowns"]) == {str(s.index) for s in sp.scenes}
    for b in ai["breakdowns"].values():
        Breakdown(**b)
    for k, v in ai["shots"].items():
        sl = ShotList(**v)
        assert sl.scene_index == int(k)


def test_demo_json_is_built():
    data = json.loads((ROOT / "frontend" / "public" / "demo.json").read_text(encoding="utf-8"))
    assert len(data["full"]["scenes"]) == 15
    assert all(s["breakdown"] for s in data["full"]["scenes"])
    assert "2" in data["schedules"]
