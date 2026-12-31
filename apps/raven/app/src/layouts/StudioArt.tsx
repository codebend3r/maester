import { STUDIO_ART_KINDS } from '@raven/core'
import { StyleSheet, View } from 'react-native'
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg'

import { Photo } from '@/layouts/Artwork'
import { PICTURE_RATIOS, coverWidthOf } from '@/layouts/backdropFit'
import type { StudioBehind } from '@/queries/studioCards'

const FADE_IDS = { down: 'studio-fade-down', across: 'studio-fade-across' } as const

// How far the fade goes past the picture's edges, so a height that is no whole pixel leaves no row of it bare.
const FADE_OVER = 1

// The shape of the pictures each kind of art stands in.
const ART_RATIOS = {
  [STUDIO_ART_KINDS.backdrop]: PICTURE_RATIOS.backdrop,
  [STUDIO_ART_KINDS.posters]: PICTURE_RATIOS.poster,
} as const satisfies Record<StudioBehind['kind'], number>

type StudioArtProps = {
  behind: StudioBehind
  // The page's ground, which the pictures fade into.
  ground: string
  width: number
  height: number
  // The most posters stood side by side.
  most: number
  // How much of the width the posters take, from the far edge; a backdrop takes all of it.
  share: number
}

/**
 * What stands behind a studio's logo: one of its titles' backdrops, or a few posters as tall
 * panels at the far edge, fading down into the page's ground and across it on the side the logo
 * stands. It is decoration, and says nothing aloud.
 */
export const StudioArt = ({ behind, ground, width, height, most, share }: StudioArtProps) => {
  const pictures = behind.pictures.slice(0, most)
  const room = behind.kind === STUDIO_ART_KINDS.posters ? width * share : width
  const panel = { width: room / pictures.length, height }
  const drawnWidth = coverWidthOf({ ...panel, ratio: ART_RATIOS[behind.kind] })
  const fade = { width: width + FADE_OVER, height: height + FADE_OVER }
  return (
    pictures.length > 0 && (
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        pointerEvents="none"
        style={[styles.art, { width, height }]}
      >
        {pictures.map((picture) => (
          <Photo key={picture.uri} drawnWidth={drawnWidth} picture={picture} style={panel} />
        ))}
        <Svg {...fade} style={styles.fade}>
          <Defs>
            <LinearGradient id={FADE_IDS.down} x1="0" x2="0" y1="0" y2="1">
              <Stop offset={0} stopColor={ground} stopOpacity={0} />
              <Stop offset={0.55} stopColor={ground} stopOpacity={0.5} />
              <Stop offset={0.98} stopColor={ground} stopOpacity={1} />
            </LinearGradient>
            <LinearGradient id={FADE_IDS.across} x1="0" x2="1" y1="0" y2="0">
              <Stop offset={0} stopColor={ground} stopOpacity={0.82} />
              <Stop offset={0.65} stopColor={ground} stopOpacity={0} />
            </LinearGradient>
          </Defs>
          <Rect fill={`url(#${FADE_IDS.down})`} {...fade} x={0} y={0} />
          <Rect fill={`url(#${FADE_IDS.across})`} {...fade} x={0} y={0} />
        </Svg>
      </View>
    )
  )
}

const styles = StyleSheet.create({
  fade: { position: 'absolute', top: 0, left: 0 },
  art: {
    position: 'absolute',
    top: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'flex-end',
    overflow: 'hidden',
  },
})
