import { STUDIOS_COPY } from '@raven/core'
import { useId } from 'react'
import { BackButton, HOME } from '@/components/BackButton/BackButton'
import { PageTitle } from '@/components/PageTitle/PageTitle'
import { StudioToolbar } from '@/components/StudioWall/StudioToolbar'
import { StudioWall } from '@/components/StudioWall/StudioWall'
import { useAddressSearch } from '@/lib/useSearch'
import styles from '@/pages/StudiosPage/StudiosPage.module.scss'

/**
 * `/studios`: every studio behind the movies and shows of every library the viewer may see, as a
 * wall of logos to search and put in order, each opening its own page.
 */
export const StudiosPage = () => {
  const id = useId()
  const search = useAddressSearch()
  return (
    <section className={styles.page} aria-labelledby={id}>
      <BackButton fallback={HOME} className={styles.back} />
      <PageTitle id={id} icon="studio" className={styles.title}>
        {STUDIOS_COPY.title}
      </PageTitle>
      <div className={styles.tools}>
        <StudioToolbar search={search} />
      </div>
      <div className={styles.studios}>
        <StudioWall libraryId={null} search={search} />
      </div>
    </section>
  )
}
