import { useMutation, useQueryClient } from '@tanstack/react-query'
import {
  ITEM_IMAGE_KINDS,
  SAGA_BACKDROP_TYPES,
  SLIDESHOW_MOTIONS,
  type Saga,
  type SagaBackdrop,
  sagaCover,
  sagaPictures,
} from '@raven/core'
import { type FormEvent, useId, useState } from 'react'
import { BUTTON_TONES, Button } from '@raven/ui'
import { api } from '@/lib/api'
import { useModal } from '@/lib/useModal'
import { afterSagaBackdrop } from '@raven/ui/headless'
import { ravenQueries } from '@/lib/queries'
import { SAGA_COPY } from '@/pages/SagaPage/copy'
import styles from '@/pages/SagaPage/SagaBackdropDialog.module.scss'
import { COMMON_COPY } from '@/lib/copy'
import { MODAL_WIDTHS, ModalFrame } from '@/components/Modal/Modal'
import { Alert, ALERT_TONES } from '@/components/Alert/Alert'

// A way for the slideshow to go, or `off` for the cover held still.
const CHOICES = { ...SLIDESHOW_MOTIONS, off: 'off' } as const

type Choice = (typeof CHOICES)[keyof typeof CHOICES]

const LABELS = SAGA_COPY.motions satisfies Record<Choice, { label: string; hint: string }>

/**
 * A movie's tile: one across a phone, else as many as fit the modal at 16rem
 * or more each, so under twice that wide.
 */
export const SAGA_PICTURE_SIZES = 'auto, (max-width: 30rem) 100vw, 24rem'

type SagaBackdropDialogProps = {
  libraryId: number
  saga: Saga
  onClose: () => void
}

/**
 * Edit backdrop: whether a saga's page shows its movies' backdrops in turn,
 * and how each comes in, or holds its cover still, and which movie's that
 * is. A native modal <dialog> traps focus and closes on Escape.
 */
export const SagaBackdropDialog = ({ libraryId, saga, onClose }: SagaBackdropDialogProps) => {
  const modal = useModal()
  const ids = { choice: useId(), cover: useId() }
  const queryClient = useQueryClient()
  const [choice, setChoice] = useState<Choice>(
    saga.backdrop.type === SAGA_BACKDROP_TYPES.slideshow ? saga.backdrop.motion : CHOICES.off,
  )
  /**
   * The cover the page shows, so a pick whose movie has left the saga starts
   * on the one standing in for it, and kept while the motions are tried.
   */
  const [coverId, setCoverId] = useState(sagaCover(saga)?.id ?? null)

  const chosen = (): SagaBackdrop | null => {
    if (choice !== CHOICES.off) return { type: SAGA_BACKDROP_TYPES.slideshow, motion: choice }
    return coverId == null ? null : { type: SAGA_BACKDROP_TYPES.still, itemId: coverId }
  }

  const save = useMutation({
    mutationFn: (backdrop: SagaBackdrop) =>
      api.setSagaBackdrop({ libraryId, sagaId: saga.tmdbId, backdrop }),
    // The saga takes the answer at once, so the dialog closes on it, not on the reading again.
    onSuccess: (backdrop) => {
      afterSagaBackdrop({
        queryClient,
        queries: ravenQueries,
        libraryId,
        sagaId: saga.tmdbId,
        backdrop,
      }).catch(() => undefined)
      modal.close()
    },
  })

  const submit = (event: FormEvent) => {
    event.preventDefault()
    const backdrop = chosen()
    if (backdrop) save.mutate(backdrop)
  }

  return (
    <ModalFrame
      modal={modal}
      width={MODAL_WIDTHS.regular}
      title={SAGA_COPY.editBackdrop}
      onClose={onClose}
    >
      <form className={styles.form} onSubmit={submit}>
        <fieldset className={styles.field}>
          <legend>{SAGA_COPY.slideshow}</legend>
          <p className={styles.hint}>{SAGA_COPY.slideshowHint}</p>
          {Object.values(CHOICES).map((each) => (
            <div key={each} className={styles.choice}>
              <input
                id={`${ids.choice}-${each}`}
                type="radio"
                name={ids.choice}
                checked={choice === each}
                disabled={each === CHOICES.off && coverId == null}
                onChange={() => setChoice(each)}
                aria-describedby={`${ids.choice}-${each}-hint`}
              />
              <label htmlFor={`${ids.choice}-${each}`}>{LABELS[each].label}</label>
              <p id={`${ids.choice}-${each}-hint`} className={styles.hint}>
                {LABELS[each].hint}
              </p>
            </div>
          ))}
        </fieldset>

        {choice === CHOICES.off && (
          <fieldset className={styles.field}>
            <legend>{SAGA_COPY.picture}</legend>
            <ul className={styles.pictures}>
              {sagaPictures(saga).map((picture) => (
                <li key={picture.id} className={styles.picture}>
                  <input
                    id={`${ids.cover}-${picture.id}`}
                    type="radio"
                    name={ids.cover}
                    className="visually-hidden"
                    checked={coverId === picture.id}
                    onChange={() => setCoverId(picture.id)}
                  />
                  <label htmlFor={`${ids.cover}-${picture.id}`}>
                    <img
                      src={api.sagaPictureUrl(picture)}
                      srcSet={
                        api.itemImageSrcSet({ ...picture, kind: ITEM_IMAGE_KINDS.backdrop }) ??
                        undefined
                      }
                      sizes={SAGA_PICTURE_SIZES}
                      alt=""
                      loading="lazy"
                      decoding="async"
                    />
                    <span className={styles.caption}>{picture.title}</span>
                  </label>
                </li>
              ))}
            </ul>
          </fieldset>
        )}

        {save.isError && (
          <Alert tone={ALERT_TONES.callout}>{SAGA_COPY.saveFailed(save.error.message)}</Alert>
        )}

        <div className={styles.actions}>
          <Button onClick={modal.close}>{COMMON_COPY.cancel}</Button>
          <Button type="submit" tone={BUTTON_TONES.primary} disabled={save.isPending || !chosen()}>
            {SAGA_COPY.save}
          </Button>
        </div>
      </form>
    </ModalFrame>
  )
}
