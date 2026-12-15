import type { WatchTarget } from '@raven/core'
import type { ReactNode } from 'react'
import { SelectButton } from '@/components/SelectButton/SelectButton'
import { SelectionBar } from '@/components/SelectionBar/SelectionBar'
import {
  SelectionScope,
  sourceOf,
  useSelectionScope,
} from '@/components/SelectionScope/SelectionScope'
import styles from '@/pages/LibraryPage/LibraryPage.module.scss'

type SelectableCardsProps = {
  entries: readonly (readonly [string, readonly WatchTarget[]])[]
  children: ReactNode
}

/**
 * A tab's cards that can be selected, with the bar below. `entries` is each
 * card's key and what marking it marks.
 */
export const SelectableCards = ({ entries, children }: SelectableCardsProps) => (
  <SelectionScope {...sourceOf(entries)}>
    {children}
    <SelectionBar />
  </SelectionScope>
)

// Select alone in the page's place for a tab's tools, there while the tab's cards can be selected.
export const SelectTools = () => {
  const scope = useSelectionScope()
  return (
    scope !== null && (
      <div className={styles.selectTools}>
        <SelectButton />
      </div>
    )
  )
}
