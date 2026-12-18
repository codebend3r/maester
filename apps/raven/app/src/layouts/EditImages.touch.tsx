import type { ChoosableImageKind } from '@raven/core'
import type { ComponentType } from 'react'
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { Chip } from '@/layouts/Chip.touch'
import {
  EDIT_IMAGES_COPY,
  EDIT_IMAGES_TEST_IDS,
  type EditImagesProps,
  type ImageKindRow,
  type ImageOptionCard,
  type ImagesKit,
} from '@/layouts/imagesKit'
import { OptionPicture } from '@/layouts/OptionPicture'
import { isTabletClass } from '@/layouts/screenSizes'
import { HomeScrollView } from '@/layouts/ScrollHome.touch'
import { Text, TEXT_VARIANTS } from '@/layouts/Text'
import { TouchNav } from '@/layouts/TouchNav'
import { useScreenClass } from '@/layouts/useScreenClass'
import { OPACITIES, SIZES } from '@/theme/appTheme'
import { APP_ICONS } from '@/theme/icons'
import { themedStyles } from '@/theme/useTheme'

// How many options stand in a row, by kind: posters are narrow, backdrops and logos wide.
const PHONE_COLUMNS = { poster: 3, backdrop: 2, logo: 2 } as const satisfies Record<
  ChoosableImageKind,
  number
>
const TABLET_COLUMNS = { poster: 5, backdrop: 3, logo: 3 } as const satisfies Record<
  ChoosableImageKind,
  number
>

// The one in use, drawn large over the grid on a phone: this share of the page's width.
const IN_USE_SHARE = { poster: 0.5, backdrop: 1, logo: 1 } as const satisfies Record<
  ChoosableImageKind,
  number
>

// An iPad's tabs down the left, as wide as a cover.
const RAIL_WIDTH = SIZES.cover

type ColumnsOf = Record<ChoosableImageKind, number>

type OptionButtonProps = {
  kind: ChoosableImageKind
  card: ImageOptionCard
  width: number
  isBusy: boolean
}

// One option to choose: its picture, ticked while in use, and its facts under it; a tap uses it.
const OptionButton = ({ kind, card, width, isBusy }: OptionButtonProps) => {
  const styles = useStyles()
  const isDisabled = isBusy || card.isCurrent
  return (
    <Pressable
      accessibilityLabel={card.label}
      accessibilityRole="button"
      accessibilityState={{ selected: card.isCurrent, disabled: isDisabled }}
      disabled={isDisabled}
      onPress={card.onPress}
      style={({ pressed }) => [styles.option, { width }, pressed && styles.pressed]}
      testID={EDIT_IMAGES_TEST_IDS.option}
    >
      <OptionPicture
        isCurrent={card.isCurrent}
        kind={kind}
        markSize={SIZES.text}
        picture={card.picture}
        radius={SIZES.radius}
        width={width}
      />
      <Text numberOfLines={2} style={styles.facts}>
        {card.facts}
      </Text>
    </Pressable>
  )
}

type OptionGridProps = {
  row: ImageKindRow
  columns: ColumnsOf
  // The width the grid has to fill.
  room: number
  isBusy: boolean
}

// A kind's options in rows that fill the room they are given.
const OptionGrid = ({ row, columns, room, isBusy }: OptionGridProps) => {
  const styles = useStyles()
  const count = columns[row.kind]
  const width = (room - SIZES.space3 * (count - 1)) / count
  return (
    <View style={styles.grid}>
      {row.options.map((card) => (
        <OptionButton key={card.key} card={card} isBusy={isBusy} kind={row.kind} width={width} />
      ))}
    </View>
  )
}

type InUseProps = { row: ImageKindRow; room: number }

// The one the library shows now, large, with "In use" and its facts under it.
const InUse = ({ row, room }: InUseProps) => {
  const styles = useStyles()
  const inUse = row.inUse
  return (
    inUse !== null && (
      <View style={styles.inUse} testID={EDIT_IMAGES_TEST_IDS.inUse}>
        <OptionPicture
          isCurrent
          kind={row.kind}
          markSize={SIZES.textLg}
          picture={inUse.picture}
          radius={SIZES.radiusLg}
          width={room * IN_USE_SHARE[row.kind]}
        />
        <View style={styles.inUseWords}>
          <Text style={styles.eyebrow}>{EDIT_IMAGES_COPY.inUse}</Text>
          <Text style={styles.line}>{inUse.facts}</Text>
        </View>
      </View>
    )
  )
}

type KindTabsProps = Pick<EditImagesProps, 'rows' | 'chosen' | 'onChoose'>

// A phone's tabs: a chip a kind, its count beside its name, the one shown filled.
const KindChips = ({ rows, chosen, onChoose }: KindTabsProps) => {
  const styles = useStyles()
  return (
    <View accessibilityRole="tablist" style={styles.chips}>
      {rows.map((row) => (
        <Chip
          key={row.kind}
          icon={APP_ICONS.image}
          isOn={row.kind === chosen}
          label={EDIT_IMAGES_COPY.tab({ name: row.name, count: row.options.length })}
          onPress={() => onChoose(row.kind)}
          text={EDIT_IMAGES_COPY.tab({ name: row.name, count: row.options.length })}
        />
      ))}
    </View>
  )
}

// A tablet's tabs, down the left: the one in use as its mark, its name and how many there are.
const KindRail = ({ rows, chosen, onChoose }: KindTabsProps) => {
  const styles = useStyles()
  return (
    <View accessibilityRole="tablist" style={styles.rail}>
      {rows.map((row) => (
        <Pressable
          key={row.kind}
          accessibilityLabel={EDIT_IMAGES_COPY.tab({ name: row.name, count: row.options.length })}
          accessibilityRole="tab"
          accessibilityState={{ selected: row.kind === chosen }}
          onPress={() => onChoose(row.kind)}
          style={({ pressed }) => [
            styles.railTab,
            row.kind === chosen && styles.railTabOn,
            pressed && styles.pressed,
          ]}
        >
          <View style={styles.railMark}>
            {row.inUse !== null && (
              <OptionPicture
                isCurrent={false}
                kind={row.kind}
                markSize={SIZES.textXs}
                picture={row.inUse.picture}
                radius={SIZES.radiusSm}
                width={SIZES.controlLarge}
              />
            )}
          </View>
          <View style={styles.railWords}>
            <Text style={styles.railName}>{row.name}</Text>
            <Text style={styles.line}>{EDIT_IMAGES_COPY.toChooseCount(row.options.length)}</Text>
          </View>
        </Pressable>
      ))}
    </View>
  )
}

type ChosenKindProps = {
  row: ImageKindRow
  room: number
  isBusy: boolean
}

// A phone's chosen kind: the one in use, the line under it, then every option.
const PhoneKind = ({ row, room, isBusy }: ChosenKindProps) => {
  const styles = useStyles()
  return (
    <View style={styles.kind}>
      <InUse room={room} row={row} />
      <Text style={styles.line}>
        {row.options.length === 0
          ? EDIT_IMAGES_COPY.noOptions(row.name)
          : EDIT_IMAGES_COPY.toChoose(row.options.length)}
      </Text>
      <OptionGrid columns={PHONE_COLUMNS} isBusy={isBusy} room={room} row={row} />
    </View>
  )
}

// A tablet's chosen kind: its heading and count over a wider grid.
const TabletKind = ({ row, room, isBusy }: ChosenKindProps) => {
  const styles = useStyles()
  return (
    <View style={styles.kind}>
      <View style={styles.kindHeading}>
        <Text variant={TEXT_VARIANTS.display} accessibilityRole="header" style={styles.heading}>
          {row.heading}
        </Text>
        <Text style={styles.line}>
          {row.options.length === 0
            ? EDIT_IMAGES_COPY.noOptions(row.name)
            : EDIT_IMAGES_COPY.toChooseWide(row.options.length)}
        </Text>
      </View>
      <OptionGrid columns={TABLET_COLUMNS} isBusy={isBusy} room={room} row={row} />
    </View>
  )
}

type BodyProps = EditImagesProps & {
  row: ImageKindRow | null
  // The page's width inside its padding.
  room: number
}

// A phone's body: the tabs as chips over the chosen kind.
const PhoneBody = ({ rows, chosen, onChoose, row, room, isBusy }: BodyProps) => {
  const styles = useStyles()
  return (
    <View style={styles.body}>
      {rows.length > 1 && <KindChips chosen={chosen} onChoose={onChoose} rows={rows} />}
      {row !== null && <PhoneKind isBusy={isBusy} room={room} row={row} />}
    </View>
  )
}

// A tablet's body: the tabs down the left, the chosen kind beside them.
const TabletBody = ({ rows, chosen, onChoose, row, room, isBusy }: BodyProps) => {
  const styles = useStyles()
  return (
    <View style={styles.sideBySide}>
      <KindRail chosen={chosen} onChoose={onChoose} rows={rows} />
      <View style={styles.main}>
        <Text style={styles.line}>{EDIT_IMAGES_COPY.ownPictures}</Text>
        {row !== null && (
          <TabletKind isBusy={isBusy} room={room - RAIL_WIDTH - SIZES.space5} row={row} />
        )}
      </View>
    </View>
  )
}

// A phone's body or a tablet's, by the window's class.
const BODY_KINDS = { phone: 'phone', tablet: 'tablet' } as const

type BodyKind = (typeof BODY_KINDS)[keyof typeof BODY_KINDS]

const BODIES = {
  [BODY_KINDS.phone]: PhoneBody,
  [BODY_KINDS.tablet]: TabletBody,
} as const satisfies Record<BodyKind, ComponentType<BodyProps>>

/**
 * Edit images under the thumb, a sheet of its own: the title over its kinds of picture, the one
 * in use large, then every option to tap, which uses it at once. A phone switches kinds with
 * chips; an iPad lists them down the left beside a wider grid.
 */
const EditImagesLayout = (props: EditImagesProps) => {
  const { subtitle, rows, chosen, libraryPicker, notes, isLoading, error, onDone } = props
  const insets = useSafeAreaInsets()
  const { width } = useWindowDimensions()
  const room = width - insets.left - insets.right - SIZES.space3 * 2
  const styles = useStyles()
  const Body = BODIES[isTabletClass(useScreenClass()) ? BODY_KINDS.tablet : BODY_KINDS.phone]
  const row = rows.find((each) => each.kind === chosen) ?? rows.at(0) ?? null
  return (
    <HomeScrollView
      contentContainerStyle={[
        styles.page,
        {
          paddingTop: insets.top + SIZES.space2,
          paddingBottom: insets.bottom + SIZES.space5,
          paddingLeft: insets.left + SIZES.space3,
          paddingRight: insets.right + SIZES.space3,
        },
      ]}
      style={styles.ground}
    >
      <TouchNav onBack={onDone} />
      <View style={styles.header}>
        <View style={styles.titles}>
          <Text variant={TEXT_VARIANTS.display} accessibilityRole="header" style={styles.title}>
            {EDIT_IMAGES_COPY.title}
          </Text>
          <Text style={styles.line}>{subtitle}</Text>
        </View>
        <Chip
          icon={APP_ICONS.check}
          label={EDIT_IMAGES_COPY.done}
          onPress={onDone}
          text={EDIT_IMAGES_COPY.done}
        />
      </View>
      {libraryPicker}
      {notes.map((note) => (
        <Text key={note} style={styles.line}>
          {note}
        </Text>
      ))}
      {isLoading && <Text style={styles.line}>{EDIT_IMAGES_COPY.asking}</Text>}
      {error !== null && (
        <Text accessibilityRole="alert" style={styles.error}>
          {error}
        </Text>
      )}
      {rows.length > 0 && <Body {...props} room={room} row={row} />}
    </HomeScrollView>
  )
}

// Edit images on a phone or tablet.
export const touchImages: ImagesKit = { EditImagesLayout }

const useStyles = themedStyles((colours) =>
  StyleSheet.create({
    ground: { flex: 1, backgroundColor: colours.ground },
    page: { gap: SIZES.space4 },
    header: { flexDirection: 'row', alignItems: 'flex-start', gap: SIZES.space3 },
    titles: { flex: 1, gap: SIZES.space1 },
    title: { color: colours.text, fontSize: SIZES.textXl },
    heading: { color: colours.text, fontSize: SIZES.textLg },
    line: { color: colours.muted, fontSize: SIZES.textSm },
    error: { color: colours.error, fontSize: SIZES.textSm },
    eyebrow: { color: colours.text, fontSize: SIZES.text },
    body: { gap: SIZES.space4 },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: SIZES.space2 },
    kind: { gap: SIZES.space3 },
    kindHeading: { gap: SIZES.space1 },
    inUse: { gap: SIZES.space2 },
    inUseWords: { gap: SIZES.space0 },
    grid: { flexDirection: 'row', flexWrap: 'wrap', gap: SIZES.space3 },
    option: { gap: SIZES.space1 },
    facts: { color: colours.muted, fontSize: SIZES.textXs },
    sideBySide: { flexDirection: 'row', gap: SIZES.space5 },
    rail: { width: RAIL_WIDTH, gap: SIZES.space2 },
    railTab: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SIZES.space3,
      padding: SIZES.space2,
      borderRadius: SIZES.radius,
    },
    railTabOn: { backgroundColor: colours.quiet },
    railMark: { width: SIZES.controlLarge, alignItems: 'center' },
    railWords: { flexShrink: 1, gap: SIZES.space0 },
    railName: { color: colours.text, fontSize: SIZES.text },
    main: { flex: 1, gap: SIZES.space4 },
    pressed: { opacity: OPACITIES.pressed },
  }),
)
