/** 샷리스트를 AI 영상 생성 툴(Higgsfield, Veo, Kling, Runway 등)에 붙여넣을 영어 프롬프트로 바꾼다.
 *  AI를 다시 부르지 않고, 샷의 카메라 값 + 샷리스트를 만들 때 받은 장면 묘사(video_prompt)를 조합한다. */
import type { Angle, Movement, Scene, Shot, ShotList, ShotSize, TimeOfDay } from './types'

const SIZE_EN: Record<ShotSize, string> = {
  EWS: 'extreme wide shot', WS: 'wide shot', MS: 'medium shot', MCU: 'medium close-up',
  CU: 'close-up', ECU: 'extreme close-up', INSERT: 'insert detail shot',
}
const ANGLE_EN: Record<Angle, string> = {
  eye: 'eye-level angle', high: 'high angle looking down', low: 'low angle looking up',
  overhead: "top-down overhead angle", dutch: 'dutch tilted angle',
}
const MOVE_EN: Record<Movement, string> = {
  static: 'static locked-off camera', pan: 'slow pan', tilt: 'slow tilt', dolly_in: 'slow dolly in',
  dolly_out: 'slow dolly out', track: 'tracking shot following the subject', handheld: 'handheld camera with subtle shake',
  crane: 'crane move',
}
const TIME_EN: Partial<Record<TimeOfDay, string>> = { DAY: 'daytime', NIGHT: 'night', DAWN: 'dawn', DUSK: 'dusk' }

export interface PromptOptions {
  /** 모든 샷 끝에 붙는 공통 스타일 (예: "35mm film, teal and amber palette") */
  style: string
  /** 인물 이름 앞에 @를 붙인다 (Higgsfield의 인물 태그처럼) */
  tagCharacters: boolean
  /** 인물 이름 → 외형 설명. 처음 나올 때 이름 뒤에 괄호로 붙인다 */
  looks: Record<string, string>
}

const OPTS_KEY = 'scriptboard:prompt-options'
export function loadPromptOptions(): PromptOptions {
  try {
    const o = JSON.parse(localStorage.getItem(OPTS_KEY) ?? '{}')
    return { style: o.style ?? '', tagCharacters: !!o.tagCharacters, looks: o.looks ?? {} }
  } catch {
    return { style: '', tagCharacters: false, looks: {} }
  }
}
export function savePromptOptions(o: PromptOptions) {
  localStorage.setItem(OPTS_KEY, JSON.stringify(o))
}

function escapeRe(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/** 장면 묘사 속 인물 이름을 @태그로 바꾸고, 처음 나올 때 외형을 붙인다 */
function nameCharacters(text: string, cast: string[], o: PromptOptions): string {
  // 긴 이름부터 바꿔야 "박 사장"이 "박"보다 먼저 잡힌다
  const names = [...cast].sort((a, b) => b.length - a.length)
  let out = text
  for (const name of names) {
    const look = o.looks[name]?.trim()
    const label = o.tagCharacters ? `@${name.replace(/\s+/g, '_')}` : name
    let first = true
    out = out.replace(new RegExp(escapeRe(name), 'g'), () => {
      const r = first && look ? `${label} (${look})` : label
      first = false
      return r
    })
  }
  return out
}

function setting(scene: Scene): string {
  const where = scene.int_ext === 'INT' ? 'interior' : scene.int_ext === 'EXT' ? 'exterior' : ''
  const when = TIME_EN[scene.time_of_day] ?? ''
  // 한글 장소 이름은 영상 모델이 잘 못 알아듣는다. 장소 모습은 장면 묘사에 영어로 들어 있으니 뺀다
  const raw = scene.sub_location ? `${scene.location}, ${scene.sub_location}` : scene.location
  const place = /[\u3131-\uD79D]/.test(raw) ? '' : raw
  return [where, place, when].filter(Boolean).join(', ')
}

export function shotPrompt(shot: Shot, scene: Scene, o: PromptOptions): string {
  const camera = `${capitalize(SIZE_EN[shot.size])}, ${ANGLE_EN[shot.angle]}, ${MOVE_EN[shot.movement]}, ${shot.lens_mm}mm lens.`
  // 예전 샷리스트에는 영어 묘사가 없어서 한국어 설명으로 대신한다
  const action = (shot.video_prompt || shot.description).trim().replace(/\.?$/, '.')
  const parts = [camera, nameCharacters(action, scene.characters, o), `Setting: ${setting(scene)}.`]
  if (o.style.trim()) parts.push(o.style.trim().replace(/\.?$/, '.'))
  parts.push(`Duration about ${shot.seconds} seconds.`)
  return parts.join(' ')
}

function capitalize(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1)
}

export function sceneLabel(scene: Scene) {
  return `S#${scene.number ?? scene.index + 1} ${scene.location}`
}

/** 여러 씬의 프롬프트를 한 텍스트로 (파일 저장, 전체 복사용) */
export function promptsText(lists: { scene: Scene; list: ShotList }[], o: PromptOptions): string {
  return lists
    .map(({ scene, list }) =>
      [`## ${sceneLabel(scene)}`, '', ...list.shots.map((s) => `[${sceneLabel(scene)} · shot ${s.shot}]\n${shotPrompt(s, scene, o)}\n`)].join('\n'),
    )
    .join('\n')
}

export function hasEnglishPrompts(list: ShotList) {
  return list.shots.some((s) => s.video_prompt)
}

// 여러 씬 화면이 같은 설정을 보도록, 바뀌면 알린다
const EVT = 'scriptboard:prompt-options'
export function updatePromptOptions(o: PromptOptions) {
  savePromptOptions(o)
  window.dispatchEvent(new Event(EVT))
}
export function onPromptOptions(fn: () => void) {
  window.addEventListener(EVT, fn)
  return () => window.removeEventListener(EVT, fn)
}

export function downloadPrompts(lists: { scene: Scene; list: ShotList }[], baseName: string) {
  const blob = new Blob([promptsText(lists, loadPromptOptions())], { type: 'text/plain;charset=utf-8' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = `${baseName}.video-prompts.txt`
  a.click()
  URL.revokeObjectURL(a.href)
}
