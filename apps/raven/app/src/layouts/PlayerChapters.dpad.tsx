import { type Chapter, chapterAt, formatDuration } from '@raven/core'
import { type ComponentRef, useRef } from 'react'
import { Pressable, ScrollView, StyleSheet } from 'react-native'

import { FocusBand } from '@/layouts/FocusBand'
import { useFocusOnMount } from '@/layouts/focus'
import { foldLabelOf } from '@/layouts/gridKit'
import { type Focusable, PillButton } from '@/layouts/PlayerButtons.dpad'
import { PLAYER_COPY } from '@/layouts/playerKit'
import { Text, TEXT_VARIANTS } from '@/layouts/Text'
import { LINE_RATIO } from '@/layouts/textHeights'
import { CHIP_COLOURS } from '@/theme/appTheme'
import { APP_ICONS } from '@/theme/icons'
import { translucent } from '@/theme/translucent'
import { TV_SIZES, tvSize } from '@/theme/tvSizes'
import { pictureStyles } from '@/theme/useTheme'

// A chapter's cell in the strip: eight stand side by side on a screen, and more scroll.
const CELL_WIDTH = tvSize(220)
const CELL_HEIGHT = tvSize(64)
const NAME_TEXT = tvSize(18)
const AT_TEXT = tvSize(16)

// How strongly the cell of the chapter playing is lit under its words.
const CURRENT_ALPHA = 0.2

type ChapterNameOfProps = { chapter: Chapter; place: number }

// What a chapter is called: its own title, else its place, "Chapter 3".
const chapterNameOf = ({ chapter, place }: ChapterNameOfProps): string =>
  chapter.title ?? PLAYER_COPY.chapter(place + 1)

type ChaptersAtProps = {
  chapters: readonly Chapter[]
  // Where the video is, in seconds.
  position: number
}

// The place of the chapter playing, from 0; the first before any has begun.
const currentPlaceOf = ({ chapters, position }: ChaptersAtProps): number =>
  chapterAt({ chapters, at: position }) ?? 0

type ChapterCellProps = {
  chapter: Chapter
  place: number
  isCurrent: boolean
  onChoose: (start: number) => void
}

// One chapter: its name over where it starts; the one playing takes the focus as the strip opens.
const ChapterCell = ({ chapter, place, isCurrent, onChoose }: ChapterCellProps) => {
  const cell = useRef<ComponentRef<typeof Pressable>>(null)
  useFocusOnMount({ view: cell, isAsked: isCurrent })
  const styles = useStyles()
  const name = chapterNameOf({ chapter, place })
  const at = formatDuration(chapter.start)
  return (
    <Pressable
      ref={cell}
      accessibilityLabel={PLAYER_COPY.chapterLabel({ name, at })}
      accessibilityRole="button"
      accessibilityState={{ selected: isCurrent }}
      onPress={() => onChoose(chapter.start)}
      style={({ focused }) => [styles.cell, isCurrent && styles.current, focused && styles.focused]}
    >
      {({ focused }) => (
        <>
          <Text numberOfLines={1} style={[styles.name, focused && styles.ink]}>
            {name}
          </Text>
          <Text style={[styles.at, focused && styles.ink]} variant={TEXT_VARIANTS.display}>
            {at}
          </Text>
        </>
      )}
    </Pressable>
  )
}

type ChaptersButtonProps = ChaptersAtProps & {
  onOpen: () => void
  view: Focusable
}

// The chapters on the bar, saying which one plays, "2 of 3", and opening the strip of them.
export const ChaptersButton = ({ chapters, position, onOpen, view }: ChaptersButtonProps) => {
  const place = PLAYER_COPY.chapterPlace({
    place: currentPlaceOf({ chapters, position }) + 1,
    count: chapters.length,
  })
  return (
    <PillButton
      icon={APP_ICONS.list}
      label={foldLabelOf({ label: PLAYER_COPY.chapters, values: [place] })}
      onPress={onOpen}
      text={place}
      view={view}
    />
  )
}

type ChaptersStripProps = ChaptersAtProps & {
  onChoose: (start: number) => void
}

/**
 * The chapters over the d-pad player's bar, opened by their button there: a strip of them with
 * the remote on the one playing, left and right to move along and select to jump there. It folds
 * as the remote leaves it, or on Back.
 */
export const ChaptersStrip = ({ chapters, position, onChoose }: ChaptersStripProps) => {
  const styles = useStyles()
  const current = currentPlaceOf({ chapters, position })
  return (
    <FocusBand>
      <ScrollView
        accessibilityLabel={PLAYER_COPY.chapters}
        contentContainerStyle={styles.row}
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.strip}
      >
        {chapters.map((chapter, place) => (
          <ChapterCell
            key={`${chapter.start}`}
            chapter={chapter}
            isCurrent={place === current}
            onChoose={onChoose}
            place={place}
          />
        ))}
      </ScrollView>
    </FocusBand>
  )
}

const useStyles = pictureStyles((colours) =>
  StyleSheet.create({
    strip: { borderRadius: TV_SIZES.radius, backgroundColor: colours.ground },
    row: { gap: TV_SIZES.space0, padding: TV_SIZES.space0 },
    cell: {
      width: CELL_WIDTH,
      height: CELL_HEIGHT,
      justifyContent: 'center',
      paddingHorizontal: TV_SIZES.space2,
      borderRadius: TV_SIZES.radiusSm,
    },
    current: { backgroundColor: translucent({ colour: colours.text, alpha: CURRENT_ALPHA }) },
    focused: { backgroundColor: colours.text },
    name: {
      color: colours.text,
      fontSize: NAME_TEXT,
      lineHeight: NAME_TEXT * LINE_RATIO,
      fontWeight: '600',
    },
    at: {
      color: colours.muted,
      fontSize: AT_TEXT,
      lineHeight: AT_TEXT * LINE_RATIO,
      fontVariant: ['tabular-nums'],
    },
    ink: { color: CHIP_COLOURS.ink },
  }),
)
