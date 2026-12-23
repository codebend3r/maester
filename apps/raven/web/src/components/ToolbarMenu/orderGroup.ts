import { SORT_DIRECTIONS, type SortDirection } from '@raven/core'
import type { ToolbarMenuGroup } from '@/components/ToolbarMenu/ToolbarMenu'
import { TOOLBAR_MENU_COPY } from '@/components/ToolbarMenu/copy'

type OrderGroupProps = {
  direction: SortDirection
  // What each way is called for what the list is sorted on: "Newest first", "A to Z".
  labels: Readonly<Record<SortDirection, string>>
  // Heard only when the other way is picked.
  onReverse: () => void
}

// The group of a phone's Sort menu that says which way the order runs, and turns it around.
export const orderGroup = ({
  direction,
  labels,
  onReverse,
}: OrderGroupProps): ToolbarMenuGroup => ({
  label: TOOLBAR_MENU_COPY.order,
  choices: Object.values(SORT_DIRECTIONS).map((way) => ({
    key: way,
    label: labels[way],
    icon: way,
    isChosen: way === direction,
    onPick: () => {
      if (way !== direction) onReverse()
    },
  })),
})
