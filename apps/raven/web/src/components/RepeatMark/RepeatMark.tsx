import { PLAY_REPEATS, songRepeatOf } from '@raven/core'
import { Icon } from '@raven/ui'
import { useAudioQueue } from '@raven/ui/headless'
import { REPEAT_MARK_COPY } from '@/components/RepeatMark/copy'
import styles from '@/components/RepeatMark/RepeatMark.module.scss'
import { PLAY_REPEAT_ICONS, PLAY_REPEAT_NAMES } from '@/lib/playRepeat'

type RepeatMarkProps = { trackId: number }

// The small mark beside a song that plays again when it ends: Once or Always; nothing beside any other.
export const RepeatMark = ({ trackId }: RepeatMarkProps) => {
  const repeat = useAudioQueue((store) => songRepeatOf({ marks: store.marks, id: trackId }))
  return (
    repeat !== PLAY_REPEATS.off && (
      <span className={styles.mark}>
        <Icon name={PLAY_REPEAT_ICONS[repeat]} size={14} />
        <span className="visually-hidden">{REPEAT_MARK_COPY.repeats}</span>
        <span className={styles.word}>{PLAY_REPEAT_NAMES[repeat]}</span>
      </span>
    )
  )
}
