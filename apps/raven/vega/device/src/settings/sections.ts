import {
  SETTINGS_SECTIONS,
  type SettingsSectionGroup,
  type SettingsSectionId,
  settingsGroupsOf,
} from '@raven/ui/settings'

type Viewer = {
  // Whether an account is signed in on this TV; nobody is on a server that takes no sign-in.
  isSignedIn: boolean
  isOwner: boolean
}

const everyone = (): boolean => true

const signedIn = ({ isSignedIn }: Viewer): boolean => isSignedIn

const owner = ({ isOwner }: Viewer): boolean => isOwner

/**
 * Who each section this app has is for. Subtitles, Audio and Downloads are not among them: it
 * draws no subtitles, plays no music and keeps no downloads, so none would hold a row that does
 * anything.
 */
const SECTION_VIEWERS = {
  [SETTINGS_SECTIONS.account]: signedIn,
  // Its one choice, how dates are written, is the account's.
  [SETTINGS_SECTIONS.appearance]: signedIn,
  [SETTINGS_SECTIONS.playback]: everyone,
  [SETTINGS_SECTIONS.servers]: everyone,
  [SETTINGS_SECTIONS.requests]: everyone,
  [SETTINGS_SECTIONS.about]: everyone,
  [SETTINGS_SECTIONS.streaming]: owner,
  [SETTINGS_SECTIONS.library]: owner,
  [SETTINGS_SECTIONS.remoteAccess]: owner,
  [SETTINGS_SECTIONS.users]: owner,
} as const satisfies Partial<Record<SettingsSectionId, (viewer: Viewer) => boolean>>

export type OfferedSectionId = keyof typeof SECTION_VIEWERS

const isOffered = (section: SettingsSectionId): section is OfferedSectionId =>
  Object.hasOwn(SECTION_VIEWERS, section)

// The groups and sections a viewer has on this TV, in every Raven's order.
export const sectionGroupsFor = (viewer: Viewer): readonly SettingsSectionGroup[] =>
  settingsGroupsOf((section) => isOffered(section) && SECTION_VIEWERS[section](viewer))

type OpenSectionOfProps = {
  groups: readonly SettingsSectionGroup[]
  // The section last opened; null until one is.
  section: SettingsSectionId | null
}

// The section on show: the one opened while the viewer still has it, else the first.
export const openSectionOf = ({ groups, section }: OpenSectionOfProps): OfferedSectionId => {
  const listed = groups.flatMap(({ sections }) => sections.filter(isOffered))
  const opened = listed.find((each) => each === section)
  return opened ?? listed.at(0) ?? SETTINGS_SECTIONS.playback
}
