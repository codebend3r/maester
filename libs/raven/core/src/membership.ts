import { ApiError } from '@/apiClient/transport'
import { type Account, type AuthConfig, AUTH_REFUSALS, MEMBER_STATUSES } from '@/contract'

/** Where a suspended member writes to ask for their access back, unless the server's `RAVEN_ADMIN_EMAIL` names another. */
export const DEFAULT_ADMIN_EMAIL = 'admin@maester.tv'

/** The banner every app shows a suspended member, the contact address between `ask` and `askEnd`. */
export const SUSPENSION_NOTICE = {
  label: 'Account suspended',
  lead: 'Your account is currently suspended.',
  ask: 'Email',
  askEnd: 'to ask about it.',
} as const

/** The address the banner names, the link that opens it in a mail app, and the whole banner as one line. */
export type SuspensionContact = {
  contact: string
  mailto: string
  /** For a screen reader, or a platform that shows the address as text. */
  sentence: string
}

type SuspensionContactOfProps = {
  /** What `/api/auth/config` answered, if it has. */
  config: Pick<AuthConfig, 'adminEmail'> | undefined
}

/** The address the server names for a suspended member to write to, or the default one when it names none, as an older server does. */
export const suspensionContactOf = ({ config }: SuspensionContactOfProps): SuspensionContact => {
  const contact = config?.adminEmail ?? DEFAULT_ADMIN_EMAIL
  return {
    contact,
    mailto: `mailto:${contact}`,
    sentence: `${SUSPENSION_NOTICE.lead} ${SUSPENSION_NOTICE.ask} ${contact} ${SUSPENSION_NOTICE.askEnd}`,
  }
}

type IsSuspendedAnswerProps = {
  /** What `/api/me` answered, if it has. */
  account: Pick<Account, 'status'> | undefined
  /** Why it failed, if it did. */
  error: unknown
}

/**
 * Whether the server says the signed-in account is suspended: `/api/me` answers its status,
 * and any other route refuses it with the `suspended` reason. Every app reads it here, so each
 * one only decides how to show the banner.
 */
export const isSuspendedAnswer = ({ account, error }: IsSuspendedAnswerProps): boolean =>
  (account?.status ?? null) === MEMBER_STATUSES.suspended ||
  (error instanceof ApiError && (error.refusal?.reason ?? null) === AUTH_REFUSALS.suspended)

const MEMBERSHIP_COPY = { signedUp: 'Signed up' } as const

type SignedUpLabelProps = {
  signedUpAt: string | undefined
  /** The zone to read it in; left out, the viewer's own. */
  timeZone?: string
}

/**
 * "Signed up Nov 28, 2026, 9:04 AM": when an account signed up, on a 12 hour clock in the
 * viewer's time zone. Null when the server sent no time, as an older one does, or one that is
 * not a date.
 */
export const signedUpLabel = ({ signedUpAt, timeZone }: SignedUpLabelProps): string | null => {
  if (signedUpAt === undefined) return null
  const at = new Date(signedUpAt)
  if (Number.isNaN(at.getTime())) return null
  // Formatted apart, since ICU joins a date and a time with "at" in some versions and not others.
  const date = new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone,
  }).format(at)
  const time = new Intl.DateTimeFormat('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
    timeZone,
  }).format(at)
  return `${MEMBERSHIP_COPY.signedUp} ${date}, ${time}`
}
