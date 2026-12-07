import { Icon, classNames } from '@raven/ui'
import type { Search } from '@raven/ui/headless'
import { useId } from 'react'
import { SearchField } from '@/components/SearchField/SearchField'
import styles from '@/components/ToolbarSearch/ToolbarSearch.module.scss'

type ToolbarSearchProps = {
  search: Search
  // What the field is called, read aloud.
  label: string
  placeholder: string
  // Where the toolbar's grid places it.
  className?: string
}

/**
 * A toolbar's search: the field with the magnifier inside it. On a phone it
 * is the magnifier alone, a square a finger wide that opens into the field
 * across its row while it is typed in, and stays lit while it holds a search.
 */
export const ToolbarSearch = ({ search, label, placeholder, className }: ToolbarSearchProps) => {
  const id = useId()
  return (
    <div className={classNames([styles.search, className])}>
      <label htmlFor={id} className="visually-hidden">
        {label}
      </label>
      <span className={styles.icon}>
        <Icon name="search" size={18} />
      </span>
      <SearchField id={id} search={search} className={styles.input} placeholder={placeholder} />
    </div>
  )
}
