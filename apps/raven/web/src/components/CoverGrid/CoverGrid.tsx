import {
  type MediaItem,
  type ShowEntry,
  cardLink,
  cardTitle,
  mediaEntryKey,
  showEntryKey,
  showEntryPath,
} from '@raven/core'
import type { ComponentProps, ReactNode, Ref } from 'react'
import { CardLink } from '@/components/CardLink/CardLink'
import { ItemPoster, PosterImage } from '@/components/PosterImage/PosterImage'
import { SelectCheckbox } from '@/components/SelectCheckbox/SelectCheckbox'
import { Bone } from '@/components/Skeleton/Skeleton'
import { POSTER_SIZES } from '@/lib/posters'
import { pageItemOf } from '@/lib/prefetchItem'
import { useSelectable } from '@/lib/useSelectable'
import { ScoreRing } from '@/components/ScoreRing/ScoreRing'
import styles from '@/components/CoverGrid/CoverGrid.module.scss'
import { CARD_PICTURES, type CardPicture } from '@/lib/cardPictures'
import { classNames } from '@raven/ui'
import { useDrawnFirst } from '@/lib/useDrawnFirst'
import { useScreenfulCount } from '@/lib/useScreenfulCount'
import {
  type Slotted,
  type WaitingSlot,
  isWaitingSlot,
  slotEntryKey,
  slotProps,
} from '@/lib/listingSlots'

type CoverProps = {
  entry: string
  title: string
  link: Pick<ComponentProps<typeof CardLink>, 'to' | 'state' | 'prefetchItem'>
  children: ReactNode
}

/**
 * One cover and nothing else: the picture is the link to its page, named
 * by its title since no words show, and grows a little toward the pointer.
 */
const Cover = ({ entry, title, link, children }: CoverProps) => {
  const select = useSelectable({ key: entry, title })
  return (
    <li className={styles.cover} data-entry={entry} {...select.rootProps}>
      <CardLink
        {...link}
        className={styles.picture}
        aria-label={title}
        title={title}
        tabIndex={select.linkTabIndex}
      >
        {children}
      </CardLink>
      <SelectCheckbox select={select} className={styles.select} />
    </li>
  )
}

const COVER_CLASSES = {
  [CARD_PICTURES.poster]: classNames([styles.grid, styles.posters]),
  [CARD_PICTURES.frame]: styles.grid,
} as const satisfies Record<CardPicture, string>

type CoverListProps = {
  picture: CardPicture
  children: ReactNode
  ref?: Ref<HTMLUListElement>
}

// The grid of covers, posters or frame grabs, side by side with little between.
const CoverList = ({ picture, children, ref }: CoverListProps) => (
  <ul ref={ref} className={COVER_CLASSES[picture]}>
    {children}
  </ul>
)

type WaitingCoverProps = {
  picture: CardPicture
  // The place in a listing it stands in for, whose page reads once it nears the screen.
  slot?: WaitingSlot
}

// A cover on its way: a blank picture in its place.
const WaitingCover = ({ picture, slot }: WaitingCoverProps) => (
  <li className={styles.cover} {...slotProps(slot)}>
    <Bone shape={picture} />
  </li>
)

type MediaCoversProps = { items: readonly Slotted<MediaItem>[]; picture: CardPicture }

/**
 * A library's videos as nothing but their covers, each opening the video's
 * page, or the player for one with no page: posters for a library that is
 * matched, frame grabs for one that is not.
 */
export const MediaCovers = ({ items, picture }: MediaCoversProps) => {
  const drawn = useDrawnFirst({ items })
  return (
    <CoverList picture={picture}>
      {drawn.map((media) =>
        isWaitingSlot(media) ? (
          <WaitingCover key={slotEntryKey(media.at)} picture={picture} slot={media} />
        ) : (
          <Cover
            key={media.id}
            entry={mediaEntryKey(media)}
            title={cardTitle(media).title}
            link={{ ...cardLink({ media, hasPages: true }), prefetchItem: pageItemOf(media) }}
          >
            <PosterImage media={media} sizes={POSTER_SIZES.cover} />
            <ScoreRing ratings={media.item?.ratings ?? []} />
          </Cover>
        ),
      )}
    </CoverList>
  )
}

type ShowCoversProps = { shows: readonly Slotted<ShowEntry>[] }

// A TV library's shows as nothing but their posters, each opening the show's page.
export const ShowCovers = ({ shows }: ShowCoversProps) => {
  const drawn = useDrawnFirst({ items: shows })
  return (
    <CoverList picture={CARD_PICTURES.poster}>
      {drawn.map((entry) =>
        isWaitingSlot(entry) ? (
          <WaitingCover key={slotEntryKey(entry.at)} picture={CARD_PICTURES.poster} slot={entry} />
        ) : (
          <Cover
            key={entry.show.id}
            entry={showEntryKey(entry.show)}
            title={entry.show.title}
            link={{ to: showEntryPath(entry), prefetchItem: entry.show.id }}
          >
            <ItemPoster item={entry.show} sizes={POSTER_SIZES.cover} />
            <ScoreRing ratings={entry.show.ratings} />
          </Cover>
        ),
      )}
    </CoverList>
  )
}

// How many blank covers stand in before the grid is measured: a screen's worth at 1440 wide.
const SKELETON_COUNT = 24

type CoverGridSkeletonProps = { picture: CardPicture }

// The covers while they are on their way: blank pictures in their places, down to the window's bottom.
export const CoverGridSkeleton = ({ picture }: CoverGridSkeletonProps) => {
  const { holdList, count: screenful } = useScreenfulCount({ fallback: SKELETON_COUNT })
  return (
    <CoverList ref={holdList} picture={picture}>
      {Array.from({ length: screenful }, (_, index) => (
        <WaitingCover key={index} picture={picture} />
      ))}
    </CoverList>
  )
}
