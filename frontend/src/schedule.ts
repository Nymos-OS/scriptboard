// 스트립을 손으로 옮긴 뒤 촬영일 합계, 장소 이동, 배우 출연표를 다시 계산한다.
// 백엔드 app/schedule.py 의 build_schedule 마지막 단계와 같은 규칙.
import type { CastDays, Schedule, ShootDay, Strip } from './types'

export function fmtPages(eighths: number): string {
  const whole = Math.floor(eighths / 8)
  const part = eighths % 8
  if (!part) return String(whole)
  return whole ? `${whole} ${part}/8` : `${part}/8`
}

export function rebuildSchedule(dayStrips: Strip[][]): Schedule {
  const nonEmpty = dayStrips.filter((d) => d.length > 0)
  let moves = 0
  const days: ShootDay[] = nonEmpty.map((strips, i) => {
    const locations: string[] = []
    for (const s of strips) if (locations[locations.length - 1] !== s.location) locations.push(s.location)
    moves += locations.length - 1
    const eighths = strips.reduce((a, s) => a + s.eighths, 0)
    return { day: i + 1, strips, eighths, pages: fmtPages(eighths), locations }
  })

  const work = new Map<string, number[]>()
  for (const d of days) {
    for (const c of new Set(d.strips.flatMap((s) => s.cast))) {
      if (!work.has(c)) work.set(c, [])
      work.get(c)!.push(d.day)
    }
  }
  const cast: CastDays[] = [...work.entries()]
    .map(([name, w]) => ({
      name, work_days: w, first: w[0], last: w[w.length - 1],
      hold_days: w[w.length - 1] - w[0] + 1 - w.length,
    }))
    .sort((a, b) => b.work_days.length - a.work_days.length || a.first - b.first)

  const total = days.reduce((a, d) => a + d.eighths, 0)
  return {
    days, total_days: days.length, total_pages: fmtPages(total), location_moves: moves,
    cast, total_hold_days: cast.reduce((a, c) => a + c.hold_days, 0),
  }
}

/** from 위치의 스트립을 to 위치로 옮긴다. to.pos 가 null 이면 그날 맨 끝, to.day 가 days.length 면 새 촬영일. */
export function moveStrip(
  sch: Schedule,
  from: { day: number; pos: number },
  to: { day: number; pos: number | null },
): Schedule {
  const days = sch.days.map((d) => [...d.strips])
  const [s] = days[from.day].splice(from.pos, 1)
  if (to.day >= days.length) days.push([])
  let pos = to.pos ?? days[to.day].length
  if (from.day === to.day && to.pos !== null && from.pos < to.pos) pos -= 1
  days[to.day].splice(pos, 0, s)
  return rebuildSchedule(days)
}
