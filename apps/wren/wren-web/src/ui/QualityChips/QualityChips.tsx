import {
  AUDIO_CHIP_KINDS,
  AUDIO_CHIP_TONES,
  type AudioChip,
  type AudioChipTone,
  type AudioQuality,
} from '@raven/core'
import { classNames } from '@raven/ui/headless'
import { qualityViewOf } from '@raven/wren'
import styles from '@/ui/QualityChips/QualityChips.module.scss'

type QualityChipsProps = {
  // The format and quality of what is playing.
  quality: AudioQuality
}

// Each tone's colour; a plain chip keeps the theme's second text colour.
const TONES = {
  [AUDIO_CHIP_TONES.flac]: styles.flac,
  [AUDIO_CHIP_TONES.alac]: styles.alac,
  [AUDIO_CHIP_TONES.wav]: styles.wav,
  [AUDIO_CHIP_TONES.mp3]: styles.mp3,
  [AUDIO_CHIP_TONES.aac]: styles.aac,
  [AUDIO_CHIP_TONES.bits1]: styles.bits1,
  [AUDIO_CHIP_TONES.bits8]: styles.bits8,
  [AUDIO_CHIP_TONES.bits16]: styles.bits16,
  [AUDIO_CHIP_TONES.bits24]: styles.bits24,
  [AUDIO_CHIP_TONES.bits32]: styles.bits32,
  [AUDIO_CHIP_TONES.plain]: undefined,
} as const satisfies Record<AudioChipTone, string | undefined>

type ChipProps = { chip: AudioChip }

const Chip = ({ chip }: ChipProps) => (
  <span className={classNames([styles.chip, TONES[chip.tone]])}>
    {chip.kind === AUDIO_CHIP_KINDS.format && <span className={styles.dot} />}
    {chip.text}
  </span>
)

/**
 * The format and quality of what is playing: a chip for the format, one for a lossless file's
 * bit depth, each in its own colour, then the rest as quiet words. A screen reader hears it
 * once, as one sentence.
 */
export function QualityChips({ quality }: QualityChipsProps) {
  const { chips, facts, label } = qualityViewOf(quality)
  return (
    <span aria-label={label} className={styles.quality} role="note">
      <span aria-hidden="true" className={styles.chips}>
        {chips.map((chip) => (
          <Chip chip={chip} key={chip.kind} />
        ))}
      </span>
      {facts !== null && (
        <span aria-hidden="true" className={styles.facts}>
          {facts}
        </span>
      )}
    </span>
  )
}
