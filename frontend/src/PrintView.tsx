// 출력용 문서: 스트립보드 스케줄표, 일일촬영계획표(콜시트), 샷리스트.
// 브라우저 인쇄 → "PDF로 저장" 으로 PDF를 만든다 (라이브러리 없이).
import { useState } from 'react'
import { Frame, SHOT_LABELS } from './Storyboard'
import { BREAKDOWN_COLS, INT_EXT_LABEL, TIME_LABEL, stripClass } from './labels'
import { MARK_LABEL, dayProgress, shotKey, shotNumbers, type OnSet } from './onset'
import type { Schedule, Screenplay, ShotList } from './types'

type Doc = 'schedule' | 'callsheet' | 'shots' | 'report'

export default function PrintView({ sp, schedule, shots, onset, onGoSchedule }: {
  sp: Screenplay
  schedule: Schedule | null
  shots: Record<number, ShotList>
  onset: OnSet
  onGoSchedule: () => void
}) {
  const [doc, setDoc] = useState<Doc>('schedule')
  const [day, setDay] = useState(1)
  const [title, setTitle] = useState(sp.title ?? '')
  const [date, setDate] = useState('')
  const [call, setCall] = useState('07:00')
  const [memo, setMemo] = useState('')
  const shotScenes = sp.scenes.filter((s) => shots[s.index])
  const needsSchedule = doc !== 'shots' && !schedule

  return (
    <>
      <style>{`@media print { @page { size: A4 ${doc === 'schedule' ? 'landscape' : 'portrait'}; margin: 12mm } }`}</style>
      <div className="print-controls no-print">
        <div className="doc-seg">
          <button className={doc === 'schedule' ? 'on' : ''} onClick={() => setDoc('schedule')}>촬영 스케줄표</button>
          <button className={doc === 'callsheet' ? 'on' : ''} onClick={() => setDoc('callsheet')}>일일촬영계획표 (콜시트)</button>
          <button className={doc === 'shots' ? 'on' : ''} onClick={() => setDoc('shots')}>샷리스트 + 콘티</button>
          <button className={doc === 'report' ? 'on' : ''} onClick={() => setDoc('report')}>스크립터 일지</button>
        </div>
        <div className="print-fields">
          <label>작품명 <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="제목" /></label>
          {(doc === 'callsheet' || doc === 'report') && schedule && (
            <>
              <label>촬영일
                <select value={day} onChange={(e) => setDay(Number(e.target.value))}>
                  {schedule.days.map((d) => <option key={d.day} value={d.day}>{d.day}일차</option>)}
                </select>
              </label>
              <label>날짜 <input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></label>
              {doc === 'callsheet' && <label>집합 시간 <input type="time" value={call} onChange={(e) => setCall(e.target.value)} /></label>}
              {doc === 'callsheet' && <label className="grow">공지 <input value={memo} onChange={(e) => setMemo(e.target.value)} placeholder="예: 우천 시 S#5 실내 대체" /></label>}
            </>
          )}
          <button className="primary" disabled={needsSchedule || (doc === 'shots' && shotScenes.length === 0)} onClick={() => window.print()}>
            🖨️ PDF로 저장 / 인쇄
          </button>
        </div>
        <p className="muted small">인쇄 창에서 대상을 <b>PDF로 저장</b>으로 고르면 파일로 받을 수 있어요. 아래 미리보기가 그대로 찍혀요.</p>
      </div>

      {needsSchedule ? (
        <div className="empty no-print">먼저 <a href="#" onClick={(e) => { e.preventDefault(); onGoSchedule() }}>촬영 스케줄</a> 탭에서 스케줄을 짜 주세요.</div>
      ) : doc === 'schedule' ? (
        <SchedulePrint title={title} sch={schedule!} />
      ) : doc === 'report' ? (
        <ScriptReport title={title} sp={sp} sch={schedule!} shots={shots} onset={onset} day={Math.min(day, schedule!.total_days)} date={date} />
      ) : doc === 'callsheet' ? (
        <CallSheet title={title} sp={sp} sch={schedule!} day={Math.min(day, schedule!.total_days)} date={date} call={call} memo={memo} />
      ) : shotScenes.length === 0 ? (
        <div className="empty no-print">아직 만든 샷리스트가 없어요. 브레이크다운 표에서 씬을 펼쳐 🎥 샷리스트를 먼저 만들어 주세요.</div>
      ) : (
        <ShotsPrint title={title} scenes={shotScenes} shots={shots} />
      )}
    </>
  )
}

function DocHead({ title, kind, en, extra }: { title: string; kind: string; en: string; extra?: string }) {
  return (
    <div className="doc-head">
      <div>
        <div className="doc-kind"><span className="doc-en">{en}</span>{kind}</div>
        <div className="doc-title">{title || '제목 없음'}</div>
      </div>
      {extra && <div className="doc-extra">{extra}</div>}
    </div>
  )
}

function SchedulePrint({ title, sch }: { title: string; sch: Schedule }) {
  return (
    <div className="paper landscape">
      <DocHead title={title} kind="촬영 스케줄표 (스트립보드)" en="SHOOTING SCHEDULE" extra={`총 ${sch.total_days}일 · ${sch.total_pages}쪽 · 배우 대기일 ${sch.total_hold_days}일`} />
      <table className="ptable">
        <thead>
          <tr><th>씬</th><th>실내외</th><th>시간</th><th>장소</th><th>분량</th><th>인물</th></tr>
        </thead>
        {sch.days.map((d) => (
          <tbody key={d.day} className="pday">
            <tr className="pday-head"><td colSpan={6}><b>{d.day}일차</b> · {d.pages}쪽 · {d.locations.join(' → ')}</td></tr>
            {d.strips.map((s) => (
              <tr key={s.index} className={stripClass(s.int_ext, s.time_of_day)}>
                <td className="nowrap">{s.number ? `S#${s.number}` : `#${s.index + 1}`}</td>
                <td className="nowrap">{INT_EXT_LABEL[s.int_ext]}</td>
                <td className="nowrap">{TIME_LABEL[s.time_of_day]}</td>
                <td>{s.location}</td>
                <td className="nowrap">{s.pages}</td>
                <td>{s.cast.join(', ')}</td>
              </tr>
            ))}
          </tbody>
        ))}
      </table>
    </div>
  )
}

function CallSheet({ title, sp, sch, day, date, call, memo }: {
  title: string; sp: Screenplay; sch: Schedule; day: number; date: string; call: string; memo: string
}) {
  const d = sch.days[day - 1]
  const scenes = d.strips.map((st) => sp.scenes.find((s) => s.index === st.index)!).filter(Boolean)
  const label = (n: string | null, i: number) => (n ? `S#${n}` : `#${i + 1}`)

  const castScenes = new Map<string, string[]>()
  for (const st of d.strips) for (const c of st.cast) {
    if (!castScenes.has(c)) castScenes.set(c, [])
    castScenes.get(c)!.push(label(st.number, st.index))
  }
  const needs = BREAKDOWN_COLS.map((c) => {
    const items = new Map<string, string[]>()
    for (const s of scenes) for (const it of s.breakdown?.[c.key] ?? []) {
      if (!items.has(it)) items.set(it, [])
      items.get(it)!.push(label(s.number, s.index))
    }
    return { label: c.label, items: [...items.entries()] }
  }).filter((n) => n.items.length > 0)
  const notes = scenes.filter((s) => s.breakdown?.notes)
  const dateText = date ? new Date(date + 'T00:00').toLocaleDateString('ko-KR', { year: 'numeric', month: 'long', day: 'numeric', weekday: 'short' }) : '날짜 미정'

  return (
    <div className="paper">
      <DocHead title={title} kind="일일촬영계획표" en="CALL SHEET" extra={`${day}일차 / 총 ${sch.total_days}일`} />
      <div className="cs-top">
        <div><span>날짜</span><b>{dateText}</b></div>
        <div><span>집합</span><b>{call || '-'}</b></div>
        <div><span>분량</span><b>{d.pages}쪽 · {d.strips.length}씬</b></div>
        <div><span>장소</span><b>{d.locations.join(' → ')}</b></div>
      </div>
      {memo && <div className="cs-memo">📢 {memo}</div>}

      <h4>촬영 순서</h4>
      <table className="ptable">
        <thead><tr><th>순서</th><th>씬</th><th>실내외 / 시간</th><th>장소 · 내용</th><th>분량</th><th>인물</th></tr></thead>
        <tbody>
          {d.strips.map((st, i) => (
            <tr key={st.index} className={stripClass(st.int_ext, st.time_of_day)}>
              <td className="nowrap">{i + 1}</td>
              <td className="nowrap">{label(st.number, st.index)}</td>
              <td className="nowrap">{INT_EXT_LABEL[st.int_ext]} / {TIME_LABEL[st.time_of_day]}</td>
              <td>{st.heading}</td>
              <td className="nowrap">{st.pages}</td>
              <td>{st.cast.join(', ')}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="cs-cols">
        <div>
          <h4>출연 배우</h4>
          <table className="ptable">
            <thead><tr><th>배역</th><th>출연 씬</th><th>분장/의상 콜</th></tr></thead>
            <tbody>
              {[...castScenes.entries()].map(([c, ss]) => (
                <tr key={c}><td>{c}</td><td>{ss.join(', ')}</td><td className="blank" /></tr>
              ))}
            </tbody>
          </table>
        </div>
        <div>
          <h4>준비물</h4>
          {needs.length === 0 ? <p className="muted small">브레이크다운을 만들면 소품·의상 등이 여기에 모여요.</p> : (
            <table className="ptable">
              <tbody>
                {needs.map((n) => (
                  <tr key={n.label}>
                    <th className="nowrap">{n.label}</th>
                    <td>{n.items.map(([it, ss]) => <span key={it} className="need">{it} <small>({ss.join(', ')})</small></span>)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {notes.length > 0 && (
        <>
          <h4>부서별 메모</h4>
          <ul className="cs-notes">
            {notes.map((s) => <li key={s.index}><b>{label(s.number, s.index)}</b> {s.breakdown!.notes}</li>)}
          </ul>
        </>
      )}
    </div>
  )
}

function ShotsPrint({ title, scenes, shots }: { title: string; scenes: Screenplay['scenes']; shots: Record<number, ShotList> }) {
  return (
    <div className="paper">
      <DocHead title={title} kind="샷리스트 + 콘티" en="SHOT LIST" extra={`${scenes.length}씬 · ${scenes.reduce((a, s) => a + shots[s.index].shots.length, 0)}샷`} />
      {scenes.map((s) => {
        const list = shots[s.index]
        return (
          <section key={s.index} className="ps-scene">
            <h4>{s.heading}</h4>
            <p className="ps-approach">{list.approach}</p>
            <table className="ptable ps-table">
              <thead><tr><th>샷</th><th>콘티</th><th>사이즈 · 앵글 · 무빙</th><th>내용</th><th>길이</th></tr></thead>
              <tbody>
                {list.shots.map((sh) => (
                  <tr key={sh.shot}>
                    <td className="nowrap"><b>#{sh.shot}</b></td>
                    <td className="ps-frame"><Frame shot={sh} cast={s.characters} /></td>
                    <td>{SHOT_LABELS.size[sh.size]}<br />{SHOT_LABELS.angle[sh.angle]} · {SHOT_LABELS.move[sh.movement]}<br />{sh.lens_mm}mm</td>
                    <td>{sh.description}<div className="muted small">“{sh.covers}”</div></td>
                    <td className="nowrap">{sh.seconds}초</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )
      })}
    </div>
  )
}

/** 스크립터 일지: 현장 모드에서 남긴 테이크·OK컷·메모·씬 시각 */
function ScriptReport({ title, sp, sch, shots, onset, day, date }: {
  title: string; sp: Screenplay; sch: Schedule; shots: Record<number, ShotList>; onset: OnSet; day: number; date: string
}) {
  const d = sch.days[day - 1]
  const prog = dayProgress(sch, d.day, shots, onset)
  const scenes = new Map(sp.scenes.map((s) => [s.index, s]))
  const dateText = date ? new Date(date + 'T00:00').toLocaleDateString('ko-KR', { year: 'numeric', month: 'long', day: 'numeric', weekday: 'short' }) : '날짜 미정'
  return (
    <div className="paper">
      <DocHead title={title} kind="스크립터 일지" en="SCRIPT SUPERVISOR REPORT" extra={`${d.day}일차 · ${dateText}`} />
      <div className="cs-top">
        <div><span>진행</span><b>샷 {prog.shotsDone}/{prog.shotsTotal}</b></div>
        <div><span>씬</span><b>{prog.scenesDone}/{prog.scenesTotal}</b></div>
        <div><span>테이크</span><b>{prog.takes}</b></div>
        <div><span>분량</span><b>{d.pages}쪽</b></div>
      </div>
      {d.strips.map((st) => {
        const scene = scenes.get(st.index)
        const log = onset.scenes[st.index]
        const list = shots[st.index]
        return (
          <div key={st.index} className="report-scene">
            <h4>
              S#{st.number ?? st.index + 1} {st.location}
              <span className="muted"> · {INT_EXT_LABEL[st.int_ext]} · {scene?.time_raw ?? TIME_LABEL[st.time_of_day]}
                {log?.start && ` · ${log.start}–${log.end ?? ''}`}</span>
            </h4>
            <table className="ptable report-table">
              <thead><tr><th style={{ width: '9%' }}>샷</th><th style={{ width: '27%' }}>내용</th><th style={{ width: '30%' }}>테이크</th><th style={{ width: '9%' }}>OK</th><th>메모</th></tr></thead>
              <tbody>
                {shotNumbers(st.index, shots).map((n) => {
                  const sl = onset.shots[shotKey(st.index, n)]
                  const shot = list?.shots.find((x) => x.shot === n)
                  const oks = (sl?.takes ?? []).filter((t) => t.mark === 'ok').map((t) => `T${t.n}`)
                  return (
                    <tr key={n} className={sl?.done ? '' : 'not-done'}>
                      <td>{shot ? `#${n} ${shot.size}` : '씬 전체'}</td>
                      <td className="small">{shot?.description ?? ''}</td>
                      <td className="takes-cell">
                        {(sl?.takes ?? []).map((t) => <span key={t.n} className={`ptake ${t.mark}`}>T{t.n} {MARK_LABEL[t.mark]}</span>)}
                        {!sl?.takes.length && <span className="muted">{sl?.done ? '완료' : '미촬영'}</span>}
                      </td>
                      <td><b>{oks.join(', ') || '-'}</b></td>
                      <td className="small">{sl?.note ?? ''}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
            {log?.note && <p className="small report-note">씬 메모: {log.note}</p>}
          </div>
        )
      })}
    </div>
  )
}
