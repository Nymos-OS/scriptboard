import { useEffect, useState } from 'react'
import { getAnalysis, getShotList, parseScript, runBreakdown } from './api'
import { ShotListView } from './Storyboard'
import Dashboard from './Dashboard'
import ScheduleView from './ScheduleView'
import { downloadCsv } from './csv'
import { INT_EXT_LABEL, TIME_LABEL, stripClass } from './labels'
import type { Analysis, Scene, Screenplay, ShotList } from './types'

const BREAKDOWN_COLS: { key: 'props' | 'costumes' | 'makeup' | 'vehicles' | 'sfx' | 'extras' | 'animals'; label: string }[] = [
  { key: 'props', label: '소품' },
  { key: 'costumes', label: '의상' },
  { key: 'makeup', label: '분장' },
  { key: 'vehicles', label: '차량' },
  { key: 'sfx', label: '특수효과' },
  { key: 'extras', label: '보조출연' },
  { key: 'animals', label: '동물' },
]

export default function App() {
  const [fileName, setFileName] = useState<string | null>(null)
  const [sp, setSp] = useState<Screenplay | null>(null)
  const [busy, setBusy] = useState<'parse' | 'breakdown' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [open, setOpen] = useState<number | null>(null)
  const [dragging, setDragging] = useState(false)
  const [tab, setTab] = useState<'table' | 'analysis' | 'schedule'>('table')
  const [analysis, setAnalysis] = useState<Analysis | null>(null)
  const [shots, setShots] = useState<Record<number, ShotList>>({})
  const [shotBusy, setShotBusy] = useState<number | null>(null)

  async function makeShots(scene: Scene) {
    setError(null)
    setShotBusy(scene.index)
    try {
      const list = await getShotList(scene)
      setShots((prev) => ({ ...prev, [scene.index]: list }))
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setShotBusy(null)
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
    setBusy('parse')
    setFileName(file.name)
    setOpen(null)
    setShots({})
    try {
      setSp(await parseScript(file))
    } catch (e) {
      setSp(null)
      setError((e as Error).message)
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
      setError((e as Error).message)
    } finally {
      setBusy(null)
    }
  }

  const hasBreakdown = sp?.scenes.some((s) => s.breakdown) ?? false
  const baseName = (fileName ?? 'script').replace(/\.[^.]+$/, '')

  return (
    <div className="app">
      <header>
        <h1>Scriptboard</h1>
        <p className="sub">시나리오를 올리면 씬별 브레이크다운을 만들어줘요</p>
      </header>

      <label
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
          accept=".txt,.fountain,.spmd,.pdf"
          onChange={(e) => { const f = e.target.files?.[0]; if (f) handleFile(f); e.target.value = '' }}
        />
        {busy === 'parse' ? '읽는 중…' : fileName ? <>📄 {fileName} <span className="muted">· 다른 파일로 바꾸기</span></> : <>시나리오 파일을 끌어다 놓거나 <u>클릭해서 선택</u> <span className="muted">(.txt, .fountain, .pdf)</span></>}
      </label>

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
            </div>
          </section>

          <div className="tabs">
            <button className={tab === 'table' ? 'on' : ''} onClick={() => setTab('table')}>브레이크다운 표</button>
            <button className={tab === 'analysis' ? 'on' : ''} onClick={() => setTab('analysis')}>분석</button>
            <button className={tab === 'schedule' ? 'on' : ''} onClick={() => setTab('schedule')}>촬영 스케줄</button>
          </div>

          {tab === 'schedule' ? (
            <ScheduleView sp={sp} onPickScene={pickScene} />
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
                      shots={shots[s.index]} shotBusy={shotBusy === s.index} onMakeShots={() => makeShots(s)} />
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
    </div>
  )
}

function Tags({ items, loading }: { items: string[] | undefined; loading: boolean }) {
  if (loading) return <span className="skeleton" />
  if (!items || items.length === 0) return <span className="muted">-</span>
  return <>{items.map((t, i) => <span key={i} className="tag">{t}</span>)}</>
}

function SceneRow({ scene: s, open, onToggle, loading, shots, shotBusy, onMakeShots }: {
  scene: Scene; open: boolean; onToggle: () => void; loading: boolean
  shots?: ShotList; shotBusy: boolean; onMakeShots: () => void
}) {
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
              {!shots && !shotBusy && <span className="muted small">이 씬만 Claude에 보내요 (몇 초, 약 1원)</span>}
            </div>
            {shots && <ShotListView list={shots} cast={s.characters} />}
          </td>
        </tr>
      )}
    </>
  )
}
