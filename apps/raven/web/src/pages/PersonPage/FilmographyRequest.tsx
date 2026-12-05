import {
  type FilmographyEntry,
  type TitleRequest,
  type TitleRequestAsk,
  type TitleRequests,
  requestOf,
  shownStatusOf,
} from '@raven/core'
import { BUTTON_TONES } from '@raven/ui'
import { useQuery } from '@tanstack/react-query'
import type { ComponentType } from 'react'
import { RequestButton } from '@/components/RequestButton/RequestButton'
import { requestsQuery } from '@/lib/queries'
import { useRequestDownload } from '@/lib/useRequestDownload'
import { RequestStatusPill } from '@/pages/ComingSoonPage/RequestStatusPill'
import { PERSON_COPY } from '@/pages/PersonPage/copy'
import styles from '@/pages/PersonPage/FilmographyTable.module.scss'

// What a title raven does not hold offers: nothing to do, where its request stands, or the button.
const REQUEST_MARKS = { unavailable: 'unavailable', requested: 'requested', open: 'open' } as const

type RequestMark = (typeof REQUEST_MARKS)[keyof typeof REQUEST_MARKS]

type RequestMarkProps = { entry: FilmographyEntry; request: TitleRequest | null }

const Unavailable = () => <span className={styles.notOnRaven}>{PERSON_COPY.notOnRaven}</span>

const Requested = ({ request }: RequestMarkProps) =>
  request !== null && <RequestStatusPill status={shownStatusOf(request)} />

const Open = ({ entry }: RequestMarkProps) => {
  const ask: TitleRequestAsk = { type: entry.type, tmdbId: entry.tmdbId }
  const download = useRequestDownload(ask)
  return (
    <span className={styles.request}>
      <RequestButton
        download={download}
        tone={BUTTON_TONES.quiet}
        label={PERSON_COPY.request}
        busyLabel={PERSON_COPY.requesting}
        ariaLabel={download.isPending ? undefined : PERSON_COPY.requestTitle(entry.title)}
      />
      {download.error !== null && (
        <span className={styles.requestFailed} role="alert">
          {PERSON_COPY.requestFailed}
          <span className="visually-hidden"> {download.error.message}</span>
        </span>
      )}
    </span>
  )
}

const REQUEST_MARK_VIEWS = {
  [REQUEST_MARKS.unavailable]: Unavailable,
  [REQUEST_MARKS.requested]: Requested,
  [REQUEST_MARKS.open]: Open,
} as const satisfies Record<RequestMark, ComponentType<RequestMarkProps>>

type RequestMarkOfProps = { entry: FilmographyEntry; list: TitleRequests | undefined }

/**
 * A title someone asked for shows where it stands; one free to ask for, of a
 * kind whose downloader is on and with requests left today, shows the button;
 * anything else, or the list still on its way, says it is not on raven.
 */
const requestMarkOf = ({ entry, list }: RequestMarkOfProps): RequestMark => {
  if (list === undefined) return REQUEST_MARKS.unavailable
  if (requestOf({ list, ask: entry }) !== null) return REQUEST_MARKS.requested
  if (!list.kinds[entry.type] || list.budget.left === 0) return REQUEST_MARKS.unavailable
  return REQUEST_MARKS.open
}

type FilmographyRequestProps = { entry: FilmographyEntry }

// The On raven cell of a title raven does not hold: a way to ask for it, as a title's own page has.
export const FilmographyRequest = ({ entry }: FilmographyRequestProps) => {
  const { data: list } = useQuery(requestsQuery)
  const Mark = REQUEST_MARK_VIEWS[requestMarkOf({ entry, list })]
  return <Mark entry={entry} request={requestOf({ list, ask: entry })} />
}
