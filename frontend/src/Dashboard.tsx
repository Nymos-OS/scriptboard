import { useState } from 'react'
import type { Analysis, CountItem, ScenePoint } from './types'
import { INT_EXT_LABEL, TIME_LABEL } from './labels'
import type { IntExt, TimeOfDay } from './types'

// 색은 dataviz 기준 팔레트에서 골라 검증 스크립트로 확인했다 (인접 쌍 CVD/일반 시야 통과)
const TIME_COLOR: Record<string, string> = {
  DAWN: 'var(--c-aqua)', DAY: 'var(--c-yellow)', DUSK: 'var(--c-magenta)', NIGHT: 'var(--c-blue)',
}
const TIME_ORDER = ['DAWN', 'DAY', 'DUSK', 'NIGHT', 'CONTINUOUS', 'UNKNOWN']
const IE_COLOR: Record<string, string> = {
  INT: 'var(--c-blue)', EXT: 'var(--c-orange)', 'INT/EXT': 'var(--c-aqua)',
}
const IE_ORDER = ['INT', 'EXT', 'INT/EXT', 'UNKNOWN']

type Tip = { x: number; y: number; lines: string[] } | null

export default function Dashboard({ a, onPickScene }: { a: Analysis; onPickScene: (index: number) => void }) {
  const [tip, setTip] = useState<Tip>(null)
  const show = (e: React.MouseEvent, lines: string[]) => setTip({ x: e.clientX, y: e.clientY, lines })
  const hide = () => setTip(null)

  return (
    <div className="viz-root dash">
      <div className="tiles">
        <Tile label="씬" value={a.scene_count.toLocaleString()} />
        <Tile label="대사 있는 인물" value={a.character_count.toLocaleString()} />
        <Tile label="장소" value={a.location_count.toLocaleString()} />
        <Tile label="대사 비중" value={`${Math.round(a.dialogue_ratio * 100)}%`} hint="전체 글자 중 대사" />
      </div>

      <section className="card wide">
        <h3>감정 곡선 <span className="muted small">긴장도 0~10</span></h3>
        {a.has_tension && (
          <div className="seg-legend" style={{ marginTop: 0, marginBottom: 6 }}>
            <span><i className="key-trend" />흐름 (앞뒤 씬 평균)</span>
            <span><i className="key-raw" />씬별 값</span>
          </div>
        )}
        {a.has_tension ? (
          <TensionChart scenes={a.scenes} show={show} hide={hide} onPick={onPickScene} />
        ) : (
          <p className="muted">브레이크다운을 만들면 씬별 긴장도가 채워져서 곡선이 그려져요.</p>
        )}
      </section>

      <div className="grid2">
        <section className="card">
          <h3>인물별 대사량 <span className="muted small">상위 {Math.min(12, a.characters.length)}명, 대사 수</span></h3>
          <HBars
            items={a.characters.slice(0, 12).map((c) => ({
              label: c.name, value: c.lines,
              tip: [c.name, `대사 ${c.lines}번 · ${c.words.toLocaleString()}어절`, `등장 씬 ${c.scenes}개 · 첫 대사 ${c.first_scene + 1}번째 씬`],
            }))}
            show={show} hide={hide}
          />
        </section>
        <section className="card">
          <h3>많이 나오는 장소 <span className="muted small">상위 {Math.min(12, a.locations.length)}곳, 씬 수</span></h3>
          <HBars
            items={a.locations.slice(0, 12).map((l) => ({ label: l.label, value: l.count, tip: [l.label, `씬 ${l.count}개`] }))}
            show={show} hide={hide}
          />
        </section>
      </div>

      <div className="grid2">
        <section className="card">
          <h3>낮 / 밤</h3>
          <Segmented items={sortBy(a.time_of_day, TIME_ORDER)} total={a.scene_count}
            color={(l) => TIME_COLOR[l] ?? 'var(--c-gray)'} name={(l) => TIME_LABEL[l as TimeOfDay] ?? l} show={show} hide={hide} />
        </section>
        <section className="card">
          <h3>실내 / 실외</h3>
          <Segmented items={sortBy(a.int_ext, IE_ORDER)} total={a.scene_count}
            color={(l) => IE_COLOR[l] ?? 'var(--c-gray)'} name={(l) => (l === 'UNKNOWN' ? '미상' : INT_EXT_LABEL[l as IntExt] ?? l)} show={show} hide={hide} />
        </section>
      </div>

      {tip && (
        <div className="tooltip" style={{ left: tip.x + 14, top: tip.y + 14 }}>
          {tip.lines.map((l, i) => <div key={i} className={i === 0 ? 'tt-title' : ''}>{l}</div>)}
        </div>
      )}
    </div>
  )
}

function sortBy(items: CountItem[], order: string[]) {
  return [...items].sort((x, y) => order.indexOf(x.label) - order.indexOf(y.label))
}

function Tile({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="tile">
      <div className="tile-value">{value}</div>
      <div className="tile-label">{label}{hint && <span className="muted"> · {hint}</span>}</div>
    </div>
  )
}

type ShowFn = (e: React.MouseEvent, lines: string[]) => void

function HBars({ items, show, hide }: { items: { label: string; value: number; tip: string[] }[]; show: ShowFn; hide: () => void }) {
  const max = Math.max(1, ...items.map((i) => i.value))
  return (
    <div className="hbars" role="table">
      {items.map((it) => (
        <div key={it.label} className="hbar-row" role="row" onMouseMove={(e) => show(e, it.tip)} onMouseLeave={hide}>
          <div className="hbar-label" role="cell" title={it.label}>{it.label}</div>
          <div className="hbar-track" role="cell">
            <div className="hbar" style={{ width: `${(it.value / max) * 100}%` }} />
            <span className="hbar-value">{it.value}</span>
          </div>
        </div>
      ))}
    </div>
  )
}

function Segmented({ items, total, color, name, show, hide }: {
  items: CountItem[]; total: number; color: (l: string) => string; name: (l: string) => string; show: ShowFn; hide: () => void
}) {
  return (
    <>
      <div className="seg">
        {items.map((it) => {
          const pct = (it.count / total) * 100
          return (
            <div key={it.label} className="seg-part" style={{ width: `${pct}%`, background: color(it.label) }}
              onMouseMove={(e) => show(e, [name(it.label), `씬 ${it.count}개 · ${pct.toFixed(0)}%`])} onMouseLeave={hide} />
          )
        })}
      </div>
      <div className="seg-legend">
        {items.map((it) => (
          <span key={it.label}>
            <i style={{ background: color(it.label) }} />{name(it.label)} <b>{it.count}</b>
            <span className="muted"> ({Math.round((it.count / total) * 100)}%)</span>
          </span>
        ))}
      </div>
    </>
  )
}

function TensionChart({ scenes, show, hide, onPick }: { scenes: ScenePoint[]; show: ShowFn; hide: () => void; onPick: (i: number) => void }) {
  const [hover, setHover] = useState<number | null>(null)
  const W = 1000, H = 240, L = 32, R = 12, T = 30, B = 28
  const pts = scenes.filter((s) => s.tension != null)
  const x = (p: number) => L + p * (W - L - R)
  const y = (t: number) => T + (1 - t / 10) * (H - T - B)
  const path = pts.map((s, i) => `${i ? 'L' : 'M'}${x(s.position).toFixed(1)},${y(s.tension!).toFixed(1)}`).join(' ')
  // 씬별 값은 들쭉날쭉해서 흐름이 안 보인다. 앞뒤 씬을 묶은 이동평균으로 추세선을 그린다
  const win = Math.max(1, Math.round(pts.length / 20))
  const smooth = pts.map((_, i) => {
    const part = pts.slice(Math.max(0, i - win), i + win + 1)
    return part.reduce((acc, p) => acc + p.tension!, 0) / part.length
  })
  const trend = pts.map((s, i) => `${i ? 'L' : 'M'}${x(s.position).toFixed(1)},${y(smooth[i]).toFixed(1)}`).join(' ')
  const peakIdx = smooth.reduce((m, v, i) => (v > smooth[m] ? i : m), 0)
  const peak = pts[peakIdx]
  const peakY = y(smooth[peakIdx] ?? 0)
  const acts = [0.25, 0.5, 0.75]

  function onMove(e: React.MouseEvent<SVGSVGElement>) {
    const r = e.currentTarget.getBoundingClientRect()
    const px = ((e.clientX - r.left) / r.width) * W
    let best = pts[0]
    for (const s of pts) if (Math.abs(x(s.position) - px) < Math.abs(x(best.position) - px)) best = s
    setHover(best.index)
    show(e, [`${best.number ? `S#${best.number}` : `${best.index + 1}번째 씬`} · 긴장도 ${best.tension}`, best.heading, best.mood ? `정서: ${best.mood}` : ''].filter(Boolean))
  }
  const h = pts.find((s) => s.index === hover)

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="tension" onMouseMove={onMove} onMouseLeave={() => { setHover(null); hide() }}
      onClick={() => hover != null && onPick(hover)} role="img" aria-label="씬별 긴장도 곡선">
      {[0, 5, 10].map((t) => (
        <g key={t}>
          <line x1={L} x2={W - R} y1={y(t)} y2={y(t)} className="grid" />
          <text x={L - 8} y={y(t) + 4} className="axis" textAnchor="end">{t}</text>
        </g>
      ))}
      {acts.map((p) => (
        <g key={p}>
          <line x1={x(p)} x2={x(p)} y1={T} y2={H - B} className="ref" />
          <text x={x(p)} y={H - 8} className="axis" textAnchor="middle">{Math.round(p * 100)}%</text>
        </g>
      ))}
      <text x={L} y={H - 8} className="axis">시작</text>
      <text x={W - R} y={H - 8} className="axis" textAnchor="end">끝</text>
      <path d={path} className="line raw" />
      {pts.length > 1 && <path d={trend} className="line" />}
      {peak && (
        <g>
          <circle cx={x(peak.position)} cy={peakY} r={5} className="dot" />
          <text x={x(peak.position)} y={peakY - 10} className="label" textAnchor="middle">절정 구간 {peak.number ? `S#${peak.number}` : `${peak.index + 1}번째 씬`}</text>
        </g>
      )}
      {h && (
        <g>
          <line x1={x(h.position)} x2={x(h.position)} y1={T} y2={H - B} className="cross" />
          <circle cx={x(h.position)} cy={y(h.tension!)} r={5} className="dot" />
        </g>
      )}
    </svg>
  )
}
