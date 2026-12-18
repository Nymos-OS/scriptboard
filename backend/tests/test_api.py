from pathlib import Path

from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)
SAMPLES = Path(__file__).parent / "samples"


def test_parse_upload_korean():
    data = (SAMPLES / "korean_sample.txt").read_bytes()
    r = client.post("/api/parse", files={"file": ("script.txt", data, "text/plain")})
    assert r.status_code == 200
    body = r.json()
    assert body["format"] == "korean"
    assert len(body["scenes"]) == 3
    assert body["characters"] == ["지연", "민수"]
    assert body["scenes"][0]["dialogue_count"] == 2


def test_parse_upload_cp949():
    data = "S#1. 카페 / 낮\n민수: 안녕\n".encode("cp949")
    r = client.post("/api/parse", files={"file": ("a.txt", data, "text/plain")})
    assert r.status_code == 200
    assert r.json()["scenes"][0]["characters"] == ["민수"]
