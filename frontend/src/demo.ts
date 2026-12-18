// 데모 모드: 백엔드와 API 키 없이 미리 만들어둔 결과로 동작한다 (GitHub Pages 배포용).
// 데이터는 backend/scripts/build_demo.py 가 만든 public/demo.json.
import type { Analysis, Schedule, Screenplay, ShotList } from './types'

export const DEMO = import.meta.env.VITE_DEMO === '1'

export interface DemoData {
  fileName: string
  plain: Screenplay
  full: Screenplay
  analysisPlain: Analysis
  analysisFull: Analysis
  schedules: Record<string, Schedule>
  shots: Record<string, ShotList>
  generatedBy: string
}

let cache: Promise<DemoData> | null = null

export function loadDemo(): Promise<DemoData> {
  cache ??= fetch(`${import.meta.env.BASE_URL}demo.json`).then((r) => {
    if (!r.ok) throw new Error('데모 데이터를 불러오지 못했어요')
    return r.json() as Promise<DemoData>
  })
  return cache
}

export const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
