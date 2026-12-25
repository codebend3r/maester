import { type Chapter, formatDuration, chapterAt } from '@raven/core'
import { type ComponentRef, type ComponentType, useRef } from 'react'
import { Pressable, ScrollView, StyleSheet } from 'react-native'

import { Icon } from '@raven/native'
import { FocusBand } from '@/layouts/FocusBand'
import { useFocusOnMount } from '@/layouts/focus'
import { PLAYER_COPY } from '@/layouts/playerKit'
import { Text, TEXT_VARIANTS } from '@/layouts/Text'
import { LINE_RATIO } from '@/layouts/textHeights'
import { TV_SIZES, tvSize } from '@/theme/tvSizes'
import { pictureStyles, useTheme } from '@/theme/useTheme'
import { APP_ICONS } from '@/theme/icons'

// How wide a chapter's tile stands in the row.
const TILE_WIDTH = tvSize(320)

type ChapterNameOfProps = { chapter: Chapter; place: number }

// What a chapter is called: its own title, else its place, "Chapter 3".
const chapterNameOf = ({ chapter, place }: ChapterNameOfProps): string =>
  chapter.title ?? PLAYER_COPY.chapter(place + 1)

type ChapterTileProps = {
  chapter: Chapter
  place: number
  isCurrent: boolean
  onChoose: (start: number) => void
}

// One chapter: its place, its name and where it starts; the one playing takes the focus as the row opens.
const ChapterTile = ({ chapter, place, isCurrent, onChoose }: ChapterTileProps) => {
  const tile = useRef<ComponentRef<typeof Pressable>>(null)
  useFocusOnMount({ view: tile, isAsked: isCurrent })
  const styles = usePictureStyles()
  const name = chapterNameOf({ chapter, place })
  const at = formatDuration(chapter.start)
  return (
    <Pressable
      ref={tile}
      accessibilityLabel={PLAYER_COPY.chapterLabel({ name, at })}
      accessibilityRole="button"
      accessibilityState={{ selected: isCurrent }}
      onPress={() => onChoose(chapter.start)}
      style={({ focused }) => [styles.tile, isCurrent && styles.current, focused && styles.focused]}
    >
      <Text style={styles.place}>{String(place + 1)}</Text>
      <Text variant={TEXT_VARIANTS.display} numberOfLines={2} style={styles.name}>
        {name}
      </Text>
      <Text style={styles.at}>{at}</Text>
    </Pressable>
  )
}

type ChaptersBandProps = {
  chapters: readonly Chapter[]
  // Where the video is, so the chapter playing is marked and takes the focus as the row opens.
  position: number
  isOpen: boolean
  onOpen: () => void
  onChoose: (start: number) => void
}

type ChaptersViewProps = Omit<ChaptersBandProps, 'isOpen'>

// The chapters side by side, once the remote has reached them.
const ChaptersRow = ({ chapters, position, onChoose }: ChaptersViewProps) => {
  const styles = usePictureStyles()
  const current = chapterAt({ chapters, at: position })
  return (
    <ScrollView
      accessibilityLabel={PLAYER_COPY.chapters}
      contentContainerStyle={styles.row}
      horizontal
      showsHorizontalScrollIndicator={false}
    >
      {chapters.map((chapter, place) => (
        <ChapterTile
          key={`${chapter.start}`}
          chapter={chapter}
          isCurrent={place === (current ?? 0)}
          onChoose={onChoose}
          place={place}
        />
      ))}
    </ScrollView>
  )
}

// The slim strip that says they are there, and opens them as the remote lands on it.
const ChaptersStrip = ({ onOpen }: ChaptersViewProps) => {
  const styles = usePictureStyles()
  const text = useTheme((theme) => theme.overPicture.muted)
  return (
    <Pressable
      accessibilityLabel={PLAYER_COPY.chapters}
      accessibilityRole="button"
      onFocus={onOpen}
      onPress={onOpen}
      style={styles.strip}
    >
      <Icon colour={text} name={APP_ICONS.down} size={TV_SIZES.text} />
      <Text style={styles.stripLabel}>{PLAYER_COPY.chapters}</Text>
    </Pressable>
  )
}

const CHAPTERS_LOOKS = { open: 'open', folded: 'folded' } as const

type ChaptersLook = (typeof CHAPTERS_LOOKS)[keyof typeof CHAPTERS_LOOKS]

const CHAPTERS_VIEWS = {
  [CHAPTERS_LOOKS.open]: ChaptersRow,
  [CHAPTERS_LOOKS.folded]: ChaptersStrip,
} as const satisfies Record<ChaptersLook, ComponentType<ChaptersViewProps>>

/**
 * The chapters below the player's buttons on a TV. Folded, a slim Chapters strip, which Down from
 * the buttons reaches through the focus engine; reached, it opens into the row of chapters with
 * the remote on the one playing, left and right to move along them and select to jump there.
 * The controls draw it only for a file with chapters.
 */
export const ChaptersBand = ({ isOpen, ...view }: ChaptersBandProps) => {
  const ChaptersView = CHAPTERS_VIEWS[isOpen ? CHAPTERS_LOOKS.open : CHAPTERS_LOOKS.folded]
  return (
    <FocusBand>
      <ChaptersView {...view} />
    </FocusBand>
  )
}

const usePictureStyles = pictureStyles((colours) =>
  StyleSheet.create({
    row: { gap: TV_SIZES.space3, paddingVertical: TV_SIZES.space1 },
    tile: {
      width: TILE_WIDTH,
      gap: TV_SIZES.space1,
      padding: TV_SIZES.space3,
      borderRadius: TV_SIZES.radius,
      borderWidth: TV_SIZES.tvFocusRing,
      borderColor: 'transparent',
      backgroundColor: colours.raised,
    },
    current: { backgroundColor: colours.quiet },
    focused: { borderColor: colours.text },
    place: { color: colours.muted, fontSize: TV_SIZES.textSm, fontVariant: ['tabular-nums'] },
    name: {
      color: colours.text,
      fontSize: TV_SIZES.text,
      lineHeight: TV_SIZES.text * LINE_RATIO,
    },
    at: { color: colours.muted, fontSize: TV_SIZES.textSm, fontVariant: ['tabular-nums'] },
    strip: {
      flexDirection: 'row',
      alignItems: 'center',
      alignSelf: 'center',
      gap: TV_SIZES.space2,
      paddingHorizontal: TV_SIZES.space3,
      paddingVertical: TV_SIZES.space1,
      borderRadius: TV_SIZES.radiusPill,
    },
    stripLabel: { color: colours.muted, fontSize: TV_SIZES.textSm },
  }),
)
