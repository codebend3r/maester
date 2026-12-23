import { useEffect, useState } from 'react'

import { cookieJar } from '@/servers/serverClient'
import { useServerCookies } from '@/servers/useServerCookies'
import { unlockEndOf } from '@/stores/cookieSnapshots'

type UseServerUnlockProps = { serverId: string }

/**
 * Whether this device holds `serverId`'s live PIN unlock: the jar's last word, read as
 * `useServerCookies` reads it, until the moment the unlock ends, when whatever it shows goes
 * by itself. False until the jar answers.
 */
export const useServerUnlock = ({ serverId }: UseServerUnlockProps): boolean => {
  const endsAt = unlockEndOf(useServerCookies({ serverId, jar: cookieJar }))
  const [now, setNow] = useState(Date.now)
  const isHeld = endsAt > now
  useEffect(() => {
    if (!isHeld) return undefined
    const timer = setTimeout(() => setNow(Date.now()), Math.max(0, endsAt - Date.now()))
    return () => clearTimeout(timer)
  }, [isHeld, endsAt])
  return isHeld
}
