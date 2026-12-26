import { describe, expect, it } from 'bun:test'
import { ITEM_TYPES } from '@raven/core'
import { mediaItemFor, summaryFor } from '@raven/native/testing'

import { episodeWordsOf } from '@/queries/episodeMark'

describe('episodeWordsOf', () => {
  const EPISODE = summaryFor({
    id: 9,
    type: ITEM_TYPES.episode,
    title: 'Dear Reader',
    show: { id: 3, title: "The Handmaid's Tale" },
    season: 5,
    episode: 1,
  })

  it("names an episode by its own title and its S5.E1 place, not its show's", () => {
    expect(episodeWordsOf(mediaItemFor({ item: EPISODE }))).toEqual({
      name: 'Dear Reader',
      mark: 'S5.E1',
    })
  })

  it('falls back on the file title for an episode with no name, and none for a film', () => {
    expect(
      episodeWordsOf(mediaItemFor({ title: 'Episode 1', item: { ...EPISODE, title: '' } }))?.name,
    ).toBe('Episode 1')
    expect(episodeWordsOf(mediaItemFor({ item: summaryFor({ id: 1, title: 'Dune' }) }))).toBeNull()
  })
})
