import { Icon } from '@raven/native'
import {
  SETTINGS_NAV_COPY,
  SETTINGS_SECTION_ICONS,
  type SettingsSectionId,
} from '@raven/ui/headless'
import { type ComponentRef, useState } from 'react'
import { Pressable, ScrollView, StyleSheet, View } from 'react-native'

import { FocusBand } from '@/layouts/FocusBand'
import { ScenePreview } from '@/layouts/ScenePreview'
import {
  SettingsAction,
  SettingsChoice,
  SettingsFact,
  SettingsField,
  SettingsItem,
  SettingsLink,
  SettingsPins,
  SettingsSlider,
  SettingsToggle,
} from '@/layouts/SettingsRows.focus'
import { Text, TEXT_VARIANTS } from '@/layouts/Text'
import { useOpeningFocus, useScreenFocusScope } from '@/layouts/focus'
import type { SettingsCaptionProps, SettingsKit, SettingsLayoutProps } from '@/layouts/settingsKit'
import { SettingsGroup, SettingsNotice, SettingsProfile } from '@/layouts/settingsParts.focus'
import { shownSectionOf } from '@/layouts/settingsSections'
import { TV_CAPTION_BASE, TV_CAPTION_WIDTH } from '@/player/captionLook'
import { TV_SIZES, tvSize } from '@/theme/tvSizes'
import { themedStyles, useTheme } from '@/theme/useTheme'

const LIST_WIDTH = tvSize(440)
const SCENE_HEIGHT = tvSize(300)

type SectionItemProps = {
  section: SettingsSectionId
  isChosen: boolean
  onChoose: (section: SettingsSectionId) => void
  // Hands over the view of the chosen section, which the list lands the remote on.
  onView: (view: ComponentRef<typeof View> | null) => void
}

// A section in the list, filled while its settings show; the remote landing on it shows them.
const SectionItem = ({ section, isChosen, onChoose, onView }: SectionItemProps) => {
  const { isOpening, settle } = useOpeningFocus()
  const styles = useStyles()
  const { text, muted } = useTheme((theme) => theme.palette)
  return (
    <Pressable
      ref={isChosen ? onView : undefined}
      accessibilityLabel={SETTINGS_NAV_COPY.sections[section]}
      accessibilityRole="tab"
      accessibilityState={{ selected: isChosen }}
      hasTVPreferredFocus={isChosen && isOpening}
      onFocus={() => {
        settle()
        onChoose(section)
      }}
      onPress={() => onChoose(section)}
      style={({ focused }) => [
        styles.item,
        isChosen && styles.itemChosen,
        focused && styles.itemFocused,
      ]}
    >
      <Icon
        colour={isChosen ? text : muted}
        name={SETTINGS_SECTION_ICONS[section]}
        size={tvSize(30)}
      />
      <Text style={[styles.itemName, isChosen && styles.itemNameChosen]}>
        {SETTINGS_NAV_COPY.sections[section]}
      </Text>
    </Pressable>
  )
}

/**
 * Settings on a TV: the sections down the left, the one the remote is on or last left shown beside
 * them. Right goes in among its rows and Left comes back to it. The screen opens once on the
 * chosen section; Menu or Back leaves, as the native stack pops it.
 */
const SettingsLayout = ({ groups, asked, Section }: SettingsLayoutProps) => {
  useScreenFocusScope()
  const styles = useStyles()
  const [picked, setPicked] = useState(asked)
  const [landing, setLanding] = useState<ComponentRef<typeof View> | null>(null)
  const chosen = shownSectionOf({ groups, asked: picked })
  return (
    <View style={styles.page}>
      <ScrollView
        contentContainerStyle={styles.list}
        showsVerticalScrollIndicator={false}
        style={styles.listRoom}
      >
        <Text
          accessibilityRole="header"
          style={[styles.title, styles.inset]}
          variant={TEXT_VARIANTS.display}
        >
          {SETTINGS_NAV_COPY.title}
        </Text>
        <FocusBand isColumn landing={landing}>
          <View accessibilityLabel={SETTINGS_NAV_COPY.title} accessibilityRole="tablist">
            {groups.map(({ group, sections }) => (
              <View key={group} style={styles.items}>
                <Text style={styles.groupName}>{SETTINGS_NAV_COPY.groups[group]}</Text>
                {sections.map((section) => (
                  <SectionItem
                    key={section}
                    isChosen={section === chosen}
                    onChoose={setPicked}
                    onView={setLanding}
                    section={section}
                  />
                ))}
              </View>
            ))}
          </View>
        </FocusBand>
      </ScrollView>
      {/* Keyed by the section, so each opens from its top and the remote enters on its first row. */}
      <ScrollView
        key={chosen}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        style={styles.contentRoom}
      >
        <FocusBand isColumn>
          <View style={styles.section}>
            <Text
              accessibilityRole="header"
              style={styles.sectionTitle}
              variant={TEXT_VARIANTS.display}
            >
              {SETTINGS_NAV_COPY.sections[chosen]}
            </Text>
            <Section section={chosen} />
          </View>
        </FocusBand>
      </ScrollView>
    </View>
  )
}

const SettingsCaption = (props: SettingsCaptionProps) => (
  <ScenePreview
    {...props}
    baseSize={TV_CAPTION_BASE}
    height={SCENE_HEIGHT}
    maxWidth={TV_CAPTION_WIDTH}
  />
)

// A TV downloads nothing, so it has no room to account for.
const SettingsUsage = () => null

// Settings on a TV: rows the remote moves down through, and panels beside them for every choice.
export const focusSettings: SettingsKit = {
  SettingsLayout,
  SettingsGroup,
  SettingsToggle,
  SettingsChoice,
  SettingsSlider,
  SettingsFact,
  SettingsAction,
  SettingsItem,
  SettingsLink,
  SettingsField,
  SettingsNotice,
  SettingsProfile,
  SettingsPins,
  SettingsUsage,
  SettingsCaption,
  canEditSettings: false,
}

const useStyles = themedStyles((colours) =>
  StyleSheet.create({
    page: {
      flex: 1,
      flexDirection: 'row',
      gap: tvSize(72),
      paddingHorizontal: tvSize(80),
      backgroundColor: colours.ground,
    },
    listRoom: { flexGrow: 0, flexShrink: 0, width: LIST_WIDTH },
    list: { gap: TV_SIZES.space2, paddingVertical: TV_SIZES.space6 },
    inset: { paddingHorizontal: tvSize(22) },
    title: { color: colours.text, fontSize: tvSize(48) },
    items: { gap: tvSize(2) },
    groupName: {
      paddingTop: tvSize(14),
      paddingBottom: TV_SIZES.space0,
      paddingHorizontal: tvSize(22),
      color: colours.muted,
      fontSize: tvSize(20),
      fontWeight: '600',
    },
    item: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: tvSize(20),
      minHeight: tvSize(62),
      paddingHorizontal: tvSize(18),
      borderWidth: TV_SIZES.tvFocusRing,
      borderColor: 'transparent',
      borderRadius: TV_SIZES.radiusLg,
    },
    itemChosen: { backgroundColor: colours.quiet },
    itemFocused: { borderColor: colours.text },
    itemName: {
      flexShrink: 1,
      color: colours.soft,
      fontSize: tvSize(26),
      fontWeight: '500',
    },
    itemNameChosen: { color: colours.text, fontWeight: '600' },
    contentRoom: { flex: 1 },
    content: { paddingVertical: TV_SIZES.space6 },
    section: { gap: tvSize(36) },
    sectionTitle: { paddingTop: TV_SIZES.space1, color: colours.text, fontSize: tvSize(40) },
  }),
)
