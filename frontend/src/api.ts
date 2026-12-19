import { DEMO, loadDemo, wait } from './demo'
import type { Analysis, Scene, Schedule, Screenplay, ShotList } from './types'

const PW_KEY = 'scriptboard:password'
export const getPassword = () => localStorage.getItem(PW_KEY) ?? ''
export const setPassword = (pw: string) => localStorage.setItem(PW_KEY, pw)
export const clearPassword = () => localStorage.removeItem(PW_KEY)

// 자기 Anthropic API 키로 쓰는 사람: 이 브라우저에만 저장하고, 요청마다 서버로 보내 그 호출에만 쓴다
const KEY_KEY = 'scriptboard:apikey'
export const getUserKey = () => localStorage.getItem(KEY_KEY) ?? ''
export const setUserKey = (k: string) => localStorage.setItem(KEY_KEY, k.trim())
export const clearUserKey = () => localStorage.removeItem(KEY_KEY)
export const looksLikeKey = (k: string) => k.trim().startsWith('sk-ant-')

/** 비밀번호가 틀렸을 때 화면이 비밀번호 입력창을 다시 띄우도록 알린다 */
export class AuthError extends Error {}
/** 무료 체험이나 서버 한도를 다 써서, 자기 키를 넣어야 계속 쓸 수 있을 때 */
export class KeyNeededError extends Error {}

function authHeaders(extra: Record<string, string> = {}): Record<string, string> {
  const h = { ...extra }
  const pw = getPassword()
  if (pw) h['X-App-Password'] = pw
  const key = getUserKey()
  if (key) h['X-Anthropic-Key'] = key
  return h
}
const JSON_HEADERS = () => authHeaders({ 'Content-Type': 'application/json' })

export interface ServerConfig { password_required: boolean; trial?: boolean; owner?: boolean; left_today?: { breakdown: number | null; shotlist: number | null }; user_key_allowed?: boolean }

export async function getConfig(visit = false): Promise<ServerConfig> {
  if (DEMO) return { password_required: false, trial: false, user_key_allowed: false }
  const r = await fetch(visit ? '/api/config?visit=1' : '/api/config', { headers: authHeaders() })
  if (!r.ok) return { password_required: false }
  return r.json()
}

/** 비밀번호가 맞는지 확인. 서버 설정 요청에 실어 보내면 운영자인지 알려준다 (틀린 시도는 서버가 센다) */
export async function checkPassword(pw: string): Promise<boolean> {
  const r = await fetch('/api/config', { headers: { 'X-App-Password': pw } })
  if (!r.ok) return false
  return (await r.json()).owner === true
}

const DEMO_ONLY = '데모에서는 준비된 샘플 시나리오만 쓸 수 있어요. 내 시나리오는 로컬에서 실행해 주세요 (README 참고)'

async function handle<T>(res: Response): Promise<T> {
  if (res.status === 401) throw new AuthError('비밀번호를 다시 입력해 주세요')
  if (res.status === 429) {
    const body = await res.clone().json().catch(() => null)
    const d = body?.detail
    if (d && typeof d === 'object' && (d.code === 'trial_used' || d.code === 'server_limit')) throw new KeyNeededError(d.message)
  }
  if (!res.ok) {
    let msg = `서버 오류 (${res.status})`
    try {
      // Vite 프록시가 백엔드에 못 붙으면 본문 없이 502/504를 준다
      if ((res.status === 502 || res.status === 504) && !(await res.clone().text())) {
        throw new Error('backend-down')
      }
      if (res.status === 413) msg = '파일이나 요청이 너무 커요 (배포 서버는 4.5MB까지 받아요). 로컬에서 실행하거나 파일을 나눠 주세요'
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
  if (DEMO) throw new Error(DEMO_ONLY)
  const form = new FormData()
  form.append('file', file)
  return handle(await fetch('/api/parse', { method: 'POST', body: form, headers: authHeaders() }))
}

export async function runBreakdown(sp: Screenplay): Promise<Screenplay> {
  if (DEMO) {
    const d = await loadDemo()
    await wait(1500)
    // 사용자가 표에서 고친 내용은 남기고, 비어 있는 씬만 미리 만든 결과로 채운다
    return { ...sp, scenes: sp.scenes.map((s, i) => ({ ...s, breakdown: s.breakdown ?? d.full.scenes[i]?.breakdown ?? null })) }
  }
  return handle(
    await fetch('/api/breakdown', {
      method: 'POST',
      headers: JSON_HEADERS(),
      body: JSON.stringify(sp),
    }),
  )
}

export async function getAnalysis(sp: Screenplay): Promise<Analysis> {
  if (DEMO) {
    const d = await loadDemo()
    return sp.scenes.some((s) => s.breakdown) ? d.analysisFull : d.analysisPlain
  }
  return handle(
    await fetch('/api/analysis', {
      method: 'POST',
      headers: JSON_HEADERS(),
      body: JSON.stringify(sp),
    }),
  )
}

export async function getSchedule(sp: Screenplay, pagesPerDay: number): Promise<Schedule> {
  if (DEMO) {
    const d = await loadDemo()
    await wait(400)
    const keys = Object.keys(d.schedules).map(Number)
    const k = keys.reduce((a, b) => (Math.abs(b - pagesPerDay) < Math.abs(a - pagesPerDay) ? b : a))
    return d.schedules[String(k)]
  }
  return handle(
    await fetch(`/api/schedule?pages_per_day=${pagesPerDay}`, {
      method: 'POST',
      headers: JSON_HEADERS(),
      body: JSON.stringify(sp),
    }),
  )
}

export async function getShotList(scene: Scene): Promise<ShotList> {
  if (DEMO) {
    const d = await loadDemo()
    await wait(1200)
    const list = d.shots[String(scene.index)]
    if (!list) {
      const ready = Object.keys(d.shots).map((k) => `S#${d.full.scenes[Number(k)]?.number ?? Number(k) + 1}`).join(', ')
      throw new Error(`데모에는 ${ready} 샷리스트만 준비돼 있어요`)
    }
    return list
  }
  return handle(
    await fetch('/api/shotlist', {
      method: 'POST',
      headers: JSON_HEADERS(),
      body: JSON.stringify(scene),
    }),
  )
}

export interface VisitorRow {
  ip: string; country?: string; city?: string; first: string; last: string
  visits: number; breakdown: number; shotlist: number; own_key: boolean; owner: boolean
}

/** 운영자만: 최근 방문 기록 */
export async function getVisitors(): Promise<{ enabled: boolean; days: number; visitors: VisitorRow[] }> {
  return handle(await fetch('/api/admin/visitors', { headers: authHeaders() }))
}
