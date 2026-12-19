"""공개 배포용 보호 장치: 비밀번호, 하루 AI 호출 한도, 씬 수 한도."""

import pytest
from fastapi.testclient import TestClient

import app.main as main
from app import guard

client = TestClient(main.app)
SP = {"format": "korean", "title": None, "metadata": {}, "scenes": []}


@pytest.fixture(autouse=True)
def clean(monkeypatch):
    for k in ("APP_PASSWORD", "DAILY_LLM_LIMIT", "MAX_BREAKDOWN_SCENES"):
        monkeypatch.delenv(k, raising=False)
    guard.reset()
    yield
    guard.reset()


def test_open_by_default():
    assert client.get("/api/config").json() == {"password_required": False, "llm_left_today": None}
    assert client.post("/api/analysis", json=SP).status_code == 200


def test_password(monkeypatch):
    monkeypatch.setenv("APP_PASSWORD", "film")
    assert client.get("/api/health").status_code == 200
    assert client.get("/api/config").json()["password_required"] is True
    assert client.post("/api/analysis", json=SP).status_code == 401
    assert client.post("/api/analysis", json=SP, headers={"X-App-Password": "nope"}).status_code == 401
    assert client.post("/api/analysis", json=SP, headers={"X-App-Password": "film"}).status_code == 200


def test_daily_limit_and_refund(monkeypatch):
    monkeypatch.setenv("DAILY_LLM_LIMIT", "2")
    monkeypatch.setattr(main, "extract_breakdown", lambda sp: sp)
    assert client.post("/api/breakdown", json=SP).status_code == 200
    assert client.get("/api/config").json()["llm_left_today"] == 1

    def boom(sp):
        raise RuntimeError("x")
    monkeypatch.setattr(main, "extract_breakdown", boom)
    with pytest.raises(RuntimeError):
        client.post("/api/breakdown", json=SP)
    assert client.get("/api/config").json()["llm_left_today"] == 1  # 실패한 호출은 돌려받는다

    monkeypatch.setattr(main, "extract_breakdown", lambda sp: sp)
    assert client.post("/api/breakdown", json=SP).status_code == 200
    r = client.post("/api/breakdown", json=SP)
    assert r.status_code == 429 and "한도" in r.json()["detail"]


def test_scene_cap(monkeypatch):
    monkeypatch.setenv("MAX_BREAKDOWN_SCENES", "1")
    monkeypatch.setattr(main, "extract_breakdown", lambda sp: sp)
    scene = {"index": 0, "number": "1", "heading": "S#1", "int_ext": "INT", "location": "a", "sub_location": None,
             "time_of_day": "DAY", "time_raw": None, "characters": [], "elements": [], "start_line": 0, "end_line": 0,
             "breakdown": None}
    sp = {**SP, "scenes": [scene, {**scene, "index": 1}]}
    r = client.post("/api/breakdown", json=sp)
    assert r.status_code == 413
    assert client.get("/api/config").json()["llm_left_today"] is None
