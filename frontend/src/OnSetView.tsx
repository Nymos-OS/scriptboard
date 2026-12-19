// 현장 모드: 촬영 당일 폰으로 씬·샷을 순서대로 체크하고 테이크를 기록한다.
import { useState } from 'react'
import { INT_EXT_LABEL, TIME_LABEL, stripClass } from './labels'
import {
  MARK_LABEL, addTake, cycleTake, dayProgress, now, patchScene, patchShot, shotKey, shotNumbers, undoTake,
  type OnSet, type ShotLog,
} from './onset'
import { SHOT_LABELS } from './Storyboard'
import type { Schedule, Screenplay, Shot, ShotList } from './types'

export default function OnSetView({ sp, sch, shots, onset, onChange, onGoSchedule, onMakeSchedule }: {
  sp: Screenplay
  sch: Schedule | null
  shots: Record<number, ShotList>
  onset: OnSet
  onChange: (o: OnSet) => void
  onGoSchedule: () => void
  onMakeSchedule: () => Promise<void>
}) {
  const [day, setDay] = useState(1)
  const [making, setMaking] = useState(false)
  if (!sch) {
    return (
      <div className="empty onset-empty">
        <p>현장 모드는 촬영 스케줄의 날짜와 순서를 따라가요.</p>
        <button className="primary" disabled={making} onClick={async () => { setMaking(true); try { await onMakeSchedule() } finally { setMaking(false) } }}>
          {making ? '짜는 중…' : '📅 기본 설정으로 스케줄 짜고 시작'}
        </button>
        <p className="muted small">하루 분량을 바꾸거나 순서를 손보려면 <a href="#" onClick={(e) => { e.preventDefault(); onGoSchedule() }}>촬영 스케줄</a> 탭에서 해 주세요.</p>
      </div>
    )
  }
  const d = sch.days.find((x) => x.day === day) ?? sch.days[0]
  const prog = dayProgress(sch, d.day, shots, onset)
  const pct = prog.shotsTotal ? Math.round((prog.shotsDone / prog.shotsTotal) * 100) : 0
  const scenes = new Map(sp.scenes.map((s) => [s.index, s]))

  // 아직 안 끝난 첫 샷 = 지금 찍을 샷
  let nextKey: string | null = null
  for (const st of d.strips) {
    for (const n of shotNumbers(st.index, shots)) {
      const k = shotKey(st.index, n)
      if (!onset.shots[k]?.done) { nextKey = k; break }
    }
    if (nextKey) break
  }

  return (
    <div className="onset">
      <div className="onset-top">
        <div className="onset-days">
          {sch.days.map((x) => {
            const p = dayProgress(sch, x.day, shots, onset)
            const full = p.shotsTotal > 0 && p.shotsDone === p.shotsTotal
            return (
              <button key={x.day} className={`${x.day === d.day ? 'on' : ''} ${full ? 'full' : ''}`} onClick={() => setDay(x.day)}>
                {x.day}일차{full && ' ✓'}
              </button>
            )
          })}
        </div>
        <div className="onset-progress">
          <div className="bar"><span style={{ width: `${pct}%` }} /></div>
          <div className="nums">
            <b>{prog.shotsDone}</b>/{prog.shotsTotal} 샷 · 씬 {prog.scenesDone}/{prog.scenesTotal} · 테이크 {prog.takes}
            <span className="muted"> · {d.pages}쪽 · {d.locations.join(', ')}</span>
          </div>
        </div>
      </div>

      {d.strips.map((st) => {
        const scene = scenes.get(st.index)
        const list = shots[st.index]
        const log = onset.scenes[st.index]
        const nums = shotNumbers(st.index, shots)
        const doneCount = nums.filter((n) => onset.shots[shotKey(st.index, n)]?.done).length
        return (
          <section key={st.index} className={`onset-scene ${doneCount === nums.length ? 'all-done' : ''}`}>
            <header className={`onset-scene-head ${stripClass(st.int_ext, st.time_of_day)}`}>
              <div>
                <b className="sno">S#{st.number ?? st.index + 1}</b> {st.location}
                <div className="muted small">
                  {INT_EXT_LABEL[st.int_ext]} · {scene?.time_raw ?? TIME_LABEL[st.time_of_day]} · {st.pages}쪽
                  {st.cast.length > 0 && ` · ${st.cast.join(', ')}`}
                </div>
              </div>
              <div className="onset-clock">
                <button onClick={() => onChange(patchScene(onset, st.index, { start: log?.start ?? now() }))} className={log?.start ? 'set' : ''}>
                  {log?.start ? `시작 ${log.start}` : '▶ 시작'}
                </button>
                <button onClick={() => onChange(patchScene(onset, st.index, { end: now() }))} className={log?.end ? 'set' : ''} disabled={!log?.start}>
                  {log?.end ? `끝 ${log.end}` : '■ 끝'}
                </button>
              </div>
            </header>
            {!list && <p className="muted small onset-hint">이 씬은 샷리스트가 없어서 씬 전체를 한 줄로 기록해요.</p>}
            {nums.map((n) => {
              const key = shotKey(st.index, n)
              const shot = list?.shots.find((s) => s.shot === n)
              return (
                <ShotRow key={key} shot={shot} log={onset.shots[key]} next={key === nextKey}
                  onTake={(m) => onChange(addTake(onset, key, m))}
                  onUndo={() => onChange(undoTake(onset, key))}
                  onCycle={(t) => onChange(cycleTake(onset, key, t))}
                  onPatch={(p) => onChange(patchShot(onset, key, p))} />
              )
            })}
            <input className="onset-note" value={log?.note ?? ''} placeholder="씬 메모 (예: 비 와서 30분 지연, 소품 교체)"
              onChange={(e) => onChange(patchScene(onset, st.index, { note: e.target.value }))} />
          </section>
        )
      })}
      <p className="muted small">기록은 이 브라우저에 자동 저장되고 💾 프로젝트 저장 파일에도 들어가요. 출력 탭의 <b>스크립터 일지</b>로 뽑을 수 있어요.</p>
    </div>
  )
}

function ShotRow({ shot, log, next, onTake, onUndo, onCycle, onPatch }: {
  shot?: Shot
  log?: ShotLog
  next: boolean
  onTake: (m: 'ok' | 'ng' | 'keep') => void
  onUndo: () => void
  onCycle: (n: number) => void
  onPatch: (p: Partial<ShotLog>) => void
}) {
  const [noteOpen, setNoteOpen] = useState(false)
  const takes = log?.takes ?? []
  const done = !!log?.done
  return (
    <div className={`onset-shot ${done ? 'done' : ''} ${next ? 'next' : ''}`}>
      <div className="onset-shot-info">
        <label className="onset-check">
          <input type="checkbox" checked={done} onChange={(e) => onPatch({ done: e.target.checked })} />
          {shot && <span className="shot-no">#{shot.shot}</span>}
        </label>
        <div className="onset-shot-text">
          {shot ? (
            <>
              <div><b>{shot.size}</b> <span className="muted">{SHOT_LABELS.angle[shot.angle]} · {shot.lens_mm}mm · {SHOT_LABELS.move[shot.movement]} · {shot.seconds}초</span></div>
              <div className="small">{shot.description}</div>
            </>
          ) : <div className="small">씬 전체</div>}
          {next && !done && <span className="next-badge">지금 찍을 샷</span>}
        </div>
      </div>
      <div className="onset-takes">
        {takes.map((t) => (
          <button key={t.n} className={`take ${t.mark}`} onClick={() => onCycle(t.n)} title={`${t.at} · 눌러서 NG/킵/OK 바꾸기`}>
            T{t.n}<small>{MARK_LABEL[t.mark]}</small>
          </button>
        ))}
        {takes.length === 0 && <span className="muted small">아직 테이크 없음</span>}
      </div>
      <div className="onset-buttons">
        <button className="ng" onClick={() => onTake('ng')}>NG</button>
        <button className="keep" onClick={() => onTake('keep')}>킵</button>
        <button className="ok" onClick={() => onTake('ok')}>OK</button>
        <button className="undo" onClick={onUndo} disabled={!takes.length} title="마지막 테이크 지우기">↶</button>
        <button className={`memo ${log?.note ? 'has' : ''}`} onClick={() => setNoteOpen(!noteOpen)} title="메모">✎</button>
      </div>
      {(noteOpen || log?.note) && (
        <input className="onset-note" value={log?.note ?? ''} placeholder="샷 메모 (예: T3 소리 좋음, 컨티 - 컵 위치 오른손)"
          onChange={(e) => onPatch({ note: e.target.value })} autoFocus={noteOpen && !log?.note} />
      )}
    </div>
  )
}
