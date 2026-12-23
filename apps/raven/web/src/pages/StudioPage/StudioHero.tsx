import {
  STUDIOS_COPY,
  type Studio,
  type StudioNeighbours,
  type StudioTitles,
  canPlayStudio,
  pickFromStudio,
  studioCounts,
  watchLink,
} from '@raven/core'
import { Button, Icon } from '@raven/ui'
import { useNavigate } from 'react-router-dom'
import { StudioLogo } from '@/components/StudioLogo/StudioLogo'
import { StudioArt } from '@/pages/StudioPage/StudioArt'
import { StudioStepLink } from '@/pages/StudioPage/StudioStepLink'
import styles from '@/pages/StudioPage/StudioHero.module.scss'

type PlaySomethingProps = { titles: StudioTitles }

// Plays one of the studio's titles at random: a movie, or the next episode of a show.
const PlaySomething = ({ titles }: PlaySomethingProps) => {
  const navigate = useNavigate()
  const play = () => {
    const media = pickFromStudio({ titles })
    if (media === null) return
    const { to, state } = watchLink({ media })
    void navigate(to, { state })
  }
  return (
    <Button icon="play" className={styles.play} onClick={play}>
      {STUDIOS_COPY.playSomething}
    </Button>
  )
}

type StudioSwitchProps = { neighbours: StudioNeighbours; libraryId: number | null }

// The studios either side in the wall's order, each by its logo.
const StudioSwitch = ({ neighbours: { previous, next }, libraryId }: StudioSwitchProps) => (
  <nav className={styles.switch} aria-label={STUDIOS_COPY.changeStudio}>
    <StudioStepLink
      studio={previous}
      libraryId={libraryId}
      className={styles.step}
      label={STUDIOS_COPY.previous(previous.name)}
    >
      <Icon name="back" />
      <StudioLogo studio={previous} className={styles.stepLogo} isDecorative />
    </StudioStepLink>
    <StudioStepLink
      studio={next}
      libraryId={libraryId}
      className={styles.step}
      label={STUDIOS_COPY.next(next.name)}
    >
      <StudioLogo studio={next} className={styles.stepLogo} isDecorative />
      <Icon name="next" />
    </StudioStepLink>
  </nav>
)

type StudioHeroProps = {
  titleId: string
  studio: Studio
  // Its titles, or null while they are read: the logo and the counts are known from the wall by then.
  titles: StudioTitles | null
  neighbours: StudioNeighbours | null
  libraryId: number | null
}

/**
 * The top of a studio's page: its logo as large as a title over art from one of its titles, what
 * it holds, something of it to play, and the studios before and after it.
 */
export const StudioHero = ({ titleId, studio, titles, neighbours, libraryId }: StudioHeroProps) => (
  <header className={styles.hero}>
    {titles !== null && (
      <div className={styles.behind}>
        <StudioArt key={studio.key} titles={titles} />
      </div>
    )}
    <h1 id={titleId} key={studio.key} className={styles.name}>
      <StudioLogo studio={studio} className={styles.logo} />
    </h1>
    <div className={styles.about}>
      {titles !== null && canPlayStudio(titles) && <PlaySomething titles={titles} />}
      <p className={styles.counts}>{studioCounts(studio)}</p>
    </div>
    {neighbours !== null && <StudioSwitch neighbours={neighbours} libraryId={libraryId} />}
  </header>
)
