import { Inject, Injectable, Logger } from '@nestjs/common'
import { MdblistClient } from '@/metadata/mdblistClient'
import { OmdbClient } from '@/metadata/omdbClient'
import { ScoreChain, askScoreChain } from '@/metadata/scoreChain'
import { ScoresRepository } from '@/metadata/scoresRepository'
import {
  SCORE_ANSWERS,
  type ScoreAnswer,
  type ScoreProvider,
  type ScoreSource,
  type ScoreTitle,
} from '@/metadata/scoreSources'
import { messageOf } from '@shared/server'

const NAMES = { omdb: 'OMDb', mdblist: 'MDBList' } as const satisfies Record<ScoreProvider, string>

// A stored movie or show, and what its score sources know it by.
type ScoresFetchProps = ScoreTitle & { itemId: number }

type ScoresFetchFromProps = ScoresFetchProps & { source: ScoreSource }

type ScoresAskProps = {
  source: ScoreSource
  itemId: number
  title: ScoreTitle
}

/**
 * IMDb, Letterboxd and Metacritic scores for a movie or show, while a
 * key and today's calls allow. MDBList is asked first when it can be, and
 * OMDb only for a title MDBList does not know; without MDBList, or once its
 * calls for the day are spent, OMDb is asked. Each provider's answer is kept
 * as its own, and the settler's also settles a Refresh's request for the
 * title. A call that fails is noted on its client and tried again on a
 * later sweep.
 */
@Injectable()
export class Scores {
  private readonly logger = new Logger(Scores.name)

  // The order the sources are asked in, which the sweep plans its rounds by.
  readonly chain: ScoreChain

  constructor(
    @Inject(ScoresRepository) private readonly scores: ScoresRepository,
    @Inject(OmdbClient) omdb: ScoreSource,
    @Inject(MdblistClient) mdblist: ScoreSource,
  ) {
    this.chain = new ScoreChain({ mdblist, omdb })
  }

  /**
   * Asks the primary source for a title's scores, and OMDb as well when
   * MDBList does not know the title. False when no source could be asked or
   * the primary failed.
   */
  async fetch({ itemId, ...title }: ScoresFetchProps): Promise<boolean> {
    const [first] = await askScoreChain(
      this.chain.links((source) => this.ask({ source, itemId, title })),
    )
    return (first?.answer ?? null) !== null
  }

  // Asks `source` alone, for a title the sources before it do not know. False when it failed.
  async fetchFrom({ source, itemId, ...title }: ScoresFetchFromProps): Promise<boolean> {
    return (await this.ask({ source, itemId, title })) != null
  }

  // What `source` answers, saved under its name; null when the call failed.
  private async ask({ source, itemId, title }: ScoresAskProps): Promise<ScoreAnswer | null> {
    try {
      const answer = await source.lookUp(title)
      this.scores.saveScores({
        itemId,
        provider: source.provider,
        scores: answer === SCORE_ANSWERS.unknown ? [] : answer,
      })
      if (this.chain.settler() === source) this.scores.clearRequest(itemId)
      return answer
    } catch (error) {
      this.logger.warn(
        `No ${NAMES[source.provider]} scores for ${title.type} ${title.tmdbId}: ${messageOf(error)}`,
      )
      return null
    }
  }
}
