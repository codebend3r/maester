import { deepEqual, equal, ok } from 'node:assert/strict'
import {
  ENROLMENT_STATUSES,
  MEMBER_EVENTS,
  type MemberMail,
  RAVEN_FEATURES,
  SIGNUP_ALERT_HEADER,
  handleMemberMail,
} from '@/alert'
import { HTTP_METHODS, HTTP_STATUSES } from '@/http'
import { escapeHtml, mailHtml } from '@/template'

const SECRET = 'test-secret'
const OWNER = 'owner@maester.test'
const CONTACT = 'admin@maester.test'
const LINKS = { admin: 'https://raven.test/admin?tab=users', signIn: 'https://raven.test/' }

type MailRequestProps = {
  method?: string
  secret?: string | null
  body?: string | null
}

const signedUp = (status: string) =>
  JSON.stringify({ event: MEMBER_EVENTS.signedUp, email: 'friend@maester.test', status })

const mailRequest = ({
  method = HTTP_METHODS.post,
  secret = SECRET,
  body = signedUp(ENROLMENT_STATUSES.approved),
}: MailRequestProps) =>
  new Request('https://functions.test/signup-alert', {
    method,
    headers: secret === null ? {} : { [SIGNUP_ALERT_HEADER]: secret },
    body,
  })

const run = async (request: Request) => {
  const sent: MemberMail[] = []
  const response = await handleMemberMail({
    request,
    secret: SECRET,
    owner: OWNER,
    contact: CONTACT,
    links: LINKS,
    send: async (mail) => {
      sent.push(mail)
    },
  })
  return { status: response.status, sent }
}

// The mail without its HTML, which the template's own tests cover.
const wordsOf = ({ to, subject, text }: MemberMail) => ({ to, subject, text })

Deno.test('emails the owner that an approved sign-up can be revoked', async () => {
  const { status, sent } = await run(mailRequest({}))
  equal(status, HTTP_STATUSES.noContent)
  deepEqual(sent.map(wordsOf), [
    {
      to: OWNER,
      subject: 'Raven: friend@maester.test signed up and is now a member',
      text: 'friend@maester.test signed up for Raven, confirmed their email and wants to become a member.\n\nThey signed up before the approval window closed, so Raven approved them automatically. To remove their access, sign in as the owner and open Users in Settings.\n\nOpen Users: https://raven.test/admin?tab=users\n',
    },
  ])
})

Deno.test('emails the owner that a pending sign-up wants to become a member, and thanks the member', async () => {
  const { status, sent } = await run(mailRequest({ body: signedUp(ENROLMENT_STATUSES.pending) }))
  equal(status, HTTP_STATUSES.noContent)
  deepEqual(sent.map(wordsOf), [
    {
      to: OWNER,
      subject: 'Raven: friend@maester.test signed up and wants to become a member',
      text: 'friend@maester.test signed up for Raven, confirmed their email and wants to become a member.\n\nThey cannot use Raven until you approve them. To approve them, sign in as the owner and open Users in Settings.\n\nOpen Users: https://raven.test/admin?tab=users\n',
    },
    {
      to: 'friend@maester.test',
      subject: 'Thanks for signing up for Raven',
      text: 'Your email is confirmed, friend@maester.test. The library owner approves every account, and yours is now waiting for them.\n\nWe will email you as soon as you are approved, with a short guide to everything Raven does.\n\nQuestions? Write to admin@maester.test.\n\nOpen Raven: https://raven.test/\n',
    },
  ])
})

Deno.test('welcomes an approved member with how Raven works and the way to sign in', async () => {
  const body = JSON.stringify({ event: MEMBER_EVENTS.approved, email: 'friend@maester.test' })
  const { status, sent } = await run(mailRequest({ body }))
  equal(status, HTTP_STATUSES.noContent)
  const guide = RAVEN_FEATURES.map(({ title, text }) => `${title}: ${text}`).join('\n\n')
  deepEqual(sent.map(wordsOf), [
    {
      to: 'friend@maester.test',
      subject: 'Welcome to Raven',
      text: `Thanks for signing up, friend@maester.test. Your account is approved, so everything in the libraries is yours to watch and listen to. Here is how Raven works.\n\n${guide}\n\nSign in with the email and password you signed up with. If you forget the password, choose Forgot password? where you sign in and we will email you a link to set a new one. Questions? Write to admin@maester.test.\n\nOpen Raven: https://raven.test/\n`,
    },
  ])
  const html = sent[0]?.html ?? ''
  ok(html.includes('href="https://raven.test/"'))
  ok(RAVEN_FEATURES.every(({ title }) => html.includes(title)))
})

Deno.test('sends each email as HTML too, with the address escaped', async () => {
  const body = JSON.stringify({
    event: MEMBER_EVENTS.signedUp,
    email: '<b>friend</b>@maester.test',
    status: ENROLMENT_STATUSES.pending,
  })
  const { sent } = await run(mailRequest({ body }))
  const html = sent[0]?.html ?? ''
  ok(html.startsWith('<!doctype html>'))
  ok(html.includes('&lt;b&gt;friend&lt;/b&gt;@maester.test'))
  ok(!html.includes('<b>friend</b>'))
  ok(html.includes('href="https://raven.test/admin?tab=users"'))
  ok(html.includes('src="https://raven.test/brand/raven-mark-on-dark.png"'))
})

Deno.test('escapes every character that could become markup', () => {
  equal(
    escapeHtml(`<a href="x" onclick='y'>&</a>`),
    '&lt;a href=&quot;x&quot; onclick=&#39;y&#39;&gt;&amp;&lt;/a&gt;',
  )
  const html = mailHtml({
    heading: 'Hi & welcome',
    paragraphs: ['One', 'Two'],
    features: [],
    action: { label: 'Go', url: 'https://raven.test/?a=1&b=2' },
    logo: 'https://raven.test/brand/raven-mark-on-dark.png',
  })
  ok(html.includes('Hi &amp; welcome'))
  ok(html.includes('href="https://raven.test/?a=1&amp;b=2"'))
})

Deno.test('refuses a request without the shared secret', async () => {
  deepEqual(await run(mailRequest({ secret: null })), {
    status: HTTP_STATUSES.unauthorized,
    sent: [],
  })
  deepEqual(await run(mailRequest({ secret: 'wrong' })), {
    status: HTTP_STATUSES.unauthorized,
    sent: [],
  })
})

Deno.test('refuses anything but a POST', async () => {
  deepEqual(await run(mailRequest({ method: HTTP_METHODS.get, body: null })), {
    status: HTTP_STATUSES.methodNotAllowed,
    sent: [],
  })
})

Deno.test('refuses a body that is no member event', async () => {
  const bodies = [
    'not json',
    JSON.stringify({
      event: MEMBER_EVENTS.signedUp,
      email: '',
      status: ENROLMENT_STATUSES.approved,
    }),
    JSON.stringify({
      event: MEMBER_EVENTS.signedUp,
      email: 'friend@maester.test',
      status: 'revoked',
    }),
    JSON.stringify({ event: MEMBER_EVENTS.signedUp, status: ENROLMENT_STATUSES.pending }),
    JSON.stringify({ email: 'friend@maester.test', status: ENROLMENT_STATUSES.pending }),
    JSON.stringify({ event: 'revoked', email: 'friend@maester.test' }),
    JSON.stringify({ event: MEMBER_EVENTS.approved }),
  ]
  const results = await Promise.all(bodies.map((body) => run(mailRequest({ body }))))
  deepEqual(
    results,
    bodies.map(() => ({ status: HTTP_STATUSES.badRequest, sent: [] })),
  )
})
