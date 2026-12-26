import { Chip } from '@/layouts/Chip.touch'
import { GRID_MORE_COPY } from '@/layouts/copy'
import { type TryAgainProps, gridMoreFor } from '@/layouts/GridMore'
import { SIZES } from '@/theme/appTheme'
import { APP_ICONS } from '@/theme/icons'

const TryAgain = ({ onRetry }: TryAgainProps) => (
  <Chip
    icon={APP_ICONS.rescan}
    label={GRID_MORE_COPY.tryAgain}
    onPress={onRetry}
    text={GRID_MORE_COPY.tryAgain}
  />
)

// The foot of a grid read a page at a time, under the thumb.
export const TouchGridMore = gridMoreFor({ sizes: SIZES, TryAgain })
