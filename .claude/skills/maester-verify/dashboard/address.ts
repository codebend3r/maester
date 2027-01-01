// What the page shows, as the end of its address: the live run, the history, or one run from it.

export const VIEWS = { live: 'live', history: 'history', past: 'past' } as const
export type View = (typeof VIEWS)[keyof typeof VIEWS]

const HEADS = { history: 'history', run: 'run' } as const

export const HISTORY_LINK = `#${HEADS.history}`
// An empty one, which every browser takes to the top of the page.
export const LIVE_LINK = '#'
export const runLink = (id: string) => `#${HEADS.run}/${encodeURIComponent(id)}`

// `shown` is the check whose projects are open beside the run.
export type Address =
  | { view: typeof VIEWS.live; shown: string | null }
  | { view: typeof VIEWS.history; shown: null }
  | { view: typeof VIEWS.past; id: string; shown: string | null }

export const readAddress = (hash: string): Address => {
  const [head, second, third] = hash.slice(1).split('/').map(decodeURIComponent)
  if (head === HEADS.history) return { view: VIEWS.history, shown: null }
  if (head === HEADS.run && second) return { view: VIEWS.past, id: second, shown: third || null }
  return { view: VIEWS.live, shown: head || null }
}

export const writeAddress = (address: Address): string => {
  const shown = address.shown ? encodeURIComponent(address.shown) : ''
  switch (address.view) {
    case VIEWS.live:
      return `${LIVE_LINK}${shown}`
    case VIEWS.history:
      return HISTORY_LINK
    case VIEWS.past:
      return `${runLink(address.id)}/${shown}`
    default: {
      const never: never = address
      return never
    }
  }
}
