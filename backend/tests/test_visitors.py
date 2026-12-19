"""방문 기록: IP별 방문·AI 사용 횟수, 운영자만 조회."""

import pytest
from fastapi.testclient import TestClient

import app.main as main
from app import guard

client = TestClient(main.app)
CHROME = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36"
SP = {"format": "korean", "title": None, "metadata": {}, "scenes": []}


@pytest.fixture(autouse=True)
def clean(monkeypatch):
    for k in ("APP_PASSWORD", "DAILY_LLM_LIMIT", "TRIAL_PER_VISITOR", "TRIAL_BREAKDOWNS", "TRIAL_SHOTLISTS",
              "LOG_VISITORS", "KV_REST_API_URL", "KV_REST_API_TOKEN", "UPSTASH_REDIS_REST_URL", "UPSTASH_REDIS_REST_TOKEN"):
        monkeypatch.delenv(k, raising=False)
    guard.reset()
    yield
    guard.reset()


def test_records_visits_and_ai_use(monkeypatch):
    monkeypatch.setenv("APP_PASSWORD", "film")
    monkeypatch.setenv("TRIAL_PER_VISITOR", "1")
    monkeypatch.setattr(main, "extract_breakdown", lambda sp, client=None: sp)
    h = {"X-Real-IP": "203.0.113.7", "X-Vercel-IP-Country": "KR", "X-Vercel-IP-City": "Seoul", "User-Agent": CHROME}
    client.get("/api/config?visit=1", headers=h)
    client.get("/api/config", headers=h)  # 남은 횟수만 묻는 요청은 방문으로 안 센다
    client.post("/api/breakdown", json=SP, headers=h)
    client.post("/api/breakdown", json=SP, headers={**h, "X-Anthropic-Key": "sk-ant-x"})

    assert client.get("/api/admin/visitors", headers=h).status_code == 403  # 운영자만
    r = client.get("/api/admin/visitors", headers={"X-Real-IP": "198.51.100.1", "X-App-Password": "film"}).json()
    v = next(x for x in r["visitors"] if x["ip"] == "203.0.113.7")
    assert (v["visits"], v["breakdown"], v["own_key"], v["country"], v["city"]) == (1, 2, True, "KR", "Seoul")
    assert r["days"] == 30


def test_failed_ai_call_is_not_recorded(monkeypatch):
    monkeypatch.setenv("APP_PASSWORD", "film")

    def boom(sp, client=None):
        raise RuntimeError("x")
    monkeypatch.setattr(main, "extract_breakdown", boom)
    h = {"X-Real-IP": "203.0.113.8", "X-App-Password": "film"}
    with pytest.raises(RuntimeError):
        client.post("/api/breakdown", json=SP, headers=h)
    assert client.get("/api/admin/visitors", headers=h).json()["visitors"] == []


def test_can_be_turned_off(monkeypatch):
    monkeypatch.setenv("APP_PASSWORD", "film")
    monkeypatch.setenv("LOG_VISITORS", "0")
    h = {"X-Real-IP": "203.0.113.9", "X-App-Password": "film", "User-Agent": CHROME}
    client.get("/api/config?visit=1", headers=h)
    r = client.get("/api/admin/visitors", headers=h).json()
    assert r["enabled"] is False and r["visitors"] == []


def test_bots_are_not_recorded(monkeypatch):
    monkeypatch.setenv("APP_PASSWORD", "film")
    for ua in ("Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 HeadlessChrome/131.0 Safari/537.36",
               "Mozilla/5.0 (compatible; Googlebot/2.1)", "vercel-screenshot/1.0", ""):
        client.get("/api/config?visit=1", headers={"X-Real-IP": "54.183.149.156", "User-Agent": ua})
    h = {"X-Real-IP": "1.2.3.4", "X-App-Password": "film"}
    assert client.get("/api/admin/visitors", headers=h).json()["visitors"] == []
