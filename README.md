# Scriptboard

영화 제작자를 위한 프리프로덕션 툴. 시나리오를 올리면 씬 단위 데이터로 바꾸고,
그 위에서 브레이크다운, 분석, 촬영 스케줄, 샷리스트를 만든다.

Fountain(영어권 표준), 한국어 시나리오 형식(`S#1. 카페 / 낮`), 텍스트가 든 시나리오 PDF를 지원한다.

## 구조

```
backend/
  app/
    schema.py          씬 데이터 스키마 (모든 기능의 기반)
    parsers/
      fountain.py      Fountain 파서
      korean.py        한국어 시나리오 파서
      detect.py        형식 자동 감지
      pdf.py           PDF → Fountain 변환 (들여쓰기로 지문/인물/대사 구분)
    breakdown.py       LLM 브레이크다운 추출
    main.py            FastAPI 서버
  tests/               pytest + 샘플 시나리오
frontend/              React + Vite 화면 (업로드, 브레이크다운 표, CSV)
docs/ROADMAP.md        단계별 계획
```

## 실행 (Windows, PowerShell)

```powershell
cd backend
py -3.12 -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
copy .env.example .env             # ANTHROPIC_API_KEY 넣기 (cinemood 키 그대로 써도 됨)

pytest                              # 테스트
uvicorn app.main:app --reload       # 서버: http://127.0.0.1:8000/docs
```

`/docs`에서 `POST /api/parse`에 `tests/samples/korean_sample.txt`를 올려보면 결과 JSON을 볼 수 있다.
그 JSON을 그대로 `POST /api/breakdown`에 보내면 씬마다 소품, 의상, 분장, 차량, 특수효과, 보조출연이 채워진다.
모델은 `.env`의 `LLM_MODEL`로 바꾼다 (없으면 `claude-opus-5-5`).

## 화면 실행

터미널을 하나 더 열어서 (백엔드는 켜둔 채로):

```powershell
cd frontend
npm install
npm run dev
```

http://localhost:5173 에서 시나리오 파일을 올리고 **브레이크다운 만들기**를 누르면 씬별 표가 채워진다.
줄을 클릭하면 씬 원문이 펼쳐지고, **CSV 내보내기**로 엑셀에서 열 수 있다.

## 지원하는 한국어 형식

| 요소 | 예 |
|---|---|
| 씬 헤딩 | `S#1. 카페 / 낮`, `S# 12A. 민수의 방 (밤)`, `#3. 지하철 - 새벽`, `씬 4. 운동장 (실외) / 오후` |
| 대사 | `민수: 안녕.`, `민수 : (작게) 안녕.`, `민수(E)<탭>어디야?`, `지연  응.` (공백 2칸 이상) |
| 트랜지션 | `디졸브`, `컷 투`, `F.O.`, `암전` |
