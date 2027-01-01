import { AUTH_CONFIG_STATES } from '@raven/core'
import { HTTP_STATUSES } from '@shared/http'
import { REFUSALS, ROUTES, TIERS } from '@/lib/api'
import { CHAT_EVENTS, NOTICE_KINDS } from '@/lib/events'

/**
 * Sparrow's API as each state of its one page needs it, for the checks that open the built page in
 * a browser: axe-core and Lighthouse. No Sparrow, Raven or Supabase has to run.
 */

type Answer = { status: number; body: unknown }

const ok = (body: unknown): Answer => ({ status: HTTP_STATUSES.ok, body })

const NOT_FOUND = { status: HTTP_STATUSES.notFound, body: { detail: 'Not Found' } } as const

const FRIEND = {
  user: { id: 'friend-1', email: 'friend@maester.test' },
  tier: TIERS.friend,
} as const

// Nothing ever calls the Supabase it names.
const AUTH_CONFIG = {
  state: AUTH_CONFIG_STATES.ready,
  supabaseUrl: 'https://supabase.test',
  publishableKey: 'sb_publishable_test',
  webUrl: 'https://raven.test',
  cookieName: 'maester-auth',
} as const

const SANDBOX = {
  model: 'fake',
  raven: null,
  world: 'world-1',
  case: {
    id: 'simple_request',
    name: 'simple movie request',
    turns: [
      {
        user: 'can you get Dune (2021) in 1080p?',
        expect_tools: ['search_media', 'request_media'],
        forbid_tools: [],
        reply_matches: null,
        reply_not_matches: 'error|failed',
      },
    ],
  },
  cases: [
    { id: 'blank', name: 'Blank world' },
    { id: 'simple_request', name: 'simple movie request' },
  ],
} as const

const USAGE = { model: 'claude-sonnet-5-5', tokens_used: 15_750, token_budget: 200_000 } as const

const SIGNED_IN = { [ROUTES.me]: ok(FRIEND), [ROUTES.usage]: ok(USAGE) } as const

// The states of the page the checks open.
export const SCENES = {
  signIn: 'signIn',
  notApproved: 'notApproved',
  chat: 'chat',
  sandbox: 'sandbox',
} as const

export type Scene = (typeof SCENES)[keyof typeof SCENES]

// Each state by the answers that lead to it; what none answers is a 404.
const ANSWERS = {
  [SCENES.signIn]: {
    [ROUTES.me]: { status: HTTP_STATUSES.unauthorized, body: { reason: REFUSALS.signedOut } },
    [ROUTES.authConfig]: ok(AUTH_CONFIG),
  },
  [SCENES.notApproved]: {
    [ROUTES.me]: { status: HTTP_STATUSES.forbidden, body: { reason: REFUSALS.notApproved } },
  },
  [SCENES.chat]: SIGNED_IN,
  [SCENES.sandbox]: { ...SIGNED_IN, [ROUTES.sandbox]: ok(SANDBOX) },
} as const satisfies Record<Scene, Readonly<Record<string, Answer>>>

type AnswerOfProps = { scene: Scene; pathname: string }

export const answerOf = ({ scene, pathname }: AnswerOfProps): Answer => {
  const answers: Readonly<Record<string, Answer>> = ANSWERS[scene]
  return answers[pathname] ?? NOT_FOUND
}

// What the sandbox's case asks, whose button sends it.
export const CASE_MESSAGE = SANDBOX.case.turns[0].user

export const REPLY = 'Requested Dune (2021) in 1080p.'

// A turn with everything a reply can hold: tools, titles, a note, choices and a confirmation.
const TURN = [
  {
    name: CHAT_EVENTS.tool,
    data: { name: 'search_media', input: { query: 'Dune' }, ok: true, result: '[]' },
  },
  {
    name: CHAT_EVENTS.titles,
    data: {
      titles: [
        {
          key: 'raven:movie:277',
          title: 'Dune',
          year: 2021,
          links: [{ label: '4K Movies 4K HDR', url: 'https://raven.test/movies/277?library=4' }],
        },
      ],
    },
  },
  {
    name: CHAT_EVENTS.notice,
    data: { kind: NOTICE_KINDS.adminPost, text: 'A friend asked for Dune' },
  },
  { name: CHAT_EVENTS.text, data: { text: REPLY } },
  {
    name: CHAT_EVENTS.confirm,
    data: { pending_id: 5, summary: 'Replace Dune?', action: 'replace_media' },
  },
  {
    name: CHAT_EVENTS.choices,
    data: { choices: [{ label: 'Dune', value: '841', year: 1984, display: 'Dune (1984)' }] },
  },
  { name: CHAT_EVENTS.done, data: {} },
] as const

// The turn as Sparrow streams it: server-sent events, one after the other.
export const TURN_STREAM = TURN.map(
  ({ name, data }) => `event: ${name}\ndata: ${JSON.stringify(data)}\n\n`,
).join('')
