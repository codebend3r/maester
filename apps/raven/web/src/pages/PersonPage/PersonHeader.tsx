import { type PersonDetails, initialsOf, lifeLineOf, localDayOf } from '@raven/core'
import { BUTTON_TONES, Button, ButtonLink } from '@raven/ui'
import { useId, useLayoutEffect, useRef, useState } from 'react'
import { KeyedView, type ViewOf, type ViewsOf } from '@raven/ui/headless'
import { BackButton, HOME } from '@/components/BackButton/BackButton'
import { api } from '@/lib/api'
import { PERSON_COPY } from '@/pages/PersonPage/copy'
import styles from '@/pages/PersonPage/PersonPage.module.scss'
import { COMMON_COPY } from '@/lib/copy'

// A pixel the clamp can leave between the two heights with nothing hidden, as each rounds on its own.
const ROUNDING_PX = 1

type BiographyProps = { text: string }

/**
 * Their biography, four lines of it, with More to read the rest when four
 * hide any. That hangs on the width the page leaves it, so it is measured
 * once laid out and again as the width changes.
 */
const Biography = ({ text }: BiographyProps) => {
  const id = useId()
  const paragraph = useRef<HTMLParagraphElement>(null)
  const [isExpanded, setIsExpanded] = useState(false)
  const [isClipped, setIsClipped] = useState(false)
  useLayoutEffect(() => {
    const element = paragraph.current
    // Open, nothing overflows, so measuring would take Less away.
    if (!element || isExpanded) return undefined
    const measure = () => setIsClipped(element.scrollHeight - element.clientHeight > ROUNDING_PX)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [isExpanded])
  return (
    <div className={styles.bio}>
      <p
        id={id}
        ref={paragraph}
        className={isExpanded ? styles.biography : `${styles.biography} ${styles.clamped}`}
      >
        {text}
      </p>
      {isClipped && (
        <Button
          tone={BUTTON_TONES.ghost}
          className={styles.more}
          aria-expanded={isExpanded}
          aria-controls={id}
          onClick={() => setIsExpanded((current) => !current)}
        >
          {isExpanded ? PERSON_COPY.less : PERSON_COPY.more}
        </Button>
      )}
    </div>
  )
}

// Whether a person shows their photo or, with none, their initials.
const PHOTO_KEYS = { photo: 'photo', initials: 'initials' } as const

type PhotoProps = { src: string }

const Photo = ({ src }: PhotoProps) => <img src={src} alt="" decoding="async" />

type InitialsProps = { name: string }

const Initials = ({ name }: InitialsProps) => <span aria-hidden="true">{initialsOf(name)}</span>

type PortraitProps = {
  [PHOTO_KEYS.photo]: PhotoProps
  [PHOTO_KEYS.initials]: InitialsProps
}

const PORTRAITS = {
  [PHOTO_KEYS.photo]: Photo,
  [PHOTO_KEYS.initials]: Initials,
} as const satisfies ViewsOf<PortraitProps>

type PortraitOfProps = { photo: string | null; name: string }

const portraitOf = ({ photo, name }: PortraitOfProps): ViewOf<PortraitProps> => {
  if (photo) return { key: PHOTO_KEYS.photo, props: { src: photo } }
  return { key: PHOTO_KEYS.initials, props: { name } }
}

type PersonHeaderProps = {
  person: PersonDetails
  headingId: string
  eyebrow: string | null
}

/**
 * Who they are: the way back, their photo or initials, the eyebrow over
 * their name, when and where they were born, their biography, and where
 * IMDb and TMDB keep them.
 */
export const PersonHeader = ({ person, headingId, eyebrow }: PersonHeaderProps) => {
  const photo = api.photoUrl({ personId: person.id, photoVersion: person.photoVersion })
  const { profile } = person
  // Read once as the header mounts, so a render never reads the clock.
  const [today] = useState(() => localDayOf(new Date()))
  const life = lifeLineOf({ profile, today })
  return (
    <header className={styles.header}>
      <BackButton fallback={HOME} className={styles.back} />
      <span className={photo ? styles.photo : `${styles.photo} ${styles.initials}`}>
        <KeyedView<PortraitProps>
          views={PORTRAITS}
          view={portraitOf({ photo, name: person.name })}
        />
      </span>
      <div className={styles.about}>
        <hgroup className={styles.named}>
          {eyebrow && <p className={styles.eyebrow}>{eyebrow}</p>}
          <h1 id={headingId} className={styles.name}>
            {person.name}
          </h1>
        </hgroup>
        {life && <p className={styles.life}>{life}</p>}
        {profile?.biography && (
          // Keyed by its text, so a biography TMDB rewrites is measured afresh.
          <Biography key={profile.biography} text={profile.biography} />
        )}
        <ul className={styles.links}>
          {profile?.imdbId && (
            <li>
              <ButtonLink
                to={`https://www.imdb.com/name/${profile.imdbId}/`}
                target="_blank"
                rel="noreferrer"
              >
                {COMMON_COPY.imdb}
              </ButtonLink>
            </li>
          )}
          <li>
            <ButtonLink
              to={`https://www.themoviedb.org/person/${person.tmdbId}`}
              target="_blank"
              rel="noreferrer"
            >
              {COMMON_COPY.tmdb}
            </ButtonLink>
          </li>
        </ul>
      </div>
    </header>
  )
}
