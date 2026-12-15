import { METADATA_SERVICE_STATES } from '@raven/core'
import { SCORE_ANSWERS, type ScoreAnswer, type ScoreSource } from '@/metadata/scoreSources'

// One source of a lookup: whether it may be asked now, and its answer, null when the call failed.
export type ScoreLink = { canAsk: () => boolean; ask: () => Promise<ScoreAnswer | null> }

// A link a lookup asked, and what it answered.
export type ScoreAsked = { link: ScoreLink; answer: ScoreAnswer | null }

type AskChainProps = { links: readonly ScoreLink[]; asked: readonly ScoreAsked[] }

const askChain = async ({ links, asked }: AskChainProps): Promise<ScoreAsked[]> => {
  const last = asked.at(-1)
  if (last !== undefined && last.answer !== SCORE_ANSWERS.unknown) return [...asked]
  const at = links.findIndex((link) => link.canAsk())
  const link = links[at]
  if (link === undefined) return [...asked]
  const answer = await link.ask()
  return askChain({ links: links.slice(at + 1), asked: [...asked, { link, answer }] })
}

/**
 * Asks the first of `links` that can be asked, then each later one that
 * can, for as long as the last one asked knew nothing of the title. A failed
 * call or a known title stops it. Each link's `canAsk` is read when its turn
 * comes, after the calls before it, and the first call starts before this
 * returns. Answers every link asked, in order.
 */
export const askScoreChain = (links: readonly ScoreLink[]): Promise<ScoreAsked[]> =>
  askChain({ links, asked: [] })

// How a lookup asks one source: its answer, null when the call failed.
type AskSource = (source: ScoreSource) => Promise<ScoreAnswer | null>

type ScoreChainProps = { mdblist: ScoreSource; omdb: ScoreSource }

/**
 * The order every score lookup asks its sources in: MDBList first, since it
 * has a Metacritic score for shows as well as movies, then OMDb for a title
 * MDBList does not know, or in its place while MDBList cannot be asked.
 */
export class ScoreChain {
  // Every source, in the order they are asked.
  readonly sources: readonly ScoreSource[]

  constructor({ mdblist, omdb }: ScoreChainProps) {
    this.sources = [mdblist, omdb]
  }

  // The source asked first: the first that can be asked now, or none.
  primary(): ScoreSource | null {
    return this.sources.find((source) => source.enabled()) ?? null
  }

  // The source asked after the primary for the titles it does not know, while it can be asked; else none.
  fallback(): ScoreSource | null {
    const primary = this.primary()
    if (primary === null) return null
    return (
      this.sources.slice(this.sources.indexOf(primary) + 1).find((source) => source.enabled()) ??
      null
    )
  }

  /**
   * The source whose answer settles a Refresh's request for a title: the
   * first with a usable key, its calls spent or not, as OMDb has no
   * Metacritic score for a show; else none, and TMDB's own score settles it.
   */
  settler(): ScoreSource | null {
    return this.sources.find((source) => source.hasUsableKey()) ?? null
  }

  // The sources with a key whose calls for today are spent, which midnight UTC brings back.
  spent(): ScoreSource[] {
    return this.sources.filter(
      (source) => source.state() !== METADATA_SERVICE_STATES.off && source.remaining() === 0,
    )
  }

  // A link for each source, in order, each asked by `ask` while the source can be asked.
  links(ask: AskSource): ScoreLink[] {
    return this.sources.map((source) => ({
      canAsk: () => source.enabled(),
      ask: () => ask(source),
    }))
  }
}
