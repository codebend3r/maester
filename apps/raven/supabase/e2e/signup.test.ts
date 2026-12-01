import { equal, match, ok } from 'node:assert/strict'
import { HTTP_METHODS } from '@/alert'
import { ALERT_ENV } from '@/env'

/**
 * A sign-up from start to finish against the local stack: Auth mails the confirmation, the
 * membership triggers post through pg_net to the signup-alert function served on the Edge
 * Runtime, and the function mails Mailpit. `test:signup:ci` starts the stack first; the test
 * serves the function itself, wires Vault to it and puts everything back when it ends.
 */

const LOCAL = {
  api: 'http://127.0.0.1:54321',
  mailpit: 'http://127.0.0.1:54324',
  // pg_net runs in the database container, which reaches Kong by its alias on the stack's network.
  functionFromDatabase: 'http://kong:8000/functions/v1/signup-alert',
  // Mailpit's plain SMTP, by its alias on the same network.
  smtpHost: 'inbucket',
  smtpPort: '1025',
  webUrl: 'http://localhost:5175',
} as const

const PATHS = {
  signUp: '/auth/v1/signup',
  verify: '/auth/v1/verify',
  token: '/auth/v1/token?grant_type=password',
  setMemberStatus: '/rest/v1/rpc/set_member_status',
  function: '/functions/v1/signup-alert',
  mailSearch: '/api/v1/search',
  mailMessage: '/api/v1/message/',
} as const

const HEADERS = {
  apiKey: 'apikey',
  authorization: 'authorization',
  contentType: 'content-type',
} as const

const JSON_TYPE = 'application/json'

const VAULT_NAMES = { url: 'signup_alert_url', secret: 'signup_alert_secret' } as const

const MEMBER_STATUSES = {
  pending: 'pending',
  approved: 'approved',
  suspended: 'suspended',
} as const
type MemberStatus = (typeof MEMBER_STATUSES)[keyof typeof MEMBER_STATUSES]

// Every email comes from this address: Auth's through config.toml's [local_smtp], the function's by its default.
const SENDER = 'admin@maester.tv'

// seed.sql's owner, who approves and suspends through the same RPC raven's Admin page calls.
const OWNER = { email: 'owner@maester.test', password: 'RavenLocal123!' } as const

const PASSWORD = 'RavenSignUp1234'

const SUBJECTS = {
  confirm: 'Confirm your Raven account',
  thanks: 'Thanks for signing up for Raven',
  welcome: 'Welcome to Raven',
} as const

// The function answers 405 to anything but a POST once it has booted; a boot crash answers 500.
const BOOTED_STATUS = 405

// The first serve pulls the Edge Runtime image, which takes a while on a fresh runner.
const BOOT_TIMEOUT_MS = 240_000
const MAIL_TIMEOUT_MS = 30_000
const POLL_MS = 500
// How long a change that must send nothing is given to send something anyway.
const QUIET_MS = 5_000

// Two sign-ups, each posting its signedUp alert and its approval.
const EXPECTED_CALLS = 4

const fail = (message: string): never => {
  throw new Error(message)
}

const projectDir = import.meta.dirname ?? fail('The test must run from a file')
// The CLI's --workdir is the folder that holds supabase/.
const WORKDIR = `${projectDir}/../..`

type Row = Record<string, unknown>

const isRow = (value: unknown): value is Row =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const isRows = (value: unknown): value is Row[] => Array.isArray(value) && value.every(isRow)

type SupabaseProps = { args: readonly string[] }

const supabase = async ({ args }: SupabaseProps) => {
  const output = await new Deno.Command('supabase', {
    args: [...args, '--workdir', WORKDIR, '--agent', 'no'],
    stdout: 'piped',
    stderr: 'piped',
  }).output()
  const stdout = new TextDecoder().decode(output.stdout)
  if (!output.success) {
    fail(`supabase ${args[0]} failed: ${new TextDecoder().decode(output.stderr)}`)
  }
  return stdout
}

type SqlProps = { query: string }

const sql = async ({ query }: SqlProps): Promise<Row[]> => {
  const parsed: unknown = JSON.parse(
    await supabase({ args: ['db', 'query', '--output', 'json', query] }),
  )
  return isRows(parsed) ? parsed : fail(`Unexpected rows for ${query}`)
}

// A statement that returns no rows, whose output is its command tag (`DELETE 0`), not JSON.
const execute = async ({ query }: SqlProps) => {
  await supabase({ args: ['db', 'query', query] })
}

type ReadProps = { row: Row | undefined; column: string }

const readString = ({ row, column }: ReadProps): string => {
  const value = row?.[column]
  return typeof value === 'string' ? value : fail(`Expected ${column} to be a string`)
}

const readNumber = ({ row, column }: ReadProps): number => {
  const value = row?.[column]
  return typeof value === 'number' ? value : fail(`Expected ${column} to be a number`)
}

// Values the test writes into SQL are its own, but a quote would still break the statement.
const literal = (value: string) => `'${value.replaceAll("'", "''")}'`

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

type PollProps<T> = {
  attempt: () => Promise<T | undefined>
  timeoutMs: number
  what: string
}

const poll = async <T>({ attempt, timeoutMs, what }: PollProps<T>): Promise<T> => {
  const deadline = Date.now() + timeoutMs
  const next = async (): Promise<T> => {
    const result = await attempt()
    if (result !== undefined) return result
    if (Date.now() > deadline) return fail(`Timed out waiting for ${what}`)
    await sleep(POLL_MS)
    return next()
  }
  return next()
}

const publishableKey = async () => {
  const parsed: unknown = JSON.parse(await supabase({ args: ['status', '--output', 'json'] }))
  return isRow(parsed)
    ? readString({ row: parsed, column: 'PUBLISHABLE_KEY' })
    : fail('Unexpected supabase status')
}

type ApiProps = { path: string; key: string; body: unknown; token?: string }

const postApi = async ({ path, key, body, token }: ApiProps) => {
  const response = await fetch(`${LOCAL.api}${path}`, {
    method: HTTP_METHODS.post,
    headers: {
      [HEADERS.apiKey]: key,
      [HEADERS.contentType]: JSON_TYPE,
      ...(token ? { [HEADERS.authorization]: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
  })
  const text = await response.text()
  ok(response.ok, `POST ${path} answered ${response.status}: ${text}`)
  return text
}

type MailAddress = { Address: string }
type MailSummary = { ID: string; Subject: string; From: MailAddress; To: MailAddress[] }

const isMailAddress = (value: unknown): value is MailAddress =>
  isRow(value) && typeof value.Address === 'string'

const isMailSummary = (value: unknown): value is MailSummary =>
  isRow(value) &&
  typeof value.ID === 'string' &&
  typeof value.Subject === 'string' &&
  isMailAddress(value.From) &&
  Array.isArray(value.To) &&
  value.To.every(isMailAddress)

type SearchProps = { query: string }

const searchMail = async ({ query }: SearchProps): Promise<MailSummary[]> => {
  const url = new URL(`${LOCAL.mailpit}${PATHS.mailSearch}`)
  url.searchParams.set('query', query)
  const response = await fetch(url)
  const parsed: unknown = await response.json()
  const messages = isRow(parsed) ? parsed.messages : undefined
  return Array.isArray(messages) && messages.every(isMailSummary)
    ? messages
    : fail('Unexpected Mailpit search answer')
}

const mailTo = (email: string) => searchMail({ query: `to:"${email}"` })

type FindMailProps = { to: string; subject: string }

// Waits for the one email to that address with that subject, and checks who sent it.
const findMail = async ({ to, subject }: FindMailProps) => {
  const mail = await poll({
    what: `"${subject}" to ${to}`,
    timeoutMs: MAIL_TIMEOUT_MS,
    attempt: async () => (await mailTo(to)).find((message) => message.Subject === subject),
  })
  equal(mail.From.Address, SENDER, `"${subject}" came from ${mail.From.Address}`)
  return mail
}

const mailHtml = async ({ ID }: MailSummary) => {
  const response = await fetch(`${LOCAL.mailpit}${PATHS.mailMessage}${ID}`)
  const parsed: unknown = await response.json()
  return isRow(parsed) ? readString({ row: parsed, column: 'HTML' }) : fail('Unexpected message')
}

type SignUpProps = { key: string; email: string }

// Signs up, finds the confirmation and follows its link the way raven web's /auth/confirm does.
const signUpAndConfirm = async ({ key, email }: SignUpProps) => {
  await postApi({ path: PATHS.signUp, key, body: { email, password: PASSWORD } })
  const confirmation = await findMail({ to: email, subject: SUBJECTS.confirm })
  const html = (await mailHtml(confirmation)).replaceAll('&amp;', '&')
  match(html, new RegExp(`${LOCAL.webUrl}/auth/confirm\\?token_hash=`))
  const tokenHash =
    /token_hash=([^&"]+)/.exec(html)?.[1] ?? fail('No token_hash in the confirmation')
  await postApi({ path: PATHS.verify, key, body: { type: 'email', token_hash: tokenHash } })
}

type MemberProps = { email: string }

const memberOf = async ({ email }: MemberProps) => {
  const [row] = await sql({
    query: `select id, status from public.members where email = ${literal(email)}`,
  })
  return { id: readString({ row, column: 'id' }), status: readString({ row, column: 'status' }) }
}

// Every pg_net call queued so far has been sent and answered, so its email has gone out.
const drainQueue = () =>
  poll({
    what: 'pg_net to empty its queue',
    timeoutMs: MAIL_TIMEOUT_MS,
    attempt: async () => {
      const [row] = await sql({
        query: 'select count(*)::int as queued from net.http_request_queue',
      })
      return readNumber({ row, column: 'queued' }) === 0 ? true : undefined
    },
  })

type OwnerSetsProps = { key: string; memberId: string; status: MemberStatus }

const ownerSets = async ({ key, memberId, status }: OwnerSetsProps) => {
  const session: unknown = JSON.parse(await postApi({ path: PATHS.token, key, body: OWNER }))
  const token = isRow(session)
    ? readString({ row: session, column: 'access_token' })
    : fail('Unexpected session')
  await postApi({
    path: PATHS.setMemberStatus,
    key,
    token,
    body: { member_id: memberId, member_status: status },
  })
}

const freshEmail = (label: string) =>
  `signup-${label}-${Date.now()}-${crypto.randomUUID().slice(0, 8)}@maester.test`

type ServeProps = { envFile: string }

const serveFunctions = ({ envFile }: ServeProps) =>
  new Deno.Command('supabase', {
    args: ['functions', 'serve', '--env-file', envFile, '--workdir', WORKDIR],
    stdout: 'inherit',
    stderr: 'inherit',
  }).spawn()

const waitForBoot = () =>
  poll({
    what: 'the signup-alert function to boot',
    timeoutMs: BOOT_TIMEOUT_MS,
    attempt: async () => {
      const response = await fetch(`${LOCAL.api}${PATHS.function}`).catch(() => undefined)
      await response?.body?.cancel()
      return response?.status === BOOTED_STATUS ? true : undefined
    },
  })

type WireVaultProps = { secret: string }

const removeVaultSecrets = () =>
  execute({
    query: `delete from vault.secrets where name in (${literal(VAULT_NAMES.url)}, ${literal(VAULT_NAMES.secret)})`,
  })

const wireVault = async ({ secret }: WireVaultProps) => {
  await removeVaultSecrets()
  await sql({
    query: `select vault.create_secret(${literal(LOCAL.functionFromDatabase)}, ${literal(VAULT_NAMES.url)})`,
  })
  await sql({
    query: `select vault.create_secret(${literal(secret)}, ${literal(VAULT_NAMES.secret)})`,
  })
}

const APPROVAL_WINDOWS = {
  open: `now() + interval '1 day'`,
  closed: `now() - interval '1 day'`,
} as const

type SetWindowProps = { until: string }

const setApprovalWindow = ({ until }: SetWindowProps) =>
  execute({ query: `update private.enrolment set approve_until = ${until}` })

Deno.test('a sign-up is confirmed, alerted, thanked, approved, welcomed and suspended in silence', async (t) => {
  const key = await publishableKey()
  const secret = crypto.randomUUID()
  const envFile = await Deno.makeTempFile({ suffix: '.env' })
  await Deno.writeTextFile(
    envFile,
    [
      `${ALERT_ENV.secret}=${secret}`,
      `${ALERT_ENV.smtpHost}=${LOCAL.smtpHost}`,
      `${ALERT_ENV.smtpPort}=${LOCAL.smtpPort}`,
      // Mailpit asks for no login, so nodemailer never sends these.
      `${ALERT_ENV.smtpUser}=raven`,
      `${ALERT_ENV.smtpPass}=raven`,
      `${ALERT_ENV.webUrl}=${LOCAL.webUrl}`,
    ].join('\n'),
  )
  const [window] = await sql({
    query: 'select approve_until::text as until from private.enrolment',
  })
  const savedWindow = literal(readString({ row: window, column: 'until' }))
  const [started] = await sql({ query: 'select now()::text as at' })
  const startedAt = literal(readString({ row: started, column: 'at' }))
  const emails: string[] = []
  const server = serveFunctions({ envFile })
  try {
    await waitForBoot()
    await wireVault({ secret })

    await t.step('a pending sign-up alerts the owner and thanks the member', async () => {
      await setApprovalWindow({ until: APPROVAL_WINDOWS.closed })
      const email = freshEmail('pending')
      emails.push(email)
      await signUpAndConfirm({ key, email })
      const member = await memberOf({ email })
      equal(member.status, MEMBER_STATUSES.pending)
      await findMail({
        to: SENDER,
        subject: `Raven: ${email} signed up and wants to become a member`,
      })
      await findMail({ to: email, subject: SUBJECTS.thanks })

      await ownerSets({ key, memberId: member.id, status: MEMBER_STATUSES.approved })
      await findMail({ to: email, subject: SUBJECTS.welcome })
      await drainQueue()
      const before = (await mailTo(email)).length

      await ownerSets({ key, memberId: member.id, status: MEMBER_STATUSES.suspended })
      equal((await memberOf({ email })).status, MEMBER_STATUSES.suspended)
      await sleep(QUIET_MS)
      await drainQueue()
      equal((await mailTo(email)).length, before, 'Suspending sent the member an email')
    })

    await t.step(
      'a sign-up inside the approval window is welcomed at once, with no thanks',
      async () => {
        await setApprovalWindow({ until: APPROVAL_WINDOWS.open })
        const email = freshEmail('approved')
        emails.push(email)
        await signUpAndConfirm({ key, email })
        equal((await memberOf({ email })).status, MEMBER_STATUSES.approved)
        await findMail({ to: SENDER, subject: `Raven: ${email} signed up and is now a member` })
        await findMail({ to: email, subject: SUBJECTS.welcome })
        await drainQueue()
        const subjects = (await mailTo(email)).map(({ Subject }) => Subject).toSorted()
        equal(
          JSON.stringify(subjects),
          JSON.stringify([SUBJECTS.confirm, SUBJECTS.welcome].toSorted()),
        )
      },
    )

    await t.step('the function answered every call pg_net made', async () => {
      const [row] = await sql({
        query: `select count(*) filter (where status_code between 200 and 299)::int as answered, count(*) filter (where not coalesce(status_code between 200 and 299, false))::int as failed from net._http_response where created >= ${startedAt}::timestamptz`,
      })
      equal(readNumber({ row, column: 'failed' }), 0)
      equal(readNumber({ row, column: 'answered' }), EXPECTED_CALLS)
    })
  } finally {
    // The server goes first, so a cleanup that fails never leaves the Edge Runtime running.
    server.kill('SIGTERM')
    await server.status
    await Deno.remove(envFile)
    // Leave the local stack as it was: no Vault wiring to a function nobody serves, the window back.
    await removeVaultSecrets()
    await setApprovalWindow({ until: savedWindow })
    await Promise.all(
      emails.map((email) =>
        execute({ query: `delete from auth.users where email = ${literal(email)}` }),
      ),
    )
  }
})
