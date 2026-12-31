import { type StudioLogoBox, studioLogoSize } from '@raven/core'
import { KeyedView, type ViewOf, type ViewsOf } from '@raven/ui/headless'
import { useState } from 'react'
import { StyleSheet, View } from 'react-native'

import { LogoPicture } from '@/layouts/Artwork'
import { TEXT_VARIANTS, Text } from '@/layouts/Text'
import { SMALLEST_NAME, nameLookOf } from '@/layouts/studioName'
import { LINE_RATIO } from '@/layouts/textHeights'
import type { StudioFace } from '@/queries/cards'
import { pictureStyles, useTheme } from '@/theme/useTheme'

type StudioNameProps = Pick<StudioFace, 'name'> & { box: StudioLogoBox; isLeading: boolean }

type StudioArtworkProps = {
  logo: NonNullable<StudioFace['logo']>
  box: StudioLogoBox
  onError: () => void
}

/**
 * The name in the logo's place, for a studio with none or one that fails to load. It keeps its
 * size whatever text size the viewer set, as the logo it stands in for does.
 */
const StudioName = ({ name, box, isLeading }: StudioNameProps) => {
  const styles = useStyles()
  const { fontSize, lines } = nameLookOf({ name, box })
  return (
    <Text
      adjustsFontSizeToFit
      allowFontScaling={false}
      minimumFontScale={SMALLEST_NAME}
      numberOfLines={lines}
      style={[
        styles.name,
        isLeading && styles.leadingName,
        { fontSize, lineHeight: fontSize * LINE_RATIO, maxWidth: box.width },
      ]}
      variant={TEXT_VARIANTS.display}
    >
      {name}
    </Text>
  )
}

// The logo in the one pale colour, so every studio's reads on its own ground, sized to look as large as the next.
const StudioArtwork = ({ logo: { picture, aspect }, box, onError }: StudioArtworkProps) => {
  const tintColor = useTheme((theme) => theme.overPicture.text)
  const size = studioLogoSize({ aspect, box })
  return (
    <LogoPicture
      drawnWidth={size.width}
      onError={onError}
      picture={picture}
      style={[size, { tintColor }]}
    />
  )
}

const STUDIO_MARKS = { logo: 'logo', name: 'name' } as const

type StudioMarkViewProps = {
  [STUDIO_MARKS.logo]: StudioArtworkProps
  [STUDIO_MARKS.name]: StudioNameProps
}

const STUDIO_MARK_VIEWS = {
  [STUDIO_MARKS.logo]: StudioArtwork,
  [STUDIO_MARKS.name]: StudioName,
} as const satisfies ViewsOf<StudioMarkViewProps>

type StudioLogoProps = {
  studio: StudioFace
  // The room the logo is drawn in, whose height it always takes, so what is under it never moves.
  box: StudioLogoBox
  // At the box's leading edge, as a page's heading stands; left out, at its middle.
  isLeading?: boolean
}

/**
 * A studio by its logo, or by its name where it has none. It says nothing aloud by itself: what
 * it stands in (a tile, a button, a heading) is what a screen reader is told.
 */
export const StudioLogo = ({ studio: { name, logo }, box, isLeading = false }: StudioLogoProps) => {
  // The picture that failed, so the next studio drawn in this place gets its own chance.
  const [failed, setFailed] = useState<string | null>(null)
  const styles = useStyles()
  const view: ViewOf<StudioMarkViewProps> =
    logo === null || logo.picture.uri === failed
      ? { key: STUDIO_MARKS.name, props: { name, box, isLeading } }
      : {
          key: STUDIO_MARKS.logo,
          props: { logo, box, onError: () => setFailed(logo.picture.uri) },
        }
  return (
    <View style={[styles.box, isLeading && styles.leading, { height: box.height }]}>
      <KeyedView<StudioMarkViewProps> view={view} views={STUDIO_MARK_VIEWS} />
    </View>
  )
}

const useStyles = pictureStyles((colours) =>
  StyleSheet.create({
    box: { alignItems: 'center', justifyContent: 'center' },
    leading: { alignItems: 'flex-start' },
    name: { color: colours.text, textAlign: 'center' },
    leadingName: { textAlign: 'left' },
  }),
)
