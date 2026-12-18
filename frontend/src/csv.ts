import type { Scene } from './types'
import { INT_EXT_LABEL, TIME_LABEL } from './labels'

const cell = (v: string) => `"${v.replace(/"/g, '""')}"`
const list = (xs: string[] | undefined) => (xs ?? []).join(', ')

export function toCsv(scenes: Scene[]): string {
  const header = ['씬', '장소', '세부 장소', '실내외', '시간', '인물', '소품', '의상', '분장', '차량', '특수효과', '보조출연', '동물', '메모', '긴장도', '정서']
  const rows = scenes.map((s) => {
    const b = s.breakdown
    return [
      s.number ?? String(s.index + 1),
      s.location,
      s.sub_location ?? '',
      INT_EXT_LABEL[s.int_ext],
      s.time_raw ?? TIME_LABEL[s.time_of_day],
      s.characters.join(', '),
      list(b?.props), list(b?.costumes), list(b?.makeup), list(b?.vehicles), list(b?.sfx), list(b?.extras), list(b?.animals),
      b?.notes ?? '', b?.tension != null ? String(b.tension) : '', b?.mood ?? '',
    ]
  })
  // BOM을 붙여야 엑셀에서 한글이 안 깨진다
  return '\uFEFF' + [header, ...rows].map((r) => r.map(cell).join(',')).join('\r\n')
}

export function downloadCsv(scenes: Scene[], name: string) {
  const blob = new Blob([toCsv(scenes)], { type: 'text/csv;charset=utf-8' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = `${name}_breakdown.csv`
  a.click()
  URL.revokeObjectURL(a.href)
}
