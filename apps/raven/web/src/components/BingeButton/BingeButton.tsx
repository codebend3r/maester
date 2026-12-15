import { useId } from 'react'
import { BINGE_LIMIT, type ItemSummary } from '@raven/core'
import { BUTTON_TONES, Button } from '@raven/ui'
import { BINGE_COPY } from '@/lib/binge'
import { useBingeProfile, useDismissBingeTip, useSetBinge } from '@/lib/useBinge'
import styles from '@/components/BingeButton/BingeButton.module.scss'
import { STORE_KEYS } from '@/stores/storage'

type BingeButtonProps = {
  item: Pick<ItemSummary, 'id' | 'type'>
  // Its popcorn beside On or Off, as a header's panel shows it over its caption, named Binging and pressed while it is.
  isCompact?: boolean
}

export const BingeButton = ({ item, isCompact = false }: BingeButtonProps) => {
  const tipId = useId()
  const { ids, hasSeenTip } = useBingeProfile()
  const setBinge = useSetBinge()
  const dismissTip = useDismissBingeTip()
  const isBinging = ids.includes(item.id)
  const isFull = !isBinging && ids.length >= BINGE_LIMIT
  const hasSeenTipInCache = window.localStorage.getItem(STORE_KEYS.bingeTip) === 'true'
  const shouldShowTip = !hasSeenTip && !hasSeenTipInCache && !isBinging
  const words = isBinging ? BINGE_COPY.binging : BINGE_COPY.add
  const compactWords = isBinging ? BINGE_COPY.on : BINGE_COPY.off
  return (
    <span className={styles.control} data-wide={isCompact ? undefined : true}>
      <Button
        icon="popcorn"
        aria-pressed={isBinging}
        aria-label={isCompact ? BINGE_COPY.binging : undefined}
        aria-disabled={isFull}
        aria-describedby={shouldShowTip ? tipId : undefined}
        title={isFull ? BINGE_COPY.limit : undefined}
        // The panel's cell is the button's whole face there, so the inviting ring stays off it.
        className={shouldShowTip && !isCompact ? styles.highlight : undefined}
        onClick={() => {
          if (!isFull) {
            window.localStorage.setItem(STORE_KEYS.bingeTip, 'true')
            setBinge.mutate({ id: item.id, binge: !isBinging })
          }
        }}
      >
        {isCompact ? compactWords : words}
      </Button>
      {shouldShowTip && !isFull && (
        <span className={styles.tip} role="note">
          <span id={tipId}>{BINGE_COPY.tip}</span>
          <Button
            tone={BUTTON_TONES.ghost}
            onClick={() => {
              window.localStorage.setItem(STORE_KEYS.bingeTip, 'true')
              dismissTip.mutate()
            }}
          >
            {BINGE_COPY.dismiss}
          </Button>
        </span>
      )}
    </span>
  )
}
