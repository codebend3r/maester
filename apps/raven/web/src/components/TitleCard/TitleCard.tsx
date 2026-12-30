import { type AppPath, type ItemSummary, itemPath } from '@raven/core'
import { Link } from 'react-router-dom'
import { ItemPoster } from '@/components/PosterImage/PosterImage'
import { POSTER_SIZES, type PosterSizes } from '@/lib/posters'
import styles from '@/components/TitleCard/TitleCard.module.scss'

type PosterTitleCardProps = {
  // The item whose poster the card wears.
  poster: ItemSummary
  to: AppPath
  title: string
  facts: readonly string[]
  // How wide the container shows the poster; a grid's columns unless it says.
  sizes?: PosterSizes
}

// A poster that opens a page, its title and facts beneath, a dot apart.
export const PosterTitleCard = ({
  poster: item,
  to,
  title,
  facts,
  sizes = POSTER_SIZES.grid,
}: PosterTitleCardProps) => (
  <li className={styles.card}>
    <Link to={to} className={styles.link}>
      <span className={styles.poster}>
        <ItemPoster item={item} sizes={sizes} />
      </span>
      <span className={styles.words}>
        <span className={styles.title}>{title}</span>
        <span className={styles.facts}>
          {facts.map((fact) => (
            <span key={fact}>{fact}</span>
          ))}
        </span>
      </span>
    </Link>
  </li>
)

type TitleCardProps = { item: ItemSummary; sizes?: PosterSizes }

/**
 * A favourite show or season, or a title a person worked on, as a poster
 * that opens its page, its title and facts beneath: a season names its show.
 */
export const TitleCard = ({ item, sizes }: TitleCardProps) => (
  <PosterTitleCard
    poster={item}
    to={itemPath(item) ?? '/'}
    title={item.title}
    sizes={sizes}
    facts={[item.show?.title ?? null, item.year == null ? null : String(item.year)].filter(
      (fact): fact is string => fact != null,
    )}
  />
)
