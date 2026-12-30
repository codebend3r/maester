import { Icon } from '@raven/ui'
import { type ComponentType, type ReactNode, useId } from 'react'
import { Link } from 'react-router-dom'
import { SectionHeading } from '@/components/SectionHeading/SectionHeading'
import { useDrawnFirst } from '@/lib/useDrawnFirst'
import { HOME_COPY } from '@/pages/HomePage/copy'
import frames from '@/pages/HomePage/HomeFrames.module.scss'
import styles from '@/pages/HomePage/Shelf.module.scss'

const SHELF_STATES = { empty: 'empty', filled: 'filled' } as const
type ShelfState = (typeof SHELF_STATES)[keyof typeof SHELF_STATES]

type ShelfBodyProps = { children: ReactNode }

const EmptyShelf = () => <p className={styles.empty}>{HOME_COPY.emptyShelf}</p>

type FilledShelfProps = ShelfBodyProps

const FilledShelf = ({ children }: FilledShelfProps) => <ul className={frames.row}>{children}</ul>

// How many of a shelf's cards draw before Home shows: as many as the widest screen shows at once (`--shelf-columns`).
const SHELF_FIRST_CARDS = 12

const SHELF_BODIES = {
  [SHELF_STATES.empty]: EmptyShelf,
  [SHELF_STATES.filled]: FilledShelf,
} as const satisfies Record<ShelfState, ComponentType<ShelfBodyProps>>

type ShelfProps<Item> = {
  title: ReactNode
  // What sits at the heading's right: a library shelf's order toggle on Home.
  aside?: ReactNode
  items: readonly Item[]
  // One item's card, its own `li`.
  renderCard: (item: Item) => ReactNode
}

/**
 * A row of cards under its ruled heading, or a line saying it has none yet.
 * Its first cards draw with the page and the rest of its fifty after.
 */
export const Shelf = <Item,>({ title, aside, items, renderCard }: ShelfProps<Item>) => {
  const id = useId()
  const drawn = useDrawnFirst({ items, first: SHELF_FIRST_CARDS })
  const Body = SHELF_BODIES[items.length === 0 ? SHELF_STATES.empty : SHELF_STATES.filled]
  return (
    <section className={frames.section} aria-labelledby={id}>
      <SectionHeading id={id} aside={aside}>
        {title}
      </SectionHeading>
      <Body>{drawn.map(renderCard)}</Body>
    </section>
  )
}

type ShelfHeadingLinkProps = { to: string; children: ReactNode }

/**
 * A shelf's heading as the way into its library, or to the person whose
 * titles it holds: the whole line, the name at the left and an arrow at the
 * right, which a phone words as See all, as the phone app does.
 */
export const ShelfHeadingLink = ({ to, children }: ShelfHeadingLinkProps) => (
  <Link to={to} className={styles.headingLink}>
    <span className={styles.headingName}>{children}</span>
    <span className={styles.headingArrow}>
      <Icon name="next" size={24} />
    </span>
    <span className={styles.headingSeeAll} aria-hidden="true">
      {HOME_COPY.seeAllShelf}
    </span>
  </Link>
)
