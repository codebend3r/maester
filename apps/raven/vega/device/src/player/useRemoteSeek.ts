import { type RefObject, useEffect, useRef, useState } from 'react'
import { useTVEventHandler } from 'react-native'

import { type SeekShown, type SeekableVideo, remoteSeekFor } from '@/player/remoteSeek'

type UseRemoteSeekProps = {
  // The video on screen, once it has loaded; null until then.
  video: RefObject<SeekableVideo | null>
}

// The remote over the player for as long as it is up, answering what a seek shows now, null for nothing.
export const useRemoteSeek = ({ video }: UseRemoteSeekProps): SeekShown | null => {
  const [shown, setShown] = useState<SeekShown | null>(null)
  const remote = useRef<ReturnType<typeof remoteSeekFor> | null>(null)
  useEffect(() => {
    const seek = remoteSeekFor({ videoOf: () => video.current, onShown: setShown })
    remote.current = seek
    return seek.stop
  }, [video])
  useTVEventHandler((event) => remote.current?.respond(event))
  return shown
}
