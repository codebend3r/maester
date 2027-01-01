import { SCROBBLE_PARAMS, isScrobbleOutcome } from '@raven/core'
import { IGNORED } from '@raven/native/headless'
import { SETTINGS_SECTIONS } from '@raven/ui/headless'
import { useQueryClient } from '@tanstack/react-query'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { useEffect, useRef } from 'react'

import type { AppQueries } from '@/queries/useAppQueries'
import { settingsHrefOf } from '@/routes'
import { ServerScreen } from '@/screens/ServerScreen'
import { useScrobbleReturn } from '@/stores/scrobbleReturn'

type ReturningProps = { session: AppQueries }

// Keeps how it went, reads the services again and leaves for Settings, or for the screen it left from.
const Returning = ({ session }: ReturningProps) => {
  const queryClient = useQueryClient()
  const router = useRouter()
  const said = useLocalSearchParams()[SCROBBLE_PARAMS.outcome]
  const { queryKey } = session.queries.scrobblingQuery
  const hasLeft = useRef(false)
  useEffect(() => {
    // The router is a new object each render, and the way out is taken once.
    if (hasLeft.current) return
    hasLeft.current = true
    useScrobbleReturn.getState().setOutcome(isScrobbleOutcome(said) ? said : null)
    queryClient.invalidateQueries({ queryKey }).catch(IGNORED)
    if (router.canGoBack()) return router.back()
    router.replace(settingsHrefOf(SETTINGS_SECTIONS.account))
  }, [queryClient, queryKey, router, said])
  return null
}

/**
 * `/scrobbling`, where Last.fm's sign-in in the browser comes back to
 * (`raven://scrobbling?scrobbling=linked`). It draws nothing of its own.
 */
export const ScrobbleReturn = () => (
  <ServerScreen>{({ session }) => <Returning session={session} />}</ServerScreen>
)
