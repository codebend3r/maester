import { BUTTON_TONES, Button, classNames } from '@raven/ui'
import styles from '@/components/FavouriteButton/FavouriteButton.module.scss'
import { COMMON_COPY } from '@/lib/copy'

type FavouriteButtonProps = {
  isFavourite: boolean
  onToggle: (favourite: boolean) => void
  // What the heart is read aloud as; "Favourite" when left out.
  label?: string
  // A row's heart: no plate under it, and filled in the leaf alone once pressed.
  isBare?: boolean
  // Whether the heart says its name beside it, where a page names its actions.
  isNamed?: boolean
}

// A heart, on a page or a row: pressed for a favourite, and pressing it marks or unmarks one.
export const FavouriteButton = ({
  isFavourite,
  onToggle,
  label = COMMON_COPY.favourite,
  isBare = false,
  isNamed = false,
}: FavouriteButtonProps) => (
  <Button
    tone={isBare ? BUTTON_TONES.ghost : BUTTON_TONES.quiet}
    icon="heart"
    aria-label={label}
    aria-pressed={isFavourite}
    className={classNames([styles.favourite, isBare && styles.bare])}
    onClick={() => onToggle(!isFavourite)}
  >
    {isNamed && label}
  </Button>
)
