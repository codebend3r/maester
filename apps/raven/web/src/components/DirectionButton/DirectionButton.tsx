import { type SortDirection, reversedDirection } from '@raven/core'
import { BUTTON_TONES, Button } from '@raven/ui'
import { DIRECTION_BUTTON_COPY } from '@/components/DirectionButton/copy'

type DirectionButtonProps = {
  direction: SortDirection
  // What each way is called for what the list is sorted on: "Newest first", "A to Z".
  labels: Readonly<Record<SortDirection, string>>
  // Its place in the toolbar it stands in.
  className?: string | undefined
  onReverse: () => void
}

// The button beside a sort that turns the order around, saying which way it runs now.
export const DirectionButton = ({
  direction,
  labels,
  className,
  onReverse,
}: DirectionButtonProps) => (
  <Button
    tone={BUTTON_TONES.ghost}
    icon={direction}
    className={className}
    title={DIRECTION_BUTTON_COPY.sortInstead(labels[reversedDirection(direction)])}
    onClick={onReverse}
  >
    <span className="visually-hidden">{DIRECTION_BUTTON_COPY.order}</span>
    {labels[direction]}
  </Button>
)
