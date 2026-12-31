import { STREAMING_COPY } from '@raven/core'
import type { ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'

import { Photo } from '@/layouts/Artwork'
import type { ShownStream, StopFailure } from '@/layouts/streamsKit'
import { Text, TEXT_VARIANTS } from '@/layouts/Text'
import type { Sizes } from '@/theme/appTheme'
import { themedStyles } from '@/theme/useTheme'

// Where a card keeps its Stop: beside the words, or at the right of its last line on a phone.
export const STOP_PLACES = { beside: 'beside', foot: 'foot' } as const
type StopPlace = (typeof STOP_PLACES)[keyof typeof STOP_PLACES]

// A card's lengths: the shared scale's, and its picture's own.
type StreamScale = { sizes: Sizes; picture: { width: number; height: number } }

type StreamFaceProps = {
  stream: ShownStream
  scale: StreamScale
  width: number
  stopPlace: StopPlace
  // The last Stop that did not take, said on the stream it was for.
  failure: StopFailure | null
  // The platform's own Stop.
  stop: ReactNode
}

/**
 * One stream as every device draws it: what plays, by its picture, its title and where it is in
 * its show; who watches it on what; how far along it is; how it is sent; and Stop.
 */
export const StreamFace = ({
  stream,
  scale: { sizes, picture },
  width,
  stopPlace,
  failure,
  stop,
}: StreamFaceProps) => {
  const styles = useStyles()
  const quiet = [styles.quiet, { fontSize: sizes.textSm }]
  return (
    <View
      style={[
        styles.card,
        { width, gap: sizes.space3, padding: sizes.space3, borderRadius: sizes.radiusLg },
      ]}
    >
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={[styles.picture, picture, { borderRadius: sizes.radius }]}
      >
        {stream.picture !== null && (
          <Photo
            drawnWidth={picture.width}
            picture={stream.picture}
            style={StyleSheet.absoluteFill}
          />
        )}
      </View>
      <View style={[styles.words, { gap: sizes.space1 }]}>
        <Text
          variant={TEXT_VARIANTS.display}
          numberOfLines={1}
          style={[styles.text, { fontSize: sizes.textLg }]}
        >
          {stream.title}
        </Text>
        {stream.place !== null && (
          <Text numberOfLines={1} style={quiet}>
            {stream.place}
          </Text>
        )}
        <Text numberOfLines={2} style={[styles.text, { fontSize: sizes.text }]}>
          {stream.watcher}
        </Text>
        <View style={[styles.track, { height: sizes.space0, borderRadius: sizes.space0 }]}>
          <View style={[styles.played, { width: `${stream.share * 100}%` }]} />
        </View>
        <View style={[styles.foot, { gap: sizes.space1 }]}>
          <View style={[styles.tags, { gap: sizes.space1 }]}>
            {stream.tags.map((tag) => (
              <View
                key={tag}
                style={[
                  styles.tag,
                  { paddingHorizontal: sizes.space1, borderRadius: sizes.radiusSm },
                ]}
              >
                <Text style={[styles.tagWords, { fontSize: sizes.textXs }]}>{tag}</Text>
              </View>
            ))}
          </View>
          {stopPlace === STOP_PLACES.foot && stop}
        </View>
        {failure !== null && failure.id === stream.id && (
          <Text style={quiet}>{STREAMING_COPY.couldNotStop(failure.message)}</Text>
        )}
      </View>
      {stopPlace === STOP_PLACES.beside && stop}
    </View>
  )
}

const useStyles = themedStyles((colours) =>
  StyleSheet.create({
    card: {
      flexDirection: 'row',
      alignItems: 'center',
      borderWidth: 1,
      borderColor: colours.line,
      backgroundColor: colours.raised,
    },
    picture: { flexShrink: 0, overflow: 'hidden', backgroundColor: colours.quiet },
    words: { flex: 1 },
    text: { color: colours.text },
    quiet: { color: colours.muted },
    track: { overflow: 'hidden', backgroundColor: colours.track },
    played: { height: '100%', backgroundColor: colours.played },
    foot: { flexDirection: 'row', alignItems: 'center' },
    tags: { flex: 1, flexDirection: 'row', flexWrap: 'wrap' },
    tag: { backgroundColor: colours.quiet },
    tagWords: { color: colours.soft },
  }),
)
