// What the page shows: the live run, the list of runs that are over, or one of those.
export const VIEWS = { live: 'live', history: 'history', past: 'past' } as const
type View = (typeof VIEWS)[keyof typeof VIEWS]

// The first word of an address that is no suite of the live run.
const HEADS = { history: 'history', run: 'run' } as const

// `opened` is the suite whose tests are open over the page.
export type Address = { view: View; pastId: string | null; opened: string | null }

// The address says what is shown, so a reload, a bookmark and the browser's Back all work.
export const readAddress = (): Address => {
  const [head, id, suite] = decodeURIComponent(location.hash.slice(1)).split('/')
  if (head === HEADS.history) return { view: VIEWS.history, pastId: null, opened: null }
  if (head === HEADS.run && id) return { view: VIEWS.past, pastId: id, opened: suite || null }
  return { view: VIEWS.live, pastId: null, opened: head || null }
}

const HEADED = {
  [VIEWS.live]: [],
  [VIEWS.history]: [HEADS.history],
  [VIEWS.past]: [HEADS.run],
} as const satisfies Record<View, readonly string[]>

export const addressOf = ({ view, pastId, opened }: Address) =>
  `#${[...HEADED[view], pastId, opened].filter(Boolean).join('/')}`
