import { QUEUE_SOURCE_KINDS, type RadioSeed } from '@raven/core'
import { useToasts } from '@raven/ui'
import { useAudioQueue } from '@raven/ui/headless'
import { useMutation } from '@tanstack/react-query'
import { START_RADIO_COPY } from '@/components/StartRadio/copy'
import { api } from '@/lib/api'

type UseStartRadioProps = { seed: RadioSeed }

// Asks the server for a radio around `seed` and plays it, saying so when it cannot.
export const useStartRadio = ({ seed }: UseStartRadioProps) => {
  const playTracks = useAudioQueue((store) => store.playTracks)
  const showToast = useToasts((state) => state.show)
  return useMutation({
    mutationFn: () => api.getRadio({ seed }),
    onSuccess: (tracks) => {
      if (tracks.length === 0) return showToast(START_RADIO_COPY.nothingToPlay)
      playTracks({
        tracks,
        source: { kind: QUEUE_SOURCE_KINDS.radio, id: seed.id, seed: seed.kind },
      })
    },
    onError: (error) => showToast(START_RADIO_COPY.failed(error.message)),
  })
}
