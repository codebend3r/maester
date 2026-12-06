import { REQUESTS_COPY, type ShownStatus } from '@raven/core'
import styles from '@/pages/ComingSoonPage/RequestStatusPill.module.scss'

type RequestStatusPillProps = { status: ShownStatus; className?: string }

// Where a request stands, as a pill in a table's row: the leaf fill once a copy is found, amber while none is.
export const RequestStatusPill = ({ status, className }: RequestStatusPillProps) => (
  <span className={[styles.pill, className].filter(Boolean).join(' ')} data-status={status}>
    {REQUESTS_COPY.statuses[status].label}
  </span>
)
