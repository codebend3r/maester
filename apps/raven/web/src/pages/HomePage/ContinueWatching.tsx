import {
  ITEM_IMAGE_KINDS,
  type MediaItem,
  type PosterEntry,
  artItemIdOf,
  cardLink,
  formatRuntime,
  mediaLabel,
  pictureParts,
  tileWords,
  watchLink,
} from '@raven/core'
import { BUTTON_TONES, ButtonLink, Icon, FactParts, classNames } from '@raven/ui'
import { useQuery } from '@tanstack/react-query'
import { type ComponentType, useEffect, useId } from 'react'
import { CardLink } from '@/components/CardLink/CardLink'
import { MENU_PLACEMENTS } from '@/components/MediaMenu/MediaMenu'
import { useCardMenu } from '@/components/MediaMenu/useCardMenu'
import { ResumeBar } from '@/components/ResumeBar/ResumeBar'
import { SectionHeading } from '@/components/SectionHeading/SectionHeading'
import { api } from '@/lib/api'
import { HOME_CONTINUE_COUNT } from '@/lib/homeContinue'
import { notesPainted } from '@/lib/homePictures'
import { type ItemPicture, itemPicture, pictureOrFrame } from '@/lib/itemPicture'
import { itemQuery } from '@/lib/queries'
import { NEAR_SCREEN, useSeenOnScreen } from '@/lib/useOnScreen'
import { HOME_COPY } from '@/pages/HomePage/copy'
import styles from '@/pages/HomePage/ContinueWatching.module.scss'
import frames from '@/pages/HomePage/HomeFrames.module.scss'
import { APP_PATHS } from '@/lib/appPaths'
import { HOME_PICTURE_SECTIONS, type TitleArt, usePictureMemory } from '@/stores/pictureMemory'

// "23m left", "1h 12m left"; null until the video's length is known.
export const timeLeft = (media: MediaItem): string | null => {
  if (media.duration == null) return null
  const left = formatRuntime(media.duration - media.position)
  return left == null ? null : HOME_COPY.timeLeft(left)
}

// A tile's backdrop: half the page across the two columns, all of it under 48rem.
export const TILE_BACKDROP_SIZES = 'auto, (max-width: 48rem) 100vw, 50vw'

const noteContinue = notesPainted(HOME_PICTURE_SECTIONS.continueWatching)

// The show's or film's backdrop at every width it comes in.
const backdropOf = ({ id, backdropVersion }: TitleArt): ItemPicture =>
  itemPicture({ id, kind: ITEM_IMAGE_KINDS.backdrop, version: backdropVersion })

type TileArtProps = {
  entry: PosterEntry
  // Whether the tile has come near the screen; until it has, its show's page is not asked for.
  isNear: boolean
}

/**
 * The art a tile wears: its backdrop and the title's logo for the corner.
 * An episode's summary carries neither version, so the show's page is read
 * once through the query cache every page shares; until it is, the tile wears
 * what it wore on the last visit.
 */
const useTileArt = ({ entry: { media }, isNear }: TileArtProps) => {
  const artId = media.item === null ? null : artItemIdOf(media.item)
  const { data } = useQuery({ ...itemQuery(artId ?? 0), enabled: artId !== null && isNear })
  const remembered = usePictureMemory(({ art }) => art.find(({ id }) => id === artId))
  useEffect(() => {
    if (data !== undefined) usePictureMemory.getState().noteArt(data)
  }, [data])
  const art = data ?? remembered
  return {
    backdrop: pictureOrFrame({ picture: art && backdropOf(art), media }),
    logo: art === undefined ? null : api.logoUrl({ id: art.id, version: art.logoVersion }),
  }
}

const TITLE_KINDS = { linked: 'linked', plain: 'plain' } as const
type TitleKind = (typeof TITLE_KINDS)[keyof typeof TITLE_KINDS]

type TileTitleProps = {
  page: ReturnType<typeof cardLink>
  title: string
  label: string
  // The title's logo, which stands for its name where there is one.
  logo: string | null
  onContextMenu: ReturnType<typeof useCardMenu>['onContextMenu']
}

type LinkedTitleProps = TileTitleProps

const LinkedTitle = ({ page, title, label, logo, onContextMenu }: LinkedTitleProps) => (
  <CardLink
    {...page}
    className={`${logo ? styles.logoSlot : styles.title} ${styles.link}`}
    aria-label={label}
    onContextMenu={onContextMenu}
  >
    {logo ? (
      <img className={styles.logo} src={logo} alt="" decoding="async" onLoad={noteContinue} />
    ) : (
      title
    )}
  </CardLink>
)

type PlainTitleProps = TileTitleProps

const PlainTitle = ({ title, logo }: PlainTitleProps) =>
  logo ? (
    <span className={styles.logoSlot}>
      <img className={styles.logo} src={logo} alt={title} decoding="async" onLoad={noteContinue} />
    </span>
  ) : (
    <span className={styles.title}>{title}</span>
  )

const TILE_TITLES = {
  [TITLE_KINDS.linked]: LinkedTitle,
  [TITLE_KINDS.plain]: PlainTitle,
} as const satisfies Record<TitleKind, ComponentType<TileTitleProps>>

type ContinueTileProps = { entry: PosterEntry }

/**
 * A video in progress as a wide tile on its show's or film's backdrop, the
 * title's logo in the top left corner, standing for its name, or the name
 * along the foot where it has no logo, then the episode or year, how far in it is and how long is left. The tile resumes
 * it; its name opens its page, where it has one. A right click opens the
 * card's menu.
 */
const ContinueTile = ({ entry }: ContinueTileProps) => {
  const { media } = entry
  const menu = useCardMenu({ media, matchType: null, placement: MENU_PLACEMENTS.beside })
  const label = mediaLabel(media)
  const { title, line } = tileWords(media)
  const left = timeLeft(media)
  const page = cardLink({ media, hasPages: true })
  const TileTitle = TILE_TITLES[page.state == null ? TITLE_KINDS.linked : TITLE_KINDS.plain]
  const picture = pictureParts(media)
  const { ref, hasBeenNear } = useSeenOnScreen(NEAR_SCREEN)
  const art = useTileArt({ entry, isNear: hasBeenNear })

  return (
    <li ref={ref} className={`${frames.tile} ${styles.tile} ${menu.hostClass}`}>
      <CardLink
        {...watchLink({ media })}
        className={styles.play}
        aria-label={HOME_COPY.playTitle(label)}
        onContextMenu={menu.onContextMenu}
      >
        <span className={styles.mark}>
          <Icon name="play" size={20} />
        </span>
      </CardLink>
      {art.logo && (
        <TileTitle
          page={page}
          title={title}
          label={label}
          logo={art.logo}
          onContextMenu={menu.onContextMenu}
        />
      )}
      <span className={styles.copy}>
        {!art.logo && (
          <TileTitle
            page={page}
            title={title}
            label={label}
            logo={null}
            onContextMenu={menu.onContextMenu}
          />
        )}
        {(line || picture.length > 0) && (
          <span className={styles.line}>
            {line && <span>{line}</span>}
            <FactParts parts={picture} />
          </span>
        )}
        {left && (
          <span className={styles.progress}>
            <ResumeBar media={media} className={styles.bar} />
            <span className={styles.left}>{left}</span>
          </span>
        )}
      </span>
      <span className={styles.backdrop}>
        {art.backdrop.url && (
          <img
            className={styles.picture}
            src={art.backdrop.url}
            srcSet={art.backdrop.srcSet ?? undefined}
            sizes={TILE_BACKDROP_SIZES}
            alt=""
            loading="lazy"
            decoding="async"
            // A frame grab is the account's alone, so it is not asked for ahead.
            onLoad={art.backdrop.srcSet === null ? undefined : noteContinue}
          />
        )}
      </span>
      {menu.menu}
    </li>
  )
}

type ContinueTilesProps = {
  entries: readonly PosterEntry[]
  id?: string
  // Whether these are home's first few of more, which drop an odd last tile where they are two across.
  isCapped?: boolean
}

// The tiles, two across, three on the widest screens, one for each video in progress.
export const ContinueTiles = ({ entries, id, isCapped = false }: ContinueTilesProps) => (
  <ul id={id} className={classNames([frames.tiles, isCapped && frames.capped])}>
    {entries.map((entry) => (
      <ContinueTile key={entry.media.id} entry={entry} />
    ))}
  </ul>
)

type ContinueWatchingProps = { entries: PosterEntry[] }

// Of `HOME_CONTINUE_COUNT`, the most that fill whole rows two across, which every screen but the widest shows.
const EVEN_CONTINUE_COUNT = HOME_CONTINUE_COUNT - (HOME_CONTINUE_COUNT % 2)

/**
 * The first few videos in progress, the most recently watched first, as wide
 * tiles: three rows of three on the widest screens, four rows of two below
 * them. How many is `HOME_CONTINUE_COUNT`, less an odd last one two across;
 * when there are more than that, See all, with an arrow, goes to the page
 * that lists every one.
 */
export const ContinueWatching = ({ entries }: ContinueWatchingProps) => {
  const id = useId()
  const hasMore = entries.length > EVEN_CONTINUE_COUNT
  return (
    <section className={frames.section} aria-labelledby={id}>
      <SectionHeading
        id={id}
        aside={
          hasMore && (
            <ButtonLink
              tone={BUTTON_TONES.ghost}
              to={APP_PATHS.continueWatching}
              aria-label={HOME_COPY.seeAllLabel(entries.length)}
            >
              {HOME_COPY.seeAll(entries.length)}
              <Icon name="next" size={16} />
            </ButtonLink>
          )
        }
      >
        {HOME_COPY.continueWatching}
      </SectionHeading>
      <ContinueTiles
        entries={entries.slice(0, HOME_CONTINUE_COUNT)}
        isCapped={entries.length >= HOME_CONTINUE_COUNT}
      />
    </section>
  )
}
