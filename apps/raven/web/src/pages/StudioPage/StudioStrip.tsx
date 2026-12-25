import { STUDIOS_COPY, type Studio, studioStrip } from '@raven/core'
import { StudioLogo } from '@/components/StudioLogo/StudioLogo'
import { StudioStepLink } from '@/pages/StudioPage/StudioStepLink'
import styles from '@/pages/StudioPage/StudioStrip.module.scss'

type StudioStripProps = {
  studios: readonly Studio[]
  studioKey: string
  libraryId: number | null
}

// Other studios to step straight to, at the foot of a studio's page, the open one marked.
export const StudioStrip = ({ studios, studioKey, libraryId }: StudioStripProps) => (
  <nav className={styles.strip} aria-label={STUDIOS_COPY.title}>
    {studioStrip({ studios, studioKey }).map((studio) => (
      <StudioStepLink
        key={studio.key}
        studio={studio}
        libraryId={libraryId}
        className={styles.studio}
        label={studio.name}
        isOpen={studio.key === studioKey}
      >
        <StudioLogo studio={studio} className={styles.logo} isDecorative loading="lazy" />
      </StudioStepLink>
    ))}
  </nav>
)
