import { useEffect, useRef, useState } from 'react'
import { type TVRemoteEvent, useTVEventHandler } from 'react-native'

// What hears each of the remote's presses.
type RemoteResponder = (event: TVRemoteEvent) => void

/**
 * Hears the remote through the fork's `useTVEventHandler`, which subscribes again whenever its
 * listener changes; one listener for the caller's life reads the latest answer instead.
 */
export const useRemote = (respond: RemoteResponder) => {
  const latest = useRef(respond)
  useEffect(() => {
    latest.current = respond
  })
  const [listener] = useState(() => (event: TVRemoteEvent) => latest.current(event))
  useTVEventHandler(listener)
}
