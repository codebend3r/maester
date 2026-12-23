import { useQuery } from '@tanstack/react-query'
import {
  type ItemDetails,
  STUDIOS_COPY,
  type StudioMark,
  alsoFromStudio,
  studioItems,
  studioPath,
  titleStudio,
} from '@raven/core'
import { Icon } from '@raven/ui'
import { useId } from 'react'
import { Link } from 'react-router-dom'
import { SectionHeading } from '@/components/SectionHeading/SectionHeading'
import { StudioLogo } from '@/components/StudioLogo/StudioLogo'
import { TitleCard } from '@/components/TitleCard/TitleCard'
import { studioQuery } from '@/lib/queries'
import { wearTint } from '@/lib/studioTint'
import { VISIT_FROM_TITLE, useStudioBehind } from '@/lib/studioVisit'
import { NEAR_SCREEN, useSeenOnScreen } from '@/lib/useOnScreen'
import styles from '@/components/StudioLinks/StudioLinks.module.scss'

type StudioLinksProps = { details: Pick<ItemDetails, 'id' | 'studios'> }

// The one studio the page speaks of, by where it was opened from.
const useTitleStudio = ({ details }: StudioLinksProps): StudioMark | null => {
  const behind = useStudioBehind()
  return titleStudio({ studios: details.studios, behind: behind?.key ?? null })
}

type MoreFromLinkProps = { studio: StudioMark }

const MoreFromLink = ({ studio }: MoreFromLinkProps) => (
  <Link
    ref={wearTint(studio.tint)}
    to={studioPath({ studioKey: studio.key, libraryId: null })}
    state={VISIT_FROM_TITLE}
    className={styles.more}
    aria-label={STUDIOS_COPY.moreFromStudio(studio.name)}
    data-wide
  >
    {STUDIOS_COPY.moreFrom}
    <StudioLogo studio={studio} className={styles.logo} isDecorative />
    <Icon name="next" size={16} />
  </Link>
)

// Among a title's actions, the way to its studio, by its logo; nothing where none is known.
export const MoreFromStudio = ({ details }: StudioLinksProps) => {
  const studio = useTitleStudio({ details })
  return studio !== null && <MoreFromLink studio={studio} />
}

type AlsoFromRowProps = { titleId: ItemDetails['id']; studio: StudioMark }

const AlsoFromRow = ({ titleId, studio }: AlsoFromRowProps) => {
  const headingId = useId()
  const { ref, hasBeenNear } = useSeenOnScreen(NEAR_SCREEN)
  const { data } = useQuery({
    ...studioQuery({ studioKey: studio.key, libraryId: null }),
    enabled: hasBeenNear,
  })
  const others =
    data === undefined ? [] : studioItems(alsoFromStudio({ titles: data, itemId: titleId }))
  return (
    <div ref={ref} className={styles.near}>
      {others.length > 0 && (
        <section className={styles.also} aria-labelledby={headingId}>
          <SectionHeading id={headingId}>{STUDIOS_COPY.alsoFrom(studio.name)}</SectionHeading>
          <ul className={styles.titles}>
            {others.map((item) => (
              <TitleCard key={item.id} item={item} />
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}

// A few more titles from the same studio, read as the page nears them; nothing when there are none.
export const AlsoFromStudio = ({ details }: StudioLinksProps) => {
  const studio = useTitleStudio({ details })
  return studio !== null && <AlsoFromRow key={studio.key} titleId={details.id} studio={studio} />
}
