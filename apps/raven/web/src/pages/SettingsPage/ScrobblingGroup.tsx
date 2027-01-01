import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  SCROBBLE_PARAMS,
  SCROBBLE_RETURNS,
  SCROBBLE_SERVICES,
  type ScrobbleOutcome,
  type ScrobbleService,
  type ScrobbleStatus,
  isScrobbleOutcome,
} from '@raven/core'
import { Button } from '@raven/ui'
import {
  SCROBBLE_STATES,
  SETTING_ROWS,
  SETTING_SCOPES,
  type ScrobbleState,
  scrobbleStateOf,
} from '@raven/ui/headless'
import { type ComponentType, type FormEvent, useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { FieldRow } from '@/components/SettingRows/FieldRow'
import { QueryRows } from '@/components/SettingRows/QueryRows'
import { RowProblem, RowSaid } from '@/components/SettingRows/RowNotes'
import { SettingGroup } from '@/components/SettingRows/SettingGroup'
import { SettingRow } from '@/components/SettingRows/SettingRow'
import { api } from '@/lib/api'
import { scrobblingQuery } from '@/lib/queries'
import { SETTINGS_COPY } from '@/pages/SettingsPage/copy'
import { useAppHost } from '@/stores/appHost'

const ROWS = SETTING_ROWS.scrobbling
const COPY = SETTINGS_COPY.scrobbling

// Keeps the services as the server now says they stand, from a link or an unlink.
const useKeepStatuses = () => {
  const queryClient = useQueryClient()
  return (statuses: ScrobbleStatus[]) =>
    queryClient.setQueryData(scrobblingQuery.queryKey, statuses)
}

/**
 * ListenBrainz, linked with its user token: Link unfolds the field it goes in. The token is sent
 * once and never shown, so the field empties as it is sent.
 */
const ListenBrainzLink = () => {
  const [isOpen, setOpen] = useState(false)
  const [token, setToken] = useState('')
  const field = useRef<HTMLInputElement>(null)
  const keep = useKeepStatuses()
  const link = useMutation({
    mutationFn: (sent: string) => api.linkListenBrainz({ token: sent }),
    onSuccess: keep,
    // The token rides in the mutation's variables, so the cache lets it go as soon as it settles.
    gcTime: 0,
  })
  useEffect(() => {
    if (isOpen) field.current?.focus()
  }, [isOpen])
  const submit = (event: FormEvent) => {
    event.preventDefault()
    link.mutate(token.trim())
    setToken('')
  }
  return (
    <>
      <SettingRow label={ROWS.services[SCROBBLE_SERVICES.listenBrainz]} hint={COPY.tokenHint}>
        <Button
          aria-label={COPY.linkService(ROWS.services[SCROBBLE_SERVICES.listenBrainz])}
          aria-expanded={isOpen}
          onClick={() => setOpen((isShown) => !isShown)}
        >
          {ROWS.link}
        </Button>
      </SettingRow>
      {isOpen && (
        <form onSubmit={submit}>
          <FieldRow
            ref={field}
            label={COPY.token}
            hint={COPY.tokenFrom}
            type="password"
            autoComplete="off"
            spellCheck={false}
            value={token}
            onType={setToken}
          >
            <Button type="submit" disabled={link.isPending || token.trim() === ''}>
              {link.isPending ? COPY.linking : ROWS.link}
            </Button>
          </FieldRow>
          {link.isError && <RowProblem>{COPY.linkFailed(link.error.message)}</RowProblem>}
        </form>
      )}
    </>
  )
}

/**
 * Last.fm, whose Link leaves for its sign-in page; it comes back to Settings on the web address
 * the server knows, which a page inside Raven or on a LAN address cannot name for itself. Raven
 * hands Last.fm's page to the system browser, so it says where to finish; the statuses read
 * again as the window comes back into focus.
 */
const LastFmLink = () => {
  const { shouldOpenLinksElsewhere } = useAppHost()
  const start = useMutation({
    mutationFn: () => api.startLastFm({ returnTo: SCROBBLE_RETURNS.web }),
    onSuccess: ({ url }) => window.location.assign(url),
  })
  return (
    <>
      <SettingRow label={ROWS.services[SCROBBLE_SERVICES.lastFm]} hint={ROWS.notLinked}>
        <Button
          aria-label={COPY.linkService(ROWS.services[SCROBBLE_SERVICES.lastFm])}
          disabled={start.isPending}
          onClick={() => start.mutate()}
        >
          {start.isPending ? COPY.linking : ROWS.link}
        </Button>
      </SettingRow>
      {shouldOpenLinksElsewhere && start.isSuccess && <RowSaid>{COPY.finishInBrowser}</RowSaid>}
      {start.isError && <RowProblem>{COPY.linkFailed(start.error.message)}</RowProblem>}
    </>
  )
}

const LINKERS = {
  [SCROBBLE_SERVICES.listenBrainz]: ListenBrainzLink,
  [SCROBBLE_SERVICES.lastFm]: LastFmLink,
} as const satisfies Record<ScrobbleService, ComponentType>

type ServiceProps = { status: ScrobbleStatus }

// A linked service: the account's name there, and Unlink.
const Linked = ({ status: { service, username } }: ServiceProps) => {
  const keep = useKeepStatuses()
  const unlink = useMutation({
    mutationFn: () => api.unlinkScrobbling(service),
    onSuccess: keep,
  })
  return (
    <>
      <SettingRow label={ROWS.services[service]} hint={ROWS.linkedAs(username ?? '')}>
        <Button
          disabled={unlink.isPending}
          aria-label={COPY.unlinkService(ROWS.services[service])}
          onClick={() => unlink.mutate()}
        >
          {ROWS.unlink}
        </Button>
      </SettingRow>
      {unlink.isError && <RowProblem>{COPY.unlinkFailed(unlink.error.message)}</RowProblem>}
    </>
  )
}

const Unlinked = ({ status: { service } }: ServiceProps) => {
  const Linker = LINKERS[service]
  return <Linker />
}

const NotSetUp = ({ status: { service } }: ServiceProps) => (
  <SettingRow label={ROWS.services[service]} hint={ROWS.notSetUp} />
)

const SERVICE_VIEWS = {
  [SCROBBLE_STATES.notSetUp]: NotSetUp,
  [SCROBBLE_STATES.linked]: Linked,
  [SCROBBLE_STATES.unlinked]: Unlinked,
} as const satisfies Record<ScrobbleState, ComponentType<ServiceProps>>

// One service, by where the account stands with it.
const Service = ({ status }: ServiceProps) => {
  const View = SERVICE_VIEWS[scrobbleStateOf(status)]
  return <View status={status} />
}

/**
 * How Last.fm's sign-in went, read once from `?scrobbling=` as it comes
 * back, then taken out of the address so a refresh does not say it again.
 */
const useLastFmOutcome = (): ScrobbleOutcome | null => {
  const [params, setParams] = useSearchParams()
  const said = params.get(SCROBBLE_PARAMS.outcome)
  const [outcome] = useState<ScrobbleOutcome | null>(() => (isScrobbleOutcome(said) ? said : null))
  const isInAddress = said !== null
  useEffect(() => {
    if (!isInAddress) return
    setParams(
      (current) => {
        const next = new URLSearchParams(current)
        next.delete(SCROBBLE_PARAMS.outcome)
        return next
      },
      { replace: true },
    )
  }, [isInAddress, setParams])
  return outcome
}

// The services the account forwards its listens to: linking each, and unlinking it.
export const ScrobblingGroup = () => {
  const scrobbling = useQuery(scrobblingQuery)
  const outcome = useLastFmOutcome()
  return (
    <SettingGroup heading={ROWS.heading} scope={SETTING_SCOPES.account} note={ROWS.note}>
      <QueryRows query={scrobbling} label={COPY.reading}>
        {(statuses) => statuses.map((status) => <Service key={status.service} status={status} />)}
      </QueryRows>
      <RowSaid>{outcome !== null && COPY.outcomes[outcome]}</RowSaid>
    </SettingGroup>
  )
}
