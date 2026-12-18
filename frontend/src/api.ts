import type { Analysis, Scene, Schedule, Screenplay, ShotList } from './types'

async function handle<T>(res: Response): Promise<T> {
  if (!res.ok) {
    let msg = `서버 오류 (${res.status})`
    try {
      // Vite 프록시가 백엔드에 못 붙으면 본문 없이 502/504를 준다
      if ((res.status === 502 || res.status === 504) && !(await res.clone().text())) {
        throw new Error('backend-down')
      }
      const body = await res.json()
      if (typeof body.detail === 'string') msg = body.detail
    } catch (e) {
      if ((e as Error).message === 'backend-down') {
        msg = '백엔드 서버에 연결할 수 없어요. backend 폴더에서 uvicorn app.main:app --reload 가 켜져 있는지 확인해 주세요'
      }
      /* 그 밖에 JSON이 아니면 기본 메시지 */
    }
    throw new Error(msg)
  }
  return res.json() as Promise<T>
}

export async function parseScript(file: File): Promise<Screenplay> {
  const form = new FormData()
  form.append('file', file)
  return handle(await fetch('/api/parse', { method: 'POST', body: form }))
}

export async function runBreakdown(sp: Screenplay): Promise<Screenplay> {
  return handle(
    await fetch('/api/breakdown', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(sp),
    }),
  )
}

export async function getAnalysis(sp: Screenplay): Promise<Analysis> {
  return handle(
    await fetch('/api/analysis', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(sp),
    }),
  )
}

export async function getSchedule(sp: Screenplay, pagesPerDay: number): Promise<Schedule> {
  return handle(
    await fetch(`/api/schedule?pages_per_day=${pagesPerDay}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(sp),
    }),
  )
}

export async function getShotList(scene: Scene): Promise<ShotList> {
  return handle(
    await fetch('/api/shotlist', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(scene),
    }),
  )
}
