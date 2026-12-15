import { describe, expect, it } from 'bun:test'

import { CARD_SHAPES } from '@/queries/cards'
import type { EpisodeRow } from '@/queries/itemPage'
import { episodeLabelOf, panelRowsOf } from '@/layouts/itemKit'
import { itemTarget } from '@/routes'

const row = (overrides: Partial<EpisodeRow> = {}): EpisodeRow => ({
  key: 'episode:8',
  title: 'E2 · Half Loop',
  line: '18 Feb 2022 · 55m',
  shape: CARD_SHAPES.wide,
  picture: null,
  progress: 0,
  subject: null,
  target: itemTarget(8),
  check: null,
  summary: null,
  isWatched: false,
  chips: [],
  ...overrides,
})

describe('episodeLabelOf', () => {
  it('reads an episode row out with its line, and whether it is watched', () => {
    expect(episodeLabelOf(row())).toBe('E2 · Half Loop, 18 Feb 2022 · 55m')
    expect(episodeLabelOf(row({ isWatched: true }))).toBe(
      'E2 · Half Loop, 18 Feb 2022 · 55m, Watched',
    )
    expect(episodeLabelOf(row({ line: null }))).toBe('E2 · Half Loop')
  })
})

describe('panelRowsOf', () => {
  it('keeps up to three cells on one line across a phone, and stands four two to a line', () => {
    expect(panelRowsOf({ cells: [1, 2, 3], isStacked: true })).toEqual([[1, 2, 3]])
    expect(panelRowsOf({ cells: [1, 2, 3, 4], isStacked: true })).toEqual([
      [1, 2],
      [3, 4],
    ])
  })

  it('keeps every cell on one line where the panel is only as wide as its cells', () => {
    expect(panelRowsOf({ cells: [1, 2, 3, 4], isStacked: false })).toEqual([[1, 2, 3, 4]])
  })
})
