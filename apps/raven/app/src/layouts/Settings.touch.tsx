import { Icon } from '@raven/native'
import {
  SETTINGS_GROUPS,
  SETTINGS_NAV_COPY,
  SETTINGS_SECTIONS,
  SETTINGS_SECTION_ICONS,
  type SettingsSectionId,
} from '@raven/ui/headless'
import { type ComponentType, type ReactNode, useState } from 'react'
import { Pressable, ScrollView, StyleSheet, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { HomeScrollView } from '@/layouts/ScrollHome.touch'
import { ScenePreview } from '@/layouts/ScenePreview'
import { SettingsPins } from '@/layouts/SettingsPins.touch'
import { SettingsProfile } from '@/layouts/SettingsProfile.touch'
import {
  SettingsAction,
  SettingsChoice,
  SettingsFact,
  SettingsField,
  SettingsItem,
  SettingsLink,
  SettingsToggle,
  SettingsUsage,
} from '@/layouts/SettingsRows.touch'
import { SettingsSlider } from '@/layouts/SettingsSlider.touch'
import { Text, TEXT_VARIANTS } from '@/layouts/Text'
import { TouchNav } from '@/layouts/TouchNav'
import { SCREEN_CLASSES, type ScreenClass } from '@/layouts/screenSizes'
import { useScreenClass } from '@/layouts/useScreenClass'
import { shownSectionOf } from '@/layouts/settingsSections'
import type {
  SettingsCaptionProps,
  SettingsKit,
  SettingsLayoutProps,
  SettingsProfileProps,
} from '@/layouts/settingsKit'
import { ROW_ICONS, useTouchLook } from '@/layouts/settingsLook.touch'
import { SettingsCard, SettingsFace } from '@/layouts/settingsParts'
import { SettingsGroup, SettingsNotice } from '@/layouts/settingsParts.touch'
import { useSettingsDrag } from '@/stores/settingsDrag'
import { OPACITIES, SIZES } from '@/theme/appTheme'
import { APP_ICONS } from '@/theme/icons'
import { themedStyles, useTheme } from '@/theme/useTheme'

// How wide a tablet's list of sections stands, and how tall the subtitles' picture on each.
const LIST_WIDTH = 300
const SCENE_HEIGHTS = { phone: 170, tablet: 210 } as const

// The list's own icons, and the face on the account's card.
const LIST_ICON = 22
const CARD_FACE = 52

type PageProps = { children: ReactNode; gap: number }

// One scrolled page of a phone's Settings, held still while a pinned library is dragged.
const Page = ({ children, gap }: PageProps) => {
  const insets = useSafeAreaInsets()
  const styles = useStyles()
  const isDragging = useSettingsDrag((state) => state.isDragging)
  return (
    <HomeScrollView
      automaticallyAdjustKeyboardInsets
      contentContainerStyle={[
        styles.page,
        {
          gap,
          paddingTop: insets.top + SIZES.space2,
          paddingBottom: insets.bottom + SIZES.space5,
          paddingLeft: insets.left + SIZES.space3,
          paddingRight: insets.right + SIZES.space3,
        },
      ]}
      keyboardShouldPersistTaps="handled"
      scrollEnabled={!isDragging}
      style={styles.ground}
    >
      {children}
    </HomeScrollView>
  )
}

type SectionLinkProps = Pick<SettingsLayoutProps, 'Value' | 'onOpen'> & {
  section: SettingsSectionId
}

// A section in a phone's list: its mark, its name, what it is set to now and the way in.
const SectionLink = ({ section, Value, onOpen }: SectionLinkProps) => {
  const { styles: row } = useTouchLook()
  const styles = useStyles()
  const muted = useTheme((theme) => theme.palette.muted)
  return (
    <Pressable
      accessibilityRole="link"
      onPress={() => onOpen(section)}
      style={({ pressed }) => [row.edge, row.row, pressed && row.pressed]}
    >
      <Icon colour={muted} name={SETTINGS_SECTION_ICONS[section]} size={LIST_ICON} />
      <Text style={row.label}>{SETTINGS_NAV_COPY.sections[section]}</Text>
      <View style={[row.end, styles.linkEnd]}>
        <Text numberOfLines={1} style={[row.mutedValue, styles.linkValue]}>
          <Value section={section} />
        </Text>
        <Icon colour={muted} name={APP_ICONS.next} size={ROW_ICONS.chevron} />
      </View>
    </Pressable>
  )
}

type AccountCardProps = { profile: SettingsProfileProps; onPress: () => void }

// The account at the head of a phone's list: who is signed in, and the way into Account.
const AccountCard = ({ profile, onPress }: AccountCardProps) => {
  const { styles: row } = useTouchLook()
  const styles = useStyles()
  const muted = useTheme((theme) => theme.palette.muted)
  const { name, detail, ...face } = profile
  const faceStyles = {
    avatar: styles.cardFace,
    initialPlate: [row.initialPlate, styles.cardFace],
    initial: [row.initial, styles.cardInitial],
  }
  return (
    <SettingsCard styles={row}>
      <Pressable
        accessibilityHint={name}
        accessibilityLabel={SETTINGS_NAV_COPY.sections[SETTINGS_SECTIONS.account]}
        accessibilityRole="link"
        onPress={onPress}
        style={({ pressed }) => [row.row, pressed && row.pressed]}
      >
        <SettingsFace {...face} styles={faceStyles} />
        <View style={row.words}>
          <Text numberOfLines={1} style={styles.cardName} variant={TEXT_VARIANTS.display}>
            {name}
          </Text>
          {detail !== null && (
            <Text numberOfLines={1} style={row.detail}>
              {detail}
            </Text>
          )}
        </View>
        <Icon colour={muted} name={APP_ICONS.next} size={ROW_ICONS.chevron} />
      </Pressable>
    </SettingsCard>
  )
}

// The first of the viewer's own sections that open the list's second card, after how things play.
const SECOND_CARD: ReadonlySet<SettingsSectionId> = new Set([
  SETTINGS_SECTIONS.downloads,
  SETTINGS_SECTIONS.servers,
  SETTINGS_SECTIONS.requests,
  SETTINGS_SECTIONS.about,
])

type LinksCardProps = Pick<SettingsLayoutProps, 'Value' | 'onOpen'> & {
  sections: readonly SettingsSectionId[]
}

const LinksCard = ({ sections, ...link }: LinksCardProps) => {
  const { styles } = useTouchLook()
  return (
    sections.length > 0 && (
      <SettingsCard styles={styles}>
        {sections.map((section) => (
          <SectionLink key={section} {...link} section={section} />
        ))}
      </SettingsCard>
    )
  )
}

// The section the address names, or the first; the list shows them all.
type PhonePageProps = SettingsLayoutProps & { section: SettingsSectionId }

/**
 * Settings on a phone: who is signed in, then every section with what it is set to now, the
 * viewer's own in two cards and the server's under its heading.
 */
const SectionList = ({ groups, onOpen, onBack, Value, profile }: PhonePageProps) => {
  const styles = useStyles()
  const { styles: row } = useTouchLook()
  const mine = groups.find(({ group }) => group === SETTINGS_GROUPS.you)?.sections ?? []
  const server = groups.find(({ group }) => group === SETTINGS_GROUPS.server)?.sections ?? []
  // The account has its card while someone is signed in, and a plain row in the first one while no one is.
  const listed = mine.filter((section) => section !== SETTINGS_SECTIONS.account || profile === null)
  return (
    <Page gap={SIZES.space4}>
      <TouchNav onBack={onBack} />
      <Text accessibilityRole="header" style={styles.title} variant={TEXT_VARIANTS.display}>
        {SETTINGS_NAV_COPY.title}
      </Text>
      {profile !== null && (
        <AccountCard onPress={() => onOpen(SETTINGS_SECTIONS.account)} profile={profile} />
      )}
      <LinksCard
        Value={Value}
        onOpen={onOpen}
        sections={listed.filter((section) => !SECOND_CARD.has(section))}
      />
      <LinksCard
        Value={Value}
        onOpen={onOpen}
        sections={listed.filter((section) => SECOND_CARD.has(section))}
      />
      {server.length > 0 && (
        <View style={row.group}>
          <Text accessibilityRole="header" style={[row.heading, styles.groupName]}>
            {SETTINGS_NAV_COPY.groups[SETTINGS_GROUPS.server]}
          </Text>
          <LinksCard Value={Value} onOpen={onOpen} sections={server} />
        </View>
      )}
    </Page>
  )
}

// One section on a phone, over the list its back row returns to.
const SectionPage = ({ section, Section, onBack }: PhonePageProps) => {
  const styles = useStyles()
  const soft = useTheme((theme) => theme.palette.soft)
  return (
    <Page gap={SIZES.space4}>
      <View style={styles.head}>
        <Pressable
          accessibilityLabel={SETTINGS_NAV_COPY.title}
          accessibilityRole="button"
          hitSlop={SIZES.space2}
          onPress={onBack}
          style={({ pressed }) => [styles.back, pressed && styles.pressed]}
        >
          <Icon colour={soft} name={APP_ICONS.back} size={LIST_ICON} />
          <Text style={styles.backName}>{SETTINGS_NAV_COPY.title}</Text>
        </Pressable>
        <Text accessibilityRole="header" style={styles.title} variant={TEXT_VARIANTS.display}>
          {SETTINGS_NAV_COPY.sections[section]}
        </Text>
      </View>
      <Section section={section} />
    </Page>
  )
}

const PHONE_PAGES = { list: 'list', section: 'section' } as const

type PhonePage = (typeof PHONE_PAGES)[keyof typeof PHONE_PAGES]

const PHONE_VIEWS = {
  [PHONE_PAGES.list]: SectionList,
  [PHONE_PAGES.section]: SectionPage,
} as const satisfies Record<PhonePage, ComponentType<PhonePageProps>>

/**
 * Settings on a phone: the list, or the one section the address names over it, so the system's
 * own way back, a swipe or Android's button, returns to the list.
 */
const PhoneSettings = (props: SettingsLayoutProps) => {
  const { groups, asked } = props
  const Shown = PHONE_VIEWS[asked === null ? PHONE_PAGES.list : PHONE_PAGES.section]
  return <Shown {...props} section={shownSectionOf({ groups, asked })} />
}

type SectionTabProps = { section: SettingsSectionId; isChosen: boolean; onPress: () => void }

// A section in a tablet's list, filled while it is the one shown beside it.
const SectionTab = ({ section, isChosen, onPress }: SectionTabProps) => {
  const styles = useStyles()
  const { text, muted } = useTheme((theme) => theme.palette)
  return (
    <Pressable
      accessibilityLabel={SETTINGS_NAV_COPY.sections[section]}
      accessibilityRole="tab"
      accessibilityState={{ selected: isChosen }}
      onPress={onPress}
      style={({ pressed }) => [styles.tab, isChosen && styles.tabChosen, pressed && styles.pressed]}
    >
      <Icon colour={isChosen ? text : muted} name={SETTINGS_SECTION_ICONS[section]} size={20} />
      <Text style={[styles.tabName, isChosen && styles.tabNameChosen]}>
        {SETTINGS_NAV_COPY.sections[section]}
      </Text>
    </Pressable>
  )
}

// Settings on a tablet: the sections down the left, the chosen one's settings beside them.
const TabletSettings = ({ groups, asked, onBack, Section }: SettingsLayoutProps) => {
  const insets = useSafeAreaInsets()
  const styles = useStyles()
  const isDragging = useSettingsDrag((state) => state.isDragging)
  const [picked, setPicked] = useState(asked)
  const chosen = shownSectionOf({ groups, asked: picked })
  return (
    <View style={[styles.ground, { paddingTop: insets.top + SIZES.space2 }]}>
      <View
        style={{
          paddingLeft: insets.left + SIZES.space4,
          paddingRight: insets.right + SIZES.space4,
        }}
      >
        <TouchNav onBack={onBack} />
      </View>
      <View style={styles.split}>
        <ScrollView
          contentContainerStyle={[
            styles.list,
            {
              paddingBottom: insets.bottom + SIZES.space3,
              paddingLeft: insets.left + SIZES.space3,
            },
          ]}
          style={[styles.listRoom, { width: LIST_WIDTH + insets.left }]}
        >
          <Text
            accessibilityRole="header"
            style={[styles.title, styles.listTitle]}
            variant={TEXT_VARIANTS.display}
          >
            {SETTINGS_NAV_COPY.title}
          </Text>
          <View accessibilityLabel={SETTINGS_NAV_COPY.title} accessibilityRole="tablist">
            {groups.map(({ group, sections }) => (
              <View key={group} style={styles.tabs}>
                <Text style={styles.tabsName}>{SETTINGS_NAV_COPY.groups[group]}</Text>
                {sections.map((section) => (
                  <SectionTab
                    key={section}
                    isChosen={section === chosen}
                    onPress={() => setPicked(section)}
                    section={section}
                  />
                ))}
              </View>
            ))}
          </View>
        </ScrollView>
        {/* Keyed by the section, so each opens from its top. */}
        <ScrollView
          key={chosen}
          automaticallyAdjustKeyboardInsets
          contentContainerStyle={[
            styles.content,
            {
              paddingBottom: insets.bottom + SIZES.space6,
              paddingRight: insets.right + SIZES.space5,
            },
          ]}
          keyboardShouldPersistTaps="handled"
          scrollEnabled={!isDragging}
          style={styles.contentRoom}
        >
          <Text
            accessibilityRole="header"
            style={styles.sectionTitle}
            variant={TEXT_VARIANTS.display}
          >
            {SETTINGS_NAV_COPY.sections[chosen]}
          </Text>
          <Section section={chosen} />
        </ScrollView>
      </View>
    </View>
  )
}

const LAYOUTS = {
  [SCREEN_CLASSES.phone]: PhoneSettings,
  [SCREEN_CLASSES.tablet]: TabletSettings,
  [SCREEN_CLASSES.wide]: TabletSettings,
} as const satisfies Record<ScreenClass, ComponentType<SettingsLayoutProps>>

const SettingsLayout = (props: SettingsLayoutProps) => {
  const Layout = LAYOUTS[useScreenClass()]
  return <Layout {...props} />
}

const SettingsCaption = (props: SettingsCaptionProps) => {
  const { isTablet } = useTouchLook()
  return (
    <ScenePreview
      {...props}
      baseSize={SIZES.textLg}
      height={isTablet ? SCENE_HEIGHTS.tablet : SCENE_HEIGHTS.phone}
    />
  )
}

// Settings on a phone or tablet: the system's switches, Raven's own sheets and fields under the thumb.
export const touchSettings: SettingsKit = {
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
  canEditSettings: true,
}

const useStyles = themedStyles((colours) =>
  StyleSheet.create({
    ground: { flex: 1, backgroundColor: colours.ground },
    page: { width: '100%', maxWidth: SIZES.measure, alignSelf: 'center' },
    title: { color: colours.text, fontSize: SIZES.textXl },
    head: { gap: SIZES.space1 },
    back: {
      flexDirection: 'row',
      alignItems: 'center',
      alignSelf: 'flex-start',
      gap: SIZES.space1,
      minHeight: SIZES.fieldHeight,
    },
    backName: { color: colours.soft, fontSize: SIZES.textSm },
    linkEnd: { flexGrow: 1, flexBasis: 0, maxWidth: '100%', justifyContent: 'flex-end' },
    linkValue: { flexShrink: 1 },
    groupName: { paddingHorizontal: SIZES.space0 },
    cardFace: { width: CARD_FACE, height: CARD_FACE, borderRadius: CARD_FACE / 2 },
    cardInitial: { fontSize: SIZES.textLg },
    cardName: { color: colours.text, fontSize: SIZES.textLg },
    split: { flex: 1, flexDirection: 'row' },
    listRoom: {
      flexGrow: 0,
      flexShrink: 0,
      borderRightWidth: StyleSheet.hairlineWidth,
      borderRightColor: colours.line,
    },
    list: { gap: SIZES.space1, paddingTop: SIZES.space3, paddingRight: SIZES.space3 },
    listTitle: { paddingHorizontal: SIZES.space2 },
    tabs: { gap: SIZES.space0 / 2 },
    tabsName: {
      paddingHorizontal: SIZES.space2,
      paddingTop: SIZES.space2,
      paddingBottom: SIZES.space0,
      color: colours.muted,
      fontSize: SIZES.textXs,
      fontWeight: '600',
    },
    tab: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SIZES.space2,
      minHeight: SIZES.fieldHeight,
      paddingHorizontal: SIZES.space2,
      borderRadius: SIZES.radius,
    },
    tabChosen: { backgroundColor: colours.quiet },
    tabName: { flexShrink: 1, color: colours.soft, fontSize: SIZES.text, fontWeight: '500' },
    tabNameChosen: { color: colours.text, fontWeight: '600' },
    contentRoom: { flex: 1 },
    content: { gap: SIZES.space4, paddingTop: SIZES.space3, paddingLeft: SIZES.space5 },
    sectionTitle: { color: colours.text, fontSize: SIZES.space4 },
    pressed: { opacity: OPACITIES.pressed },
  }),
)
