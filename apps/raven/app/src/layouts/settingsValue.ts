import type { SettingsOption, SettingsRange } from '@/layouts/settingsKit'

type ChosenOfProps<K extends string> = { options: readonly SettingsOption<K>[]; value: K }

// The option chosen now, or null while what is kept is none of them.
export const chosenOptionOf = <K extends string>({
  options,
  value,
}: ChosenOfProps<K>): SettingsOption<K> | null =>
  options.find((option) => option.key === value) ?? null

type SpokenOfProps = { label: string; value: string }

// What a row that shows a value is called aloud: "Video quality: 1080p".
export const spokenRowOf = ({ label, value }: SpokenOfProps): string => `${label}: ${value}`

type WithinProps = { value: number; range: SettingsRange }

const within = ({ value, range: { min, max } }: WithinProps): number =>
  Math.min(max, Math.max(min, value))

type ValueAtProps = { x: number; width: number; range: SettingsRange }

// The whole number a finger `x` along a track `width` wide stands at.
export const valueAt = ({ x, width, range }: ValueAtProps): number =>
  width <= 0
    ? range.min
    : within({ value: Math.round(range.min + (x / width) * (range.max - range.min)), range })

type ShareOfProps = { value: number; range: SettingsRange }

// How far along its track a value stands, from 0 to 1.
export const shareOf = ({ value, range: { min, max } }: ShareOfProps): number =>
  max === min ? 0 : (value - min) / (max - min)

// Which way a press moves a value: down or up.
export type StepWay = -1 | 1

type SteppedProps = { value: number; way: StepWay; step: number; range: SettingsRange }

/**
 * The value one press further on: the next multiple of `step` that way, so a value set between two
 * of them by a slider steps onto them, never past either end.
 */
export const steppedValue = ({ value, way, step, range }: SteppedProps): number => {
  const places = (value - range.min) / step
  const next = way === 1 ? Math.floor(places) + 1 : Math.ceil(places) - 1
  return within({ value: range.min + next * step, range })
}

// The screen reader's own ways to move a value, as React Native names an adjustable's.
export const ADJUST_NAMES = { increment: 'increment', decrement: 'decrement' } as const

const ADJUST_WAYS: ReadonlyMap<string, StepWay> = new Map([
  [ADJUST_NAMES.increment, 1],
  [ADJUST_NAMES.decrement, -1],
])

export const ADJUST_ACTIONS = [...ADJUST_WAYS.keys()].map((name) => ({ name }))

// Which way a screen reader's action moves a value; null for any other.
export const adjustWayOf = (name: string): StepWay | null => ADJUST_WAYS.get(name) ?? null
