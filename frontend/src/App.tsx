import { useEffect, useRef, useState } from 'react'
import { AuthError, KeyNeededError, getSchedule, checkPassword, clearPassword, clearUserKey, getAnalysis, getConfig, getPassword, getShotList, getUserKey, looksLikeKey, parseScript, runBreakdown, setPassword, setUserKey, type ServerConfig } from './api'
import { ShotListView } from './Storyboard'
import Dashboard from './Dashboard'
import ScheduleView from './ScheduleView'
import PrintView from './PrintView'
import { downloadCsv } from './csv'
import { downloadPrompts } from './prompts'
import OnSetView from './OnSetView'
import VisitorsPanel from './VisitorsPanel'
import { EMPTY_ONSET, type OnSet } from './onset'
import { DEMO, loadDemo } from './demo'
import { BREAKDOWN_COLS, INT_EXT_LABEL, TIME_LABEL, stripClass, type ListKey } from './labels'
import { autosave, clearAutosave, downloadProject, loadAutosave, makeProject, parseProject, type Project } from './project'
import type { Analysis, Breakdown, Scene, Schedule, Screenplay, ShotList } from './types'

type Tab = 'table' | 'analysis' | 'schedule' | 'onset' | 'print'


export default function App() {
  const [fileName, setFileName] = useState<string | null>(null)
  const [sp, setSp] = useState<Screenplay | null>(null)
  const [busy, setBusy] = useState<'parse' | 'breakdown' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [open, setOpen] = useState<number | null>(null)
  const [dragging, setDragging] = useState(false)
  const [tab, setTab] = useState<Tab>('table')
  const [analysis, setAnalysis] = useState<Analysis | null>(null)
  const [shots, setShots] = useState<Record<number, ShotList>>({})
  const [shotBusy, setShotBusy] = useState<number | null>(null)
  const [schedule, setSchedule] = useState<Schedule | null>(null)
  const [perDay, setPerDay] = useState(DEMO ? 2 : 5)
  const [schedEdited, setSchedEdited] = useState(false)
  const [onset, setOnset] = useState<OnSet>(EMPTY_ONSET)
  const [resume, setResume] = useState<Project | null>(() => (DEMO ? null : loadAutosave()))
  const [saveWarn, setSaveWarn] = useState(false)
  const started = useRef(false)
  const [cfg, setCfg] = useState<ServerConfig | null>(null)
  const [needPw, setNeedPw] = useState(false)
  const [ownKey, setOwnKey] = useState(() => !DEMO && !!getUserKey())
  const [askKey, setAskKey] = useState<string | null>(null)
  const [showVisitors, setShowVisitors] = useState(false)

  // 공개 서버면 비밀번호부터 확인한다
  useEffect(() => {
    getConfig(true).then(async (c) => {
      setCfg(c)
      if (!c.user_key_allowed && getUserKey()) { clearUserKey(); setOwnKey(false) }
      // 저장해 둔 비밀번호가 바뀌었으면 지운다 (틀린 비밀번호를 계속 보내면 서버가 막는다)
      const pwOk = !!getPassword() && (await checkPassword(getPassword()))
      if (getPassword() && !pwOk) clearPassword()
      if (c.password_required && !(c.user_key_allowed && getUserKey()) && !pwOk) setNeedPw(true)
      if (pwOk) setCfg(await getConfig())
    }).catch(() => {})
  }, [])

  function fail(e: unknown) {
    if (e instanceof AuthError) setNeedPw(true)
    if (e instanceof KeyNeededError && cfg?.user_key_allowed) { setAskKey((e as Error).message); refreshQuota(); return }
    setError((e as Error).message)
  }
  const refreshQuota = () => { getConfig().then(setCfg).catch(() => {}) }

  // 데모는 샘플 시나리오를 바로 띄운다
  useEffect(() => {
    if (!DEMO || started.current) return
    started.current = true
    setBusy('parse')
    loadDemo()
      .then((d) => { setFileName(d.fileName); setSp(d.plain) })
      .catch((e) => setError((e as Error).message))
      .finally(() => setBusy(null))
  }, [])

  // 작업 내용을 브라우저에 자동 저장 (새로고침해도 이어서)
  useEffect(() => {
    if (DEMO || !sp) return
    const t = setTimeout(() => {
      setSaveWarn(!autosave(currentProject()))
    }, 500)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sp, shots, schedule, perDay, schedEdited, fileName, onset])

  function currentProject(): Project {
    return makeProject({ fileName, screenplay: sp!, shots, schedule, pagesPerDay: perDay, scheduleEdited: schedEdited, onset })
  }

  function openProject(p: Project) {
    setFileName(p.fileName)
    setSp(p.screenplay)
    setShots(p.shots)
    setSchedule(p.schedule)
    setPerDay(p.pagesPerDay)
    setSchedEdited(p.scheduleEdited)
    setOnset(p.onset)
    setOpen(null)
    setResume(null)
    setError(null)
  }

  function updateBreakdown(index: number, b: Breakdown) {
    setSp((prev) => prev && { ...prev, scenes: prev.scenes.map((s) => (s.index === index ? { ...s, breakdown: b } : s)) })
  }

  async function makeShots(scene: Scene) {
    setError(null)
    setShotBusy(scene.index)
    try {
      const list = await getShotList(scene)
      setShots((prev) => ({ ...prev, [scene.index]: list }))
    } catch (e) {
      fail(e)
    } finally {
      setShotBusy(null)
      refreshQuota()
    }
  }

  // 시나리오가 바뀔 때마다(업로드, 브레이크다운 후) 분석을 다시 계산한다
  useEffect(() => {
    if (!sp) { setAnalysis(null); return }
    let alive = true
    getAnalysis(sp).then((a) => alive && setAnalysis(a)).catch(() => alive && setAnalysis(null))
    return () => { alive = false }
  }, [sp])

  function pickScene(index: number) {
    setTab('table')
    setOpen(index)
    setTimeout(() => document.getElementById(`scene-${index}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 50)
  }

  async function handleFile(file: File) {
    setError(null)
    if (/\.json$/i.test(file.name)) {
      try {
        openProject(parseProject(await file.text()))
      } catch (e) {
        setError((e as Error).message)
      }
      return
    }
    setBusy('parse')
    setFileName(file.name)
    setOpen(null)
    setShots({})
    setOnset(EMPTY_ONSET)
    setSchedule(null)
    setSchedEdited(false)
    setResume(null)
    try {
      setSp(await parseScript(file))
    } catch (e) {
      setSp(null)
      fail(e)
    } finally {
      setBusy(null)
    }
  }

  async function handleBreakdown() {
    if (!sp) return
    setError(null)
    setBusy('breakdown')
    try {
      setSp(await runBreakdown(sp))
    } catch (e) {
      fail(e)
    } finally {
      setBusy(null)
      refreshQuota()
    }
  }

  const hasBreakdown = sp?.scenes.some((s) => s.breakdown) ?? false

  if (needPw) {
    const optional = !cfg?.password_required
    return (
      <PasswordGate
        allowKey={!!cfg?.user_key_allowed && !optional}
        onOk={() => { setNeedPw(false); setError(null); setOwnKey(!!getUserKey()); refreshQuota() }}
        onCancel={optional ? () => setNeedPw(false) : undefined}
      />
    )
  }
  const baseName = (fileName ?? 'script').replace(/\.[^.]+$/, '')

  return (
    <div className="app">
      <header className="marquee">
        <div className="reel">PRE-PRODUCTION · REEL 01</div>
        <h1>SCRIPTBOARD</h1>
        <p className="sub">시나리오를 올리면 브레이크다운, 분석, 촬영 스케줄, 샷리스트까지 만들어줘요</p>
      </header>

      {DEMO && (
        <div className="demo-banner">
          <b>데모 모드</b> · 직접 쓴 샘플 시나리오 「마지막 상영」과 미리 만들어 둔 AI 결과로 동작해요. 표 수정, 스트립 옮기기, 출력은 그대로 써볼 수 있어요.
          {' '}<a href="https://github.com/Nymos-OS/scriptboard" target="_blank" rel="noreferrer">GitHub</a>
        </div>
      )}

      {resume && !sp && (
        <div className="resume">
          <span>지난 작업이 남아 있어요: <b>{resume.fileName ?? resume.screenplay.title ?? '제목 없음'}</b> <span className="muted small">{resume.savedAt && new Date(resume.savedAt).toLocaleString('ko-KR')}</span></span>
          <button className="primary" onClick={() => openProject(resume)}>이어서 하기</button>
          <button onClick={() => { clearAutosave(); setResume(null) }}>지우기</button>
        </div>
      )}

      {!DEMO && <label
        className={`drop ${dragging ? 'dragging' : ''}`}
        onDragOver={(e) => { e.preventDefault(); setDragging(true) }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault()
          setDragging(false)
          const f = e.dataTransfer.files[0]
          if (f) handleFile(f)
        }}
      >
        <input
          type="file"
          accept=".txt,.fountain,.spmd,.pdf,.json"
          onChange={(e) => { const f = e.target.files?.[0]; if (f) handleFile(f); e.target.value = '' }}
        />
        {busy === 'parse' ? '읽는 중…' : fileName ? <>📄 {fileName} <span className="muted">· 다른 파일로 바꾸기</span></> : <>시나리오 파일을 끌어다 놓거나 <u>클릭해서 선택</u> <span className="muted">(.txt, .fountain, .pdf · 저장한 프로젝트 .json)</span></>}
      </label>}

      {error && <div className="error">⚠️ {error}</div>}

      {sp && (
        <>
          <section className="summary">
            <div className="stats">
              {sp.title && <strong className="title">{sp.title}</strong>}
              <span>{sp.format === 'korean' ? '한국어 형식' : 'Fountain'}</span>
              <span>씬 {sp.scenes.length}개</span>
              <span>인물 {sp.characters.length}명</span>
              <span>장소 {sp.locations.length}곳</span>
            </div>
            <div className="actions">
              <button className="primary" onClick={handleBreakdown} disabled={busy !== null || sp.scenes.length === 0}>
                {busy === 'breakdown' ? `분석 중… 씬 ${sp.scenes.length}개 (${sp.scenes.length > 60 ? '1~2분' : '수십 초'} 걸려요)` : hasBreakdown ? '브레이크다운 다시 만들기' : '✨ 브레이크다운 만들기'}
              </button>
              <button onClick={() => downloadCsv(sp.scenes, baseName)} disabled={sp.scenes.length === 0}>
                CSV 내보내기
              </button>
              {Object.keys(shots).length > 0 && (
                <button
                  onClick={() => downloadPrompts(sp.scenes.filter((x) => shots[x.index]).map((x) => ({ scene: x, list: shots[x.index] })), baseName)}
                  title="샷리스트를 만든 씬들의 샷별 영어 프롬프트를 텍스트 파일로 저장해요. Higgsfield, Veo, Kling 등에 붙여넣어 쓰세요"
                >
                  🎬 영상 프롬프트 (.txt)
                </button>
              )}
              <button onClick={() => downloadProject(currentProject(), baseName)} title="브레이크다운, 샷리스트, 스케줄을 파일 하나로 저장해요. 나중에 업로드 칸에 넣으면 그대로 열려요">
                💾 프로젝트 저장
              </button>
            </div>
          </section>
          {ownKey ? (
            <p className="muted small key-note">
              내 API 키로 쓰는 중이에요. 비용은 내 Anthropic 계정으로 나가요.{' '}
              <button className="linkish" onClick={() => {
                clearUserKey(); setOwnKey(false)
                if (cfg?.password_required && !getPassword()) setNeedPw(true)
              }}>키 지우기</button>
            </p>
          ) : (cfg?.left_today?.breakdown != null || cfg?.left_today?.shotlist != null) && (
            <p className="muted small key-note">
              {cfg.trial ? '무료 체험' : '이 서버'}: 오늘 브레이크다운 {cfg.left_today?.breakdown ?? '∞'}번 · 샷리스트 {cfg.left_today?.shotlist ?? '∞'}씬 남았어요.
              {cfg.user_key_allowed && <>{' '}<button className="linkish" onClick={() => setAskKey('')}>내 API 키로 한도 없이 쓰기</button></>}
            </p>
          )}
          {askKey !== null && (
            <KeyPrompt
              reason={askKey}
              onOwner={cfg?.trial ? () => { setAskKey(null); setNeedPw(true) } : undefined}
              onCancel={() => setAskKey(null)}
              onOk={() => { setAskKey(null); setOwnKey(true); setError(null) }}
            />
          )}
          {saveWarn && <p className="muted small">시나리오가 커서 브라우저 자동 저장이 안 돼요. 💾 프로젝트 저장으로 파일에 남겨 주세요.</p>}

          <div className="tabs">
            <button className={tab === 'table' ? 'on' : ''} onClick={() => setTab('table')}>브레이크다운 표</button>
            <button className={tab === 'analysis' ? 'on' : ''} onClick={() => setTab('analysis')}>분석</button>
            <button className={tab === 'schedule' ? 'on' : ''} onClick={() => setTab('schedule')}>촬영 스케줄</button>
            <button className={tab === 'onset' ? 'on' : ''} onClick={() => setTab('onset')}>🎬 현장</button>
            <button className={tab === 'print' ? 'on' : ''} onClick={() => setTab('print')}>출력 (PDF)</button>
          </div>

          {tab === 'print' ? (
            <div className="print-host">
              <PrintView sp={sp} schedule={schedule} shots={shots} onset={onset} onGoSchedule={() => setTab('schedule')} />
            </div>
          ) : tab === 'onset' ? (
            <OnSetView sp={sp} sch={schedule} shots={shots} onset={onset} onChange={setOnset} onGoSchedule={() => setTab('schedule')}
              onMakeSchedule={async () => { try { setSchedule(await getSchedule(sp, perDay)); setSchedEdited(false) } catch (e) { fail(e) } }} />
          ) : tab === 'schedule' ? (
            <ScheduleView sp={sp} sch={schedule} edited={schedEdited} perDay={perDay} onPickScene={pickScene}
              onChange={(sc, pd, ed) => { setSchedule(sc); setPerDay(pd); setSchedEdited(ed) }} />
          ) : tab === 'analysis' ? (
            analysis ? <Dashboard a={analysis} onPickScene={pickScene} /> : <div className="empty">분석 중…</div>
          ) : sp.scenes.length === 0 ? (
            <div className="empty">씬을 찾지 못했어요. 씬 헤딩이 <code>S#1. 카페 / 낮</code> 또는 <code>INT. CAFE - DAY</code> 형식인지 확인해 주세요.</div>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>씬</th>
                    <th>장소</th>
                    <th>실내외</th>
                    <th>시간</th>
                    <th>인물</th>
                    {BREAKDOWN_COLS.map((c) => <th key={c.key}>{c.label}</th>)}
                    <th>메모</th>
                  </tr>
                </thead>
                <tbody>
                  {sp.scenes.map((s) => (
                    <SceneRow key={s.index} scene={s} open={open === s.index} onToggle={() => setOpen(open === s.index ? null : s.index)} loading={busy === 'breakdown'}
                      shots={shots[s.index]} shotBusy={shotBusy === s.index} onMakeShots={() => makeShots(s)}
                      onSaveBreakdown={(b) => updateBreakdown(s.index, b)} />
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {tab === 'table' && <p className="legend">
            줄 색은 스트립보드 관례를 따라요:
            <span className="chip strip-day-int">낮 실내</span>
            <span className="chip strip-day-ext">낮 실외</span>
            <span className="chip strip-night-int">밤 실내</span>
            <span className="chip strip-night-ext">밤 실외</span>
          </p>}
        </>
      )}
      {cfg?.owner && (
        <div className="owner-bar">
          <button className="linkish" onClick={() => setShowVisitors(!showVisitors)}>{showVisitors ? '방문 기록 닫기' : '👥 방문 기록 (운영자)'}</button>
          {showVisitors && <VisitorsPanel />}
        </div>
      )}
      {!DEMO && (
        <footer className="privacy muted small">
          남용 방지와 이용 통계를 위해 접속 IP와 대략적인 지역(나라·도시), 방문·AI 사용 횟수를 30일 동안 보관한 뒤 지워요.
          시나리오 내용과 API 키는 서버에 저장하지 않아요. 작업 내용은 이 브라우저와 내가 저장한 프로젝트 파일에만 남아요.
          {cfg?.trial && !cfg.owner && <>{' · '}<button className="linkish" onClick={() => setNeedPw(true)}>운영자 로그인</button></>}
        </footer>
      )}
    </div>
  )
}

function Tags({ items, loading }: { items: string[] | undefined; loading: boolean }) {
  if (loading) return <span className="skeleton" />
  if (!items || items.length === 0) return <span className="muted">-</span>
  return <>{items.map((t, i) => <span key={i} className="tag">{t}</span>)}</>
}

function KeyFields({ value, onChange, bad }: { value: string; onChange: (v: string) => void; bad: boolean }) {
  return (
    <>
      <input type="password" autoFocus value={value} onChange={(e) => onChange(e.target.value)} placeholder="sk-ant-…" autoComplete="off" spellCheck={false} />
      {bad && <div className="error">sk-ant- 로 시작하는 키를 넣어 주세요</div>}
    </>
  )
}

const KEY_HELP = (
  <p className="muted small">
    키는 <a href="https://console.anthropic.com/settings/keys" target="_blank" rel="noreferrer">Anthropic Console</a>에서 만들 수 있어요.
    이 브라우저에만 저장되고, 서버는 AI를 부를 때만 쓰고 저장하지 않아요. 언제든 지울 수 있어요.
  </p>
)

function KeyPrompt({ reason, onOk, onCancel, onOwner }: { reason: string; onOk: () => void; onCancel: () => void; onOwner?: () => void }) {
  const [key, setKey] = useState('')
  const [bad, setBad] = useState(false)
  function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!looksLikeKey(key)) { setBad(true); return }
    setUserKey(key)
    onOk()
  }
  return (
    <form className="gate key-prompt" onSubmit={submit}>
      <h3>내 API 키로 계속하기</h3>
      {reason && <p className="notice">{reason}</p>}
      <p className="muted">내 Anthropic API 키를 넣으면 횟수 제한 없이 쓸 수 있어요. 비용은 내 계정으로 나가요 (단편 한 편 브레이크다운에 몇 원 정도).</p>
      <KeyFields value={key} onChange={(v) => { setKey(v); setBad(false) }} bad={bad} />
      <div className="row">
        <button className="primary" disabled={!key}>키 저장하고 계속</button>
        <button type="button" className="linkish" onClick={onCancel}>닫기</button>
      </div>
      {KEY_HELP}
      {onOwner && <p className="muted small"><button type="button" className="linkish" onClick={onOwner}>운영자 비밀번호로 들어가기</button></p>}
    </form>
  )
}

function PasswordGate({ onOk, allowKey, onCancel }: { onOk: () => void; allowKey: boolean; onCancel?: () => void }) {
  const [mode, setMode] = useState<'key' | 'pw'>(allowKey ? 'key' : 'pw')
  const [pw, setPw] = useState('')
  const [key, setKey] = useState('')
  const [bad, setBad] = useState(false)
  const [busy, setBusy] = useState(false)
  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (mode === 'key') {
      if (!looksLikeKey(key)) { setBad(true); return }
      setUserKey(key)
      onOk()
      return
    }
    setBusy(true)
    const ok = await checkPassword(pw)
    setBusy(false)
    if (ok) { setPassword(pw); onOk() } else setBad(true)
  }
  const swap = (m: 'key' | 'pw') => { setMode(m); setBad(false) }
  return (
    <div className="app">
      <form className="gate" onSubmit={submit}>
        <div className="clapper" aria-hidden="true" />
        <h1>SCRIPTBOARD</h1>
        {mode === 'key' ? (
          <>
            <p className="muted">내 Anthropic API 키를 넣으면 바로 쓸 수 있어요. AI 비용은 내 계정으로 나가요 (단편 한 편 브레이크다운에 몇 원 정도).</p>
            <KeyFields value={key} onChange={(v) => { setKey(v); setBad(false) }} bad={bad} />
            <button className="primary" disabled={!key}>시작하기</button>
            {KEY_HELP}
            <p className="muted small">
              초대 비밀번호가 있으면 <button type="button" className="linkish" onClick={() => swap('pw')}>비밀번호로 들어가기</button>
              {' · '}그냥 둘러보려면 <a href="https://nymos-os.github.io/scriptboard/">데모</a>
            </p>
          </>
        ) : (
          <>
            <p className="muted">{onCancel ? '운영자 비밀번호를 입력하면 사람당 체험 한도 없이 써요.' : '초대받은 분은 받은 비밀번호를 입력해 주세요.'}</p>
            <input type="password" autoFocus value={pw} onChange={(e) => { setPw(e.target.value); setBad(false) }} placeholder="비밀번호" />
            {bad && <div className="error">비밀번호가 맞지 않아요</div>}
            <button className="primary" disabled={!pw || busy}>{busy ? '확인 중…' : '들어가기'}</button>
            <p className="muted small">
              {allowKey && <><button type="button" className="linkish" onClick={() => swap('key')}>내 API 키로 쓰기</button>{' · '}</>}
              {onCancel
                ? <button type="button" className="linkish" onClick={onCancel}>무료 체험으로 돌아가기</button>
                : <>비밀번호 없이 둘러보려면 <a href="https://nymos-os.github.io/scriptboard/">데모</a></>}
            </p>
          </>
        )}
      </form>
    </div>
  )
}

const EMPTY_BREAKDOWN: Breakdown = {
  props: [], costumes: [], makeup: [], vehicles: [], sfx: [], extras: [], animals: [], notes: null, tension: null, mood: null,
}

function BreakdownEditor({ value, onSave, onCancel }: { value: Breakdown | null; onSave: (b: Breakdown) => void; onCancel: () => void }) {
  const base = value ?? EMPTY_BREAKDOWN
  const [draft, setDraft] = useState<Record<ListKey, string>>(
    () => Object.fromEntries(BREAKDOWN_COLS.map((c) => [c.key, base[c.key].join(', ')])) as Record<ListKey, string>,
  )
  const [notes, setNotes] = useState(base.notes ?? '')
  function save() {
    const lists = Object.fromEntries(
      BREAKDOWN_COLS.map((c) => [c.key, draft[c.key].split(/[,，\n]/).map((t) => t.trim()).filter(Boolean)]),
    ) as Record<ListKey, string[]>
    onSave({ ...base, ...lists, notes: notes.trim() || null })
  }
  return (
    <div className="bd-editor" onClick={(e) => e.stopPropagation()}>
      <div className="bd-grid">
        {BREAKDOWN_COLS.map((c) => (
          <label key={c.key}>
            <span>{c.label}</span>
            <input value={draft[c.key]} placeholder="쉼표로 구분" onChange={(e) => setDraft({ ...draft, [c.key]: e.target.value })} />
          </label>
        ))}
        <label className="wide">
          <span>메모</span>
          <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </label>
      </div>
      <div className="bd-buttons">
        <button className="primary" onClick={save}>저장</button>
        <button onClick={onCancel}>취소</button>
      </div>
    </div>
  )
}

function SceneRow({ scene: s, open, onToggle, loading, shots, shotBusy, onMakeShots, onSaveBreakdown }: {
  scene: Scene; open: boolean; onToggle: () => void; loading: boolean
  shots?: ShotList; shotBusy: boolean; onMakeShots: () => void; onSaveBreakdown: (b: Breakdown) => void
}) {
  const [editing, setEditing] = useState(false)
  const b = s.breakdown
  const showLoading = loading && !b
  return (
    <>
      <tr id={`scene-${s.index}`} className={`row ${stripClass(s.int_ext, s.time_of_day)}`} onClick={onToggle}>
        <td className="num">{open ? '▾' : '▸'} {s.number ?? s.index + 1}</td>
        <td>
          <div className="loc">{s.location}</div>
          {s.sub_location && <div className="muted small">{s.sub_location}</div>}
        </td>
        <td>{INT_EXT_LABEL[s.int_ext]}</td>
        <td>{s.time_raw ?? TIME_LABEL[s.time_of_day]}</td>
        <td>{s.characters.length ? s.characters.join(', ') : <span className="muted">-</span>}</td>
        {BREAKDOWN_COLS.map((c) => <td key={c.key}><Tags items={b?.[c.key]} loading={showLoading} /></td>)}
        <td className="small">{showLoading ? <span className="skeleton" /> : b?.notes ?? <span className="muted">-</span>}</td>
      </tr>
      {open && (
        <tr className="detail">
          <td colSpan={6 + BREAKDOWN_COLS.length}>
            {editing ? (
              <BreakdownEditor value={b} onSave={(nb) => { onSaveBreakdown(nb); setEditing(false) }} onCancel={() => setEditing(false)} />
            ) : (
              <div className="shot-actions">
                <button onClick={() => setEditing(true)}>✏️ 브레이크다운 고치기</button>
                <span className="muted small">AI가 놓친 소품을 더하거나 틀린 항목을 지울 수 있어요</span>
              </div>
            )}
            <div className="script">
              <div className="heading">{s.heading}</div>
              {s.elements.map((e, i) =>
                e.type === 'dialogue' ? (
                  <div key={i} className="dialogue">
                    <span className="who">{e.character}{e.extension && `(${e.extension})`}</span>
                    {e.parenthetical && <span className="paren">({e.parenthetical})</span>}
                    <span className="line">{e.text}</span>
                  </div>
                ) : (
                  <div key={i} className={e.type}>{e.text}</div>
                ),
              )}
            </div>
            <div className="shot-actions">
              <button onClick={onMakeShots} disabled={shotBusy}>
                {shotBusy ? '샷 설계 중…' : shots ? '🎥 샷리스트 다시 만들기' : '🎥 샷리스트 + 콘티 만들기'}
              </button>
              {!shots && !shotBusy && <span className="muted small">{DEMO ? '데모에는 일부 씬만 준비돼 있어요' : '이 씬만 Claude에 보내요 (몇 초, 약 1원)'}</span>}
            </div>
            {shots && <ShotListView list={shots} scene={s} />}
          </td>
        </tr>
      )}
    </>
  )
}
