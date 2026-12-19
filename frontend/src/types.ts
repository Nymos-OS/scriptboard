// backend/app/schema.py 와 맞춘 타입

export type IntExt = 'INT' | 'EXT' | 'INT/EXT' | 'UNKNOWN'
export type TimeOfDay = 'DAY' | 'NIGHT' | 'DAWN' | 'DUSK' | 'CONTINUOUS' | 'UNKNOWN'

export interface Element {
  type: 'action' | 'dialogue' | 'transition'
  text: string
  character: string | null
  extension: string | null
  parenthetical: string | null
  line: number
}

export interface Breakdown {
  props: string[]
  costumes: string[]
  makeup: string[]
  vehicles: string[]
  sfx: string[]
  extras: string[]
  animals: string[]
  notes: string | null
  tension: number | null
  mood: string | null
}

export interface Scene {
  index: number
  number: string | null
  heading: string
  int_ext: IntExt
  location: string
  sub_location: string | null
  time_of_day: TimeOfDay
  time_raw: string | null
  characters: string[]
  elements: Element[]
  start_line: number
  end_line: number
  breakdown: Breakdown | null
  dialogue_count: number
}

export interface Screenplay {
  format: 'fountain' | 'korean'
  title: string | null
  metadata: Record<string, string>
  scenes: Scene[]
  characters: string[]
  locations: string[]
}

export interface CharacterStat { name: string; lines: number; words: number; scenes: number; first_scene: number }
export interface CountItem { label: string; count: number }
export interface ScenePoint {
  index: number; number: string | null; heading: string; length: number
  position: number; tension: number | null; mood: string | null
}
export interface Analysis {
  scene_count: number; character_count: number; location_count: number; dialogue_ratio: number
  characters: CharacterStat[]; locations: CountItem[]; time_of_day: CountItem[]; int_ext: CountItem[]
  scenes: ScenePoint[]; has_tension: boolean
}

export interface Strip {
  index: number; number: string | null; heading: string; location: string
  int_ext: IntExt; time_of_day: TimeOfDay; eighths: number; pages: string; cast: string[]
}
export interface ShootDay { day: number; strips: Strip[]; eighths: number; pages: string; locations: string[] }
export interface CastDays { name: string; work_days: number[]; first: number; last: number; hold_days: number }
export interface Schedule {
  days: ShootDay[]; total_days: number; total_pages: string; location_moves: number
  cast: CastDays[]; total_hold_days: number
}

export type ShotSize = 'EWS' | 'WS' | 'MS' | 'MCU' | 'CU' | 'ECU' | 'INSERT'
export type Angle = 'eye' | 'high' | 'low' | 'overhead' | 'dutch'
export type Movement = 'static' | 'pan' | 'tilt' | 'dolly_in' | 'dolly_out' | 'track' | 'handheld' | 'crane'
export interface Shot {
  shot: number; size: ShotSize; angle: Angle; movement: Movement; lens_mm: number
  subjects: string[]; description: string; covers: string; seconds: number; video_prompt?: string
}
export interface ShotList { scene_index: number; approach: string; shots: Shot[] }
