import { PROFILE_FACES, type ProfileFace, profileFaceOf } from '@raven/core'
import type { ComponentType } from 'react'
import type { ImageStyle, StyleProp, TextStyle, ViewStyle } from 'react-native'
import { Image, View } from 'react-native'

import { lineRoleOf } from '@/layouts/lineRole'
import type {
  SettingsLineProps,
  SettingsProfileProps,
  SettingsSectionProps,
} from '@/layouts/settingsKit'
import { Text, TEXT_VARIANTS } from '@/layouts/Text'

/** The styles the shared parts of Settings wear, at each layout's own scale. */
export type SettingsPartStyles = {
  section: StyleProp<ViewStyle>
  heading: StyleProp<TextStyle>
  note: StyleProp<TextStyle>
  line: StyleProp<TextStyle>
  profile: StyleProp<ViewStyle>
  /** The round picture, and the round plate the letter sits on in its place. */
  avatar: StyleProp<ImageStyle>
  initialPlate: StyleProp<ViewStyle>
  initial: StyleProp<TextStyle>
  profileName: StyleProp<TextStyle>
}

type ProfilePictureProps = SettingsProfileProps & { styles: SettingsPartStyles }

const ProfileImage = ({ avatar, pictureName, styles }: ProfilePictureProps) => (
  <Image
    accessibilityLabel={pictureName}
    accessibilityRole="image"
    source={{ uri: avatar ?? undefined }}
    style={styles.avatar}
  />
)

const ProfileInitial = ({ initial, styles }: ProfilePictureProps) => (
  <View accessibilityElementsHidden importantForAccessibility="no" style={styles.initialPlate}>
    <Text style={styles.initial}>{initial}</Text>
  </View>
)

/** What stands for the account at the start of its profile: its picture, or the letter in its place. */
const PROFILE_PICTURES = {
  [PROFILE_FACES.picture]: ProfileImage,
  [PROFILE_FACES.initial]: ProfileInitial,
} as const satisfies Record<ProfileFace, ComponentType<ProfilePictureProps>>

type SettingsPartsForProps = {
  /** The layout's styles for the parts, in the theme worn now. */
  useStyles: () => SettingsPartStyles
}

/**
 * The parts Settings draws the same on a TV and under the thumb: a section under its heading
 * with its note, a line of words, and who is signed in. Each layout hands its own styles.
 */
export const settingsPartsFor = ({ useStyles }: SettingsPartsForProps) => {
  const SettingsSection = ({ title, note, children }: SettingsSectionProps) => {
    const styles = useStyles()
    return (
      <View style={styles.section}>
        <Text variant={TEXT_VARIANTS.display} accessibilityRole="header" style={styles.heading}>
          {title}
        </Text>
        {children}
        {note !== null && <Text style={styles.note}>{note}</Text>}
      </View>
    )
  }

  const SettingsLine = ({ text, isAlert = false }: SettingsLineProps) => {
    const styles = useStyles()
    return (
      <Text accessibilityRole={lineRoleOf(isAlert)} style={styles.line}>
        {text}
      </Text>
    )
  }

  const SettingsProfile = (props: SettingsProfileProps) => {
    const styles = useStyles()
    const Picture = PROFILE_PICTURES[profileFaceOf(props.avatar)]
    return (
      <View style={styles.profile}>
        <Picture {...props} styles={styles} />
        <Text style={styles.profileName}>{props.name}</Text>
      </View>
    )
  }

  return { SettingsSection, SettingsLine, SettingsProfile }
}
