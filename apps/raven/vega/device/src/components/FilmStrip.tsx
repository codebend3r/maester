import { filmStripOf, stripLeftOf, stripOpacityOf } from '@raven/core'
import { StyleSheet, View } from 'react-native'

import { ServerImage } from '@/components/ServerImage'
import type { Film } from '@/queries/queries'
import { COLOURS, FILM_STRIP, RADII } from '@/theme/tokens'

type FilmStripProps = { film: Film; at: number }

/**
 * The video's frames around where a held key is: that one large in the middle and two either
 * side, each kept by its number as the strip runs, and the ones past its ends read ahead unseen.
 */
export const FilmStrip = ({ film: { frames, urlOf }, at }: FilmStripProps) => (
  <View
    accessibilityElementsHidden
    importantForAccessibility="no-hide-descendants"
    style={styles.strip}
  >
    <View style={styles.centre}>
      {filmStripOf({ frames, at }).map(({ index, place, isShown }) => (
        <View
          key={index}
          style={[
            styles.tile,
            place === 0 ? styles.middle : styles.side,
            {
              left: stripLeftOf({
                place,
                middle: FILM_STRIP.middle.width,
                side: FILM_STRIP.side.width,
                gap: FILM_STRIP.gap,
              }),
              opacity: stripOpacityOf({ place, isShown }),
            },
          ]}
        >
          <ServerImage
            // The widest it is drawn, so a frame is asked for once as it runs through the middle.
            drawnWidth={FILM_STRIP.middle.width}
            resizeMode="contain"
            uri={urlOf(index)}
            style={StyleSheet.absoluteFill}
          />
        </View>
      ))}
    </View>
  </View>
)

const styles = StyleSheet.create({
  strip: { alignSelf: 'stretch', alignItems: 'center', height: FILM_STRIP.middle.height },
  // A point of no width in the strip's middle, which every frame is placed from.
  centre: { width: 0, height: '100%' },
  tile: {
    position: 'absolute',
    overflow: 'hidden',
    borderRadius: RADII.card,
    backgroundColor: COLOURS.black,
  },
  middle: {
    ...FILM_STRIP.middle,
    top: 0,
    borderWidth: FILM_STRIP.edge,
    borderColor: COLOURS.onPicture,
  },
  side: { ...FILM_STRIP.side, top: (FILM_STRIP.middle.height - FILM_STRIP.side.height) / 2 },
})
