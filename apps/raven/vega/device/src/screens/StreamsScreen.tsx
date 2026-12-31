import { STREAMING_COPY, type StreamCard, streamCardsOf, streamsLineOf } from '@raven/core'
import { useState } from 'react'
import { ScrollView, StyleSheet, Text, View } from 'react-native'

import { ActionButton } from '@/components/ActionButton'
import { QueryBody } from '@/components/QueryBody'
import { ServerImage } from '@/components/ServerImage'
import { Message } from '@/components/StatusViews'
import { useLiveStreams, useStopStream } from '@/queries/queries'
import { posterOf } from '@/screens/cards'
import { api } from '@/server/server'
import { COLOURS, FONT_SIZES, PANEL, PICTURE_BAR, RADII, SPACE, STREAMING } from '@/theme/tokens'

type StreamPictureProps = { card: StreamCard }

// What a stream plays, by its poster, else a frame of the file; bare moss when neither loads.
const StreamPicture = ({ card }: StreamPictureProps) => {
  const [hasFailed, setHasFailed] = useState(false)
  const picture = posterOf(card.media.item) ?? api.thumbnailUrl(card.media)
  return (
    <View style={styles.picture}>
      {picture !== null && !hasFailed && (
        <ServerImage
          drawnWidth={STREAMING.picture.width}
          uri={picture}
          style={styles.image}
          onError={() => setHasFailed(true)}
        />
      )}
    </View>
  )
}

type StreamCardViewProps = { card: StreamCard; isFirst: boolean }

// One stream: what plays, who watches it on what, how far along it is, how it is sent, and Stop.
const StreamCardView = ({ card, isFirst }: StreamCardViewProps) => {
  const stop = useStopStream()
  return (
    <View style={styles.card}>
      <StreamPicture card={card} />
      <View style={styles.words}>
        <Text numberOfLines={1} style={styles.name}>
          {card.title}
        </Text>
        {card.place !== null && (
          <Text numberOfLines={1} style={styles.quiet}>
            {card.place}
          </Text>
        )}
        <Text numberOfLines={1} style={styles.watcher}>
          {card.watcher}
        </Text>
        <View style={styles.track}>
          <View style={[styles.fill, { width: `${card.share * 100}%` }]} />
        </View>
        <View style={styles.tags}>
          {card.tags.map((tag) => (
            <Text key={tag} style={styles.tag}>
              {tag}
            </Text>
          ))}
        </View>
        {stop.isError && (
          <Text style={styles.quiet}>{STREAMING_COPY.couldNotStop(stop.error.message)}</Text>
        )}
      </View>
      <ActionButton
        label={STREAMING_COPY.stop}
        accessibilityLabel={card.stopLabel}
        onPress={() => stop.mutate(card.id)}
        isDisabled={stop.isPending}
        hasTVPreferredFocus={isFirst}
      />
    </View>
  )
}

/**
 * Streams, the owner's: everything the server is sending now, two cards to a row, the videos
 * being watched before the downloads, read again every couple of seconds. The line under the
 * title counts the people, as the pill and the button on Home do, and goes when none stream.
 */
export const StreamsScreen = () => {
  const streams = useLiveStreams()
  const list = streams.data ?? []
  const cards = streamCardsOf(list)
  const line = streamsLineOf(list)
  return (
    <ScrollView contentContainerStyle={styles.page}>
      <View style={styles.header}>
        <Text accessibilityRole="header" style={styles.title}>
          {STREAMING_COPY.title}
        </Text>
        {line !== null && <Text style={styles.line}>{line}</Text>}
      </View>
      <QueryBody query={streams}>
        {cards.length === 0 && <Message message={STREAMING_COPY.nobodyStreaming} />}
        {cards.length > 0 && (
          <View style={styles.cards}>
            {cards.map((card, index) => (
              <StreamCardView key={card.id} card={card} isFirst={index === 0} />
            ))}
          </View>
        )}
      </QueryBody>
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  page: { gap: SPACE.large, padding: SPACE.edge },
  header: { gap: SPACE.small },
  title: { color: COLOURS.bark, fontSize: FONT_SIZES.hero },
  line: { color: COLOURS.lichen, fontSize: FONT_SIZES.body },
  cards: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACE.large },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.large,
    width: STREAMING.card,
    padding: SPACE.large,
    borderRadius: RADII.panel,
    borderWidth: PANEL.frame,
    borderColor: COLOURS.line,
    backgroundColor: COLOURS.canopy,
  },
  picture: {
    ...STREAMING.picture,
    borderRadius: RADII.card,
    backgroundColor: COLOURS.moss,
    overflow: 'hidden',
  },
  image: { width: '100%', height: '100%' },
  words: { flex: 1, gap: SPACE.small },
  name: { color: COLOURS.bark, fontSize: FONT_SIZES.title },
  quiet: { color: COLOURS.lichen, fontSize: FONT_SIZES.body },
  watcher: { color: COLOURS.bark, fontSize: FONT_SIZES.body },
  track: {
    height: PICTURE_BAR,
    borderRadius: RADII.pill,
    backgroundColor: COLOURS.track,
    overflow: 'hidden',
  },
  fill: { height: PICTURE_BAR, backgroundColor: COLOURS.leafBright },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACE.small },
  tag: {
    paddingVertical: SPACE.small,
    paddingHorizontal: SPACE.medium,
    borderRadius: RADII.card,
    backgroundColor: COLOURS.moss,
    color: COLOURS.bark,
    fontSize: FONT_SIZES.small,
    overflow: 'hidden',
  },
})
