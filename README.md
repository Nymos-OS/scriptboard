# Scriptboard

> **English:** [jump to the English summary](#english)

**시나리오 한 편을 촬영 준비 서류로.** 영화 제작자를 위한 프리프로덕션 툴.

![Scriptboard](docs/images/breakdown.png)

[![CI](https://github.com/Nymos-OS/scriptboard/actions/workflows/ci.yml/badge.svg)](https://github.com/Nymos-OS/scriptboard/actions/workflows/ci.yml)

시나리오를 올리면 씬 단위 데이터로 바꾸고,
그 위에서 브레이크다운, 분석, 촬영 스케줄, 샷리스트·콘티, 콜시트까지 만든다.

Fountain(영어권 표준), 한국어 시나리오 형식(`S#1. 카페 / 낮`), 텍스트가 든 시나리오 PDF를 지원한다.

**▶ 데모: https://nymos-os.github.io/scriptboard/**
설치나 API 키 없이 브라우저에서 바로 써볼 수 있다. 직접 쓴 단편 시나리오 「마지막 상영」(15씬)과
미리 만들어 둔 결과로 동작하고, 표 수정·스트립 옮기기·PDF 출력은 그대로 된다.

**▶ 실제 서비스: https://scriptboard-ten.vercel.app** (가입 없이 하루 몇 번 무료 체험, 그 뒤로는 내 Anthropic API 키로 계속)

## 기능

| | |
|---|---|
| **파싱** | Fountain, 한국어 형식, PDF(들여쓰기로 지문/인물/대사 구분). `SAME`, `같은 장소`, `잠시 후` 같은 연속 씬 처리 |
| **브레이크다운** | Claude가 씬마다 소품, 의상, 분장, 차량, 특수효과, 보조출연, 동물, 부서 메모를 채운다. 표에서 직접 고칠 수 있다 |
| **분석** | 긴장도 감정 곡선(25/50/75% 구조선, 절정 표시), 인물별 대사량, 장소·낮밤·실내외 분포 |
| **촬영 스케줄** | 1/8쪽 단위 분량 추정, 장소 몰아 찍기, 배우 대기일 최소화. 배우 출연표(DOOD)와 스트립보드, 스트립 드래그로 직접 조정 |
| **샷리스트 + 콘티** | 씬 하나를 Claude에 보내 샷 사이즈·앵글·렌즈·무빙·길이를 받고, 그 정보로 구도 도식을 SVG로 그린다 |
| **AI 영상 프롬프트** | 샷마다 카메라 값(사이즈·앵글·무빙·렌즈)과 영어 장면 묘사를 묶어 Higgsfield, Veo, Kling, Runway 등에 바로 붙여넣는 프롬프트로. 공통 스타일, 인물 외형, @인물 태그 설정. 샷별 복사, 씬 전체 복사, `.txt` 저장 |
| **현장 모드** | 촬영 당일 폰으로 그날 씬·샷을 순서대로. 테이크마다 NG/킵/OK, 지금 찍을 샷 표시, 씬 시작·끝 시각, 샷·씬 메모, 진행률. 끝나면 스크립터 일지로 출력 |
| **출력** | 촬영 스케줄표, 일일촬영계획표(콜시트), 샷리스트, 스크립터 일지를 PDF로 (브라우저 인쇄) |
| **저장** | 브라우저 자동 저장 + 프로젝트 파일(`.scriptboard.json`) 저장/열기, CSV 내보내기 |

## 화면

**분석**: 긴장도 곡선에서 절정 구간을 찾고, 누르면 그 씬으로 이동한다.

![분석 대시보드](docs/images/analysis.png)

**촬영 스케줄**: 같은 장소를 몰아 찍고 배우 대기일을 줄인 초안. 스트립을 끌어 옮기면 출연표가 다시 계산된다.

![촬영 스케줄](docs/images/schedule.png)

**샷리스트 + 콘티**: 샷 사이즈·앵글·무빙으로 프레임 구도를 그린다.

![샷리스트와 콘티](docs/images/shotlist.png)

**콜시트**: 촬영일 하루치 순서, 출연 배우, 준비물, 부서별 메모를 한 장으로. 브라우저 인쇄로 PDF 저장.

![콜시트](docs/images/call-sheet.png)

## 디자인

밤 기차역의 영화 스틸에서 가져온 톤. 깊은 검정 바탕에 청록 안개, 나트륨 가로등 주황, 네온 빨강을 포인트로 쓰고,
시네마스코프 레터박스 헤더와 옅은 필름 그레인을 얹었다.

- 스트립보드 색(낮/밤 × 실내/실외)은 현장 관례를 그대로 따르고, 어두운 화면에서도 구분되게 왼쪽 색 띠를 더했다.
- 차트 색은 어두운 배경 기준으로 명도·채도·색각이상 구분을 검사해서 골랐다.
- 출력 문서(스케줄표, 콜시트, 샷리스트)는 흰 종이 위에 검은 헤더 띠와 주황·청록 포인트로, 인쇄해도 잉크를 많이 먹지 않게 했다. 움직임 줄이기 설정을 켜면 그레인이 멈춘다.


## English

**Scriptboard turns a screenplay into pre-production paperwork.** It is an AI-assisted pre-production tool for filmmakers, indie and student productions, assistant directors and line producers.

Upload a screenplay (Fountain, Korean screenplay format, or a text PDF) and Scriptboard:

- **parses** it into scenes (INT/EXT, DAY/NIGHT, location, characters, page eighths)
- generates a **script breakdown** with Claude (props, wardrobe, makeup, vehicles, SFX, extras, animals, department notes) that you can edit
- shows **script analysis**: tension curve, dialogue per character, location and day/night split
- builds a **shooting schedule** (stripboard, day-out-of-days / DOOD report) that groups locations and cuts actor hold days, with drag-and-drop strips
- writes a **shot list** with a schematic **storyboard** (shot size, angle, lens, camera movement)
- turns every shot into a ready-to-paste **AI video prompt** for Higgsfield, Veo, Kling or Runway (camera spec + English scene description, shared style, character looks)
- has an **on-set mode** for the shoot day: log takes (NG / keep / OK) per shot on a phone, scene start and end times, notes, and a **script supervisor report**
- exports a **call sheet**, shooting schedule and shot list as **PDF**, plus CSV and project files

Try the [demo](https://nymos-os.github.io/scriptboard/) in the browser with no install and no API key. Stack: FastAPI, Pydantic, pdfplumber, Anthropic Claude API, React, TypeScript, Vite, deployed on Vercel.

Keywords: AI filmmaking, AI video prompt generator, screenplay breakdown software, script breakdown, shooting schedule, stripboard, call sheet generator, shot list, storyboard, film pre-production, filmmaking tool, Fountain screenplay parser.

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
frontend/              React + Vite 화면 (차트는 라이브러리 없이 SVG, 글꼴은 번들)
demo/                  데모용 창작 시나리오와 미리 만든 AI 결과
.github/workflows/     CI(테스트, 빌드) + GitHub Pages 데모 배포
vercel.json            실제 서비스 배포 (Vercel Services: 화면 + 백엔드)
Dockerfile             다른 곳에 올릴 때 쓰는 이미지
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

## 배포 (실제 서비스, Vercel)

`vercel.json`의 [Vercel Services](https://vercel.com/docs/services)로 화면(`frontend/`)과 백엔드(`backend/`, FastAPI)를
한 프로젝트, 한 주소에 올린다. `/api/*`는 백엔드로, 나머지는 화면으로 간다.

1. [vercel.com](https://vercel.com) → **Add New → Project** → 이 저장소 Import (Root Directory는 비워둔다)
2. **Environment Variables**에 아래 값을 넣고 **Deploy**

| 환경변수 | 뜻 |
|---|---|
| `ANTHROPIC_API_KEY` | Claude API 키 |
| `LLM_MODEL` | `claude-haiku-5-5` 추천 |
| `TRIAL_BREAKDOWNS` | 방문자(IP) 한 명이 하루에 서버 키로 돌릴 수 있는 브레이크다운 수 (기본 2). 이것이나 아래 값을 설정하면 무료 체험이 켜지고, 비밀번호 없이 누구나 들어온다 |
| `TRIAL_SHOTLISTS` | 방문자 한 명이 하루에 서버 키로 만들 수 있는 샷리스트 씬 수 (기본 10) |
| `TRIAL_PER_VISITOR` | 예전 설정. 있으면 무료 체험을 켜고 위 두 값은 기본값을 쓴다 |
| `DAILY_LLM_LIMIT` | 서버 키로 나가는 하루 전체 AI 호출 한도 (브레이크다운 1번 = 1, 샷리스트 1씬 = 1). 실패한 호출은 세지 않는다 |
| `MAX_BREAKDOWN_SCENES` | 서버 키로 브레이크다운 한 번에 받을 최대 씬 수 |
| `APP_PASSWORD` | 체험을 끄면 비밀번호를 아는 사람만 들어온다. 체험을 켜면 운영자용: 이 비밀번호로 들어온 사람은 사람당 한도를 받지 않는다 |
| `ALLOW_USER_KEY` | 기본 켜짐. 사용자가 자기 API 키를 넣으면 위 한도 없이 그 키로 부른다. `0`이면 끔 |
| `LOG_VISITORS` | 기본 켜짐. 방문 기록(IP, 나라·도시, 처음·마지막 방문, 방문·AI 사용 횟수)을 남기고, 운영자 비밀번호로 들어오면 화면 아래 👥 방문 기록에서 본다. `0`이면 끔 |
| `VISITOR_LOG_DAYS` | 방문 기록 보관 기간 (기본 30일). 지나면 저절로 지워진다 |
| `KV_REST_API_URL`, `KV_REST_API_TOKEN` | Upstash Redis. 넣으면 횟수를 Redis에 세서 정확해진다 (Vercel Marketplace에서 Upstash를 연결하면 자동으로 들어온다) |

사용자 API 키는 브라우저(localStorage)에만 저장되고, 요청마다 `X-Anthropic-Key` 헤더로 와서 그 호출에만 쓰인다. 서버는 저장하거나 로그에 남기지 않는다.

주의할 점
- Vercel 함수는 요청 크기가 4.5MB까지라서, 그보다 큰 PDF는 로컬에서 돌려야 한다.
- 함수는 한 번에 최대 300초 (Hobby). 190씬 장편 브레이크다운이 1~2분이라 들어간다.
- Redis를 연결하지 않으면 횟수를 서버 메모리에 세는 거라, 인스턴스가 여러 개 뜨거나 새로 뜨면 느슨해진다.
  어느 쪽이든 확실한 상한은 [Claude Console](https://console.anthropic.com)의 월 사용 한도(spend limit)로 건다.
- 방문 기록은 IP라 개인정보다. 화면 아래에 수집 항목·목적·보관 기간 안내가 뜨고, 기간이 지나면 Redis에서 저절로 지워진다.
- 서버는 시나리오를 저장하지 않는다 (작업 내용은 사용자 브라우저와 프로젝트 파일에만 남는다).

`Dockerfile`로 다른 곳(Render, Fly.io 등)에 올릴 수도 있다: `docker build -t scriptboard .` → `docker run -p 8000:8000 --env-file backend/.env scriptboard`

## 글꼴

모두 SIL Open Font License 1.1 (상업적 사용 가능)이고, npm 패키지로 번들해서 외부 CDN 없이 쓴다.

| 글꼴 | 쓰는 곳 |
|---|---|
| [Pretendard](https://github.com/orioncactus/pretendard) | 본문, 한글 제목 |
| [Bebas Neue](https://fonts.google.com/specimen/Bebas+Neue) | 영문 제목, 숫자 |
| [Courier Prime](https://quoteunquoteapps.com/courierprime/) + [D2Coding](https://github.com/naver/d2codingfont) | 시나리오 본문 (영문 + 한글 고정폭) |

## 지원하는 한국어 형식

| 요소 | 예 |
|---|---|
| 씬 헤딩 | `S#1. 카페 / 낮`, `S# 12A. 민수의 방 (밤)`, `#3. 지하철 - 새벽`, `씬 4. 운동장 (실외) / 오후` |
| 대사 | `민수: 안녕.`, `민수 : (작게) 안녕.`, `민수(E)<탭>어디야?`, `지연  응.` (공백 2칸 이상) |
| 트랜지션 | `디졸브`, `컷 투`, `F.O.`, `암전` |
