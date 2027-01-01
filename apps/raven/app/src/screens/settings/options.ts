import { type MaxHeight, isMaxHeight } from '@raven/core'
import type { SettingChoices } from '@raven/ui/headless'

import type { SettingsOption } from '@/layouts/settingsKit'

type OptionsFromProps<V extends string | number> = {
  values: readonly V[]
  words: SettingChoices<V>
}

/**
 * The choices `values` name, in their order, each with its name and what it means, as a picker
 * takes them: keyed by its text, since a height is a number.
 */
export const optionsFrom = <V extends string | number>({
  values,
  words,
}: OptionsFromProps<V>): SettingsOption<`${V}`>[] =>
  values.map((value) => ({
    key: `${value}` as const,
    label: words[value].label,
    hint: words[value].hint,
  }))

type HeightChooserProps = { set: (height: MaxHeight) => void }

// What a picker of heights does with the key chosen: sets the height it names.
export const heightChooserOf =
  ({ set }: HeightChooserProps) =>
  (key: string): void => {
    const height = Number(key)
    if (isMaxHeight(height)) set(height)
  }

// A height as its picker keys it.
export const heightKeyOf = (height: MaxHeight) => `${height}` as const
