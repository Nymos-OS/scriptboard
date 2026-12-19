// 프로젝트 저장/불러오기: 파싱 결과, 브레이크다운, 샷리스트, 스케줄을 한 JSON 파일로.
import { parseOnSet, type OnSet } from './onset'
import type { Schedule, Screenplay, ShotList } from './types'

export interface Project {
  app: 'scriptboard'
  version: 1
  savedAt: string
  fileName: string | null
  screenplay: Screenplay
  shots: Record<number, ShotList>
  schedule: Schedule | null
  pagesPerDay: number
  scheduleEdited: boolean
  /** 현장 모드 기록 (테이크, OK컷, 메모) */
  onset: OnSet
}

const KEY = 'scriptboard:last'

export function makeProject(p: Omit<Project, 'app' | 'version' | 'savedAt'>): Project {
  return { app: 'scriptboard', version: 1, savedAt: new Date().toISOString(), ...p }
}

export function parseProject(text: string): Project {
  let obj: unknown
  try {
    obj = JSON.parse(text)
  } catch {
    throw new Error('프로젝트 파일을 읽지 못했어요 (JSON 형식이 아니에요)')
  }
  const p = obj as Partial<Project>
  if (p?.app !== 'scriptboard' || !p.screenplay || !Array.isArray(p.screenplay.scenes)) {
    throw new Error('Scriptboard 프로젝트 파일이 아니에요')
  }
  return {
    app: 'scriptboard', version: 1, savedAt: p.savedAt ?? '', fileName: p.fileName ?? null,
    screenplay: p.screenplay, shots: p.shots ?? {}, schedule: p.schedule ?? null,
    pagesPerDay: p.pagesPerDay ?? 5, scheduleEdited: p.scheduleEdited ?? false,
    onset: parseOnSet(p.onset),
  }
}

export function downloadProject(p: Project, baseName: string) {
  const blob = new Blob([JSON.stringify(p)], { type: 'application/json' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = `${baseName}.scriptboard.json`
  a.click()
  URL.revokeObjectURL(a.href)
}

/** 브라우저에 마지막 작업을 자동 저장한다. 용량 초과(약 5MB) 등은 조용히 넘긴다. */
export function autosave(p: Project): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(p))
    return true
  } catch {
    return false
  }
}

export function loadAutosave(): Project | null {
  try {
    const t = localStorage.getItem(KEY)
    return t ? parseProject(t) : null
  } catch {
    return null
  }
}

export function clearAutosave() {
  try { localStorage.removeItem(KEY) } catch { /* 무시 */ }
}
