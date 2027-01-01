import {
  SCROBBLE_OUTCOMES,
  SCROBBLE_RETURNS,
  SCROBBLE_SERVICES,
  type ScrobbleService,
  type ScrobbleStatus,
} from '@raven/core'
import {
  SCROBBLE_STATES,
  SETTING_ROWS,
  SETTING_SCOPES,
  type ScrobbleState,
  scrobbleStateOf,
} from '@raven/ui/headless'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { type ComponentType, useEffect, useState } from 'react'
import { Linking } from 'react-native'

import {
  SettingsAction,
  SettingsFact,
  SettingsField,
  SettingsGroup,
  SettingsNotice,
  canEditSettings,
} from '@/layouts'
import { SETTINGS_COPY } from '@/screens/settings/copy'
import type { SessionProps } from '@/screens/settings/sectionViews'
import { useScrobbleReturn } from '@/stores/scrobbleReturn'

const ROWS = SETTING_ROWS.scrobbling
const COPY = SETTINGS_COPY.scrobbling

// Keeps the services as the server now says they stand, from a link or an unlink.
const useKeepStatuses = ({ session }: SessionProps) => {
  const queryClient = useQueryClient()
  return (statuses: ScrobbleStatus[]) =>
    queryClient.setQueryData(session.queries.scrobblingQuery.queryKey, statuses)
}

/**
 * ListenBrainz, linked with its user token: Link unfolds the field it goes in. The token is sent
 * once and never shown, so the field empties as it is sent.
 */
const ListenBrainzLink = ({ session }: SessionProps) => {
  const [isOpen, setOpen] = useState(false)
  const [token, setToken] = useState('')
  const link = useMutation({
    mutationFn: (sent: string) => session.api.linkListenBrainz({ token: sent }),
    onSuccess: useKeepStatuses({ session }),
    // The token rides in the mutation's variables, so the cache lets it go as soon as it settles.
    gcTime: 0,
  })
  const send = (text: string) => {
    const sent = text.trim()
    if (sent === '' || link.isPending) return
    link.mutate(sent)
    setToken('')
  }
  return (
    <>
      <SettingsAction
        button={{
          text: ROWS.link,
          name: COPY.linkService(ROWS.services[SCROBBLE_SERVICES.listenBrainz]),
          onPress: () => setOpen((isShown) => !isShown),
        }}
        hint={COPY.tokenHint}
        label={ROWS.services[SCROBBLE_SERVICES.listenBrainz]}
      />
      {isOpen && (
        <SettingsField
          button={{
            text: link.isPending ? COPY.linking : ROWS.link,
            isDisabled: link.isPending || token.trim() === '',
          }}
          hint={COPY.tokenFrom}
          isSecret
          label={COPY.token}
          onChangeText={setToken}
          onSubmit={send}
          value={token}
        />
      )}
      {link.isError && <SettingsNotice isAlert text={COPY.linkFailed(link.error.message)} />}
    </>
  )
}

/**
 * Last.fm, whose Link opens its sign-in page in the browser; that comes back to the app
 * (`/scrobbling`), which says how it went here.
 */
const LastFmLink = ({ session }: SessionProps) => {
  const setOutcome = useScrobbleReturn((state) => state.setOutcome)
  const start = useMutation({
    mutationFn: async () => {
      const { url } = await session.api.startLastFm({ returnTo: SCROBBLE_RETURNS.raven })
      await Linking.openURL(url)
    },
    onMutate: () => setOutcome(null),
  })
  const hasAnswer = useScrobbleReturn((state) => state.outcome !== null)
  return (
    <>
      <SettingsAction
        button={{
          text: start.isPending ? COPY.linking : ROWS.link,
          name: COPY.linkService(ROWS.services[SCROBBLE_SERVICES.lastFm]),
          isDisabled: start.isPending,
          onPress: () => start.mutate(),
        }}
        hint={ROWS.notLinked}
        label={ROWS.services[SCROBBLE_SERVICES.lastFm]}
      />
      {start.isSuccess && !hasAnswer && <SettingsNotice text={COPY.finishInBrowser} />}
      {start.isError && <SettingsNotice isAlert text={COPY.linkFailed(start.error.message)} />}
    </>
  )
}

const LINKERS = {
  [SCROBBLE_SERVICES.listenBrainz]: ListenBrainzLink,
  [SCROBBLE_SERVICES.lastFm]: LastFmLink,
} as const satisfies Record<ScrobbleService, ComponentType<SessionProps>>

type ServiceProps = SessionProps & { status: ScrobbleStatus }

// A linked service: the account's name there, and Unlink.
const Linked = ({ session, status: { service, username } }: ServiceProps) => {
  const unlink = useMutation({
    mutationFn: () => session.api.unlinkScrobbling(service),
    onSuccess: useKeepStatuses({ session }),
  })
  return (
    <>
      <SettingsAction
        button={{
          text: ROWS.unlink,
          name: COPY.unlinkService(ROWS.services[service]),
          isDisabled: unlink.isPending,
          onPress: () => unlink.mutate(),
        }}
        hint={ROWS.linkedAs(username ?? '')}
        label={ROWS.services[service]}
      />
      {unlink.isError && <SettingsNotice isAlert text={COPY.unlinkFailed(unlink.error.message)} />}
    </>
  )
}

const Unlinked = ({ session, status: { service } }: ServiceProps) => {
  const Linker = LINKERS[service]
  return <Linker session={session} />
}

// One service where nothing is changed: how it stands.
const Shown = ({ status: { service, username } }: ServiceProps) => (
  <SettingsFact
    label={ROWS.services[service]}
    value={username === null ? ROWS.notLinked : ROWS.linkedAs(username)}
  />
)

// One service the server has no keys for, so nobody can link it.
const NotSetUp = ({ status: { service } }: ServiceProps) => (
  <SettingsFact label={ROWS.services[service]} value={ROWS.notSetUp} />
)

type ServiceViews = Record<ScrobbleState, ComponentType<ServiceProps>>

const EDITED_VIEWS = {
  [SCROBBLE_STATES.notSetUp]: NotSetUp,
  [SCROBBLE_STATES.linked]: Linked,
  [SCROBBLE_STATES.unlinked]: Unlinked,
} as const satisfies ServiceViews

const SHOWN_VIEWS = {
  [SCROBBLE_STATES.notSetUp]: NotSetUp,
  [SCROBBLE_STATES.linked]: Shown,
  [SCROBBLE_STATES.unlinked]: Shown,
} as const satisfies ServiceViews

const SERVICE_VIEWS: ServiceViews = canEditSettings ? EDITED_VIEWS : SHOWN_VIEWS

// The services the account forwards its listens to: linked and unlinked under the thumb, read on a TV.
export const ScrobblingGroup = ({ session }: SessionProps) => {
  const { data, isPending, error } = useQuery(session.queries.scrobblingQuery)
  const outcome = useScrobbleReturn((state) => state.outcome)
  // Said until the account is left, not each time it is opened.
  useEffect(() => () => useScrobbleReturn.getState().setOutcome(null), [])
  return (
    <SettingsGroup heading={ROWS.heading} note={ROWS.note} scope={SETTING_SCOPES.account}>
      {isPending && <SettingsNotice text={COPY.reading} />}
      {error !== null && <SettingsNotice isAlert text={error.message} />}
      {(data ?? []).map((status) => {
        const View = SERVICE_VIEWS[scrobbleStateOf(status)]
        return <View key={status.service} session={session} status={status} />
      })}
      {outcome !== null && (
        <SettingsNotice
          isAlert={outcome === SCROBBLE_OUTCOMES.failed}
          text={COPY.outcomes[outcome]}
        />
      )}
    </SettingsGroup>
  )
}
