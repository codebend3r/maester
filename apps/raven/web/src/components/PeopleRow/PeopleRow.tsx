import { type CastMember, personPath } from '@raven/core'
import { BUTTON_TONES, Button } from '@raven/ui'
import { useId, useRef } from 'react'
import { Link } from 'react-router-dom'
import { PersonPhoto } from '@/components/PeopleRow/PersonPhoto'
import styles from '@/components/PeopleRow/PeopleRow.module.scss'
import { SectionHeading } from '@/components/SectionHeading/SectionHeading'
import { scrollBehavior } from '@/lib/motion'

type PeopleRowProps = {
  members: readonly CastMember[]
  title: string
  // What the two buttons that scroll the row are called.
  earlier: string
  later: string
}

/**
 * People in a row: a ruled heading with round previous and next buttons
 * beside it, over large round photos (initials where TMDB has none) that
 * scroll sideways, snapping to each person, with name and role beneath, each
 * opening their page. The buttons scroll a page at a time; the list itself
 * scrolls with the keyboard too, since it takes focus.
 */
export const PeopleRow = ({ members, title, earlier, later }: PeopleRowProps) => {
  const id = useId()
  const list = useRef<HTMLUListElement>(null)

  const page = (direction: 1 | -1) => {
    const row = list.current
    if (!row) return
    row.scrollBy({ left: direction * row.clientWidth * 0.9, behavior: scrollBehavior() })
  }

  return (
    <section className={styles.section} aria-labelledby={id}>
      <SectionHeading
        id={id}
        aside={
          <>
            <Button
              tone={BUTTON_TONES.ghost}
              icon="back"
              aria-label={earlier}
              className={styles.scroll}
              onClick={() => page(-1)}
            />
            <Button
              tone={BUTTON_TONES.ghost}
              icon="next"
              aria-label={later}
              className={styles.scroll}
              onClick={() => page(1)}
            />
          </>
        }
      >
        {title}
      </SectionHeading>
      {/* oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- a scrolling region must take focus to scroll by keyboard */}
      <ul ref={list} className={styles.row} tabIndex={0} aria-labelledby={id}>
        {members.map((member) => (
          <li key={member.personId} className={styles.person}>
            <Link to={personPath(member.personId)} className={styles.personLink}>
              <span className={styles.photo}>
                <PersonPhoto person={member} />
              </span>
              <span className={styles.caption}>
                <span className={styles.name}>{member.name}</span>
                <span className={styles.role}>{member.roles.join(' / ')}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
