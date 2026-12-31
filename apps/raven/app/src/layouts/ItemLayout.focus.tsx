import { type ComponentRef, type ComponentType, type ReactNode, useRef, useState } from 'react'
import { Pressable, ScrollView, StyleSheet, View } from 'react-native'

import { ItemActionFace, type ItemActionSizes } from '@/layouts/ItemActionFace'

import { ReleaseLine } from '@/layouts/ReleaseLine'
import { Text } from '@/layouts/Text'
import { CARD_SHAPES, type ShelfCard } from '@/queries/cards'
import { type ItemHero, type ItemPage, type PersonCard, type VersionRow } from '@/queries/itemPage'
import { CHECK_PLACES, CardPicture } from '@/layouts/Card'
import { ITEM_LAYOUT_COPY } from '@/layouts/copy'
import { FocusBand } from '@/layouts/FocusBand'
import { FocusFactChips } from '@/layouts/FactChips'
import { focusCardWidthOf, FocusCard, TV_WATCHED_BADGE } from '@/layouts/FocusCard'
import { FocusCareer } from '@/layouts/Career.focus'
import { FocusDirectors } from '@/layouts/HeroDirectors.focus'
import { HeroHome } from '@/layouts/HeroHome'
import { HomePlate } from '@/layouts/HomePlate.focus'
import { useOpenerFocus, useOpeningFocus, useScreenFocusScope } from '@/layouts/focus'
import { useToneStyles } from '@/layouts/formStyles'
import {
  ITEM_ACTIONS,
  ITEM_HEADINGS,
  HERO_PICTURE_IDS,
  ITEM_TEST_IDS,
  type ItemAction,
  type ItemKit,
  type ItemLayoutProps,
  type ItemNoticeProps,
  actionLookOf,
  dotted,
  heroFactsOf,
  heroPictureOf,
  playLabelOf,
  type ItemMark,
  type ItemRating,
} from '@/layouts/itemKit'
import { studioPlateOf } from '@/layouts/StudioActionFace'
import { LINE_RATIO } from '@/layouts/textHeights'
import { RATING_PANEL_SIZES, RatingPanel } from '@/layouts/RatingPanel'
import { FocusStatusPanel } from '@/layouts/StatusPanel.focus'
import { OPACITIES } from '@/theme/appTheme'
import { TV_GUTTER, TV_SIZES, tvSize } from '@/theme/tvSizes'
import { translucent } from '@/theme/translucent'
import { themedStyles } from '@/theme/useTheme'
import { type ItemPartStyles, itemPartsFor } from '@/layouts/itemParts'
import { Backdrop } from '@/layouts/ItemBackdrop.focus'

const usePartStyles = (): ItemPartStyles => {
  const styles = useStyles()
  return {
    heading: styles.heading,
    title: styles.title,
    initials: styles.initials,
    progress: styles.progress,
    track: styles.track,
    fill: styles.fill,
    progressLabel: styles.line,
  }
}

// How tall a show's title art stands over an episode's name: larger than the player's.
const LOGO_HEIGHT = tvSize(150)

const { Heading, HeroTitle, ProgressLine, PersonPhoto } = itemPartsFor({
  useStyles: usePartStyles,
  logoHeight: LOGO_HEIGHT,
})

// How much of the synopsis plate's colour covers the backdrop; the words over it stay whole.
const SYNOPSIS_ALPHA = 0.72

// The heading's picture in points on a 1920 by 1080 point screen: a poster, or a still.
const HERO_WIDTHS = {
  [CARD_SHAPES.poster]: tvSize(280),
  [CARD_SHAPES.wide]: tvSize(480),
  [CARD_SHAPES.square]: tvSize(280),
} as const

// How wide the words beside the picture run: about seventy characters at the TV's size.
const WORDS_WIDTH = tvSize(1040)

// What an action's button holds: its icon and words, or the way to the title's studio, by its logo.
const ACTION_SIZES = {
  text: TV_SIZES.textLg,
  icon: TV_SIZES.textXl,
  studio: {
    text: TV_SIZES.textLg,
    icon: TV_SIZES.textLg,
    logo: {
      onward: { width: tvSize(140), height: tvSize(38) },
      back: { width: tvSize(130), height: tvSize(36) },
    },
  },
} as const satisfies ItemActionSizes

const PHOTO_SIZE = tvSize(120)

// A person's column: their photo, with room either side for a name under it.
const PERSON_WIDTH = tvSize(176)

type Opens = ItemLayoutProps['onOpen']

type ActionButtonProps = { action: ItemAction; isFirst: boolean }

/**
 * Play, filled as the one action the page is for, a mark, filled while it is on, a link up, or
 * the title's studio on its own colour, each its icon with its few words, ringed while focused.
 * The first takes the remote's focus as the page opens, and lets go once anything on the page has
 * had it, so a button that changes after a mark leaves the viewer put.
 */
const ActionButton = ({ action, isFirst }: ActionButtonProps) => {
  const { isOpening, settle } = useOpeningFocus()
  const styles = useStyles()
  const toneStyles = useToneStyles()
  const look = actionLookOf(action)
  return (
    <Pressable
      accessibilityLabel={action.label}
      accessibilityRole={look.role}
      accessibilityState={{ ...look.state, busy: !!action.isBusy }}
      hasTVPreferredFocus={isOpening && isFirst}
      onFocus={settle}
      onPress={action.onPress}
      style={({ focused }) => [
        styles.action,
        toneStyles[look.tone].button,
        action.kind === ITEM_ACTIONS.studio && studioPlateOf(action),
        look.isDisabled && styles.disabled,
        focused && styles.focused,
      ]}
    >
      {({ focused }) => <ItemActionFace action={action} isFocused={focused} sizes={ACTION_SIZES} />}
    </Pressable>
  )
}

type ActionRowProps = {
  actions: ItemAction[]
  isFirstRow: boolean
  // What is left of a video in progress, said beside the row's buttons; null for none.
  timeLeft: string | null
}

// A row of actions; on the first row the first action takes the opening focus.
const ActionRow = ({ actions, isFirstRow, timeLeft }: ActionRowProps) => {
  const styles = useStyles()
  return (
    <View style={styles.actions}>
      {actions.map((action, index) => (
        <ActionButton key={action.key} action={action} isFirst={isFirstRow && index === 0} />
      ))}
      {timeLeft !== null && (
        <Text style={styles.timeLeft} testID={ITEM_TEST_IDS.timeLeft}>
          {timeLeft}
        </Text>
      )}
    </View>
  )
}

// Whether a file's fact holds no words past its chips, one value, or several.
const FACT_COUNTS = { none: 'none', one: 'one', several: 'several' } as const

type FactCount = (typeof FACT_COUNTS)[keyof typeof FACT_COUNTS]

const factCountOf = (values: readonly string[]): FactCount => {
  if (values.length === 0) return FACT_COUNTS.none
  return values.length === 1 ? FACT_COUNTS.one : FACT_COUNTS.several
}

type FactValuesProps = { values: readonly string[] }

// A fact said wholly by its chips, the Video fact's `4K HEVC HDR`.
const NoFactValue = () => null

type FactValueProps = FactValuesProps

// A fact's one value, set plainly.
const FactValue = ({ values }: FactValueProps) => {
  const styles = useStyles()
  return <Text style={styles.fileValue}>{values[0]}</Text>
}

type FactChipsProps = FactValuesProps

// A fact's several values, each a chip of its own.
const FactChips = ({ values }: FactChipsProps) => {
  const styles = useStyles()
  return values.map((value) => (
    <View key={value} style={styles.fileChip}>
      <Text style={styles.fileChipText}>{value}</Text>
    </View>
  ))
}

const FACT_VALUE_VIEWS = {
  [FACT_COUNTS.none]: NoFactValue,
  [FACT_COUNTS.one]: FactValue,
  [FACT_COUNTS.several]: FactChips,
} as const satisfies Record<FactCount, ComponentType<FactValuesProps>>

const NO_MARKS: ItemMark[] = []

type PanelsProps = { hero: ItemHero; rating: ItemRating | null; marks: ItemMark[] }

/**
 * The scores' panel and, beside it, the viewer's own marks', which drops under the scores where
 * the two do not fit the line, as with four scores.
 */
const Panels = ({ hero, rating, marks }: PanelsProps) => {
  const styles = useStyles()
  return (
    <View style={styles.panels}>
      <RatingPanel ratings={hero.ratings} size={RATING_PANEL_SIZES.full} sizes={TV_SIZES} />
      <FocusStatusPanel marks={marks} rating={rating} />
    </View>
  )
}

type HeroProps = {
  hero: ItemHero
  // The actions, or null while what Play starts is still being read.
  actions: ItemAction[] | null
  rating: ItemRating | null
  marks: ItemMark[]
  links: ItemAction[]
  file: ItemPage['file']
  onOpen: ItemLayoutProps['onOpen']
}

/**
 * The heading over the backdrop: the picture beside the show's title art, the names and facts,
 * the scores beside the viewer's own marks, the summary, then the actions in a row, the first
 * taking the remote's focus while the page opens, and the links up on a row of their own below,
 * so neither row runs off the screen. The words keep their measure; the panels run on past it,
 * to the screen's gutter. The panels are a focus band of their own, as wide as the heading, so
 * Up from Play lands on a mark wherever the marks stand over it; they are drawn with Play, so
 * nothing is there to take the opening focus first.
 */
const Hero = ({ hero, actions, links, rating, marks, file, onOpen }: HeroProps) => {
  const styles = useStyles()
  const facts = heroFactsOf(hero)
  // The marks wait for the actions, so Play is there to take the opening focus before any of them.
  const hasMarks = actions !== null && (rating !== null || marks.length > 0)
  return (
    <View style={styles.hero}>
      <CardPicture
        badge={TV_WATCHED_BADGE}
        card={heroPictureOf(hero)}
        checkPlace={CHECK_PLACES.top}
        testIDs={HERO_PICTURE_IDS}
        radius={TV_SIZES.radius}
        width={HERO_WIDTHS[hero.poster.shape]}
      />
      <View style={styles.words}>
        <View style={styles.measure}>
          <HeroHome
            eyebrowStyle={styles.eyebrow}
            hero={hero}
            linkStyle={({ focused }) => [styles.homeLink, focused && styles.focused]}
            logoHeight={LOGO_HEIGHT}
            maxWidth={WORDS_WIDTH}
            onOpen={onOpen}
          />
          <HeroTitle hero={hero} maxWidth={WORDS_WIDTH} />
          {hero.byline !== null && <Text style={styles.byline}>{hero.byline}</Text>}
          {hero.directors.length > 0 && (
            <FocusDirectors
              canFocus={actions !== null}
              directors={hero.directors}
              onOpen={onOpen}
            />
          )}
          {!!hero.released && (
            <ReleaseLine released={hero.released} size={TV_SIZES.textLg} word={TV_SIZES.text} />
          )}
          {facts !== '' && <Text style={styles.line}>{facts}</Text>}
          {hero.progress !== null && <ProgressLine progress={hero.progress} />}
        </View>
        {hasMarks && (
          <FocusBand>
            <Panels hero={hero} marks={marks} rating={rating} />
          </FocusBand>
        )}
        {!hasMarks && <Panels hero={hero} marks={NO_MARKS} rating={null} />}
        <View style={styles.measure}>
          {(hero.tagline !== null || hero.summary !== null) && (
            <View style={styles.synopsis}>
              {hero.tagline !== null && <Text style={styles.tagline}>{hero.tagline}</Text>}
              {hero.summary !== null && (
                <Text numberOfLines={4} style={styles.summary}>
                  {hero.summary}
                </Text>
              )}
            </View>
          )}
          {actions !== null && (
            <ActionRow actions={actions} isFirstRow timeLeft={hero.spot?.label ?? null} />
          )}
          {actions !== null && links.length > 0 && (
            <ActionRow actions={links} isFirstRow={false} timeLeft={null} />
          )}
          {hero.notes.map((note) => (
            <Text key={note} style={styles.note}>
              {note}
            </Text>
          ))}
          {file.length > 0 && (
            <View style={styles.file}>
              {file.map((fact) => {
                const Values = FACT_VALUE_VIEWS[factCountOf(fact.values)]
                return (
                  <View key={fact.label} style={styles.fileRow}>
                    <Text style={styles.fileLabel}>{fact.label}</Text>
                    <View style={styles.fileValues}>
                      <FocusFactChips parts={fact.chips}>
                        <Values values={fact.values} />
                      </FocusFactChips>
                    </View>
                  </View>
                )
              })}
            </View>
          )}
        </View>
      </View>
    </View>
  )
}

type RailProps = { title: string; children: ReactNode }

// A titled row the remote moves along, scrolled as the focus moves.
const Rail = ({ title, children }: RailProps) => {
  const styles = useStyles()
  return (
    <FocusBand>
      <View style={styles.section}>
        <View style={styles.padded}>
          <Heading title={title} />
        </View>
        <ScrollView
          contentContainerStyle={styles.row}
          horizontal
          showsHorizontalScrollIndicator={false}
        >
          {children}
        </ScrollView>
      </View>
    </FocusBand>
  )
}

type CardRowProps = {
  title: string
  cards: ShelfCard[]
  // Whether the first card takes the screen's opening focus: the first run of a page with no action.
  isFirstPreferred: boolean
  onOpen: Opens
}

// A row of cards the remote moves along, under its heading: episodes, seasons or a run of titles.
const CardRow = ({ title, cards, isFirstPreferred, onOpen }: CardRowProps) => {
  const { isOpening } = useOpeningFocus()
  return (
    <Rail title={title}>
      {cards.map((card, index) => (
        <FocusCard
          key={card.key}
          card={card}
          isPreferred={isFirstPreferred && isOpening && index === 0}
          onPress={() => onOpen(card.target)}
          width={focusCardWidthOf(card.shape)}
        />
      ))}
    </Rail>
  )
}

type VersionsProps = { versions: VersionRow[]; onOpen: Opens }

const Versions = ({ versions, onOpen }: VersionsProps) => {
  const { settle } = useOpeningFocus()
  const styles = useStyles()
  return (
    <FocusBand>
      <View style={[styles.section, styles.padded]}>
        <Heading title={ITEM_HEADINGS.versions} />
        <View style={styles.versions}>
          {versions.map((version) => (
            <Pressable
              key={version.key}
              accessibilityLabel={playLabelOf(version.fileName)}
              accessibilityRole="button"
              onFocus={settle}
              onPress={() => onOpen(version.target)}
              style={({ focused }) => [styles.version, focused && styles.focused]}
            >
              <FocusFactChips parts={version.chips}>
                {version.facts.length > 0 && (
                  <Text style={styles.versionTitle}>{dotted(version.facts)}</Text>
                )}
              </FocusFactChips>
              <Text numberOfLines={1} style={styles.line}>
                {version.fileName}
              </Text>
              {version.progress !== null && <ProgressLine progress={version.progress} />}
            </Pressable>
          ))}
        </View>
      </View>
    </FocusBand>
  )
}

type PersonProps = { person: PersonCard; onOpen: Opens }

// A person the remote moves to and selects to open their page; Back from it lands here again.
const Person = ({ person, onOpen }: PersonProps) => {
  const view = useRef<ComponentRef<typeof Pressable>>(null)
  const { settle } = useOpeningFocus()
  const { remember } = useOpenerFocus({ place: `person:${person.key}`, view })
  const styles = useStyles()
  const [isFocused, setFocused] = useState(false)
  return (
    <Pressable
      ref={view}
      accessibilityLabel={ITEM_LAYOUT_COPY.person(person)}
      accessibilityRole="button"
      onBlur={() => setFocused(false)}
      onFocus={() => {
        setFocused(true)
        settle()
      }}
      onPress={() => {
        remember()
        onOpen(person.target)
      }}
      style={styles.person}
    >
      <View style={[styles.photo, isFocused && styles.focusedPhoto]}>
        <PersonPhoto person={person} />
      </View>
      <Text numberOfLines={2} style={[styles.personName, isFocused && styles.focusedName]}>
        {person.name}
      </Text>
      <Text numberOfLines={2} style={styles.personRole}>
        {person.role}
      </Text>
    </Pressable>
  )
}

/**
 * An item on a TV, never the touch page made larger: the backdrop behind a heading the remote
 * opens on, its first action holding the focus until the viewer moves it, then rows to move
 * along for the episodes, a show's seasons or a person's career, the versions, the cast, each
 * of whom opens their page, and last more from its studio.
 */
const ItemLayout = ({
  page,
  actions,
  links,
  rating,
  marks,
  isPlayPending,
  onOpen,
}: ItemLayoutProps) => {
  const styles = useStyles()
  // The page's hold on its screen's focus; each part below reads the opening focus itself.
  useScreenFocusScope()
  return (
    <View style={styles.ground}>
      {page.hero.backdrop !== null && <Backdrop backdrop={page.hero.backdrop} />}
      <ScrollView contentContainerStyle={styles.page} style={styles.scroll}>
        {/* Drawn with Play, so while Play waits there is nothing for tvOS to give the focus to. */}
        {!isPlayPending && (
          <View style={styles.padded}>
            <HomePlate />
          </View>
        )}
        <FocusBand>
          <View style={styles.padded}>
            <Hero
              actions={isPlayPending ? null : actions}
              file={page.file}
              hero={page.hero}
              links={links}
              marks={marks}
              onOpen={onOpen}
              rating={rating}
            />
          </View>
        </FocusBand>
        {/* The rows wait for the actions, so nothing below can take the opening focus from Play. */}
        {!isPlayPending && (
          <>
            {page.episodes.length > 0 && (
              <CardRow
                cards={page.episodes}
                isFirstPreferred={false}
                onOpen={onOpen}
                title={ITEM_HEADINGS.episodes}
              />
            )}
            {page.shelves.map((shelf, index) => (
              <CardRow
                key={shelf.key}
                cards={shelf.cards}
                isFirstPreferred={actions.length === 0 && index === 0}
                onOpen={onOpen}
                title={shelf.title}
              />
            ))}
            {page.career !== null && <FocusCareer career={page.career} onOpen={onOpen} />}
            {page.versions.length > 0 && <Versions onOpen={onOpen} versions={page.versions} />}
            {page.cast.length > 0 && (
              <Rail title={page.castTitle}>
                {page.cast.map((person) => (
                  <Person key={person.key} onOpen={onOpen} person={person} />
                ))}
              </Rail>
            )}
            {page.alsoFrom !== null && (
              <CardRow
                cards={page.alsoFrom.cards}
                isFirstPreferred={false}
                onOpen={onOpen}
                title={page.alsoFrom.title}
              />
            )}
          </>
        )}
      </ScrollView>
    </View>
  )
}

// Menu goes back on a TV, so the notice is its line, with only the way Home above it.
const ItemNotice = ({ notice }: ItemNoticeProps) => {
  const styles = useStyles()
  return (
    <View style={[styles.ground, styles.noticePage]}>
      <HomePlate />
      <View style={styles.notice}>
        <Text style={styles.summary}>{notice}</Text>
      </View>
    </View>
  )
}

// An item's page on a TV.
export const focusItem: ItemKit = { ItemLayout, ItemNotice }

const useStyles = themedStyles((colours) =>
  StyleSheet.create({
    ground: { flex: 1, backgroundColor: colours.ground },
    scroll: { flex: 1 },
    page: { gap: TV_SIZES.space5, paddingTop: TV_SIZES.space6, paddingBottom: TV_SIZES.space6 },
    padded: { paddingHorizontal: TV_GUTTER },
    noticePage: { gap: TV_SIZES.space5, paddingTop: TV_SIZES.space6, paddingHorizontal: TV_GUTTER },
    notice: { flex: 1, justifyContent: 'center' },
    hero: { flexDirection: 'row', alignItems: 'flex-start', gap: TV_SIZES.space6 },
    words: { flex: 1, gap: TV_SIZES.space2 },
    // The words' own measure, which the panels between them run on past.
    measure: { maxWidth: WORDS_WIDTH, gap: TV_SIZES.space2 },
    panels: { flexDirection: 'row', flexWrap: 'wrap', gap: TV_SIZES.space3 },
    eyebrow: { color: colours.muted, fontSize: TV_SIZES.textLg, fontWeight: '600' },
    title: {
      color: colours.text,
      fontSize: TV_SIZES.textXl,
      lineHeight: TV_SIZES.textXl * LINE_RATIO,
      fontWeight: 'bold',
    },
    byline: { color: colours.text, fontSize: TV_SIZES.textLg },
    note: { color: colours.muted, fontSize: TV_SIZES.text },
    line: { color: colours.muted, fontSize: TV_SIZES.text, lineHeight: TV_SIZES.text * LINE_RATIO },
    // The file's facts as a two column list: a quiet label beside each value, values on their own.
    file: { gap: TV_SIZES.space2, paddingTop: TV_SIZES.space2 },
    fileRow: { flexDirection: 'row', alignItems: 'flex-start', gap: TV_SIZES.space3 },
    fileLabel: {
      width: TV_SIZES.space8 * 2,
      color: colours.muted,
      fontSize: TV_SIZES.textSm,
      fontWeight: '600',
      letterSpacing: 1,
      textTransform: 'uppercase',
      lineHeight: TV_SIZES.text * LINE_RATIO,
    },
    fileValues: { flex: 1 },
    fileValue: {
      color: colours.text,
      fontSize: TV_SIZES.text,
      lineHeight: TV_SIZES.text * LINE_RATIO,
    },
    fileChip: {
      paddingHorizontal: TV_SIZES.space2,
      borderRadius: TV_SIZES.radius,
      backgroundColor: colours.quiet,
    },
    fileChipText: {
      color: colours.text,
      fontSize: TV_SIZES.textSm,
      lineHeight: TV_SIZES.text * LINE_RATIO,
    },
    progress: { gap: TV_SIZES.space1, maxWidth: TV_SIZES.measure },
    track: {
      height: TV_SIZES.space1,
      borderRadius: TV_SIZES.space0,
      backgroundColor: colours.track,
    },
    fill: { height: '100%', borderRadius: TV_SIZES.space0, backgroundColor: colours.accent },
    // The raised surface under the words, so they read over the backdrop in every theme.
    synopsis: {
      gap: TV_SIZES.space2,
      padding: TV_SIZES.space3,
      borderRadius: TV_SIZES.radius,
      backgroundColor: translucent({ colour: colours.raised, alpha: SYNOPSIS_ALPHA }),
    },
    tagline: { color: colours.text, fontSize: TV_SIZES.textLg, fontStyle: 'italic' },
    summary: {
      color: colours.text,
      fontSize: TV_SIZES.textLg,
      lineHeight: TV_SIZES.textLg * LINE_RATIO,
    },
    actions: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      gap: TV_SIZES.space3,
      paddingVertical: TV_SIZES.space1,
    },
    action: {
      minHeight: TV_SIZES.controlLarge,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: TV_SIZES.space2,
      paddingHorizontal: TV_SIZES.space4,
      borderRadius: TV_SIZES.radius,
      borderWidth: TV_SIZES.tvFocusRing,
    },
    timeLeft: { color: colours.text, fontSize: TV_SIZES.textLg, fontWeight: '600' },
    focused: { borderColor: colours.text },
    // The show's art or name over an episode's place, ringed as the actions are while the remote is on it.
    homeLink: {
      alignSelf: 'flex-start',
      gap: TV_SIZES.space1,
      padding: TV_SIZES.space1,
      borderRadius: TV_SIZES.radius,
      borderWidth: TV_SIZES.tvFocusRing,
      borderColor: 'transparent',
    },
    disabled: { opacity: OPACITIES.disabled },
    section: { gap: TV_SIZES.space1 },
    heading: { color: colours.text, fontSize: TV_SIZES.textXl, fontWeight: 'bold' },
    row: { gap: TV_SIZES.space5, paddingHorizontal: TV_GUTTER, paddingVertical: TV_SIZES.space4 },
    versions: { gap: TV_SIZES.space2, paddingTop: TV_SIZES.space2 },
    version: {
      alignSelf: 'flex-start',
      gap: TV_SIZES.space0,
      padding: TV_SIZES.space3,
      borderRadius: TV_SIZES.radius,
      borderWidth: TV_SIZES.tvFocusRing,
      borderColor: 'transparent',
      backgroundColor: colours.raised,
    },
    versionTitle: { color: colours.text, fontSize: TV_SIZES.textLg, fontWeight: '600' },
    person: { width: PERSON_WIDTH, alignItems: 'center', gap: TV_SIZES.space1 },
    photo: {
      width: PHOTO_SIZE,
      height: PHOTO_SIZE,
      borderRadius: PHOTO_SIZE / 2,
      overflow: 'hidden',
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colours.raised,
      borderWidth: TV_SIZES.tvFocusRing,
      borderColor: 'transparent',
    },
    focusedPhoto: { borderColor: colours.text },
    initials: { color: colours.muted, fontSize: TV_SIZES.textXl, fontWeight: 'bold' },
    personName: {
      color: colours.muted,
      fontSize: TV_SIZES.text,
      fontWeight: '600',
      textAlign: 'center',
    },
    focusedName: { color: colours.text },
    personRole: { color: colours.muted, fontSize: TV_SIZES.textSm, textAlign: 'center' },
  }),
)
