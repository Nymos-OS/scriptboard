import { useState } from 'react'
import { PromptList } from './PromptView'
import type { Angle, Movement, Scene, Shot, ShotList, ShotSize } from './types'

const SIZE_LABEL: Record<ShotSize, string> = {
  EWS: '익스트림 와이드', WS: '와이드', MS: '미디엄', MCU: '미디엄 클로즈업', CU: '클로즈업', ECU: '익스트림 클로즈업', INSERT: '인서트',
}
const ANGLE_LABEL: Record<Angle, string> = { eye: '눈높이', high: '하이 앵글', low: '로우 앵글', overhead: '부감', dutch: '더치' }
const MOVE_LABEL: Record<Movement, string> = {
  static: '고정', pan: '팬', tilt: '틸트', dolly_in: '달리 인', dolly_out: '달리 아웃', track: '트래킹', handheld: '핸드헬드', crane: '크레인',
}

const W = 192, H = 108

/** 샷 사이즈별 인물 크기: 머리 반지름(r)과 머리 중심 높이(cy) */
const FIGURE: Record<ShotSize, { r: number; cy: number }> = {
  EWS: { r: 2, cy: 70 }, WS: { r: 6, cy: 34 }, MS: { r: 12, cy: 38 }, MCU: { r: 18, cy: 44 },
  CU: { r: 30, cy: 56 }, ECU: { r: 80, cy: 70 }, INSERT: { r: 0, cy: 0 },
}

function Figure({ x, size, label }: { x: number; size: ShotSize; label?: string }) {
  const { r, cy } = FIGURE[size]
  const bodyW = r * 3.2
  const bodyTop = cy + r * 1.1
  const bodyH = size === 'EWS' || size === 'WS' ? r * 7 : H
  return (
    <g className="fig">
      <rect x={x - bodyW / 2} y={bodyTop} width={bodyW} height={bodyH} rx={r * 0.9} />
      <circle cx={x} cy={cy} r={r} />
      {size === 'ECU' && (
        <g className="eyes">
          <ellipse cx={x - r * 0.38} cy={cy - r * 0.1} rx={r * 0.16} ry={r * 0.09} />
          <ellipse cx={x + r * 0.38} cy={cy - r * 0.1} rx={r * 0.16} ry={r * 0.09} />
        </g>
      )}
      {label && size === 'WS' && (
        <text x={x} y={Math.min(H - 3, bodyTop + bodyH + 9)} textAnchor="middle" className="fig-label under">{label}</text>
      )}
      {label && (size === 'MS' || size === 'MCU') && (
        <text x={x} y={Math.min(H - 4, bodyTop + r * 2.6)} textAnchor="middle" className="fig-label">{label}</text>
      )}
    </g>
  )
}

function MoveMark({ m }: { m: Movement }) {
  const c = 'move'
  switch (m) {
    case 'pan': return <path className={c} d={`M${W * 0.3},${H - 8} H${W * 0.7} m-6,-4 l6,4 l-6,4`} />
    case 'track': return <path className={c} d={`M${W * 0.3},${H - 8} H${W * 0.7} m-6,-4 l6,4 l-6,4 M${W * 0.3},${H - 8} m6,-4 l-6,4 l6,4`} />
    case 'tilt': return <path className={c} d={`M${W - 10},${H * 0.75} V${H * 0.25} m-4,6 l4,-6 l4,6`} />
    case 'dolly_in': return <path className={c} d="M8,8 l14,10 m-8,0 h8 v-7 M184,8 l-14,10 m8,0 h-8 v-7 M8,100 l14,-10 m-8,0 h8 v7 M184,100 l-14,-10 m8,0 h-8 v7" />
    case 'dolly_out': return <path className={c} d="M22,18 l-14,-10 m8,0 h-8 v7 M170,18 l14,-10 m-8,0 h8 v7 M22,90 l-14,10 m8,0 h-8 v-7 M170,90 l14,10 m-8,0 h8 v-7" />
    case 'handheld': return <path className={c} d={`M${W * 0.3},${H - 8} q6,-6 12,0 t12,0 t12,0 t12,0 t12,0 t12,0`} />
    case 'crane': return <path className={c} d={`M${W - 30},${H - 10} q20,-10 18,-40 m-4,6 l4,-6 l4,6`} />
    default: return null
  }
}

export function Frame({ shot, cast }: { shot: Shot; cast: string[] }) {
  const people = shot.subjects.filter((s) => cast.includes(s))
  const props = shot.subjects.filter((s) => !cast.includes(s))
  const isInsert = shot.size === 'INSERT' || people.length === 0
  const close = shot.size === 'CU' || shot.size === 'ECU'
  const shown = close ? people.slice(0, 1) : people.slice(0, 4)
  const horizon = shot.angle === 'high' ? H * 0.22 : shot.angle === 'low' ? H * 0.82 : H * 0.55
  const rot = shot.angle === 'dutch' ? -12 : 0

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="frame" role="img"
      aria-label={`${SIZE_LABEL[shot.size]}, ${ANGLE_LABEL[shot.angle]}, ${MOVE_LABEL[shot.movement]}`}>
      <defs><clipPath id="fr"><rect width={W} height={H} /></clipPath></defs>
      <g clipPath="url(#fr)">
        <rect width={W} height={H} className="bg" />
        <g transform={`rotate(${rot} ${W / 2} ${H / 2})`}>
          {shot.angle !== 'overhead' && !close && <line x1={-20} x2={W + 20} y1={horizon} y2={horizon} className="horizon" />}
          {isInsert ? (
            <g>
              <rect x={W / 2 - 34} y={H / 2 - 20} width={68} height={40} rx={6} className="prop" />
              <text x={W / 2} y={H / 2 + 4} textAnchor="middle" className="prop-label">{(props[0] ?? '소품').slice(0, 14)}</text>
            </g>
          ) : shot.angle === 'overhead' ? (
            shown.map((_, i) => <circle key={i} cx={(W * (i + 1)) / (shown.length + 1)} cy={H / 2} r={shot.size === 'WS' || shot.size === 'EWS' ? 6 : 16} className="top" />)
          ) : (
            shown.map((p, i) => <Figure key={p} x={(W * (i + 1)) / (shown.length + 1)} size={shot.size} label={p.slice(0, 8)} />)
          )}
        </g>
        <MoveMark m={shot.movement} />
      </g>
      <rect width={W} height={H} className="border" />
    </svg>
  )
}

export function ShotListView({ list, scene }: { list: ShotList; scene: Scene }) {
  const cast = scene.characters
  const total = list.shots.reduce((a, s) => a + s.seconds, 0)
  const [view, setView] = useState<'board' | 'prompts'>('board')
  return (
    <div className="shotlist">
      <p className="approach"><b>촬영 컨셉</b> {list.approach} <span className="muted">· 샷 {list.shots.length}개 · 약 {Math.floor(total / 60)}분 {total % 60}초</span></p>
      <div className="doc-seg shot-view">
        <button className={view === 'board' ? 'on' : ''} onClick={() => setView('board')}>콘티</button>
        <button className={view === 'prompts' ? 'on' : ''} onClick={() => setView('prompts')}>🎬 AI 영상 프롬프트</button>
      </div>
      {view === 'prompts' ? <PromptList list={list} scene={scene} /> : (
      <div className="frames">
        {list.shots.map((s) => (
          <div key={s.shot} className="shot-card">
            <Frame shot={s} cast={cast} />
            <div className="shot-meta">
              <b>#{s.shot} {s.size}</b> <span className="muted">{SIZE_LABEL[s.size]}</span>
            </div>
            <div className="shot-tech">{ANGLE_LABEL[s.angle]} · {s.lens_mm}mm · {MOVE_LABEL[s.movement]} · {s.seconds}초</div>
            <div className="shot-desc">{s.description}</div>
            {s.covers && <div className="shot-covers">“{s.covers}”</div>}
          </div>
        ))}
      </div>
      )}
    </div>
  )
}

export const SHOT_LABELS = { size: SIZE_LABEL, angle: ANGLE_LABEL, move: MOVE_LABEL }
