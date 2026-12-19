// 현장 모드 기록: 샷마다 테이크(OK/NG/킵), 완료 여부, 메모. 씬마다 시작·끝 시각.
// 프로젝트 파일과 브라우저 자동 저장에 같이 들어간다.
import type { Schedule, ShotList } from './types'

export type TakeMark = 'ok' | 'ng' | 'keep'
export interface Take { n: number; mark: TakeMark; at: string }
export interface ShotLog { takes: Take[]; done: boolean; note: string }
export interface SceneLog { start?: string; end?: string; note: string }
export interface OnSet {
  shots: Record<string, ShotLog>
  scenes: Record<number, SceneLog>
}

export const EMPTY_ONSET: OnSet = { shots: {}, scenes: {} }
export const EMPTY_SHOT: ShotLog = { takes: [], done: false, note: '' }
export const EMPTY_SCENE: SceneLog = { note: '' }

export const MARK_LABEL: Record<TakeMark, string> = { ok: 'OK', ng: 'NG', keep: '킵' }

/** 샷 기록의 키. 샷리스트가 없는 씬은 샷 번호 0 (씬 전체) 하나로 센다 */
export const shotKey = (scene: number, shot: number) => `${scene}:${shot}`

export function now(): string {
  const d = new Date()
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

/** 씬에서 찍을 샷 번호들. 샷리스트가 없으면 [0] */
export function shotNumbers(scene: number, shots: Record<number, ShotList>): number[] {
  const list = shots[scene]
  return list && list.shots.length ? list.shots.map((s) => s.shot) : [0]
}

export function addTake(o: OnSet, key: string, mark: TakeMark): OnSet {
  const log = o.shots[key] ?? EMPTY_SHOT
  const take: Take = { n: log.takes.length + 1, mark, at: now() }
  return { ...o, shots: { ...o.shots, [key]: { ...log, takes: [...log.takes, take], done: log.done || mark === 'ok' } } }
}

export function undoTake(o: OnSet, key: string): OnSet {
  const log = o.shots[key]
  if (!log || !log.takes.length) return o
  const takes = log.takes.slice(0, -1)
  return { ...o, shots: { ...o.shots, [key]: { ...log, takes, done: log.done && takes.some((t) => t.mark === 'ok') } } }
}

/** 테이크 표시를 바꾼다: NG → 킵 → OK → NG */
export function cycleTake(o: OnSet, key: string, n: number): OnSet {
  const log = o.shots[key]
  if (!log) return o
  const next: Record<TakeMark, TakeMark> = { ng: 'keep', keep: 'ok', ok: 'ng' }
  const takes = log.takes.map((t) => (t.n === n ? { ...t, mark: next[t.mark] } : t))
  return { ...o, shots: { ...o.shots, [key]: { ...log, takes, done: takes.some((t) => t.mark === 'ok') || log.done } } }
}

export function patchShot(o: OnSet, key: string, patch: Partial<ShotLog>): OnSet {
  return { ...o, shots: { ...o.shots, [key]: { ...(o.shots[key] ?? EMPTY_SHOT), ...patch } } }
}

export function patchScene(o: OnSet, scene: number, patch: Partial<SceneLog>): OnSet {
  return { ...o, scenes: { ...o.scenes, [scene]: { ...(o.scenes[scene] ?? EMPTY_SCENE), ...patch } } }
}

/** 촬영일 하나의 진행 상황 */
export function dayProgress(sch: Schedule, day: number, shots: Record<number, ShotList>, o: OnSet) {
  const d = sch.days.find((x) => x.day === day)
  if (!d) return { shotsDone: 0, shotsTotal: 0, scenesDone: 0, scenesTotal: 0, takes: 0 }
  let shotsDone = 0, shotsTotal = 0, scenesDone = 0, takes = 0
  for (const strip of d.strips) {
    const nums = shotNumbers(strip.index, shots)
    let all = true
    for (const n of nums) {
      const log = o.shots[shotKey(strip.index, n)]
      shotsTotal++
      takes += log?.takes.length ?? 0
      if (log?.done) shotsDone++
      else all = false
    }
    if (all) scenesDone++
  }
  return { shotsDone, shotsTotal, scenesDone, scenesTotal: d.strips.length, takes }
}

export function parseOnSet(v: unknown): OnSet {
  const o = v as Partial<OnSet> | undefined
  return { shots: o?.shots ?? {}, scenes: o?.scenes ?? {} }
}
