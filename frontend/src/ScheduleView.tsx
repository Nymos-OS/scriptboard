import { useState } from 'react'
import { getSchedule } from './api'
import { INT_EXT_LABEL, TIME_LABEL, stripClass } from './labels'
import { moveStrip } from './schedule'
import type { Schedule, Screenplay } from './types'

const DOOD_ROWS = 15

type DragFrom = { day: number; pos: number }

export default function ScheduleView({ sp, sch, edited, perDay, onChange, onPickScene }: {
  sp: Screenplay
  sch: Schedule | null
  edited: boolean
  perDay: number
  onChange: (sch: Schedule | null, perDay: number, edited: boolean) => void
  onPickScene: (i: number) => void
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [drag, setDrag] = useState<DragFrom | null>(null)
  const [over, setOver] = useState<string | null>(null)

  async function run() {
    if (edited && !confirm('손으로 옮긴 순서가 사라져요. 자동 배치로 다시 짤까요?')) return
    setBusy(true)
    setError(null)
    try {
      onChange(await getSchedule(sp, perDay), perDay, false)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  function drop(to: { day: number; pos: number | null }) {
    if (!sch || !drag) return
    if (!(drag.day === to.day && (to.pos === drag.pos || to.pos === drag.pos + 1))) {
      onChange(moveStrip(sch, drag, to), perDay, true)
    }
    setDrag(null)
    setOver(null)
  }

  return (
    <div className="viz-root dash">
      <div className="sched-controls">
        <label>
          하루 촬영 분량
          <input type="number" min={1} max={12} step={0.5} value={perDay}
            onChange={(e) => onChange(sch, Number(e.target.value) || 5, edited)} />
          쪽
        </label>
        <button className="primary" onClick={run} disabled={busy}>{busy ? '짜는 중…' : sch ? '다시 짜기' : '📅 촬영 스케줄 짜기'}</button>
        {edited && <span className="badge">손으로 수정됨</span>}
        <span className="muted small">같은 장소를 몰아 찍고, 배우가 쉬는 날(대기일)이 적어지도록 순서를 정해요. 분량은 표준 시나리오 기준 추정치예요.</span>
      </div>
      {error && <div className="error">⚠️ {error}</div>}

      {sch && (
        <>
          <div className="tiles">
            <Tile label="촬영일" value={`${sch.total_days}일`} />
            <Tile label="총 분량 (추정)" value={`${sch.total_pages}쪽`} />
            <Tile label="촬영 중 장소 이동" value={`${sch.location_moves}번`} />
            <Tile label="배우 대기일 합계" value={`${sch.total_hold_days}일`} />
          </div>

          <section className="card">
            <h3>배우 출연표 <span className="muted small">상위 {Math.min(DOOD_ROWS, sch.cast.length)}명 · ■ 촬영 □ 대기</span></h3>
            <div className="dood-wrap">
              <table className="dood">
                <thead>
                  <tr>
                    <th className="dood-name">배우</th>
                    {sch.days.map((d) => <th key={d.day}>{d.day}</th>)}
                    <th>촬영</th><th>대기</th>
                  </tr>
                </thead>
                <tbody>
                  {sch.cast.slice(0, DOOD_ROWS).map((c) => {
                    const work = new Set(c.work_days)
                    return (
                      <tr key={c.name}>
                        <td className="dood-name">{c.name}</td>
                        {sch.days.map((d) => {
                          const w = work.has(d.day)
                          const h = !w && d.day > c.first && d.day < c.last
                          return <td key={d.day} className={w ? 'w' : h ? 'h' : ''} title={`${d.day}일차 · ${w ? '촬영' : h ? '대기' : '-'}`} />
                        })}
                        <td className="num-cell">{c.work_days.length}</td>
                        <td className="num-cell">{c.hold_days}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </section>

          <section className="card">
            <h3>스트립보드 <span className="muted small">줄을 끌어서 다른 날이나 순서로 옮길 수 있어요 · 누르면 그 씬으로 이동</span></h3>
            <div className="board" onDragEnd={() => { setDrag(null); setOver(null) }}>
              {sch.days.map((d, di) => (
                <div key={d.day} className={`day ${over === `day-${di}` ? 'drop-over' : ''}`}
                  onDragOver={(e) => { if (drag) { e.preventDefault(); setOver(`day-${di}`) } }}
                  onDrop={(e) => { e.preventDefault(); if (drag) drop({ day: di, pos: null }) }}>
                  <div className="day-head">
                    <b>{d.day}일차</b>
                    <span>{d.pages}쪽</span>
                    <span className="day-locs">{d.locations.join(' → ')}</span>
                  </div>
                  {d.strips.map((s, si) => (
                    <div key={s.index}
                      className={`strip ${stripClass(s.int_ext, s.time_of_day)} ${over === `s-${di}-${si}` ? 'insert-before' : ''} ${drag?.day === di && drag.pos === si ? 'dragging' : ''}`}
                      draggable
                      onDragStart={(e) => { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', String(s.index)); setDrag({ day: di, pos: si }) }}
                      onDragOver={(e) => { if (drag) { e.preventDefault(); e.stopPropagation(); setOver(`s-${di}-${si}`) } }}
                      onDrop={(e) => { e.preventDefault(); e.stopPropagation(); if (drag) drop({ day: di, pos: si }) }}
                      onClick={() => onPickScene(s.index)}>
                      <span className="s-num">{s.number ? `S#${s.number}` : `#${s.index + 1}`}</span>
                      <span className="s-ie">{INT_EXT_LABEL[s.int_ext]}</span>
                      <span className="s-time">{TIME_LABEL[s.time_of_day]}</span>
                      <span className="s-loc">{s.location}</span>
                      <span className="s-pages">{s.pages}</span>
                      <span className="s-cast">{s.cast.join(', ')}</span>
                    </div>
                  ))}
                </div>
              ))}
              {drag && (
                <div className={`day new-day ${over === 'new' ? 'drop-over' : ''}`}
                  onDragOver={(e) => { e.preventDefault(); setOver('new') }}
                  onDrop={(e) => { e.preventDefault(); drop({ day: sch.days.length, pos: null }) }}>
                  ＋ 여기에 놓으면 새 촬영일로
                </div>
              )}
            </div>
          </section>
        </>
      )}
    </div>
  )
}

function Tile({ label, value }: { label: string; value: string }) {
  return (
    <div className="tile">
      <div className="tile-value">{value}</div>
      <div className="tile-label">{label}</div>
    </div>
  )
}
