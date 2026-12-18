import type { Screenplay } from './types'

async function handle<T>(res: Response): Promise<T> {
  if (!res.ok) {
    let msg = `서버 오류 (${res.status})`
    try {
      const body = await res.json()
      if (typeof body.detail === 'string') msg = body.detail
    } catch {
      /* JSON이 아니면 기본 메시지 */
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
