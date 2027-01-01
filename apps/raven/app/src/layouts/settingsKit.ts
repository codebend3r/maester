import type { CaptionStyle } from '@raven/core'
import type { SettingScope, SettingsSectionGroup, SettingsSectionId } from '@raven/ui/headless'
import type { ComponentType, ReactNode } from 'react'

import type { RowMove } from '@/layouts/sortableKit'

// Who is signed in, as a phone's list opens on them: their picture or the letter in its place, their name and their email.
export type SettingsProfileProps = {
  // The picture as a data URL, or null for none, which shows `initial` in its place.
  avatar: string | null
  initial: string
  // The username, else the email address.
  name: string
  // The line under the name; null where the name is already the email.
  detail: string | null
  // What a screen reader calls the picture.
  pictureName: string
}

// One section, as its rows and its value in the phone's list are drawn.
export type SettingsSectionProps = { section: SettingsSectionId }

/**
 * Settings whole: the list of sections and the one open. A phone opens on the list and a section
 * is a page over it; a tablet and a TV show the list beside the section chosen in it.
 */
export type SettingsLayoutProps = {
  groups: readonly SettingsSectionGroup[]
  // The section the address names; null for Settings itself.
  asked: SettingsSectionId | null
  // Opens a section as its own page, which only a phone does.
  onOpen: (section: SettingsSectionId) => void
  onBack: () => void
  // A section's rows.
  Section: ComponentType<SettingsSectionProps>
  // What a section is set to now, words at the end of its row in the phone's list.
  Value: ComponentType<SettingsSectionProps>
  // The account's card at the head of the phone's list, null while no one is signed in.
  profile: SettingsProfileProps | null
}

export type SettingsGroupProps = {
  heading: string
  // Who the group changes things for, beside its heading; null where it is plain.
  scope: SettingScope | null
  // A line under the card; null for none.
  note?: string | null
  children: ReactNode
}

// What every row opens with: its name and at most a sentence under it.
type SettingsWords = { label: string; hint?: string | null }

export type SettingsToggleProps = SettingsWords & {
  isOn: boolean
  isDisabled?: boolean
  onToggle: (isOn: boolean) => void
}

// One choice of a picker: its name, what it means, and the colour it stands for where it is one.
export type SettingsOption<K extends string> = {
  key: K
  label: string
  hint: string | null
  dot?: string
}

export type SettingsChoiceProps<K extends string> = SettingsWords & {
  options: readonly SettingsOption<K>[]
  value: K
  isDisabled?: boolean
  onChoose: (key: K) => void
}

// The ends of a slider's track, whole numbers both.
export type SettingsRange = { min: number; max: number }

export type SettingsSliderProps = SettingsWords & {
  range: SettingsRange
  // How far a TV's press, or a screen reader's, moves it.
  step: number
  value: number
  // The value in words: "15 seconds".
  format: (value: number) => string
  onChange: (value: number) => void
}

// A fact read, not set: its name at the start and its value at the end.
export type SettingsFactProps = SettingsWords & {
  value: string
  // Sets the value in the fixed-width face, as an address or a port is read.
  isCode?: boolean
}

// A row that opens a page: its name, what it stands at now, and the whole of it pressed.
export type SettingsLinkProps = SettingsWords & { value: string; onPress: () => void }

// How a row's button is painted: plain, the one thing to do, or something destroyed.
export const SETTINGS_TONES = { plain: 'plain', primary: 'primary', danger: 'danger' } as const

type SettingsTone = (typeof SETTINGS_TONES)[keyof typeof SETTINGS_TONES]

export type SettingsButtonFace = {
  text: string
  // What a screen reader calls it, where the text alone is the same on several rows.
  name?: string
  tone?: SettingsTone
  isDisabled?: boolean
  onPress: () => void
}

// A row with one button; without a name of its own it is the button alone.
export type SettingsActionProps = { label: string | null; hint?: string | null } & {
  button: SettingsButtonFace
}

// How a row's mark reads: a plain fact, good news or something wrong.
export const SETTINGS_MARKS = { info: 'info', good: 'good', bad: 'bad' } as const

export type SettingsMark = (typeof SETTINGS_MARKS)[keyof typeof SETTINGS_MARKS]

export type SettingsMenuAction = {
  key: string
  label: string
  isDestructive: boolean
  isDisabled?: boolean
  onPress: () => void
}

/**
 * One thing of a list: a server, an account. Under the thumb its tag, its button and its menu
 * stand at the end of its row; on a TV the whole row is pressed, which opens the same actions.
 */
export type SettingsItemProps = SettingsWords & {
  mark?: SettingsMark | null
  // What it is now, in a tag: "In use"; null for none.
  tag?: string | null
  // A plain word at its end: "Owner"; null for none.
  value?: string | null
  // Its first action, a button of its own; null for none.
  button?: SettingsButtonFace | null
  // The rest of what can be done to it, and what the menu is called aloud; null for none.
  menu?: { name: string; actions: readonly SettingsMenuAction[] } | null
  // What a TV's row says at its end when nothing above does.
  tvValue?: string
}

export type SettingsFieldProps = SettingsWords & {
  value: string
  onChangeText: (text: string) => void
  // The keyboard's own done, and the button's press, each with the text as it then stands.
  onSubmit?: (text: string) => void
  // The button beside the field; left out where the form has one of its own.
  button?: { text: string; isDisabled: boolean } | null
  placeholder?: string
  isSecret?: boolean
  isNumber?: boolean
}

// A line of its own in a card: what is being read, that there is nothing, or what went wrong.
export type SettingsNoticeProps = {
  text: string
  // Read out the moment it shows, as something gone wrong is.
  isAlert?: boolean
}

export type SettingsPin = { key: string; name: string; serverName: string | null }

// The pinned libraries in their order, each to move or unpin.
export type SettingsPinsProps = {
  pins: readonly SettingsPin[]
  onMove: (move: RowMove) => void
  onUnpin: (key: string) => void
}

// How the picture is changed from the profile's row: what the button says, and what it offers.
export type SettingsPicture = {
  // The name of the picture's own row, which a phone gives it.
  label: string
  text: string
  // What the button is called aloud, and its words where it has the room.
  name: string
  isDisabled: boolean
  // One is done at once; of several, the sheet asks which.
  actions: readonly SettingsMenuAction[]
}

export type SettingsProfileRowProps = SettingsProfileProps & {
  // Null where the picture is not changed here.
  picture?: SettingsPicture | null
}

export type SettingsUsageProps = {
  // What the downloads take, and what is free beside them, in words; free is null where the device does not say.
  used: string
  free: string | null
  // How much of the two together is taken, from 0 to 1.
  share: number
}

export type SettingsCaptionProps = { caption: string; look: CaptionStyle }

// Settings' pieces, which each platform lays out and drives its own way.
export type SettingsKit = {
  SettingsLayout: (props: SettingsLayoutProps) => ReactNode
  SettingsGroup: (props: SettingsGroupProps) => ReactNode
  SettingsToggle: (props: SettingsToggleProps) => ReactNode
  SettingsChoice: <K extends string>(props: SettingsChoiceProps<K>) => ReactNode
  SettingsSlider: (props: SettingsSliderProps) => ReactNode
  SettingsFact: (props: SettingsFactProps) => ReactNode
  SettingsLink: (props: SettingsLinkProps) => ReactNode
  SettingsAction: (props: SettingsActionProps) => ReactNode
  SettingsItem: (props: SettingsItemProps) => ReactNode
  SettingsField: (props: SettingsFieldProps) => ReactNode
  SettingsNotice: (props: SettingsNoticeProps) => ReactNode
  SettingsProfile: (props: SettingsProfileRowProps) => ReactNode
  SettingsPins: (props: SettingsPinsProps) => ReactNode
  SettingsUsage: (props: SettingsUsageProps) => ReactNode
  SettingsCaption: (props: SettingsCaptionProps) => ReactNode
  /**
   * Whether what takes typing or a phone's own pickers is changed here: the profile, a link to a
   * scrobbling service, remote access. Under the thumb; a TV shows them.
   */
  canEditSettings: boolean
}
