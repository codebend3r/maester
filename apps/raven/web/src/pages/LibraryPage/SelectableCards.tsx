import type { WatchTarget } from '@raven/core'
import type { ReactNode } from 'react'
import { InLibrarySlot } from '@/components/LibrarySlot/LibrarySlot'
import { SelectButton } from '@/components/SelectButton/SelectButton'
import { SelectionBar } from '@/components/SelectionBar/SelectionBar'
import { SelectionScope, sourceOf } from '@/components/SelectionScope/SelectionScope'
import { LIBRARY_SLOTS } from '@/stores/librarySlots'
import styles from '@/pages/LibraryPage/LibraryPage.module.scss'

type SelectableCardsProps = {
  entries: readonly (readonly [string, readonly WatchTarget[]])[]
  children: ReactNode
}

/**
 * A tab's cards that can be selected: Select in the page's place for a
 * tab's tools, and the bar below. `entries` is each card's key and what marking it
 * marks.
 */
export const SelectableCards = ({ entries, children }: SelectableCardsProps) => (
  <SelectionScope {...sourceOf(entries)}>
    <InLibrarySlot name={LIBRARY_SLOTS.tools}>
      <div className={styles.selectTools}>
        <SelectButton />
      </div>
    </InLibrarySlot>
    {children}
    <SelectionBar />
  </SelectionScope>
)
