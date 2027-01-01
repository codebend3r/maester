import { PROFILE_FACES, type ProfileFace, profileFaceOf } from '@raven/core'
import { Icon } from '@raven/native'
import { SETTING_SCOPES, SETTING_SCOPE_NAMES, type SettingScope } from '@raven/ui/headless'
import type { IconName } from '@raven/ui/iconDrawings'
import type { ComponentType, ReactNode } from 'react'
import {
  Image,
  type ImageStyle,
  type StyleProp,
  type TextStyle,
  View,
  type ViewStyle,
} from 'react-native'

import { lineRoleOf } from '@/layouts/lineRole'
import {
  SETTINGS_MARKS,
  type SettingsGroupProps,
  type SettingsMark,
  type SettingsNoticeProps,
  type SettingsProfileProps,
} from '@/layouts/settingsKit'
import type { SettingsStyles } from '@/layouts/settingsStyles'
import { Text, TEXT_VARIANTS } from '@/layouts/Text'
import { APP_ICONS } from '@/theme/icons'
import { useTheme } from '@/theme/useTheme'

// What a layout hands the parts it shares: its styles in the theme worn now, and the sizes its icons stand at.
type SettingsLook = {
  styles: SettingsStyles
  // Beside a scope's name, and before a row's words.
  scopeIcon: number
  markIcon: number
}

type SettingsPartsForProps = {
  useLook: () => SettingsLook
  // The device's own drawing beside "This device": a screen, or a TV.
  deviceIcon: IconName
}

// A row's words as either layout sets them.
type SettingsWordsProps = { label: string; hint?: string | null; mark?: SettingsMark | null }

// A mark's drawing, and the colour it is drawn in.
const MARKS = {
  [SETTINGS_MARKS.info]: { icon: APP_ICONS.info, tone: 'muted' },
  [SETTINGS_MARKS.good]: { icon: APP_ICONS.check, tone: 'good' },
  [SETTINGS_MARKS.bad]: { icon: APP_ICONS.alert, tone: 'error' },
} as const satisfies Record<SettingsMark, { icon: IconName; tone: string }>

type FaceStyles = {
  avatar: StyleProp<ImageStyle>
  initialPlate: StyleProp<ViewStyle>
  initial: StyleProp<TextStyle>
}

type FaceProps = Omit<SettingsProfileProps, 'detail' | 'name'> & { styles: FaceStyles }

const ProfileImage = ({ avatar, pictureName, styles }: FaceProps) => (
  <Image
    accessibilityLabel={pictureName}
    accessibilityRole="image"
    source={{ uri: avatar ?? undefined }}
    style={styles.avatar}
  />
)

const ProfileInitial = ({ initial, styles }: FaceProps) => (
  <View
    accessibilityElementsHidden
    importantForAccessibility="no-hide-descendants"
    style={styles.initialPlate}
  >
    <Text style={styles.initial}>{initial}</Text>
  </View>
)

// What stands for the account at the start of its profile: its picture, or the letter in its place.
const PROFILE_PICTURES = {
  [PROFILE_FACES.picture]: ProfileImage,
  [PROFILE_FACES.initial]: ProfileInitial,
} as const satisfies Record<ProfileFace, ComponentType<FaceProps>>

// The account's picture, or the letter in its place.
export const SettingsFace = (props: FaceProps) => {
  const Picture: ComponentType<FaceProps> = PROFILE_PICTURES[profileFaceOf(props.avatar)]
  return <Picture {...props} />
}

type ProfileRowProps = SettingsProfileProps & {
  // What stands at the row's end, where the layout puts something there.
  children?: ReactNode
}

type SettingsCardProps = { children: ReactNode; styles: SettingsStyles }

// The one rounded card a group's rows lie in.
export const SettingsCard = ({ children, styles }: SettingsCardProps) => (
  <View style={styles.card}>{children}</View>
)

/**
 * The parts Settings draws the same on a TV and under the thumb: a group, its heading and who it
 * is for over one card of rows; a row's words; a line of words in a card; and who is signed in.
 * Each layout hands its own styles and icon sizes.
 */
export const settingsPartsFor = ({ useLook, deviceIcon }: SettingsPartsForProps) => {
  const SCOPE_ICONS = {
    [SETTING_SCOPES.device]: deviceIcon,
    [SETTING_SCOPES.account]: APP_ICONS.user,
    [SETTING_SCOPES.everyone]: APP_ICONS.globe,
  } as const satisfies Record<SettingScope, IconName>

  const SettingsGroup = ({ heading, scope, note = null, children }: SettingsGroupProps) => {
    const { styles, scopeIcon } = useLook()
    const muted = useTheme((theme) => theme.palette.muted)
    return (
      <View style={styles.group}>
        <View style={styles.headingLine}>
          <Text accessibilityRole="header" style={styles.heading}>
            {heading}
          </Text>
          {scope !== null && (
            <View style={styles.scope}>
              <Icon colour={muted} name={SCOPE_ICONS[scope]} size={scopeIcon} />
              <Text style={styles.scopeName}>{SETTING_SCOPE_NAMES[scope]}</Text>
            </View>
          )}
        </View>
        <SettingsCard styles={styles}>{children}</SettingsCard>
        {note !== null && <Text style={styles.note}>{note}</Text>}
      </View>
    )
  }

  const SettingsWords = ({ label, hint = null, mark = null }: SettingsWordsProps) => {
    const { styles, markIcon } = useLook()
    const palette = useTheme((theme) => theme.palette)
    return (
      <>
        {mark !== null && (
          <Icon colour={palette[MARKS[mark].tone]} name={MARKS[mark].icon} size={markIcon} />
        )}
        <View style={styles.words}>
          <Text style={styles.label}>{label}</Text>
          {hint !== null && <Text style={styles.hint}>{hint}</Text>}
        </View>
      </>
    )
  }

  const SettingsNotice = ({ text, isAlert = false }: SettingsNoticeProps) => {
    const { styles } = useLook()
    return (
      <View style={[styles.edge, styles.row]}>
        <Text
          accessibilityRole={lineRoleOf(isAlert)}
          style={[styles.words, isAlert ? styles.alert : styles.hint]}
        >
          {text}
        </Text>
      </View>
    )
  }

  const SettingsProfile = ({ name, detail, children, ...face }: ProfileRowProps) => {
    const { styles } = useLook()
    return (
      <View style={[styles.edge, styles.row]}>
        <SettingsFace {...face} styles={styles} />
        <View style={styles.words}>
          <Text numberOfLines={1} style={styles.name} variant={TEXT_VARIANTS.display}>
            {name}
          </Text>
          {detail !== null && (
            <Text numberOfLines={1} style={styles.detail}>
              {detail}
            </Text>
          )}
        </View>
        {children}
      </View>
    )
  }

  return { SettingsGroup, SettingsWords, SettingsNotice, SettingsProfile }
}
