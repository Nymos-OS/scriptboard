import { useState } from 'react'
import { getSchedule } from './api'
import { INT_EXT_LABEL, TIME_LABEL, stripClass } from './labels'
import type { Schedule, Screenplay } from './types'

const DOOD_ROWS = 15

export default function ScheduleView({ sp, onPickScene }: { sp: Screenplay; onPickScene: (i: number) => void }) {
  const [perDay, setPerDay] = useState(5)
  const [sch, setSch] = useState<Schedule | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function run() {
    setBusy(true)
    setError(null)
    try {
      setSch(await getSchedule(sp, perDay))
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="viz-root dash">
      <div className="sched-controls">
        <label>
          하루 촬영 분량
          <input type="number" min={1} max={12} step={0.5} value={perDay}
            onChange={(e) => setPerDay(Number(e.target.value) || 5)} />
          쪽
        </label>
        <button className="primary" onClick={run} disabled={busy}>{busy ? '짜는 중…' : sch ? '다시 짜기' : '📅 촬영 스케줄 짜기'}</button>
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
            <h3>스트립보드 <span className="muted small">줄을 누르면 브레이크다운 표의 그 씬으로 이동해요</span></h3>
            <div className="board">
              {sch.days.map((d) => (
                <div key={d.day} className="day">
                  <div className="day-head">
                    <b>{d.day}일차</b>
                    <span>{d.pages}쪽</span>
                    <span className="day-locs">{d.locations.join(' → ')}</span>
                  </div>
                  {d.strips.map((s) => (
                    <div key={s.index} className={`strip ${stripClass(s.int_ext, s.time_of_day)}`} onClick={() => onPickScene(s.index)}>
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
