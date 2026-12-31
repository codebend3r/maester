import { StyleSheet, View, useWindowDimensions } from 'react-native'

import { Photo } from '@/layouts/Artwork'
import { PICTURE_RATIOS } from '@/layouts/backdropFit'
import { type ItemPage } from '@/queries/itemPage'
import { type FadeStop, VerticalFade } from '@/layouts/VerticalFade'
import { tvSize } from '@/theme/tvSizes'
import { themedStyles, useTheme } from '@/theme/useTheme'

// An item's backdrop on a TV: the picture across the screen's width, faded into the ground.

/**
 * The backdrop is drawn across the screen's whole width at its own 16:9, its top at the page's,
 * in a box `BACKDROP_HEIGHT` tall that crops its foot, dimmed so the words over it read.
 */
const BACKDROP_OPACITY = 0.3
const BACKDROP_HEIGHT = tvSize(700)

// Where down the backdrop it starts to fade into the page's ground, which it reaches at its foot.
const BACKDROP_FADE_FROM = 0.45

const BACKDROP_GRADIENT_ID = 'tv-item-backdrop-fade'

const BACKDROP_FADE = [
  { offset: 0, opacity: 0 },
  { offset: BACKDROP_FADE_FROM, opacity: 0 },
  { offset: 1, opacity: 1 },
] as const satisfies readonly FadeStop[]

type BackdropProps = { backdrop: NonNullable<ItemPage['hero']['backdrop']> }

/**
 * The item's backdrop across the top of the page: the picture from one edge of the screen to the
 * other, its top at the page's, dimmed and fading into the theme's ground toward the foot, so the
 * page below is the theme's own colour.
 */
export const Backdrop = ({ backdrop }: BackdropProps) => {
  const styles = useBackdropStyles()
  const ground = useTheme((theme) => theme.palette.ground)
  const { width } = useWindowDimensions()
  return (
    <View pointerEvents="none" style={[styles.backdropBox, { height: BACKDROP_HEIGHT }]}>
      <Photo
        accessibilityElementsHidden
        drawnWidth={width}
        picture={backdrop}
        style={[styles.backdrop, { width, height: width / PICTURE_RATIOS.backdrop }]}
      />
      <VerticalFade
        colour={ground}
        height={BACKDROP_HEIGHT}
        id={BACKDROP_GRADIENT_ID}
        stops={BACKDROP_FADE}
        style={StyleSheet.absoluteFill}
        width={width}
      />
    </View>
  )
}

const useBackdropStyles = themedStyles(() =>
  StyleSheet.create({
    backdropBox: { position: 'absolute', top: 0, left: 0, right: 0, overflow: 'hidden' },
    backdrop: { opacity: BACKDROP_OPACITY },
  }),
)
