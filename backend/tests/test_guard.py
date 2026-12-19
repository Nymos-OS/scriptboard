"""공개 배포용 보호 장치: 비밀번호, 하루 AI 호출 한도, 씬 수 한도."""

import pytest
from fastapi.testclient import TestClient

import app.main as main
from app import guard

client = TestClient(main.app)
SP = {"format": "korean", "title": None, "metadata": {}, "scenes": []}


@pytest.fixture(autouse=True)
def clean(monkeypatch):
    for k in ("APP_PASSWORD", "DAILY_LLM_LIMIT", "MAX_BREAKDOWN_SCENES", "ALLOW_USER_KEY", "TRIAL_PER_VISITOR", "TRIAL_BREAKDOWNS", "TRIAL_SHOTLISTS",
              "UPSTASH_REDIS_REST_URL", "UPSTASH_REDIS_REST_TOKEN", "KV_REST_API_URL", "KV_REST_API_TOKEN"):
        monkeypatch.delenv(k, raising=False)
    guard.reset()
    yield
    guard.reset()


def test_open_by_default():
    assert client.get("/api/config").json() == {
        "password_required": False, "trial": False, "owner": False, "left_today": {"breakdown": None, "shotlist": None}, "user_key_allowed": True,
    }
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
    monkeypatch.setattr(main, "extract_breakdown", lambda sp, client=None: sp)
    assert client.post("/api/breakdown", json=SP).status_code == 200
    assert client.get("/api/config").json()["left_today"]["breakdown"] == 1

    def boom(sp):
        raise RuntimeError("x")
    monkeypatch.setattr(main, "extract_breakdown", boom)
    with pytest.raises(RuntimeError):
        client.post("/api/breakdown", json=SP)
    assert client.get("/api/config").json()["left_today"]["breakdown"] == 1  # 실패한 호출은 돌려받는다

    monkeypatch.setattr(main, "extract_breakdown", lambda sp, client=None: sp)
    assert client.post("/api/breakdown", json=SP).status_code == 200
    r = client.post("/api/breakdown", json=SP)
    assert r.status_code == 429 and r.json()["detail"]["code"] == "server_limit"


def test_scene_cap(monkeypatch):
    monkeypatch.setenv("MAX_BREAKDOWN_SCENES", "1")
    monkeypatch.setattr(main, "extract_breakdown", lambda sp, client=None: sp)
    scene = {"index": 0, "number": "1", "heading": "S#1", "int_ext": "INT", "location": "a", "sub_location": None,
             "time_of_day": "DAY", "time_raw": None, "characters": [], "elements": [], "start_line": 0, "end_line": 0,
             "breakdown": None}
    sp = {**SP, "scenes": [scene, {**scene, "index": 1}]}
    r = client.post("/api/breakdown", json=sp)
    assert r.status_code == 413
    assert client.get("/api/config").json()["left_today"]["breakdown"] is None


KEY = {"X-Anthropic-Key": "sk-ant-test-123"}


def test_user_key_skips_password_and_limit(monkeypatch):
    monkeypatch.setenv("APP_PASSWORD", "film")
    monkeypatch.setenv("DAILY_LLM_LIMIT", "1")
    monkeypatch.setenv("MAX_BREAKDOWN_SCENES", "1")
    seen = []

    def fake(sp, client=None):
        seen.append(client.api_key if client else None)
        return sp
    monkeypatch.setattr(main, "extract_breakdown", fake)
    scene = {"index": 0, "number": "1", "heading": "S#1", "int_ext": "INT", "location": "a", "sub_location": None,
             "time_of_day": "DAY", "time_raw": None, "characters": [], "elements": [], "start_line": 0, "end_line": 0,
             "breakdown": None}
    sp = {**SP, "scenes": [scene, {**scene, "index": 1}]}
    for _ in range(3):  # 한도 1, 씬 한도 1 이지만 자기 키면 통과
        assert client.post("/api/breakdown", json=sp, headers=KEY).status_code == 200
    assert seen == ["sk-ant-test-123"] * 3
    assert client.get("/api/config").json()["left_today"]["breakdown"] == 1  # 서버 한도는 안 줄었다
    assert client.post("/api/analysis", json=SP, headers=KEY).status_code == 200
    # 키 모양이 아니면 비밀번호가 필요하다
    assert client.post("/api/analysis", json=SP, headers={"X-Anthropic-Key": "hello"}).status_code == 401


def test_user_key_can_be_disabled(monkeypatch):
    monkeypatch.setenv("APP_PASSWORD", "film")
    monkeypatch.setenv("ALLOW_USER_KEY", "0")
    assert client.get("/api/config").json()["user_key_allowed"] is False
    assert client.post("/api/analysis", json=SP, headers=KEY).status_code == 401


def test_bad_user_key_message(monkeypatch):
    import anthropic
    import httpx

    def denied(sp, client=None):
        req = httpx.Request("POST", "https://api.anthropic.com/v1/messages")
        raise anthropic.AuthenticationError("bad", response=httpx.Response(401, request=req), body=None)
    monkeypatch.setattr(main, "extract_breakdown", denied)
    r = client.post("/api/breakdown", json=SP, headers=KEY)
    assert r.status_code == 400 and "API 키" in r.json()["detail"]


def test_trial_opens_site_and_counts_per_visitor(monkeypatch):
    monkeypatch.setenv("APP_PASSWORD", "film")
    monkeypatch.setenv("TRIAL_PER_VISITOR", "2")
    monkeypatch.setenv("DAILY_LLM_LIMIT", "3")
    monkeypatch.setattr(main, "extract_breakdown", lambda sp, client=None: sp)
    a = {"X-Real-IP": "1.1.1.1"}
    b = {"X-Real-IP": "2.2.2.2"}
    cfg = client.get("/api/config", headers=a).json()
    assert cfg["password_required"] is False and cfg["trial"] is True and cfg["left_today"]["breakdown"] == 2
    assert client.post("/api/analysis", json=SP, headers=a).status_code == 200  # 비밀번호 없이 들어온다

    assert client.post("/api/breakdown", json=SP, headers=a).status_code == 200
    assert client.post("/api/breakdown", json=SP, headers=a).status_code == 200
    r = client.post("/api/breakdown", json=SP, headers=a)
    assert r.status_code == 429 and r.json()["detail"]["code"] == "trial_used"
    assert client.get("/api/config", headers=a).json()["left_today"]["breakdown"] == 0

    # 다른 방문자는 따로 세지만 전체 한도(3)에 걸린다
    assert client.get("/api/config", headers=b).json()["left_today"]["breakdown"] == 1
    assert client.post("/api/breakdown", json=SP, headers=b).status_code == 200
    r = client.post("/api/breakdown", json=SP, headers=b)
    assert r.status_code == 429 and r.json()["detail"]["code"] == "server_limit"
    assert client.get("/api/config", headers=b).json()["left_today"]["breakdown"] == 0  # 거절된 호출은 안 센다

    # 자기 키는 상관없다
    assert client.post("/api/breakdown", json=SP, headers={**a, **KEY}).status_code == 200


def test_owner_skips_trial(monkeypatch):
    monkeypatch.setenv("APP_PASSWORD", "film")
    monkeypatch.setenv("TRIAL_BREAKDOWNS", "1")
    monkeypatch.setattr(main, "extract_breakdown", lambda sp, client=None: sp)
    owner = {"X-Real-IP": "1.1.1.1", "X-App-Password": "film"}
    assert client.get("/api/config", headers=owner).json()["trial"] is False
    for _ in range(3):
        assert client.post("/api/breakdown", json=SP, headers=owner).status_code == 200


def test_redis_store(monkeypatch):
    """Upstash REST 형식으로 부르는지 (가짜 서버)."""
    import httpx

    from app import guard as g
    data: dict[str, int] = {}

    def fake_post(url, headers=None, json=None, timeout=None):
        assert url == "https://redis.example/pipeline" and headers["Authorization"] == "Bearer tok"
        out = []
        for cmd in json:
            if cmd[0] == "GET":
                out.append({"result": str(data[cmd[1]]) if cmd[1] in data else None})
            elif cmd[0] == "INCRBY":
                data[cmd[1]] = data.get(cmd[1], 0) + int(cmd[2])
                out.append({"result": data[cmd[1]]})
            else:
                out.append({"result": 1})
        return httpx.Response(200, json=out, request=httpx.Request("POST", url))
    monkeypatch.setattr(g.httpx, "post", fake_post)
    monkeypatch.setenv("KV_REST_API_URL", "https://redis.example")
    monkeypatch.setenv("KV_REST_API_TOKEN", "tok")
    monkeypatch.setenv("TRIAL_BREAKDOWNS", "1")
    monkeypatch.setattr(main, "extract_breakdown", lambda sp, client=None: sp)
    h = {"X-Real-IP": "9.9.9.9"}
    assert client.post("/api/breakdown", json=SP, headers=h).status_code == 200
    assert client.post("/api/breakdown", json=SP, headers=h).status_code == 429
    assert list(data.values()) == [1]


def test_password_guessing_is_locked_out(monkeypatch):
    monkeypatch.setenv("APP_PASSWORD", "film")
    monkeypatch.setenv("TRIAL_BREAKDOWNS", "1")
    h = {"X-Real-IP": "6.6.6.6"}
    for i in range(guard.MAX_PW_FAILS):
        assert client.get("/api/config", headers={**h, "X-App-Password": f"guess{i}"}).json()["owner"] is False
    # 맞혀도 그날은 운영자로 받지 않는다. 그래도 체험은 그대로 쓸 수 있다
    r = client.get("/api/config", headers={**h, "X-App-Password": "film"}).json()
    assert r["owner"] is False and r["trial"] is True
    assert client.post("/api/analysis", json=SP, headers={**h, "X-App-Password": "old"}).status_code == 200
    # 다른 방문자는 상관없다
    assert client.get("/api/config", headers={"X-Real-IP": "7.7.7.7", "X-App-Password": "film"}).json()["owner"] is True


def test_lockout_without_trial_blocks(monkeypatch):
    monkeypatch.setenv("APP_PASSWORD", "film")
    h = {"X-Real-IP": "5.5.5.5"}
    for i in range(guard.MAX_PW_FAILS - 1):
        assert client.post("/api/analysis", json=SP, headers={**h, "X-App-Password": f"g{i}"}).status_code == 401
    assert client.post("/api/analysis", json=SP, headers={**h, "X-App-Password": "last"}).status_code == 429
    assert client.post("/api/analysis", json=SP, headers={**h, "X-App-Password": "film"}).status_code == 429


def test_server_spend_limit_asks_for_key(monkeypatch):
    import anthropic
    import httpx

    def broke(sp, client=None):
        req = httpx.Request("POST", "https://api.anthropic.com/v1/messages")
        raise anthropic.BadRequestError(
            "You have reached your specified API usage limits.", response=httpx.Response(400, request=req), body=None)
    monkeypatch.setattr(main, "extract_breakdown", broke)
    r = client.post("/api/breakdown", json=SP)
    assert r.status_code == 429 and r.json()["detail"]["code"] == "server_limit"


def test_breakdown_and_shotlist_trials_are_separate(monkeypatch):
    monkeypatch.setenv("TRIAL_PER_VISITOR", "3")  # 예전 설정만 있어도 체험이 켜지고 기본값(2, 10)을 쓴다
    monkeypatch.setattr(main, "extract_breakdown", lambda sp, client=None: sp)
    monkeypatch.setattr(main, "make_shotlist", lambda sc, client=None: {"scene_index": sc.index, "approach": "a", "shots": []})
    h = {"X-Real-IP": "4.4.4.4"}
    assert client.get("/api/config", headers=h).json()["left_today"] == {"breakdown": 2, "shotlist": 10}
    scene = {"index": 0, "number": "1", "heading": "S#1", "int_ext": "INT", "location": "a", "sub_location": None,
             "time_of_day": "DAY", "time_raw": None, "characters": [], "elements": [], "start_line": 0, "end_line": 0,
             "breakdown": None}
    for _ in range(2):
        assert client.post("/api/breakdown", json=SP, headers=h).status_code == 200
    r = client.post("/api/breakdown", json=SP, headers=h)
    assert r.status_code == 429 and "브레이크다운" in r.json()["detail"]["message"]
    for _ in range(10):  # 브레이크다운을 다 써도 샷리스트는 따로
        assert client.post("/api/shotlist", json=scene, headers=h).status_code == 200
    r = client.post("/api/shotlist", json=scene, headers=h)
    assert r.status_code == 429 and "샷리스트" in r.json()["detail"]["message"]
    assert client.get("/api/config", headers=h).json()["left_today"] == {"breakdown": 0, "shotlist": 0}
