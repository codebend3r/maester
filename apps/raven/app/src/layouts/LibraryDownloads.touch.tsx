import { wordPart } from '@raven/core'
import { type ComponentRef, type ComponentType, useRef } from 'react'
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native'

import { DOWNLOAD_COPY } from '@/downloads/copy'
import { FINISHED_KINDS, type FinishedRow } from '@/downloads/downloadsPage'
import { Chip } from '@/layouts/Chip.touch'
import {
  GroupArt,
  IconPress,
  UnderwayEntry,
  openHeldSheet,
  underwayHeightOf,
} from '@/layouts/DownloadRows.touch'
import type { LibraryDownloadsListProps, ShownGroup } from '@/layouts/downloadsKit'
import { TouchFactChips, chipWordsOf } from '@/layouts/FactChips'
import { IconPlate } from '@/layouts/MusicParts.touch'
import { Text, TEXT_VARIANTS } from '@/layouts/Text'
import { LINE_RATIO } from '@/layouts/textHeights'
import { isTabletClass } from '@/layouts/screenSizes'
import { useScreenClass } from '@/layouts/useScreenClass'
import { OPACITIES, SIZES } from '@/theme/appTheme'
import { APP_ICONS } from '@/theme/icons'
import { themedStyles } from '@/theme/useTheme'

/**
 * How a card stands: a phone's keeps a file's Play and Delete behind one More button, and a
 * tablet's has the room to stand them as buttons.
 */
const CARD_LOOKS = { phone: 'phone', tablet: 'tablet' } as const

type CardLook = (typeof CARD_LOOKS)[keyof typeof CARD_LOOKS]

// How wide a title's poster or cover stands on each.
const ART_WIDTHS = {
  [CARD_LOOKS.phone]: SIZES.fieldHeight * 1.25,
  [CARD_LOOKS.tablet]: SIZES.fieldHeight * 1.75,
} as const satisfies Record<CardLook, number>

// The room a file's place keeps, so the names under each other line up.
const PLACE_WIDTH = SIZES.fieldHeight * 1.25

// What can be done with a file, or with a whole title: what each is called, and its Play and Delete.
type ToolsProps = {
  title: string
  onPlay: () => void
  onDelete: () => void
}

// Play and Delete behind one button a finger wide.
const MoreButton = (tools: ToolsProps) => {
  const anchor = useRef<ComponentRef<typeof View>>(null)
  return (
    <IconPress
      ref={anchor}
      icon={APP_ICONS.more}
      label={DOWNLOAD_COPY.moreOf(tools.title)}
      onPress={() => openHeldSheet({ ...tools, anchor })}
    />
  )
}

type FileWordsProps = { row: FinishedRow }

// A file's line: its place, its name and its size.
const FileWords = ({ row }: FileWordsProps) => {
  const styles = useStyles()
  return (
    <>
      <Text numberOfLines={1} style={[styles.figures, styles.place]}>
        {row.place}
      </Text>
      <Text numberOfLines={1} style={styles.fileName}>
        {row.title}
      </Text>
      <Text numberOfLines={1} style={styles.figures}>
        {row.size}
      </Text>
    </>
  )
}

type FileRowProps = ToolsProps & { row: FinishedRow }

// A phone's file: pressed to play, held or by its More button for Play and Delete.
const PhoneFileRow = ({ row, ...tools }: FileRowProps) => {
  const styles = useStyles()
  const anchor = useRef<ComponentRef<typeof View>>(null)
  return (
    <View style={styles.file}>
      <Pressable
        ref={anchor}
        accessibilityLabel={DOWNLOAD_COPY.playTitle(row.title)}
        accessibilityRole="button"
        onLongPress={() => openHeldSheet({ ...tools, anchor })}
        onPress={tools.onPlay}
        style={({ pressed }) => [styles.fileWords, pressed && styles.pressed]}
      >
        <FileWords row={row} />
      </Pressable>
      <MoreButton {...tools} />
    </View>
  )
}

// A tablet's file: its Play and its Delete as buttons.
const TabletFileRow = ({ row, title, onPlay, onDelete }: FileRowProps) => {
  const styles = useStyles()
  return (
    <View style={styles.file}>
      <View style={styles.fileWords}>
        <FileWords row={row} />
      </View>
      <IconPress icon={APP_ICONS.play} label={DOWNLOAD_COPY.playTitle(title)} onPress={onPlay} />
      <IconPress
        icon={APP_ICONS.trash}
        label={DOWNLOAD_COPY.deleteTitle(title)}
        onPress={onDelete}
      />
    </View>
  )
}

const FILE_ROWS = {
  [CARD_LOOKS.phone]: PhoneFileRow,
  [CARD_LOOKS.tablet]: TabletFileRow,
} as const satisfies Record<CardLook, ComponentType<FileRowProps>>

type TitleToolsProps = ToolsProps & {
  // Whether its files stand under it, each with a Delete of its own.
  hasFiles: boolean
}

// A phone's Play for the whole title, round, and for a title with no files under it, its More.
const PhoneTitleTools = ({ hasFiles, ...tools }: TitleToolsProps) => (
  <>
    <IconPlate
      icon={APP_ICONS.play}
      isOn
      label={DOWNLOAD_COPY.playTitle(tools.title)}
      onPress={tools.onPlay}
    />
    {!hasFiles && <MoreButton {...tools} />}
  </>
)

// A tablet's Play for the whole title, with its word, and for a title with no files under it, its Delete.
const TabletTitleTools = ({ hasFiles, title, onPlay, onDelete }: TitleToolsProps) => (
  <>
    <Chip
      icon={APP_ICONS.play}
      isOn
      label={DOWNLOAD_COPY.playTitle(title)}
      onPress={onPlay}
      text={DOWNLOAD_COPY.play}
    />
    {!hasFiles && (
      <IconPress
        icon={APP_ICONS.trash}
        label={DOWNLOAD_COPY.deleteTitle(title)}
        onPress={onDelete}
      />
    )}
  </>
)

const TITLE_TOOLS = {
  [CARD_LOOKS.phone]: PhoneTitleTools,
  [CARD_LOOKS.tablet]: TabletTitleTools,
} as const satisfies Record<CardLook, ComponentType<TitleToolsProps>>

// A season's and an album's files are listed under it, however few; a movie is its one file.
const listsFiles = (group: ShownGroup): boolean =>
  group.kind === FINISHED_KINDS.music || group.season !== null || group.rows.length > 1

type TitleCardProps = Pick<
  LibraryDownloadsListProps,
  'onPlay' | 'onPlayGroup' | 'onDelete' | 'onDeleteGroup'
> & { group: ShownGroup; look: CardLook }

/**
 * A season, a movie, an album or a playlist on the device: its picture, its name over what of it is
 * here and the resolution its files share, and Play, then a line for each of its files. Held, it
 * offers Play and Delete for all of it, as Downloads does.
 */
const TitleCard = ({
  group,
  look,
  onPlay,
  onPlayGroup,
  onDelete,
  onDeleteGroup,
}: TitleCardProps) => {
  const styles = useStyles()
  const anchor = useRef<ComponentRef<typeof View>>(null)
  const hasFiles = listsFiles(group)
  const FileRow = FILE_ROWS[look]
  const TitleTools = TITLE_TOOLS[look]
  const tools: ToolsProps = {
    title: group.title,
    onPlay: () => onPlayGroup(group),
    onDelete: () => onDeleteGroup(group),
  }
  const chips = group.resolution === null ? [] : [wordPart(group.resolution)]
  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <Pressable
          ref={anchor}
          accessibilityLabel={group.title}
          accessibilityRole="button"
          accessibilityValue={{ text: [group.line, chipWordsOf(chips)].filter(Boolean).join(', ') }}
          onLongPress={() => openHeldSheet({ ...tools, anchor })}
          onPress={tools.onPlay}
          style={({ pressed }) => [styles.title, pressed && styles.pressed]}
        >
          <GroupArt
            art={group.art}
            isMusic={group.kind === FINISHED_KINDS.music}
            name={group.name}
            width={ART_WIDTHS[look]}
          />
          <View style={styles.titleWords}>
            <Text numberOfLines={2} variant={TEXT_VARIANTS.display} style={styles.name}>
              {group.name}
            </Text>
            <Text style={styles.line}>
              {[group.season, group.line]
                .filter((part) => part !== null)
                .join(DOWNLOAD_COPY.separator)}
            </Text>
            {chips.length > 0 && <TouchFactChips isInControl parts={chips} />}
          </View>
        </Pressable>
        <TitleTools {...tools} hasFiles={hasFiles} />
      </View>
      {hasFiles &&
        group.rows.map((row) => (
          <FileRow
            key={row.key}
            onDelete={() => onDelete(row)}
            onPlay={() => onPlay({ group, row })}
            row={row}
            title={row.title}
          />
        ))}
    </View>
  )
}

/**
 * A library's downloads under the thumb: a card for each on its way or failed, as Downloads
 * draws them, then one for each season, movie, album or playlist on the device.
 */
export const LibraryDownloadsList = ({
  underway,
  finished,
  onCancel,
  onRetry,
  ...handlers
}: LibraryDownloadsListProps) => {
  const styles = useStyles()
  const { fontScale } = useWindowDimensions()
  const look = isTabletClass(useScreenClass()) ? CARD_LOOKS.tablet : CARD_LOOKS.phone
  const underwayHeight = underwayHeightOf(fontScale)
  return (
    <View style={styles.list}>
      {underway.map((row) => (
        <UnderwayEntry
          key={row.key}
          height={underwayHeight}
          onCancel={onCancel}
          onRetry={onRetry}
          row={row}
        />
      ))}
      {finished.map((group) => (
        <TitleCard key={group.key} {...handlers} group={group} look={look} />
      ))}
    </View>
  )
}

const useStyles = themedStyles((colours) =>
  StyleSheet.create({
    list: { gap: SIZES.space3 },
    card: {
      borderRadius: SIZES.radiusLg,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colours.line,
      backgroundColor: colours.raised,
      overflow: 'hidden',
    },
    head: { flexDirection: 'row', alignItems: 'center', gap: SIZES.space2, padding: SIZES.space3 },
    title: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: SIZES.space3 },
    titleWords: { flex: 1, gap: SIZES.space1 },
    name: { color: colours.text, fontSize: SIZES.textLg, lineHeight: SIZES.textLg * LINE_RATIO },
    line: { color: colours.muted, fontSize: SIZES.textSm, lineHeight: SIZES.textSm * LINE_RATIO },
    file: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingLeft: SIZES.space3,
      paddingRight: SIZES.space1,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colours.line,
    },
    fileWords: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      gap: SIZES.space2,
      minHeight: SIZES.fieldHeight,
      paddingVertical: SIZES.space1,
    },
    place: { minWidth: PLACE_WIDTH },
    fileName: { flex: 1, color: colours.text, fontSize: SIZES.text },
    figures: { color: colours.muted, fontSize: SIZES.textSm, fontVariant: ['tabular-nums'] },
    pressed: { opacity: OPACITIES.pressed },
  }),
)
