import { type ComponentRef, type ComponentType, useRef, useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'

import { useTvCard } from '@/cardMenu/useTvCard'
import { FocusFactChips } from '@/layouts/FactChips'
import { AreaTitleArt } from '@/layouts/AreaTitleArt'
import { Photo } from '@/layouts/Artwork'
import { backdropFitOf } from '@/layouts/backdropFit'
import { useOpeningCard } from '@/layouts/focus'
import { panelWidthsOf } from '@/layouts/bingePanels'
import { Text, TEXT_VARIANTS } from '@/layouts/Text'
import { LINE_RATIO } from '@/layouts/textHeights'
import { type FadeStop, VerticalFade } from '@/layouts/VerticalFade'
import { BINGE_COPY, type BingeCard, panelStatusOf } from '@/queries/bingeCards'
import { type Picture, cardLabelOf } from '@/queries/cards'
import type { RouteTarget } from '@/routes'
import { HOME_BANDS } from '@/stores/shelfBands'
import { TV_SIZES, tvSize } from '@/theme/tvSizes'
import { pictureStyles, useTheme } from '@/theme/useTheme'

// How tall the panels stand, which leaves the top of the hero in view below them.
const PANEL_HEIGHT = tvSize(820)

const PANEL_GAP = tvSize(4)

// How far in from its sides a panel's words stand.
const OPEN_PADDING = tvSize(40)

const CLOSED_PADDING = TV_SIZES.space4

// The shade: dark along the foot, under the words, and clear by just under two thirds up.
const FOOT_SHADE = [
  { offset: 0.36, opacity: 0 },
  { offset: 1, opacity: 0.88 },
] as const satisfies readonly FadeStop[]

const FOOT_GRADIENT_ID = 'bingePanelFoot'

// The room title art covers, whatever its shape, so a wide logo and a tall one weigh the same.
const LOGO_AREAS = { open: tvSize(220) * tvSize(200), closed: tvSize(110) * tvSize(100) } as const

const SYNOPSIS_LINES = 3

type BackdropProps = { picture: Picture; width: number; openWidth: number }

/**
 * A panel's backdrop, at one size whether the panel is open or closed: it covers the open panel,
 * and a closed one shows the middle of it, so no picture is read again as the remote moves on.
 */
const Backdrop = ({ picture, width, openWidth }: BackdropProps) => {
  const styles = usePictureStyles()
  const fit = backdropFitOf({ width, height: PANEL_HEIGHT, widest: openWidth })
  return (
    <Photo
      accessibilityElementsHidden
      drawnWidth={fit.width}
      importantForAccessibility="no"
      picture={picture}
      style={[styles.backdrop, fit]}
    />
  )
}

type ProgressProps = { card: BingeCard; words: string | null }

// How far into the episode the show is, with its words at the right where they are given.
const Progress = ({ card, words }: ProgressProps) => {
  const styles = usePictureStyles()
  return (
    <View style={styles.progress}>
      <View style={styles.bar}>
        <View style={[styles.fill, { width: `${card.progress * 100}%` }]} />
      </View>
      {words !== null && (
        <Text variant={TEXT_VARIANTS.display} numberOfLines={1} style={styles.status}>
          {words}
        </Text>
      )}
    </View>
  )
}

type PanelWordsProps = { card: BingeCard; width: number }

// The open panel's words: every fact the show has.
const OpenWords = ({ card, width }: PanelWordsProps) => {
  const styles = usePictureStyles()
  const chips = card.chips ?? []
  return (
    <View style={[styles.words, styles.openWords]}>
      <AreaTitleArt
        area={LOGO_AREAS.open}
        logo={card.logo ?? null}
        maxWidth={width - OPEN_PADDING * 2}
        name={card.title}
        textStyle={styles.show}
      />
      {(card.meta !== null || chips.length > 0) && (
        <FocusFactChips parts={chips}>
          {card.meta !== null && (
            <Text numberOfLines={1} style={styles.line}>
              {card.meta}
            </Text>
          )}
        </FocusFactChips>
      )}
      {card.episodeLine !== null && (
        <Text numberOfLines={1} style={styles.episode}>
          {card.episodeLine}
        </Text>
      )}
      {card.synopsis !== null && (
        <Text numberOfLines={SYNOPSIS_LINES} style={styles.synopsis}>
          {card.synopsis}
        </Text>
      )}
      {card.stars !== null && (
        <Text numberOfLines={1} style={styles.line}>
          {`${BINGE_COPY.starring} ${card.stars}`}
        </Text>
      )}
      {card.status !== null && <Progress card={card} words={panelStatusOf(card)} />}
    </View>
  )
}

// A closed panel's words: whose it is, the episode's code and how far along it is.
const ClosedWords = ({ card, width }: PanelWordsProps) => {
  const styles = usePictureStyles()
  const status = panelStatusOf(card)
  return (
    <View style={[styles.words, styles.closedWords]}>
      <AreaTitleArt
        area={LOGO_AREAS.closed}
        logo={card.logo ?? null}
        maxWidth={width - CLOSED_PADDING * 2}
        name={card.title}
        textStyle={styles.show}
      />
      {card.episodeCode !== null && (
        <Text numberOfLines={1} style={styles.code}>
          {card.episodeCode}
        </Text>
      )}
      {status !== null && (
        <Text numberOfLines={1} style={styles.line}>
          {status}
        </Text>
      )}
      {status !== null && <Progress card={card} words={null} />}
    </View>
  )
}

const PANEL_STATES = { open: 'open', closed: 'closed' } as const
type PanelState = (typeof PANEL_STATES)[keyof typeof PANEL_STATES]

const PANEL_WORDS = {
  [PANEL_STATES.open]: OpenWords,
  [PANEL_STATES.closed]: ClosedWords,
} as const satisfies Record<PanelState, ComponentType<PanelWordsProps>>

type BingePanelProps = {
  card: BingeCard
  width: number
  // The width an open panel has, which the backdrop is sized to.
  openWidth: number
  isOpen: boolean
  isPreferred: boolean
  // The remote has come onto the panel.
  onReached: () => void
  onPress: () => void
}

const BingePanel = ({
  card,
  width,
  openWidth,
  isOpen,
  isPreferred,
  onReached,
  onPress,
}: BingePanelProps) => {
  const pressable = useRef<ComponentRef<typeof Pressable>>(null)
  const place = `${HOME_BANDS.binge}/${card.key}`
  const tvCard = useTvCard({ card, place, shelf: HOME_BANDS.binge, view: pressable, onPress })
  useOpeningCard({ view: pressable, isAsked: isPreferred, place, shelf: HOME_BANDS.binge })
  const styles = usePictureStyles()
  const shade = useTheme((theme) => theme.overPicture.ground)
  const ring = useTheme((theme) => theme.palette.text)
  const Words = PANEL_WORDS[isOpen ? PANEL_STATES.open : PANEL_STATES.closed]
  return (
    <Pressable
      ref={pressable}
      accessibilityLabel={cardLabelOf({ card })}
      accessibilityRole="button"
      hasTVPreferredFocus={isPreferred}
      onBlur={tvCard.onBlur}
      onFocus={() => {
        tvCard.onFocus()
        onReached()
      }}
      onPress={tvCard.onPress}
      style={[styles.panel, { width }]}
    >
      {card.picture !== null && (
        <Backdrop openWidth={openWidth} picture={card.picture} width={width} />
      )}
      <VerticalFade
        colour={shade}
        height={PANEL_HEIGHT}
        id={FOOT_GRADIENT_ID}
        stops={FOOT_SHADE}
        style={StyleSheet.absoluteFill}
        width={width}
      />
      {!isOpen && <View style={styles.dim} />}
      <Words card={card} width={width} />
      {tvCard.isFocused && (
        <View pointerEvents="none" style={[styles.ring, { borderColor: ring }]} />
      )}
      {tvCard.menu}
    </Pressable>
  )
}

type BingePanelsProps = {
  cards: readonly BingeCard[]
  // The room the panels share, side to side.
  width: number
  // Whether the first panel takes the screen's opening focus.
  isPreferred: boolean
  onOpen: (target: RouteTarget) => void
}

/**
 * The binged shows on a TV as tall panels side by side, edge to edge: the one the remote is on
 * stands open, with its title art, facts, episode, synopsis, stars and progress over its
 * backdrop, and the rest are narrow, dimmed and down to their title art, code and status. The
 * first is open until the remote comes, and the last one it was on stays open once it leaves.
 * Pressed, a panel plays its episode; select held down opens the show's menu of marks.
 */
export const BingePanels = ({ cards, width, isPreferred, onOpen }: BingePanelsProps) => {
  const [reachedKey, setReachedKey] = useState<string | null>(null)
  const reached = cards.findIndex(({ key }) => key === reachedKey)
  const openAt = Math.max(reached, 0)
  const widths = panelWidthsOf({ width, count: cards.length, gap: PANEL_GAP })
  const styles = usePictureStyles()
  return (
    <View style={styles.panels}>
      {cards.map((card, index) => (
        <BingePanel
          key={card.key}
          card={card}
          isOpen={index === openAt}
          isPreferred={isPreferred && index === 0}
          onPress={() => onOpen(card.target)}
          onReached={() => setReachedKey(card.key)}
          openWidth={widths.open}
          width={index === openAt ? widths.open : widths.closed}
        />
      ))}
    </View>
  )
}

const usePictureStyles = pictureStyles((colours) =>
  StyleSheet.create({
    panels: { flexDirection: 'row', gap: PANEL_GAP },
    panel: { height: PANEL_HEIGHT, overflow: 'hidden', backgroundColor: colours.ground },
    backdrop: { position: 'absolute' },
    dim: { ...StyleSheet.absoluteFill, backgroundColor: colours.ground, opacity: 0.34 },
    words: { flex: 1, justifyContent: 'flex-end', gap: TV_SIZES.space2 },
    openWords: { paddingHorizontal: OPEN_PADDING, paddingBottom: tvSize(36) },
    closedWords: { paddingHorizontal: CLOSED_PADDING, paddingBottom: tvSize(36) },
    show: {
      color: colours.text,
      fontSize: TV_SIZES.textXl,
      lineHeight: TV_SIZES.textXl * LINE_RATIO,
    },
    episode: {
      color: colours.text,
      fontSize: TV_SIZES.textLg,
      lineHeight: TV_SIZES.textLg * LINE_RATIO,
    },
    synopsis: {
      color: colours.text,
      fontSize: TV_SIZES.text,
      lineHeight: TV_SIZES.text * LINE_RATIO,
    },
    code: { color: colours.text, fontSize: TV_SIZES.text, lineHeight: TV_SIZES.text * LINE_RATIO },
    line: { color: colours.muted, fontSize: TV_SIZES.text, lineHeight: TV_SIZES.text * LINE_RATIO },
    progress: { flexDirection: 'row', alignItems: 'center', gap: TV_SIZES.space3 },
    bar: {
      flex: 1,
      height: tvSize(6),
      borderRadius: TV_SIZES.radiusPill,
      overflow: 'hidden',
      backgroundColor: colours.track,
    },
    fill: { height: '100%', backgroundColor: colours.played, borderRadius: TV_SIZES.radiusPill },
    status: {
      color: colours.text,
      fontSize: TV_SIZES.textSm,
      lineHeight: TV_SIZES.textSm * LINE_RATIO,
    },
    ring: { ...StyleSheet.absoluteFill, borderWidth: TV_SIZES.tvFocusRing },
  }),
)
