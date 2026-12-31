import { ITEM_IMAGE_KINDS, type ItemDetails, mediaLabel, watchLink } from '@raven/core'
import { Icon } from '@raven/ui'
import { Link } from 'react-router-dom'
import { BINGE_CARD_COPY } from '@/components/BingeCard/copy'
import { useBingeFacts } from '@/components/BingeCard/useBingeFacts'
import { CardLink } from '@/components/CardLink/CardLink'
import { ResumeBar } from '@/components/ResumeBar/ResumeBar'
import { Bone, SkeletonPanel } from '@/components/Skeleton/Skeleton'
import { api } from '@/lib/api'
import { COMMON_COPY } from '@/lib/copy'
import { notesPainted } from '@/lib/homePictures'
import { itemPicture, pictureOrFrame } from '@/lib/itemPicture'
import { HOME_PICTURE_SECTIONS } from '@/stores/pictureMemory'
import styles from '@/components/BingeCard/BingeCard.module.scss'

/**
 * The card's backdrop: the first card spans the Binge grid's two columns, the rest take one, and
 * the card does not know which it is, so it allows for the whole screen, or for a phone's card, up
 * to 34rem tall with its words, where the height sets how wide the picture is drawn. Never `auto`,
 * which goes by the card's width alone.
 */
export const BINGE_BACKDROP_SIZES = 'max(100vw, 60rem)'

const noteBinge = notesPainted(HOME_PICTURE_SECTIONS.binge)

type BingeCardProps = { details: ItemDetails }

/**
 * A binged movie or show as a jumbo card on its backdrop: its logo in the top
 * left corner, standing for its name, or its title in the display face where
 * it has no logo, then its year and length, the episode it is on, its two
 * leading stars and a snippet of the synopsis (the episode's, for a show).
 * Across the foot, how far along it is, with how long is left at the bottom
 * right, or the episode to start on where it is not started yet. The card
 * resumes it; the logo or title opens its page.
 */
export const BingeCard = ({ details }: BingeCardProps) => {
  const { facts, media, status, page, meta } = useBingeFacts({ details })
  const backdrop = pictureOrFrame({
    picture: itemPicture({
      id: details.id,
      kind: ITEM_IMAGE_KINDS.backdrop,
      version: details.backdropVersion,
    }),
    media,
  })
  const logo = api.logoUrl({ id: details.id, version: details.logoVersion })

  return (
    <li className={`${styles.frame} ${styles.card}`}>
      {media && (
        <CardLink
          {...watchLink({ media })}
          className={styles.play}
          aria-label={BINGE_CARD_COPY.play(mediaLabel(media))}
        >
          <span className={styles.mark}>
            <Icon name="play" size={24} />
          </span>
        </CardLink>
      )}
      {logo && (
        <Link to={page} className={styles.logoSlot} aria-label={details.title}>
          <img className={styles.logo} src={logo} alt="" decoding="async" onLoad={noteBinge} />
        </Link>
      )}
      <span className={styles.copy}>
        {!logo && (
          <Link to={page} className={styles.title}>
            {details.title}
          </Link>
        )}
        {meta.length > 0 && <span className={styles.meta}>{meta.join(COMMON_COPY.separator)}</span>}
        {facts.episodeLine && <span className={styles.episode}>{facts.episodeLine}</span>}
        {facts.stars.length > 0 && (
          <span className={styles.stars}>
            {BINGE_CARD_COPY.starring}{' '}
            {facts.stars.map((star, index) => (
              <span key={star}>
                {index > 0 && COMMON_COPY.listSeparator}
                <span className={styles.star}>{star}</span>
              </span>
            ))}
          </span>
        )}
        {facts.synopsis && <span className={styles.synopsis}>{facts.synopsis}</span>}
      </span>
      {media && status && (
        <span className={styles.progress}>
          <ResumeBar media={media} className={styles.bar} />
          <span className={styles.status}>{status}</span>
        </span>
      )}
      <span className={styles.backdrop}>
        {backdrop.url && (
          <img
            className={styles.picture}
            src={backdrop.url}
            srcSet={backdrop.srcSet ?? undefined}
            sizes={BINGE_BACKDROP_SIZES}
            alt=""
            loading="lazy"
            decoding="async"
            // A frame grab is the account's alone, so it is not asked for ahead.
            onLoad={backdrop.srcSet === null ? undefined : noteBinge}
          />
        )}
      </span>
    </li>
  )
}

/**
 * A binged title on its way, in the card's own shape: a line for its logo in
 * the corner, its words above the foot and its progress across it.
 */
export const BingeCardSkeleton = () => (
  <SkeletonPanel className={styles.frame}>
    <span className={styles.skeletonLogo}>
      <Bone shape="heading" />
    </span>
    <span className={styles.skeletonCopy}>
      <Bone shape="small" width="short" />
      <Bone shape="text" width="most" />
      <Bone shape="text" width="half" />
    </span>
    <span className={styles.skeletonProgress}>
      <Bone shape="small" />
    </span>
  </SkeletonPanel>
)
