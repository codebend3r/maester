import type { ChoosableImageKind } from '@raven/core'
import { type ComponentRef, useRef } from 'react'
import { Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native'

import { Photo } from '@/layouts/Artwork'
import { FocusBand } from '@/layouts/FocusBand'
import { HomePlate } from '@/layouts/HomePlate.focus'
import { useFocusOnMount, useOpeningFocus, useScreenFocusScope } from '@/layouts/focus'
import {
  EDIT_IMAGES_COPY,
  EDIT_IMAGES_TEST_IDS,
  type EditImagesProps,
  type ImageKindRow,
  type ImageOptionCard,
  type ImagesKit,
} from '@/layouts/imagesKit'
import { OptionPicture } from '@/layouts/OptionPicture'
import { Text, TEXT_VARIANTS } from '@/layouts/Text'
import { OPACITIES } from '@/theme/appTheme'
import { TV_GUTTER, TV_SIZES, tvSize } from '@/theme/tvSizes'
import { themedStyles } from '@/theme/useTheme'

// Each kind's card width on a 1920 point TV: a poster narrow, a backdrop and a logo's plate wide.
const CARD_WIDTHS = {
  poster: tvSize(200),
  backdrop: tvSize(400),
  logo: tvSize(400),
} as const satisfies Record<ChoosableImageKind, number>

// The backdrop in use, dimmed behind the page as an item page's is.
const BACKDROP_OPACITY = 0.3

type OptionCardProps = {
  kind: ChoosableImageKind
  card: ImageOptionCard
  isBusy: boolean
  // The card the remote opens the screen on: the poster in use, else the first poster.
  isOpener: boolean
}

// One option on a TV: its picture, ringed while the remote is on it, and its facts; select uses it.
const OptionCard = ({ kind, card, isBusy, isOpener }: OptionCardProps) => {
  const view = useRef<ComponentRef<typeof Pressable>>(null)
  const { isOpening, settle } = useOpeningFocus()
  const isAsked = isOpener && isOpening
  // On Android TV `hasTVPreferredFocus` alone asks before the card is in the window.
  useFocusOnMount({ view, isAsked })
  const styles = useStyles()
  return (
    <Pressable
      ref={view}
      accessibilityLabel={card.label}
      accessibilityRole="button"
      accessibilityState={{ selected: card.isCurrent, disabled: isBusy }}
      hasTVPreferredFocus={isAsked}
      onFocus={settle}
      onPress={isBusy || card.isCurrent ? undefined : card.onPress}
      style={({ focused }) => [
        styles.option,
        { width: CARD_WIDTHS[kind] + TV_SIZES.tvFocusRing * 2 },
        focused && styles.focused,
        isBusy && styles.busy,
      ]}
      testID={EDIT_IMAGES_TEST_IDS.option}
    >
      <OptionPicture
        isCurrent={card.isCurrent}
        kind={kind}
        markSize={TV_SIZES.textLg}
        picture={card.picture}
        radius={TV_SIZES.radius}
        width={CARD_WIDTHS[kind]}
      />
      <Text numberOfLines={2} style={styles.facts}>
        {card.facts}
      </Text>
    </Pressable>
  )
}

type KindRowProps = {
  row: ImageKindRow
  isBusy: boolean
  // Whether this row holds the card the screen opens on.
  isFirst: boolean
}

/**
 * A kind of picture as a row: its name and how many there are, then its options in a band the
 * remote moves along, the one in use ticked.
 */
const KindRow = ({ row, isBusy, isFirst }: KindRowProps) => {
  const styles = useStyles()
  const opener = row.inUse ?? row.options.at(0) ?? null
  return (
    <View style={styles.row}>
      <View style={styles.rowHeading}>
        <Text variant={TEXT_VARIANTS.display} accessibilityRole="header" style={styles.heading}>
          {row.heading}
        </Text>
        <Text style={styles.line}>
          {row.options.length === 0
            ? EDIT_IMAGES_COPY.noOptions(row.name)
            : EDIT_IMAGES_COPY.toChooseCount(row.options.length)}
        </Text>
      </View>
      {row.options.length > 0 && (
        <FocusBand>
          <ScrollView
            horizontal
            contentContainerStyle={styles.cards}
            showsHorizontalScrollIndicator={false}
          >
            {row.options.map((card) => (
              <OptionCard
                key={card.key}
                card={card}
                isBusy={isBusy}
                isOpener={isFirst && card.key === opener?.key}
                kind={row.kind}
              />
            ))}
          </ScrollView>
        </FocusBand>
      )}
    </View>
  )
}

/**
 * Edit images on a TV, full screen over the backdrop in use, dimmed: the Home plate, the heading,
 * then a row a kind, Poster, Backdrop and Logo, each a band of options the remote moves along,
 * opening on the poster in use. Select uses an option at once; Back is done.
 */
const EditImagesLayout = ({
  subtitle,
  backdrop,
  rows,
  libraryPicker,
  notes,
  isLoading,
  isBusy,
  error,
}: EditImagesProps) => {
  useScreenFocusScope()
  const styles = useStyles()
  const { width } = useWindowDimensions()
  return (
    <View style={styles.ground}>
      {backdrop !== null && (
        <Photo
          accessibilityElementsHidden
          drawnWidth={width}
          importantForAccessibility="no-hide-descendants"
          picture={backdrop}
          style={styles.backdrop}
        />
      )}
      <ScrollView contentContainerStyle={styles.page}>
        <HomePlate />
        <View style={styles.titles}>
          <Text style={styles.eyebrow}>{EDIT_IMAGES_COPY.admin}</Text>
          <Text variant={TEXT_VARIANTS.display} accessibilityRole="header" style={styles.title}>
            {EDIT_IMAGES_COPY.title}
          </Text>
          <Text style={styles.line}>{subtitle}</Text>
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
        {rows.map((row, index) => (
          <KindRow key={row.kind} isBusy={isBusy} isFirst={index === 0} row={row} />
        ))}
        {rows.length > 0 && <Text style={styles.hint}>{EDIT_IMAGES_COPY.hint}</Text>}
      </ScrollView>
    </View>
  )
}

// Edit images on a TV.
export const focusImages: ImagesKit = { EditImagesLayout }

const useStyles = themedStyles((colours) =>
  StyleSheet.create({
    ground: { flex: 1, backgroundColor: colours.ground },
    backdrop: {
      position: 'absolute',
      top: 0,
      right: 0,
      bottom: 0,
      left: 0,
      opacity: BACKDROP_OPACITY,
    },
    page: {
      gap: TV_SIZES.space5,
      paddingVertical: TV_SIZES.space6,
      paddingHorizontal: TV_GUTTER,
    },
    titles: { gap: TV_SIZES.space1 },
    eyebrow: { color: colours.muted, fontSize: TV_SIZES.textSm },
    title: { color: colours.text, fontSize: TV_SIZES.textXl },
    heading: { color: colours.text, fontSize: TV_SIZES.textLg },
    line: { color: colours.muted, fontSize: TV_SIZES.text },
    error: { color: colours.error, fontSize: TV_SIZES.text },
    hint: { color: colours.muted, fontSize: TV_SIZES.textSm },
    row: { gap: TV_SIZES.space2 },
    rowHeading: { flexDirection: 'row', alignItems: 'baseline', gap: TV_SIZES.space3 },
    cards: { gap: TV_SIZES.space3, paddingVertical: TV_SIZES.space1 },
    option: {
      gap: TV_SIZES.space1,
      borderWidth: TV_SIZES.tvFocusRing,
      borderColor: 'transparent',
      borderRadius: TV_SIZES.radiusLg,
    },
    focused: { borderColor: colours.text },
    busy: { opacity: OPACITIES.disabled },
    facts: { color: colours.muted, fontSize: TV_SIZES.textXs },
  }),
)
