import type { RadioSeed } from '@raven/core'
import { BUTTON_TONES, Button } from '@raven/ui'
import { START_RADIO_COPY } from '@/components/StartRadio/copy'
import { useStartRadio } from '@/components/StartRadio/useStartRadio'

// How the button shows: named in words, or its icon alone, named for what it starts from.
export const START_RADIO_LOOKS = { words: 'words', icon: 'icon' } as const

type StartRadioLook = (typeof START_RADIO_LOOKS)[keyof typeof START_RADIO_LOOKS]

type StartRadioProps = {
  seed: RadioSeed
  // What the radio starts from, read aloud on the icon alone.
  title: string
  look?: StartRadioLook
}

/**
 * Start radio: up to 50 tracks around a track, an album or an artist, played
 * as a queue whose source is the radio and its seed.
 */
export const StartRadio = ({ seed, title, look = START_RADIO_LOOKS.words }: StartRadioProps) => {
  const radio = useStartRadio({ seed })
  const isIconOnly = look === START_RADIO_LOOKS.icon
  return (
    <Button
      tone={isIconOnly ? BUTTON_TONES.ghost : BUTTON_TONES.quiet}
      icon="headphones"
      aria-label={isIconOnly ? START_RADIO_COPY.startRadioFrom(title) : undefined}
      disabled={radio.isPending}
      onClick={() => radio.mutate()}
    >
      {!isIconOnly && START_RADIO_COPY.startRadio}
    </Button>
  )
}
