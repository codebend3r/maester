import { ITEM_IMAGE_KINDS, type ItemDetails, type MediaItem, primaryVersion } from '@raven/core'
import { useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'

import { ServerImage } from '@/components/ServerImage'
import { VEGA_COPY } from '@/copy'
import { progressIn } from '@/item/underWay'
import { api } from '@/server/server'
import { CHECK, COLOURS, FONT_SIZES, PAGE_PICTURES, PICTURE_BAR, RADII } from '@/theme/tokens'

type PageSize = (typeof PAGE_PICTURES)[keyof typeof PAGE_PICTURES]

type MarkedPictureProps = {
  // The picture's address; null draws bare moss.
  picture: string | null
  size: PageSize
  // The file Play starts, whose spot and watched mark the picture wears; undefined with none.
  media: MediaItem | undefined
}

/**
 * The picture beside a title, with the marks of the file its page plays: a progress line along
 * its foot while that is under way, and a check in its top corner once it is watched. A picture
 * that fails to load gives way to bare moss.
 */
const MarkedPicture = ({ picture, size, media }: MarkedPictureProps) => {
  const [hasFailed, setHasFailed] = useState(false)
  const shown = hasFailed ? null : picture
  const progress = progressIn(media)
  return (
    <View style={[styles.frame, size]}>
      {shown !== null && (
        <ServerImage
          drawnWidth={size.width}
          uri={shown}
          style={styles.picture}
          onError={() => setHasFailed(true)}
        />
      )}
      {progress !== null && (
        <View
          style={styles.track}
          accessible
          accessibilityLabel={VEGA_COPY.marks.underWaySaid(Math.round(progress * 100))}
        >
          <View style={[styles.fill, { width: `${progress * 100}%` }]} />
        </View>
      )}
      {(media?.watched ?? false) && (
        <View style={styles.check}>
          <Text style={styles.tick}>{VEGA_COPY.marks.tick}</Text>
        </View>
      )}
    </View>
  )
}

type TitlePictureProps = { item: ItemDetails }

// An episode's still: TMDB's or the one beside the file, else a frame of the file.
export const EpisodeStill = ({ item }: TitlePictureProps) => {
  const media = primaryVersion(item.versions)
  const still =
    api.itemImageUrl({
      id: item.id,
      kind: ITEM_IMAGE_KINDS.still,
      version: item.backdropVersion,
    }) ?? (media === undefined ? null : api.thumbnailUrl(media))
  return <MarkedPicture picture={still} size={PAGE_PICTURES.still} media={media} />
}

// A film's poster.
export const FilmPoster = ({ item }: TitlePictureProps) => (
  <MarkedPicture
    picture={api.itemImageUrl({
      id: item.id,
      kind: ITEM_IMAGE_KINDS.poster,
      version: item.posterVersion,
    })}
    size={PAGE_PICTURES.poster}
    media={primaryVersion(item.versions)}
  />
)

const styles = StyleSheet.create({
  frame: { borderRadius: RADII.panel, backgroundColor: COLOURS.moss, overflow: 'hidden' },
  picture: { width: '100%', height: '100%' },
  track: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: PICTURE_BAR,
    backgroundColor: COLOURS.track,
  },
  fill: { height: PICTURE_BAR, backgroundColor: COLOURS.leafBright },
  check: {
    position: 'absolute',
    top: CHECK.inset,
    right: CHECK.inset,
    width: CHECK.size,
    height: CHECK.size,
    borderRadius: RADII.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLOURS.leaf,
  },
  tick: { color: COLOURS.onLeaf, fontSize: FONT_SIZES.body, fontWeight: 'bold' },
})
