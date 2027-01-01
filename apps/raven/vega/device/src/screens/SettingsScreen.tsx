import {
  SETTINGS_NAV_COPY,
  SETTINGS_SECTIONS,
  type SettingsSectionGroup,
  type SettingsSectionId,
} from '@raven/ui/settings'
import { type ComponentType, type Ref, useRef } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, TVFocusGuideView, View } from 'react-native'

import { useAccountSession } from '@/account/session'
import { SheetDrawer } from '@/components/settings/SheetDrawer'
import { useNavigation } from '@/navigation/navigation'
import { type Screen, SCREEN_KINDS } from '@/navigation/screens'
import { useIsOwner } from '@/queries/queries'
import { AboutSection } from '@/screens/settings/AboutSection'
import { AccountSection } from '@/screens/settings/AccountSection'
import { AppearanceSection } from '@/screens/settings/AppearanceSection'
import { LibrarySection } from '@/screens/settings/LibrarySection'
import { PlaybackSection } from '@/screens/settings/PlaybackSection'
import { RemoteAccessSection } from '@/screens/settings/RemoteAccessSection'
import { RequestsSection } from '@/screens/settings/RequestsSection'
import type { SettingsSectionProps } from '@/screens/settings/sectionProps'
import { ServersSection } from '@/screens/settings/ServersSection'
import { StreamingSection } from '@/screens/settings/StreamingSection'
import { UsersSection } from '@/screens/settings/UsersSection'
import { type OfferedSectionId, openSectionOf, sectionGroupsFor } from '@/settings/sections'
import { COLOURS, DISPLAY_FONT, FONT_SIZES, SETTINGS, SPACE } from '@/theme/tokens'

const SECTION_VIEWS = {
  [SETTINGS_SECTIONS.account]: AccountSection,
  [SETTINGS_SECTIONS.appearance]: AppearanceSection,
  [SETTINGS_SECTIONS.playback]: PlaybackSection,
  [SETTINGS_SECTIONS.servers]: ServersSection,
  [SETTINGS_SECTIONS.requests]: RequestsSection,
  [SETTINGS_SECTIONS.about]: AboutSection,
  [SETTINGS_SECTIONS.streaming]: StreamingSection,
  [SETTINGS_SECTIONS.library]: LibrarySection,
  [SETTINGS_SECTIONS.remoteAccess]: RemoteAccessSection,
  [SETTINGS_SECTIONS.users]: UsersSection,
} as const satisfies Record<OfferedSectionId, ComponentType<SettingsSectionProps>>

type SectionItemProps = {
  section: SettingsSectionId
  isOpen: boolean
  onPress: () => void
  itemRef?: Ref<View>
}

// A section's name in the list: filled while its rows are beside it, ringed while the remote is on it.
const SectionItem = ({ section, isOpen, onPress, itemRef }: SectionItemProps) => (
  <Pressable
    ref={itemRef}
    accessibilityLabel={SETTINGS_NAV_COPY.sections[section]}
    accessibilityRole="button"
    accessibilityState={{ selected: isOpen }}
    hasTVPreferredFocus={isOpen}
    onPress={onPress}
    style={({ focused }) => [styles.item, isOpen && styles.open, focused && styles.focused]}
  >
    <Text style={[styles.itemLabel, isOpen && styles.openLabel]}>
      {SETTINGS_NAV_COPY.sections[section]}
    </Text>
  </Pressable>
)

type SectionListProps = {
  groups: readonly SettingsSectionGroup[]
  open: SettingsSectionId
  openRef: Ref<View>
}

// The sections under their two headings. Select opens one beside the list, with the remote still on its name.
const SectionList = ({ groups, open, openRef }: SectionListProps) => {
  const replace = useNavigation((state) => state.replace)
  return (
    <TVFocusGuideView autoFocus style={styles.list}>
      <Text accessibilityRole="header" style={styles.title}>
        {SETTINGS_NAV_COPY.title}
      </Text>
      {groups.map(({ group, sections }) => (
        <View key={group} style={styles.group}>
          <Text style={styles.groupHeading}>{SETTINGS_NAV_COPY.groups[group]}</Text>
          {sections.map((section) => (
            <SectionItem
              key={section}
              isOpen={section === open}
              itemRef={section === open ? openRef : undefined}
              onPress={() => replace({ kind: SCREEN_KINDS.settings, section })}
              section={section}
            />
          ))}
        </View>
      ))}
    </TVFocusGuideView>
  )
}

type SettingsScreenProps = { screen: Screen<typeof SCREEN_KINDS.settings> }

/**
 * Settings, as every TV has it: the sections at the left, the rows of the one opened at the
 * right, and a drawer over both for a setting's choices. A section stays open while a title it
 * leads to is on show, and the remote's Back goes to Home from any of them.
 */
export const SettingsScreen = ({ screen }: SettingsScreenProps) => {
  const isSignedIn = useAccountSession((state) => state.session !== null)
  const isOwner = useIsOwner()
  const groups = sectionGroupsFor({ isSignedIn, isOwner })
  const section = openSectionOf({ groups, section: screen.section })
  const openItem = useRef<View>(null)
  const Section = SECTION_VIEWS[section]
  return (
    <View style={styles.page}>
      <SectionList groups={groups} open={section} openRef={openItem} />
      <ScrollView key={section} contentContainerStyle={styles.rows} style={styles.panel}>
        <Text accessibilityRole="header" style={styles.sectionTitle}>
          {SETTINGS_NAV_COPY.sections[section]}
        </Text>
        <Section focusList={() => openItem.current?.requestTVFocus()} />
      </ScrollView>
      <SheetDrawer />
    </View>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, flexDirection: 'row', gap: SETTINGS.page.between },
  list: {
    width: SETTINGS.list.width + SETTINGS.page.side,
    gap: SPACE.large,
    paddingTop: SETTINGS.page.top,
    paddingLeft: SETTINGS.page.side,
  },
  title: {
    paddingHorizontal: SETTINGS.list.inset,
    color: COLOURS.bark,
    fontFamily: DISPLAY_FONT,
    fontSize: FONT_SIZES.hero,
  },
  group: { gap: SPACE.small },
  groupHeading: {
    paddingHorizontal: SETTINGS.list.inset,
    color: COLOURS.lichen,
    fontSize: SETTINGS.list.group,
  },
  item: {
    height: SETTINGS.list.item,
    justifyContent: 'center',
    paddingHorizontal: SETTINGS.list.inset - SETTINGS.ring,
    borderRadius: SETTINGS.list.radius,
    borderWidth: SETTINGS.ring,
    borderColor: 'transparent',
  },
  open: { backgroundColor: COLOURS.moss },
  focused: { borderColor: COLOURS.bark },
  itemLabel: { color: COLOURS.birch, fontSize: SETTINGS.list.label },
  openLabel: { color: COLOURS.bark, fontWeight: 'bold' },
  panel: { flex: 1 },
  rows: {
    gap: SETTINGS.group.between,
    paddingVertical: SETTINGS.page.top,
    paddingRight: SETTINGS.page.side,
  },
  sectionTitle: {
    paddingHorizontal: SETTINGS.group.inset,
    color: COLOURS.bark,
    fontFamily: DISPLAY_FONT,
    fontSize: SETTINGS.title,
  },
})
