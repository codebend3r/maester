import { createTransport } from 'nodemailer'
import { handleMemberMail } from '@/alert'
import { ALERT_ENV } from '@/env'

// Edge Functions refuse outbound SMTP on ports 25 and 587, so production uses implicit TLS on 465.
const IMPLICIT_TLS_PORT = 465

// The admin's address when RAVEN_ADMIN_EMAIL is unset: every email comes from it, so the SMTP provider must be verified for its domain.
const DEFAULT_ADMIN_EMAIL = 'admin@maester.tv'

// The name every email is sent under.
const SENDER_NAME = 'Raven'

// Opens Users in Raven's Settings, where the owner approves and removes members; an older Raven opens it on its Admin page.
const ADMIN_PATH = '/admin?tab=users'

// raven web's home, which asks a signed-out member to sign in.
const HOME_PATH = '/'

type AlertEnv = (typeof ALERT_ENV)[keyof typeof ALERT_ENV]

const readEnv = (name: AlertEnv) => {
  const value = Deno.env.get(name)
  if (!value) throw new Error(`${name} is not set`)
  return value
}

const adminEmail = Deno.env.get(ALERT_ENV.adminEmail) || DEFAULT_ADMIN_EMAIL
const sender = { name: SENDER_NAME, address: adminEmail } as const
const secret = readEnv(ALERT_ENV.secret)
// The owner's alerts go to the admin's address unless SIGNUP_ALERT_TO names another.
const recipient = Deno.env.get(ALERT_ENV.recipient) || adminEmail
const smtpUser = readEnv(ALERT_ENV.smtpUser)
const webUrl = readEnv(ALERT_ENV.webUrl)
const links = { admin: new URL(ADMIN_PATH, webUrl).href, signIn: new URL(HOME_PATH, webUrl).href }

// SMTP_PORT is for the local sign-up test, whose Mailpit speaks plain SMTP on 1025.
const smtpPort = Number(Deno.env.get(ALERT_ENV.smtpPort) ?? IMPLICIT_TLS_PORT)
if (!Number.isInteger(smtpPort)) throw new Error(`${ALERT_ENV.smtpPort} is not a port`)

const transport = createTransport({
  host: readEnv(ALERT_ENV.smtpHost),
  port: smtpPort,
  secure: smtpPort === IMPLICIT_TLS_PORT,
  auth: { user: smtpUser, pass: readEnv(ALERT_ENV.smtpPass) },
})

Deno.serve((request) =>
  handleMemberMail({
    request,
    secret,
    owner: recipient,
    contact: adminEmail,
    links,
    send: async ({ to, subject, text, html }) => {
      await transport.sendMail({ from: sender, to, subject, text, html })
    },
  }),
)
