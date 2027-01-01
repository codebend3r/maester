import {
  SETTINGS_SECTIONS,
  type SettingsSectionGroup,
  type SettingsSectionId,
} from '@raven/ui/headless'

type ShownSectionOfProps = {
  groups: readonly SettingsSectionGroup[]
  asked: SettingsSectionId | null
}

/**
 * The section to show: the one asked for, or the first where none is or where it is not offered
 * here (the server's own, once the account is no longer its owner's).
 */
export const shownSectionOf = ({ groups, asked }: ShownSectionOfProps): SettingsSectionId => {
  const sections = groups.flatMap((group) => group.sections)
  return sections.find((section) => section === asked) ?? sections[0] ?? SETTINGS_SECTIONS.account
}
