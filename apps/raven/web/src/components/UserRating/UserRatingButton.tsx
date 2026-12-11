import {
  type ItemDetails,
  USER_RATING_RANGE,
  USER_RATING_START,
  nearestUserRating,
} from '@raven/core'
import { BUTTON_TONES, Button } from '@raven/ui'
import { useId, useState } from 'react'
import { Modal } from '@/components/Modal/Modal'
import { USER_RATING_COPY } from '@/components/UserRating/copy'
import styles from '@/components/UserRating/UserRatingButton.module.scss'
import { useItemRating } from '@/lib/useItemRating'

type RatedItem = Pick<ItemDetails, 'id' | 'title' | 'userRating'>

type RatingDialogProps = { item: RatedItem; onClose: () => void }

// The dialog a title is rated in: a slider and a number box for one mark from 0 to 100.
const RatingDialog = ({ item, onClose }: RatingDialogProps) => {
  const scoreId = useId()
  const current = item.userRating ?? null
  const [rating, setRating] = useState(current ?? USER_RATING_START)
  const save = useItemRating({ item })
  const send = (next: number | null) => save.mutate(next, { onSuccess: onClose })
  // A box cleared or typed past an end stays inside the scale.
  const take = (typed: string) => setRating(nearestUserRating(Number(typed) || 0))
  return (
    <Modal title={USER_RATING_COPY.title(item.title)} onClose={onClose}>
      <form
        className={styles.form}
        onSubmit={(event) => {
          event.preventDefault()
          send(rating)
        }}
      >
        <label htmlFor={scoreId} className={styles.label}>
          {USER_RATING_COPY.score}
        </label>
        <output htmlFor={scoreId} className={styles.figure}>
          {rating}
          <span className={styles.scale}>{USER_RATING_COPY.outOf}</span>
        </output>
        <input
          id={scoreId}
          type="range"
          className={styles.range}
          min={USER_RATING_RANGE.min}
          max={USER_RATING_RANGE.max}
          step={1}
          value={rating}
          aria-valuetext={USER_RATING_COPY.scoreSaid(rating)}
          onChange={(event) => take(event.target.value)}
        />
        <input
          type="number"
          className={styles.box}
          min={USER_RATING_RANGE.min}
          max={USER_RATING_RANGE.max}
          step={1}
          inputMode="numeric"
          value={rating}
          aria-label={USER_RATING_COPY.score}
          onChange={(event) => take(event.target.value)}
        />
        <p className={styles.hint}>{USER_RATING_COPY.hint}</p>
        {save.isError && (
          <p className={styles.failed} role="alert">
            {USER_RATING_COPY.failed}
          </p>
        )}
        <span className={styles.actions}>
          {current !== null && (
            <Button
              type="button"
              tone={BUTTON_TONES.ghost}
              icon="trash"
              disabled={save.isPending}
              onClick={() => send(null)}
            >
              {USER_RATING_COPY.remove}
            </Button>
          )}
          <Button type="submit" tone={BUTTON_TONES.primary} disabled={save.isPending}>
            {USER_RATING_COPY.save}
          </Button>
        </span>
      </form>
    </Modal>
  )
}

type UserRatingButtonProps = { item: RatedItem }

/**
 * The account's own mark for a title, from 0 to 100 as Metacritic's runs: a
 * button that says the mark, or Rate with none, and opens the dialog it is
 * given, changed or taken back in.
 */
export const UserRatingButton = ({ item }: UserRatingButtonProps) => {
  const [isOpen, setIsOpen] = useState(false)
  const rating = item.userRating ?? null
  return (
    <>
      <Button
        icon="gauge"
        aria-haspopup="dialog"
        aria-pressed={rating !== null}
        onClick={() => setIsOpen(true)}
      >
        {rating === null ? USER_RATING_COPY.rate : USER_RATING_COPY.rated(rating)}
      </Button>
      {isOpen && <RatingDialog item={item} onClose={() => setIsOpen(false)} />}
    </>
  )
}
