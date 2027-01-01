import { usePlayerPrefs } from '@raven/ui/settings'
import { useEffect, useRef, useState } from 'react'
import { useTVEventHandler } from 'react-native'

import { isSelectRelease } from '@/player/remote'
import { type SeekShown, type SeekableVideo, remoteSeekFor } from '@/player/remoteSeek'

type UseRemoteSeekProps = {
  // The video on screen, loaded and standing at its spot: a seek before then would lose the spot.
  video: SeekableVideo
  // What Select does while the player offers something, in place of playing or pausing; null with nothing offered.
  onSelect: (() => void) | null
}

const MS_A_SECOND = 1_000

// How long the foot lingers after the last press, as Settings has it.
const lingerMsOf = (): number => usePlayerPrefs.getState().controlsLingerSeconds * MS_A_SECOND

// The remote over the player for as long as it is up, answering what its foot shows now, null for nothing.
export const useRemoteSeek = ({ video, onSelect }: UseRemoteSeekProps): SeekShown | null => {
  const [shown, setShown] = useState<SeekShown | null>(null)
  const remote = useRef<ReturnType<typeof remoteSeekFor> | null>(null)
  useEffect(() => {
    const seek = remoteSeekFor({ videoOf: () => video, onShown: setShown, lingerMsOf })
    remote.current = seek
    return seek.stop
  }, [video])
  useTVEventHandler((event) => {
    if (onSelect !== null && isSelectRelease(event)) onSelect()
    else remote.current?.respond(event)
  })
  return shown
}
