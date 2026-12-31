import type { ReactNode } from 'react'
import { Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { Photo } from '@/layouts/Artwork'
import { PICTURE_RATIOS, coverWidthOf } from '@/layouts/backdropFit'
import { ItemActionFace, type ItemActionSizes } from '@/layouts/ItemActionFace'

import { HomeScrollView } from '@/layouts/ScrollHome.touch'
import { TouchFactChips } from '@/layouts/FactChips'
import { RATING_PANEL_SIZES, RatingPanel } from '@/layouts/RatingPanel'
import { TouchStatusPanel } from '@/layouts/StatusPanel.touch'
import { ReleaseLine } from '@/layouts/ReleaseLine'
import { Text } from '@/layouts/Text'
import { CARD_SHAPES } from '@/queries/cards'
import {
  type EpisodeRow,
  type ItemHero,
  type ItemPage,
  type ItemShelf,
  type PersonCard,
  type VersionRow,
} from '@/queries/itemPage'
import { CHECK_PLACES, CardPicture } from '@/layouts/Card'
import { ITEM_LAYOUT_COPY } from '@/layouts/copy'
import { TouchCareer } from '@/layouts/Career.touch'
import { TouchDirectors } from '@/layouts/HeroDirectors.touch'
import { HeroHome } from '@/layouts/HeroHome'
import { TouchNav } from '@/layouts/TouchNav'
import { TouchCard } from '@/layouts/TouchCard'
import { type FadeStop, VerticalFade } from '@/layouts/VerticalFade'
import { useToneStyles } from '@/layouts/formStyles'
import {
  ITEM_ACTIONS,
  ITEM_HEADINGS,
  HERO_PICTURE_IDS,
  ITEM_TEST_IDS,
  WATCHED_MARK,
  type ItemAction,
  type ItemKit,
  type ItemLayoutProps,
  type ItemNoticeProps,
  actionLookOf,
  dotted,
  episodeLabelOf,
  heroFactsOf,
  heroPictureOf,
  playLabelOf,
  type ItemMark,
  type ItemRating,
} from '@/layouts/itemKit'
import { isTabletClass } from '@/layouts/screenSizes'
import { useScreenClass } from '@/layouts/useScreenClass'
import { studioPlateOf } from '@/layouts/StudioActionFace'
import { LINE_RATIO } from '@/layouts/textHeights'
import { OPACITIES, SIZES } from '@/theme/appTheme'
import { translucent } from '@/theme/translucent'
import { themedStyles, useTheme } from '@/theme/useTheme'
import { type ItemPartStyles, itemPartsFor } from '@/layouts/itemParts'

const usePartStyles = (): ItemPartStyles => {
  const styles = useStyles()
  return {
    heading: styles.heading,
    title: styles.title,
    initials: styles.initials,
    progress: styles.progress,
    track: styles.track,
    fill: styles.fill,
    progressLabel: styles.small,
  }
}

// How tall a show's title art stands over an episode's name.
const LOGO_HEIGHT = 56

const { Heading, HeroTitle, ProgressLine, PersonPhoto } = itemPartsFor({
  useStyles: usePartStyles,
  logoHeight: LOGO_HEIGHT,
})

// How wide the heading's picture stands: a poster, or an episode's wider still.
const HERO_WIDTHS = {
  phone: { [CARD_SHAPES.poster]: 112, [CARD_SHAPES.wide]: 176, [CARD_SHAPES.square]: 112 },
  tablet: { [CARD_SHAPES.poster]: 168, [CARD_SHAPES.wide]: 288, [CARD_SHAPES.square]: 168 },
} as const

const SEASON_WIDTHS = { phone: 128, tablet: 168 } as const

const STILL_WIDTH = 128

const PHOTO_SIZE = 72

// A person's column: their photo, with room either side for a name under it.
const PERSON_WIDTH = 96

/**
 * The backdrop is the top of the page's ground: fixed behind the content while it scrolls, it
 * covers this share of the window's height at `BACKDROP_OPACITY` at its top, fading evenly to
 * the theme's ground by its foot, so the rest of the page is the theme's own colour. The ground
 * is the text's opposite in every theme, so the dimming plus the fade keeps the text's contrast
 * on light and dark alike.
 */
const BACKDROP_REACH = 0.8

const BACKDROP_OPACITY = 0.5

const BACKDROP_GRADIENT_ID = 'item-backdrop-fade'

const BACKDROP_FADE = [
  { offset: 0, opacity: 0 },
  { offset: 1, opacity: 1 },
] as const satisfies readonly FadeStop[]

// How much of the theme's raised colour the synopsis plate keeps, so the backdrop shows faintly through.
const PLATE_ALPHA = 0.75

// What an action's button holds: its icon and words, or the way to the title's studio, by its logo.
const ACTION_SIZES = {
  text: SIZES.text,
  icon: SIZES.textLg,
  studio: {
    text: SIZES.text,
    icon: SIZES.textLg,
    logo: { onward: { width: 84, height: 24 }, back: { width: 76, height: 22 } },
  },
} as const satisfies ItemActionSizes

const useGutters = () => {
  const insets = useSafeAreaInsets()
  return { left: SIZES.space3 + insets.left, right: SIZES.space3 + insets.right }
}

type ActionButtonProps = { action: ItemAction }

/**
 * Play, filled as the one action the page is for, a mark, filled while it is on, a link up, or the
 * title's studio on its own colour: its icon with its few words.
 */
const ActionButton = ({ action }: ActionButtonProps) => {
  const styles = useStyles()
  const toneStyles = useToneStyles()
  const look = actionLookOf(action)
  return (
    <Pressable
      accessibilityLabel={action.label}
      accessibilityRole={look.role}
      accessibilityState={{ ...look.state, busy: !!action.isBusy }}
      onPress={action.onPress}
      style={({ pressed }) => [
        styles.action,
        toneStyles[look.tone].button,
        action.kind === ITEM_ACTIONS.link && styles.outlined,
        action.kind === ITEM_ACTIONS.studio && studioPlateOf(action),
        look.isDisabled && styles.disabled,
        pressed && styles.pressed,
      ]}
    >
      <ItemActionFace action={action} sizes={ACTION_SIZES} />
    </Pressable>
  )
}

type SynopsisProps = { hero: ItemHero; isBeside?: boolean }

// The tagline and summary on their plate: beside the poster on a tablet, below the actions on a phone.
const Synopsis = ({ hero, isBeside = false }: SynopsisProps) => {
  const styles = useStyles()
  return (
    (hero.tagline !== null || hero.summary !== null) && (
      <View style={[styles.synopsis, isBeside && styles.synopsisBeside]}>
        {hero.tagline !== null && <Text style={styles.tagline}>{hero.tagline}</Text>}
        {hero.summary !== null && <Text style={styles.summary}>{hero.summary}</Text>}
      </View>
    )
  )
}

type HeroProps = {
  hero: ItemHero
  actions: ItemAction[]
  links: ItemAction[]
  rating: ItemRating | null
  marks: ItemMark[]
  onOpen: Opens
}

/**
 * The heading: the picture beside the names and facts, then the scores' panel and the viewer's
 * own marks', the actions and the summary. On a phone each panel spans the width, the marks
 * under the scores; on a tablet the marks stand beside the scores where both fit the line, else
 * under them.
 */
const Hero = ({ hero, actions, links, rating, marks, onOpen }: HeroProps) => {
  const styles = useStyles()
  const { width } = useWindowDimensions()
  const isWide = isTabletClass(useScreenClass())
  const widths = isWide ? HERO_WIDTHS.tablet : HERO_WIDTHS.phone
  const facts = heroFactsOf(hero)
  const hasPanels = hero.ratings.length > 0 || rating !== null || marks.length > 0
  return (
    <View style={styles.hero}>
      <View style={styles.headRow}>
        <CardPicture
          card={heroPictureOf(hero)}
          checkPlace={CHECK_PLACES.top}
          testIDs={HERO_PICTURE_IDS}
          width={widths[hero.poster.shape]}
        />
        <View style={styles.words}>
          <HeroHome
            eyebrowStyle={styles.eyebrow}
            hero={hero}
            linkStyle={({ pressed }) => [styles.homeLink, pressed && styles.pressed]}
            logoHeight={LOGO_HEIGHT}
            maxWidth={width}
            onOpen={onOpen}
          />
          <HeroTitle hero={hero} maxWidth={width} />
          {hero.byline !== null && <Text style={styles.byline}>{hero.byline}</Text>}
          {hero.directors.length > 0 && (
            <TouchDirectors directors={hero.directors} onOpen={onOpen} />
          )}
          {!!hero.released && (
            <ReleaseLine released={hero.released} size={SIZES.text} word={SIZES.textXs} />
          )}
          {facts !== '' && <Text style={styles.small}>{facts}</Text>}
          {hero.progress !== null && <ProgressLine progress={hero.progress} />}
          {isWide && <Synopsis hero={hero} isBeside />}
        </View>
      </View>
      {hasPanels && (
        <View style={[styles.panels, isWide && styles.panelsBeside]}>
          <RatingPanel ratings={hero.ratings} size={RATING_PANEL_SIZES.full} sizes={SIZES} />
          <TouchStatusPanel isStacked={!isWide} marks={marks} rating={rating} />
        </View>
      )}
      <View style={styles.actionRow}>
        <View style={styles.actions}>
          {actions.map((action) => (
            <ActionButton key={action.key} action={action} />
          ))}
          {hero.spot !== null && (
            <Text style={styles.timeLeft} testID={ITEM_TEST_IDS.timeLeft}>
              {hero.spot.label}
            </Text>
          )}
        </View>
        {links.length > 0 && (
          <View style={styles.links}>
            {links.map((action) => (
              <ActionButton key={action.key} action={action} />
            ))}
          </View>
        )}
      </View>
      {hero.notes.map((note) => (
        <Text key={note} style={styles.note}>
          {note}
        </Text>
      ))}
      {!isWide && <Synopsis hero={hero} />}
    </View>
  )
}

type FileFactsProps = { facts: ItemPage['file'] }

const FileFacts = ({ facts }: FileFactsProps) => {
  const styles = useStyles()
  return (
    <View style={styles.facts}>
      <Heading title={ITEM_HEADINGS.file} />
      {facts.map((fact) => (
        <View key={fact.label} style={styles.fact}>
          <Text style={styles.factLabel}>{fact.label}</Text>
          <View style={styles.factValues}>
            <TouchFactChips parts={fact.chips}>
              {fact.values.length > 0 && (
                <Text style={styles.factValue}>{ITEM_LAYOUT_COPY.values(fact.values)}</Text>
              )}
            </TouchFactChips>
          </View>
        </View>
      ))}
    </View>
  )
}

type VersionsProps = { versions: VersionRow[]; onOpen: Opens }

const Versions = ({ versions, onOpen }: VersionsProps) => {
  const styles = useStyles()
  return (
    <View style={styles.section}>
      <Heading title={ITEM_HEADINGS.versions} />
      {versions.map((version) => (
        <Pressable
          key={version.key}
          accessibilityLabel={playLabelOf(version.fileName)}
          accessibilityRole="button"
          onPress={() => onOpen(version.target)}
          style={({ pressed }) => [styles.row, pressed && styles.pressed]}
        >
          <View style={styles.words}>
            <TouchFactChips parts={version.chips}>
              {version.facts.length > 0 && (
                <Text style={styles.rowTitle}>{dotted(version.facts)}</Text>
              )}
            </TouchFactChips>
            <Text numberOfLines={1} style={styles.small}>
              {version.fileName}
            </Text>
            {version.progress !== null && <ProgressLine progress={version.progress} />}
          </View>
          <Text style={styles.play}>{ITEM_LAYOUT_COPY.play}</Text>
        </Pressable>
      ))}
    </View>
  )
}

type Opens = ItemLayoutProps['onOpen']

type RailProps = { title: string; children: ReactNode }

// A titled row that scrolls sideways, running to the screen's edges past the gutters.
const Rail = ({ title, children }: RailProps) => {
  const styles = useStyles()
  const gutters = useGutters()
  const padded = { paddingLeft: gutters.left, paddingRight: gutters.right }
  return (
    <View style={styles.section}>
      <View style={padded}>
        <Heading title={title} />
      </View>
      <ScrollView
        contentContainerStyle={[styles.cards, padded]}
        horizontal
        showsHorizontalScrollIndicator={false}
      >
        {children}
      </ScrollView>
    </View>
  )
}

type EpisodesProps = { episodes: EpisodeRow[]; onOpen: Opens }

const Episodes = ({ episodes, onOpen }: EpisodesProps) => {
  const styles = useStyles()
  return (
    <View style={styles.section}>
      <Heading title={ITEM_HEADINGS.episodes} />
      {episodes.map((episode) => (
        <Pressable
          key={episode.key}
          accessibilityLabel={episodeLabelOf(episode)}
          accessibilityRole="button"
          onPress={() => onOpen(episode.target)}
          style={({ pressed }) => [styles.episode, pressed && styles.pressed]}
        >
          <CardPicture card={episode} width={STILL_WIDTH} />
          <View style={styles.words}>
            <Text style={styles.rowTitle}>{episode.title}</Text>
            {episode.line !== null && <Text style={styles.small}>{episode.line}</Text>}
            {episode.chips.length > 0 && <TouchFactChips parts={episode.chips} />}
            {episode.summary !== null && (
              <Text numberOfLines={3} style={styles.small}>
                {episode.summary}
              </Text>
            )}
            {episode.isWatched && <Text style={styles.small}>{WATCHED_MARK}</Text>}
          </View>
        </Pressable>
      ))}
    </View>
  )
}

type ShelfProps = { shelf: ItemShelf; onOpen: Opens }

// A run of posters under its own heading, each card opening its page: a show's seasons, a studio's other titles.
const Shelf = ({ shelf, onOpen }: ShelfProps) => {
  const isWide = isTabletClass(useScreenClass())
  return (
    <Rail title={shelf.title}>
      {shelf.cards.map((card) => (
        <TouchCard
          key={card.key}
          card={card}
          onPress={() => onOpen(card.target)}
          width={isWide ? SEASON_WIDTHS.tablet : SEASON_WIDTHS.phone}
        />
      ))}
    </Rail>
  )
}

type PersonProps = { person: PersonCard; onOpen: Opens }

// A person in the cast and crew, pressed to open their page and filmography.
const Person = ({ person, onOpen }: PersonProps) => {
  const styles = useStyles()
  return (
    <Pressable
      accessibilityLabel={ITEM_LAYOUT_COPY.person(person)}
      accessibilityRole="button"
      onPress={() => onOpen(person.target)}
      style={({ pressed }) => [styles.person, pressed && styles.pressed]}
    >
      <View style={styles.photo}>
        <PersonPhoto person={person} />
      </View>
      <Text numberOfLines={2} style={styles.personName}>
        {person.name}
      </Text>
      <Text numberOfLines={2} style={styles.personRole}>
        {person.role}
      </Text>
    </Pressable>
  )
}

type CastProps = { title: string; cast: PersonCard[]; onOpen: Opens }

const Cast = ({ title, cast, onOpen }: CastProps) => (
  <Rail title={title}>
    {cast.map((person) => (
      <Person key={person.key} onOpen={onOpen} person={person} />
    ))}
  </Rail>
)

type TopProps = { onBack: () => void }

// Room for the way back, clear of the status bar; the poster sits right under it.
const Top = ({ onBack }: TopProps) => {
  const insets = useSafeAreaInsets()
  return (
    <View style={{ paddingTop: insets.top + SIZES.space1 }}>
      <TouchNav onBack={onBack} />
    </View>
  )
}

type BackdropProps = { backdrop: NonNullable<ItemPage['hero']['backdrop']> }

const Backdrop = ({ backdrop }: BackdropProps) => {
  const styles = useStyles()
  const ground = useTheme((theme) => theme.palette.ground)
  const { width, height: windowHeight } = useWindowDimensions()
  const height = windowHeight * BACKDROP_REACH
  return (
    <View pointerEvents="none" style={[styles.backdropBox, { height }]}>
      <Photo
        accessibilityElementsHidden
        drawnWidth={coverWidthOf({ width, height, ratio: PICTURE_RATIOS.backdrop })}
        picture={backdrop}
        style={[StyleSheet.absoluteFill, styles.backdrop]}
        testID={ITEM_TEST_IDS.backdrop}
      />
      <VerticalFade
        colour={ground}
        height={height}
        id={BACKDROP_GRADIENT_ID}
        stops={BACKDROP_FADE}
        style={StyleSheet.absoluteFill}
        width={width}
      />
    </View>
  )
}

/**
 * An item on a phone or tablet: the backdrop behind the whole page, fixed while it scrolls, and
 * over it the way back, then the poster at the top left beside the names and facts, the
 * scores and the viewer's own marks, the actions, the summary and the file, then a movie's versions, a season's episodes, a show's
 * seasons or a person's career, the cast, each of whom opens their page, and last more from its studio. It scrolls as one page, clear of the side insets held sideways. The
 * marks are drawn at once and Play once it is known, as on the web.
 */
const ItemLayout = ({ page, actions, links, rating, marks, onOpen, onBack }: ItemLayoutProps) => {
  const styles = useStyles()
  const insets = useSafeAreaInsets()
  const gutters = useGutters()
  const padded = { paddingLeft: gutters.left, paddingRight: gutters.right }
  return (
    <View style={styles.ground}>
      {page.hero.backdrop !== null && <Backdrop backdrop={page.hero.backdrop} />}
      <HomeScrollView
        contentContainerStyle={[styles.page, { paddingBottom: insets.bottom + SIZES.space5 }]}
        style={styles.scroll}
      >
        <View style={[styles.head, padded]}>
          <Top onBack={onBack} />
          <Hero
            actions={actions}
            hero={page.hero}
            links={links}
            marks={marks}
            onOpen={onOpen}
            rating={rating}
          />
        </View>
        {page.file.length > 0 && (
          <View style={padded}>
            <FileFacts facts={page.file} />
          </View>
        )}
        {page.versions.length > 0 && (
          <View style={padded}>
            <Versions onOpen={onOpen} versions={page.versions} />
          </View>
        )}
        {page.episodes.length > 0 && (
          <View style={padded}>
            <Episodes episodes={page.episodes} onOpen={onOpen} />
          </View>
        )}
        {page.shelves.map((shelf) => (
          <Shelf key={shelf.key} onOpen={onOpen} shelf={shelf} />
        ))}
        {page.career !== null && (
          <View style={padded}>
            <TouchCareer career={page.career} onOpen={onOpen} />
          </View>
        )}
        {page.cast.length > 0 && <Cast cast={page.cast} onOpen={onOpen} title={page.castTitle} />}
        {page.alsoFrom !== null && <Shelf onOpen={onOpen} shelf={page.alsoFrom} />}
      </HomeScrollView>
    </View>
  )
}

const ItemNotice = ({ notice, onBack }: ItemNoticeProps) => {
  const styles = useStyles()
  const insets = useSafeAreaInsets()
  const gutters = useGutters()
  return (
    <View
      style={[
        styles.ground,
        styles.notice,
        { paddingTop: insets.top, paddingLeft: gutters.left, paddingRight: gutters.right },
      ]}
    >
      <TouchNav onBack={onBack} />
      <Text style={styles.summary}>{notice}</Text>
    </View>
  )
}

// An item's page on a phone or tablet.
export const touchItem: ItemKit = { ItemLayout, ItemNotice }

const useStyles = themedStyles((colours) =>
  StyleSheet.create({
    ground: { flex: 1, backgroundColor: colours.ground },
    page: { gap: SIZES.space4 },
    notice: { gap: SIZES.space3 },
    scroll: { flex: 1 },
    backdropBox: { position: 'absolute', top: 0, left: 0, right: 0 },
    backdrop: { opacity: BACKDROP_OPACITY },
    synopsisBeside: { marginTop: SIZES.space2 },
    head: { gap: SIZES.space2 },
    hero: { gap: SIZES.space3 },
    headRow: { flexDirection: 'row', alignItems: 'flex-start', gap: SIZES.space3 },
    heading: { color: colours.text, fontSize: SIZES.textLg, fontWeight: 'bold' },
    words: { flex: 1, gap: SIZES.space0 },
    eyebrow: { color: colours.muted, fontSize: SIZES.textSm, fontWeight: '600' },
    title: {
      color: colours.text,
      fontSize: SIZES.textXl,
      lineHeight: SIZES.textXl * LINE_RATIO,
      fontWeight: 'bold',
    },
    byline: { color: colours.text, fontSize: SIZES.textSm },
    note: { color: colours.muted, fontSize: SIZES.textSm },
    small: { color: colours.muted, fontSize: SIZES.textSm, lineHeight: SIZES.textSm * LINE_RATIO },
    progress: { gap: SIZES.space0, paddingTop: SIZES.space0, maxWidth: SIZES.measure },
    track: { height: SIZES.space0, borderRadius: SIZES.space0, backgroundColor: colours.track },
    fill: { height: '100%', borderRadius: SIZES.space0, backgroundColor: colours.accent },
    // The actions at the left and the ways up at the right, which keep right on a row of their own.
    actionRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: SIZES.space1 },
    actions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: SIZES.space1 },
    // What is left of a video in progress, beside its buttons.
    timeLeft: {
      color: colours.text,
      fontSize: SIZES.textSm,
      fontWeight: '600',
      paddingHorizontal: SIZES.space1,
    },
    // The scores over the marks on a phone; side by side on a tablet, wrapping where they do not fit.
    panels: { gap: SIZES.space2 },
    panelsBeside: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start' },
    links: {
      flexGrow: 1,
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'flex-end',
      gap: SIZES.space1,
    },
    // A way up keeps its clear ground and takes a thin edge, so it reads as a button.
    outlined: { borderColor: colours.line },
    homeLink: { alignSelf: 'flex-start', gap: SIZES.space0 },
    action: {
      minHeight: SIZES.fieldHeight,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: SIZES.space1,
      paddingHorizontal: SIZES.space3,
      borderRadius: SIZES.radius,
      borderWidth: SIZES.focusRing,
    },
    pressed: { opacity: OPACITIES.pressed },
    disabled: { opacity: OPACITIES.disabled },
    // The raised surface under the words, translucent so the backdrop shows faintly through.
    synopsis: {
      gap: SIZES.space2,
      padding: SIZES.space3,
      borderRadius: SIZES.radius,
      backgroundColor: translucent({ colour: colours.raised, alpha: PLATE_ALPHA }),
    },
    tagline: { color: colours.text, fontSize: SIZES.text, fontStyle: 'italic' },
    summary: {
      color: colours.text,
      fontSize: SIZES.text,
      lineHeight: SIZES.text * LINE_RATIO,
      maxWidth: SIZES.measure,
    },
    section: { gap: SIZES.space2 },
    facts: { gap: SIZES.space2, maxWidth: SIZES.measure },
    fact: {
      flexDirection: 'row',
      gap: SIZES.space3,
      paddingVertical: SIZES.space1,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colours.line,
    },
    factLabel: { width: '30%', color: colours.muted, fontSize: SIZES.textSm },
    factValues: { flex: 1 },
    factValue: { flexShrink: 1, color: colours.text, fontSize: SIZES.textSm },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SIZES.space2,
      minHeight: SIZES.fieldHeight,
      paddingVertical: SIZES.space1,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colours.line,
    },
    rowTitle: { color: colours.text, fontSize: SIZES.text },
    play: { color: colours.text, fontSize: SIZES.textLg, paddingHorizontal: SIZES.space1 },
    cards: { gap: SIZES.space3 },
    episode: { flexDirection: 'row', alignItems: 'flex-start', gap: SIZES.space2 },
    person: { width: PERSON_WIDTH, alignItems: 'center', gap: SIZES.space0 },
    photo: {
      width: PHOTO_SIZE,
      height: PHOTO_SIZE,
      borderRadius: PHOTO_SIZE / 2,
      overflow: 'hidden',
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colours.raised,
    },
    initials: { color: colours.muted, fontSize: SIZES.textLg, fontWeight: 'bold' },
    personName: {
      color: colours.text,
      fontSize: SIZES.textXs,
      fontWeight: '600',
      textAlign: 'center',
    },
    personRole: { color: colours.muted, fontSize: SIZES.textXs, textAlign: 'center' },
  }),
)
