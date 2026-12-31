import {
  REQUEST_STATES,
  REQUESTS_COPY,
  type RequestStanding,
  type RequestState,
  type TitleRequestAsk,
  type TitleRequests,
  requestStandingOf,
  requestStateOf,
  requestedNoteOf,
  spentNotesOf,
  titlePath,
} from '@raven/core'
import { BUTTON_TONES, Button, ButtonLink, Icon } from '@raven/ui'
import { useQuery } from '@tanstack/react-query'
import { type ComponentType, useId } from 'react'
import { RequestButton } from '@/components/RequestButton/RequestButton'
import { requestHoldingQuery, requestsQuery } from '@/lib/queries'
import styles from '@/pages/ComingSoonPage/RequestControl.module.scss'
import { REQUESTS_WEB_COPY } from '@/pages/ComingSoonPage/copy'
import { useRequesterReads } from '@/pages/ComingSoonPage/useRequesterReads'
import { useRequestDownload } from '@/lib/useRequestDownload'
import { Alert } from '@/components/Alert/Alert'

const COPY = REQUESTS_COPY.request

type RequestViewProps = {
  ask: TitleRequestAsk
  list: TitleRequests | undefined
  standing: RequestStanding | null
  // The library's item for the title; null while no library holds it.
  libraryItemId: number | null
}

const Loading = () => null

// The way to the title's own page, in the button's place, once a library holds it.
const InLibrary = ({ ask, libraryItemId }: RequestViewProps) =>
  libraryItemId !== null && (
    <ButtonLink
      to={titlePath({ type: ask.type, itemId: libraryItemId })}
      tone={BUTTON_TONES.primary}
      size="large"
      icon="check"
    >
      {COPY.inLibrary}
    </ButtonLink>
  )

const Off = ({ ask }: RequestViewProps) => <p className={styles.note}>{COPY.off[ask.type]}</p>

type StandingNoteProps = { ask: TitleRequestAsk; standing: RequestStanding }

/**
 * Where the title stands, who asked for it and on which day, under the
 * button greyed out: a title asked for once, or that its arr holds, is never
 * asked for again, so the button can not send it.
 */
const StandingNote = ({ ask, standing }: StandingNoteProps) => {
  const { status } = standing
  const copy = REQUESTS_COPY.statuses[status]
  const reads = useRequesterReads()
  const lineId = useId()
  return (
    <>
      <span className={styles.standing}>
        <Button tone={BUTTON_TONES.primary} size="large" icon="check" disabled>
          {COPY.requested}
        </Button>
        <span className={styles.status} data-status={status}>
          <button
            type="button"
            className={styles.info}
            aria-label={REQUESTS_WEB_COPY.aboutStatus}
            aria-describedby={lineId}
          >
            <Icon name="info" size="1.25em" />
          </button>
          <span id={lineId} role="tooltip" className={styles.tooltip}>
            {copy.line}
          </span>
          <output>{copy.label}</output>
        </span>
      </span>
      <p className={styles.note}>{requestedNoteOf({ ask, standing, ...reads })}</p>
    </>
  )
}

const Requested = ({ ask, standing }: RequestViewProps) =>
  standing !== null && <StandingNote ask={ask} standing={standing} />

const Spent = ({ list }: RequestViewProps) => (
  <>
    <Button tone={BUTTON_TONES.primary} size="large" icon="download" disabled>
      {COPY.request}
    </Button>
    {list !== undefined && <p className={styles.note}>{spentNotesOf(list.budget).join(' ')}</p>}
  </>
)

const Open = ({ ask, list }: RequestViewProps) => {
  const download = useRequestDownload(ask)
  return (
    <>
      <RequestButton
        download={download}
        size="large"
        label={COPY.request}
        busyLabel={COPY.requesting}
      />
      {list !== undefined && <p className={styles.note}>{COPY.left(list.budget)}</p>}
      <p className={styles.note}>{COPY.explain}</p>
      {download.error !== null && (
        <Alert className={styles.error}>
          {COPY.failed} {download.error.message}
        </Alert>
      )}
    </>
  )
}

const REQUEST_VIEWS = {
  [REQUEST_STATES.loading]: Loading,
  [REQUEST_STATES.inLibrary]: InLibrary,
  [REQUEST_STATES.off]: Off,
  [REQUEST_STATES.requested]: Requested,
  [REQUEST_STATES.spent]: Spent,
  [REQUEST_STATES.open]: Open,
} as const satisfies Record<RequestState, ComponentType<RequestViewProps>>

type RequestControlProps = { ask: TitleRequestAsk }

/**
 * Asks for an upcoming title to be downloaded for everyone, or says where
 * the request someone made stands. One request a title, so once it is made,
 * or once the title's arr holds it, the button is gone for every account;
 * once a library holds it, the button opens it there.
 */
export const RequestControl = ({ ask }: RequestControlProps) => {
  const { data: list } = useQuery(requestsQuery)
  const { data: holding, isPending: isHoldingPending } = useQuery(requestHoldingQuery(ask))
  const standing = requestStandingOf({ list, ask, holding })
  const libraryItemId = holding?.libraryItemId ?? null
  const View =
    REQUEST_VIEWS[
      requestStateOf({ ask, list, libraryItemId, standing, isReading: isHoldingPending })
    ]
  return (
    <section className={styles.control} aria-label={REQUESTS_WEB_COPY.requestHeading}>
      <View ask={ask} list={list} standing={standing} libraryItemId={libraryItemId} />
    </section>
  )
}
