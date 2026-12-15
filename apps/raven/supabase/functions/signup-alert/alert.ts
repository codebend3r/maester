import { createHash, timingSafeEqual } from 'node:crypto'
import { HTTP_METHODS, HTTP_STATUSES } from '@/http'
import { MAIL_LOGO_PATH, type MailWords, mailHtml } from '@/template'

export const SIGNUP_ALERT_HEADER = 'x-signup-alert-secret'

export const ENROLMENT_STATUSES = { approved: 'approved', pending: 'pending' } as const
type EnrolmentStatus = (typeof ENROLMENT_STATUSES)[keyof typeof ENROLMENT_STATUSES]

// What the database tells the function happened: someone signed up, or a member was approved.
export const MEMBER_EVENTS = { signedUp: 'signedUp', approved: 'approved' } as const

type SignedUp = { event: typeof MEMBER_EVENTS.signedUp; email: string; status: EnrolmentStatus }
type Approved = { event: typeof MEMBER_EVENTS.approved; email: string }
type MemberEvent = SignedUp | Approved

// One email to send: to whom, its subject, and its words as plain text and as HTML.
export type MemberMail = { to: string; subject: string; text: string; html: string }

const isEnrolmentStatus = (value: unknown): value is EnrolmentStatus =>
  Object.values(ENROLMENT_STATUSES).some((status) => status === value)

const hasEmail = (value: unknown): value is { email: string } =>
  typeof value === 'object' &&
  value !== null &&
  'email' in value &&
  typeof value.email === 'string' &&
  value.email.length > 0

const isSignedUp = (value: unknown): value is SignedUp =>
  hasEmail(value) &&
  'event' in value &&
  value.event === MEMBER_EVENTS.signedUp &&
  'status' in value &&
  isEnrolmentStatus(value.status)

const isApproved = (value: unknown): value is Approved =>
  hasEmail(value) && 'event' in value && value.event === MEMBER_EVENTS.approved

const isMemberEvent = (value: unknown): value is MemberEvent =>
  isSignedUp(value) || isApproved(value)

// Hashing first gives timingSafeEqual the equal lengths it requires.
const digest = (value: string) => createHash('sha256').update(value).digest()

type IsSameSecretProps = { given: string; expected: string }

const isSameSecret = ({ given, expected }: IsSameSecretProps) =>
  timingSafeEqual(digest(given), digest(expected))

// Where the emails lead: the owner's Users section, and Raven itself for a member to sign in.
type MailLinks = { admin: string; signIn: string }

// One email before it is addressed: its subject and its words.
type Wording = { subject: string; page: MailWords }

// Who reads an email: the owner, who hears of every sign-up, or the member it is about.
const READERS = { owner: 'owner', member: 'member' } as const
type Reader = (typeof READERS)[keyof typeof READERS]

type AddressedWording = Wording & { reader: Reader }

type WordingProps = {
  links: MailLinks
  // The address members write to with a question, the one every email is sent from.
  contact: string
}

type SignedUpWordingProps = WordingProps & { event: SignedUp }

type ApprovedWordingProps = WordingProps & { event: Approved }

// What Raven does, for the welcome: each feature's name and a line on how it works.
export const RAVEN_FEATURES = [
  {
    title: 'Continue watching',
    text: 'Stop anywhere and pick up from the same spot on any device. The next episode lines up on its own.',
  },
  {
    title: 'Binge',
    text: 'Mark up to four shows you are watching most and they stay at the front of your home page. A show you finish moves to your Binge history.',
  },
  {
    title: 'Requests',
    text: 'See the popular movies and shows out lately or on their way, search for any other one no library holds, and request a title to have it added.',
  },
  {
    title: 'Favourites',
    text: 'Press the heart on a title, an album or an artist and it waits for you in Favourites.',
  },
  {
    title: 'Pinned libraries',
    text: 'A pinned library gets its own link in the side menu and a row on Home, on every device you sign in on. You start with the libraries the owner pinned, and can pin your own from the Libraries page.',
  },
  {
    title: 'Downloads',
    text: 'Keep movies and episodes to watch with no connection, in Raven for Mac and Windows, on iPhone, iPad and Android phones, and in a browser that can store them. The apps keep albums and playlists too.',
  },
  {
    title: 'Everywhere you watch',
    text: 'Raven plays in the browser, in Raven for Mac and Windows, on iPhone, iPad and Android phones, and on Apple TV and Android TV. Wren plays the music. Get the apps at maester.tv.',
  },
  {
    title: 'Sign in on a TV',
    text: 'A TV shows a code when you open Raven or Wren on it. Scan it with your phone and approve, and the TV signs in with nothing typed.',
  },
] as const satisfies MailWords['features']

const ownerAlert = ({ event, links }: SignedUpWordingProps): Wording => {
  const users = { label: 'Open Users', url: links.admin }
  const signedUp = `${event.email} signed up for Raven, confirmed their email and wants to become a member.`
  switch (event.status) {
    case ENROLMENT_STATUSES.approved:
      return {
        subject: `Raven: ${event.email} signed up and is now a member`,
        page: {
          heading: 'A new member joined Raven',
          paragraphs: [
            signedUp,
            'They signed up before the approval window closed, so Raven approved them automatically. To remove their access, sign in as the owner and open Users on the Admin page.',
          ],
          features: [],
          action: users,
        },
      }
    case ENROLMENT_STATUSES.pending:
      return {
        subject: `Raven: ${event.email} signed up and wants to become a member`,
        page: {
          heading: 'Someone is waiting for your approval',
          paragraphs: [
            signedUp,
            'They cannot use Raven until you approve them. To approve them, sign in as the owner and open Users on the Admin page.',
          ],
          features: [],
          action: users,
        },
      }
    default: {
      const unhandled: never = event.status
      throw new Error(`Unhandled enrolment status ${String(unhandled)}`)
    }
  }
}

// The member's thanks while they wait for the owner; an approved sign-up gets the welcome instead.
const waitingThanks = ({ event, links, contact }: SignedUpWordingProps): Wording => ({
  subject: 'Thanks for signing up for Raven',
  page: {
    heading: 'Thanks for signing up',
    paragraphs: [
      `Your email is confirmed, ${event.email}. The library owner approves every account, and yours is now waiting for them.`,
      'We will email you as soon as you are approved, with a short guide to everything Raven does.',
      `Questions? Write to ${contact}.`,
    ],
    features: [],
    action: { label: 'Open Raven', url: links.signIn },
  },
})

// The welcome once a member is approved, by the window at sign-up or by the owner: how Raven works.
const welcome = ({ event, links, contact }: ApprovedWordingProps): Wording => ({
  subject: 'Welcome to Raven',
  page: {
    heading: 'Welcome to Raven',
    paragraphs: [
      `Thanks for signing up, ${event.email}. Your account is approved, so everything in the libraries is yours to watch and listen to. Here is how Raven works.`,
    ],
    features: RAVEN_FEATURES,
    action: { label: 'Open Raven', url: links.signIn },
    closing: `Sign in with the email and password you signed up with. If you forget the password, choose Forgot password? where you sign in and we will email you a link to set a new one. Questions? Write to ${contact}.`,
  },
})

type WordingsOfProps = WordingProps & { event: MemberEvent }

// Every email an event sends: a sign-up alerts the owner and thanks a waiting member; an approval welcomes them.
const wordingsOf = ({ event, links, contact }: WordingsOfProps): readonly AddressedWording[] => {
  switch (event.event) {
    case MEMBER_EVENTS.signedUp: {
      const alert = { reader: READERS.owner, ...ownerAlert({ event, links, contact }) }
      const isWaiting = event.status === ENROLMENT_STATUSES.pending
      return isWaiting
        ? [alert, { reader: READERS.member, ...waitingThanks({ event, links, contact }) }]
        : [alert]
    }
    case MEMBER_EVENTS.approved:
      return [{ reader: READERS.member, ...welcome({ event, links, contact }) }]
    default: {
      const unhandled: never = event
      throw new Error(`Unhandled member event ${String(unhandled)}`)
    }
  }
}

// The plain text beside the HTML, for a client that shows no HTML: the words in order, then the link.
const textOf = ({ paragraphs, features, action, closing }: MailWords): string =>
  [
    ...paragraphs,
    ...features.map(({ title, text }) => `${title}: ${text}`),
    ...(closing ? [closing] : []),
    `${action.label}: ${action.url}`,
  ].join('\n\n') + '\n'

type ComposeMailsProps = WordingsOfProps & {
  // The owner's address, who hears of every sign-up.
  owner: string
}

const composeMails = ({
  event,
  links,
  contact,
  owner,
}: ComposeMailsProps): readonly MemberMail[] => {
  const to = { [READERS.owner]: owner, [READERS.member]: event.email } as const satisfies Record<
    Reader,
    string
  >
  const logo = new URL(MAIL_LOGO_PATH, links.signIn).href
  return wordingsOf({ event, links, contact }).map(({ reader, subject, page }) => ({
    to: to[reader],
    subject,
    text: textOf(page),
    html: mailHtml({ ...page, logo }),
  }))
}

type ReadBodyProps = { request: Request }

const readBody = async ({ request }: ReadBodyProps): Promise<unknown> => {
  try {
    return await request.json()
  } catch {
    return null
  }
}

type HandleMemberMailProps = {
  request: Request
  secret: string
  owner: string
  contact: string
  links: MailLinks
  send: (mail: MemberMail) => Promise<void>
}

/**
 * The database's call when a membership changes: it checks the shared secret, reads which event
 * it was, and sends that event's emails: the owner's alert of a sign-up and the member's thanks,
 * or the member's welcome once approved.
 */
export const handleMemberMail = async ({
  request,
  secret,
  owner,
  contact,
  links,
  send,
}: HandleMemberMailProps) => {
  if (request.method !== HTTP_METHODS.post)
    return new Response(null, { status: HTTP_STATUSES.methodNotAllowed })
  const given = request.headers.get(SIGNUP_ALERT_HEADER) ?? ''
  if (!isSameSecret({ given, expected: secret }))
    return new Response(null, { status: HTTP_STATUSES.unauthorized })
  const body = await readBody({ request })
  if (!isMemberEvent(body)) return new Response(null, { status: HTTP_STATUSES.badRequest })
  await Promise.all(composeMails({ event: body, links, contact, owner }).map(send))
  return new Response(null, { status: HTTP_STATUSES.noContent })
}
