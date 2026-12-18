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
  notes: string | null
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
