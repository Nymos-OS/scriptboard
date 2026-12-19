// 운영자만 보는 최근 방문 기록 (IP별)
import { useEffect, useState } from 'react'
import { getVisitors, type VisitorRow } from './api'

export default function VisitorsPanel() {
  const [rows, setRows] = useState<VisitorRow[] | null>(null)
  const [days, setDays] = useState(30)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    getVisitors().then((r) => { setRows(r.visitors); setDays(r.days) }).catch((e) => setError((e as Error).message))
  }, [])
  if (error) return <div className="error">{error}</div>
  if (!rows) return <p className="muted small">불러오는 중…</p>
  const totals = rows.reduce((a, r) => ({ b: a.b + r.breakdown, s: a.s + r.shotlist }), { b: 0, s: 0 })
  return (
    <div className="visitors">
      <p className="muted small">최근 {days}일 · 방문자 {rows.length}명 · 브레이크다운 {totals.b}번 · 샷리스트 {totals.s}씬</p>
      <div className="table-wrap">
        <table>
          <thead>
            <tr><th>IP</th><th>지역</th><th>처음</th><th>마지막</th><th>방문</th><th>브레이크다운</th><th>샷리스트</th><th>비고</th></tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.ip}>
                <td className="mono">{r.ip}</td>
                <td>{[r.city, r.country].filter(Boolean).join(', ') || '-'}</td>
                <td>{r.first}</td>
                <td>{r.last}</td>
                <td>{r.visits}</td>
                <td>{r.breakdown}</td>
                <td>{r.shotlist}</td>
                <td className="small">{[r.owner && '운영자', r.own_key && '자기 키'].filter(Boolean).join(', ')}</td>
              </tr>
            ))}
            {rows.length === 0 && <tr><td colSpan={8} className="muted">아직 기록이 없어요</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  )
}
