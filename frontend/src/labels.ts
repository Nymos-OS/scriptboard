import type { IntExt, TimeOfDay } from './types'

export const INT_EXT_LABEL: Record<IntExt, string> = {
  INT: '실내', EXT: '실외', 'INT/EXT': '실내외', UNKNOWN: '-',
}

export const TIME_LABEL: Record<TimeOfDay, string> = {
  DAY: '낮', NIGHT: '밤', DAWN: '새벽', DUSK: '저녁', CONTINUOUS: '연속', UNKNOWN: '-',
}

// 스트립보드 업계 관례 색: 낮 실내 흰색, 낮 실외 노랑, 밤 실내 파랑, 밤 실외 초록
export function stripClass(intExt: IntExt, time: TimeOfDay): string {
  const night = time === 'NIGHT' || time === 'DUSK'
  const ext = intExt === 'EXT'
  if (night) return ext ? 'strip-night-ext' : 'strip-night-int'
  return ext ? 'strip-day-ext' : 'strip-day-int'
}

export type ListKey = 'props' | 'costumes' | 'makeup' | 'vehicles' | 'sfx' | 'extras' | 'animals'

export const BREAKDOWN_COLS: { key: ListKey; label: string }[] = [
  { key: 'props', label: '소품' },
  { key: 'costumes', label: '의상' },
  { key: 'makeup', label: '분장' },
  { key: 'vehicles', label: '차량' },
  { key: 'sfx', label: '특수효과' },
  { key: 'extras', label: '보조출연' },
  { key: 'animals', label: '동물' },
]
