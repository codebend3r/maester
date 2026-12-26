import { GRID_MORE_COPY } from '@/layouts/copy'
import { useOpeningFocus } from '@/layouts/focus'
import { FocusBand } from '@/layouts/FocusBand'
import { type TryAgainProps, gridMoreFor } from '@/layouts/GridMore'
import { PlateButton } from '@/layouts/tvControls'
import { APP_ICONS } from '@/theme/icons'
import { TV_SIZES } from '@/theme/tvSizes'

/**
 * The remote's way to ask again. On a page that has read nothing yet it takes the opening focus,
 * and leaves it to be given again, so the first card has it once the cards come.
 */
const TryAgain = ({ onRetry }: TryAgainProps) => {
  const { isOpening } = useOpeningFocus()
  return (
    <FocusBand>
      <PlateButton
        icon={APP_ICONS.rescan}
        isPreferred={isOpening}
        label={GRID_MORE_COPY.tryAgain}
        onPress={onRetry}
        text={GRID_MORE_COPY.tryAgain}
      />
    </FocusBand>
  )
}

// The foot of a grid read a page at a time, on a TV.
export const FocusGridMore = gridMoreFor({ sizes: TV_SIZES, TryAgain })
