import { PROFILE_FACES, type ProfileFace, profileFaceOf } from '@raven/core'
import type { ComponentType } from 'react'
import {
  Image,
  type StyleProp,
  StyleSheet,
  Text,
  type TextStyle,
  View,
  type ViewStyle,
} from 'react-native'

type FaceProps = {
  // The picture the account set in raven, a data URL, or null for none.
  avatar: string | null
  // The letter the disc wears while there is no picture.
  initial: string
  initialStyle: StyleProp<TextStyle>
}

const Picture = ({ avatar }: FaceProps) => (
  <Image
    accessibilityIgnoresInvertColors
    source={{ uri: avatar ?? undefined }}
    style={StyleSheet.absoluteFill}
  />
)

const Initial = ({ initial, initialStyle }: FaceProps) => (
  <Text style={initialStyle}>{initial}</Text>
)

// What the disc wears: the account's picture, or the initial of its name where it set none.
const FACES = {
  [PROFILE_FACES.picture]: Picture,
  [PROFILE_FACES.initial]: Initial,
} as const satisfies Record<ProfileFace, ComponentType<FaceProps>>

type AccountDiscProps = FaceProps & {
  // The disc's own shape and fill, at the app's scale; the picture fills it.
  style: StyleProp<ViewStyle>
}

/**
 * The round face of the account signed in, as the phone's and the TV's Settings show it: its
 * picture, else its initial. It is decoration: the name beside it says whose it is.
 */
export function AccountDisc({ style, ...face }: AccountDiscProps) {
  const Face = FACES[profileFaceOf(face.avatar)]
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={style}>
      <Face {...face} />
    </View>
  )
}
