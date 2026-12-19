# Scriptboard

[![CI](https://github.com/Nymos-OS/scriptboard/actions/workflows/ci.yml/badge.svg)](https://github.com/Nymos-OS/scriptboard/actions/workflows/ci.yml)

영화 제작자를 위한 프리프로덕션 툴. 시나리오를 올리면 씬 단위 데이터로 바꾸고,
그 위에서 브레이크다운, 분석, 촬영 스케줄, 샷리스트·콘티, 콜시트까지 만든다.

Fountain(영어권 표준), 한국어 시나리오 형식(`S#1. 카페 / 낮`), 텍스트가 든 시나리오 PDF를 지원한다.

**▶ 데모: https://nymos-os.github.io/scriptboard/**
설치나 API 키 없이 브라우저에서 바로 써볼 수 있다. 직접 쓴 단편 시나리오 「마지막 상영」(15씬)과
미리 만들어 둔 결과로 동작하고, 표 수정·스트립 옮기기·PDF 출력은 그대로 된다.

## 기능

| | |
|---|---|
| **파싱** | Fountain, 한국어 형식, PDF(들여쓰기로 지문/인물/대사 구분). `SAME`, `같은 장소`, `잠시 후` 같은 연속 씬 처리 |
| **브레이크다운** | Claude가 씬마다 소품, 의상, 분장, 차량, 특수효과, 보조출연, 동물, 부서 메모를 채운다. 표에서 직접 고칠 수 있다 |
| **분석** | 긴장도 감정 곡선(25/50/75% 구조선, 절정 표시), 인물별 대사량, 장소·낮밤·실내외 분포 |
| **촬영 스케줄** | 1/8쪽 단위 분량 추정, 장소 몰아 찍기, 배우 대기일 최소화. 배우 출연표(DOOD)와 스트립보드, 스트립 드래그로 직접 조정 |
| **샷리스트 + 콘티** | 씬 하나를 Claude에 보내 샷 사이즈·앵글·렌즈·무빙·길이를 받고, 그 정보로 구도 도식을 SVG로 그린다 |
| **출력** | 촬영 스케줄표, 일일촬영계획표(콜시트), 샷리스트를 PDF로 (브라우저 인쇄) |
| **저장** | 브라우저 자동 저장 + 프로젝트 파일(`.scriptboard.json`) 저장/열기, CSV 내보내기 |

![브레이크다운 표](docs/images/breakdown.png)
![분석 대시보드](docs/images/analysis.png)
![촬영 스케줄](docs/images/schedule.png)
![샷리스트와 콘티](docs/images/shotlist.png)
![콜시트](docs/images/callsheet.png)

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
    breakdown.py       LLM 브레이크다운 추출 (+ 긴장도, 정서)
    analysis.py        분석 대시보드 데이터
    schedule.py        분량 추정, 촬영일 배치, 배우 대기일 최적화
    shotlist.py        LLM 샷리스트
    main.py            FastAPI 서버
  scripts/build_demo.py  데모 데이터 만들기
  tests/               pytest + 샘플 시나리오
frontend/              React + Vite 화면 (차트는 라이브러리 없이 SVG)
demo/                  데모용 창작 시나리오와 미리 만든 AI 결과
.github/workflows/     CI(테스트, 빌드) + GitHub Pages 데모 배포
Dockerfile, render.yaml 실제 서비스 배포 (화면 + 백엔드)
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
줄을 클릭하면 씬 원문, 브레이크다운 고치기, 샷리스트 만들기가 펼쳐진다.
작업은 브라우저에 자동 저장되고, **💾 프로젝트 저장**으로 파일에 남긴 뒤 업로드 칸에 다시 넣으면 그대로 열린다.

데모판을 로컬에서 보려면 `$env:VITE_DEMO="1"; npm run dev` (백엔드 필요 없음).
데모 데이터는 `backend`에서 `python -m scripts.build_demo`로 다시 만들고,
`--llm`을 붙이면 Claude API로 브레이크다운과 샷리스트를 새로 뽑는다 (지금 들어 있는 건 직접 쓴 예시 결과).

## 배포 (실제 서비스, Render)

`Dockerfile` 하나로 화면과 백엔드를 같이 띄운다. 공개 서버라서 아래 보호 장치를 환경변수로 켠다.

| 환경변수 | 뜻 |
|---|---|
| `ANTHROPIC_API_KEY` | Claude API 키 (저장소에 넣지 말고 Render 대시보드에서 입력) |
| `APP_PASSWORD` | 설정하면 비밀번호를 아는 사람만 쓸 수 있다 |
| `DAILY_LLM_LIMIT` | 하루 AI 호출 한도 (브레이크다운 1번 = 1, 샷리스트 1씬 = 1). 실패한 호출은 세지 않는다 |
| `MAX_BREAKDOWN_SCENES` | 브레이크다운 한 번에 받을 최대 씬 수 |
| `LLM_MODEL` | 기본 `claude-haiku-5-5` (render.yaml) |

1. [Render](https://render.com)에 GitHub로 가입
2. **New → Blueprint** → 이 저장소 선택 (`render.yaml`을 읽는다)
3. `ANTHROPIC_API_KEY`, `APP_PASSWORD` 입력 → **Apply**

main에 push하면 자동으로 다시 배포된다. 무료 플랜은 15분 동안 접속이 없으면 잠들어서, 첫 접속은 1분쯤 걸린다.
서버는 시나리오를 저장하지 않는다 (작업 내용은 사용자 브라우저와 프로젝트 파일에만 남는다).

로컬에서 이미지 확인: `docker build -t scriptboard .` → `docker run -p 8000:8000 --env-file backend/.env scriptboard`

## 지원하는 한국어 형식

| 요소 | 예 |
|---|---|
| 씬 헤딩 | `S#1. 카페 / 낮`, `S# 12A. 민수의 방 (밤)`, `#3. 지하철 - 새벽`, `씬 4. 운동장 (실외) / 오후` |
| 대사 | `민수: 안녕.`, `민수 : (작게) 안녕.`, `민수(E)<탭>어디야?`, `지연  응.` (공백 2칸 이상) |
| 트랜지션 | `디졸브`, `컷 투`, `F.O.`, `암전` |
