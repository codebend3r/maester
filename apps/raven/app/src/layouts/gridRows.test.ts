import { describe, expect, it } from 'bun:test'

import { CARD_SHAPES, type ShelfCard } from '@/queries/cards'
import { CARD_FACES, type GridSection } from '@/queries/libraryGrid'
import { ROUTE_TARGETS } from '@/routes'
import {
  GRID_ROWS,
  gridColumnsOf,
  gridRowsOf,
  jumpTargetOf,
  rowOffsetsOf,
} from '@/layouts/gridRows'

const card = (key: string): ShelfCard => ({
  key,
  title: key,
  line: null,
  shape: CARD_SHAPES.poster,
  picture: null,
  progress: 0,
  subject: null,
  check: null,
  target: { kind: ROUTE_TARGETS.play, mediaId: 1, at: 0 },
})

type SectionProps = {
  key: string
  title?: string | null
  cards: string[]
}

const section = ({ key, title = null, cards }: SectionProps): GridSection => ({
  key,
  title,
  count: title === null ? null : `${cards.length} videos`,
  shape: CARD_SHAPES.poster,
  cards: cards.map(card),
})

const keysOf = (rows: ReturnType<typeof gridRowsOf>) =>
  rows.map((row) =>
    row.kind === GRID_ROWS.header
      ? `[${row.section.key}]`
      : row.cards.map(({ key }) => key).join(' '),
  )

describe('gridColumnsOf', () => {
  type ColumnsOfProps = { room: number; least: number; gap: number }

  const columnsOf = ({ room, least, gap }: ColumnsOfProps) =>
    gridColumnsOf({ room, gap, leastOf: () => least }).columnsOf({
      shape: CARD_SHAPES.poster,
      faces: CARD_FACES.cards,
    })

  it('fits as many columns as the least width allows, with the gaps between them', () => {
    expect(columnsOf({ room: 358, least: 128, gap: 16 })).toBe(2)
    expect(columnsOf({ room: 400, least: 128, gap: 16 })).toBe(2)
    expect(columnsOf({ room: 416, least: 128, gap: 16 })).toBe(3)
    expect(columnsOf({ room: 1760, least: 232, gap: 32 })).toBe(6)
  })

  it('always fits one', () => {
    expect(columnsOf({ room: 100, least: 240, gap: 16 })).toBe(1)
  })

  it('lays each shape out by its own least width, every card its share of the room', () => {
    const { columnsOf: columns, widthOf } = gridColumnsOf({
      room: 400,
      gap: 16,
      leastOf: ({ shape }) => (shape === CARD_SHAPES.poster ? 128 : 240),
    })
    const posters = { shape: CARD_SHAPES.poster, faces: CARD_FACES.cards }
    const frames = { shape: CARD_SHAPES.wide, faces: CARD_FACES.cards }
    expect(columns(posters)).toBe(2)
    expect(widthOf(posters)).toBe(192)
    expect(columns(frames)).toBe(1)
    expect(widthOf(frames)).toBe(400)
  })

  it('lays panels out by their own least width, apart from bare posters', () => {
    const { columnsOf: columns } = gridColumnsOf({
      room: 400,
      gap: 16,
      leastOf: ({ faces }) => (faces === CARD_FACES.panels ? 280 : 128),
    })
    expect(columns({ shape: CARD_SHAPES.poster, faces: CARD_FACES.panels })).toBe(1)
    expect(columns({ shape: CARD_SHAPES.poster, faces: CARD_FACES.cards })).toBe(2)
  })
})

describe('gridRowsOf', () => {
  it('cuts an untitled section into rows of cards, with no heading', () => {
    const rows = gridRowsOf({
      sections: [section({ key: 'all', cards: ['a', 'b', 'c', 'd', 'e'] })],
      open: new Set(),
      columnsOf: () => 2,
    })
    expect(keysOf(rows)).toEqual(['a b', 'c d', 'e'])
  })

  it('heads each titled section, and shows the cards only of those open', () => {
    const rows = gridRowsOf({
      sections: [
        section({ key: 'one', title: 'One', cards: ['a', 'b', 'c'] }),
        section({ key: 'two', title: 'Two', cards: ['d'] }),
      ],
      open: new Set(['two']),
      columnsOf: () => 2,
    })
    expect(keysOf(rows)).toEqual(['[one]', '[two]', 'd'])
    expect(rows.flatMap((row) => (row.kind === GRID_ROWS.header ? [row.isOpen] : []))).toEqual([
      false,
      true,
    ])
  })
})

describe('jumpTargetOf', () => {
  const sections = [
    section({ key: 'one', title: 'One', cards: ['a', 'b'] }),
    section({ key: 'two', title: 'Two', cards: ['c', 'd'] }),
  ]

  it('finds the first card under a mark in the order the page shows them', () => {
    expect(jumpTargetOf({ sections, keys: new Set(['d', 'c']) })).toEqual({
      section: 'two',
      card: 'c',
    })
  })

  it('finds nothing for a mark no card is under', () => {
    expect(jumpTargetOf({ sections, keys: new Set(['z']) })).toBeNull()
  })
})

describe('rowOffsetsOf', () => {
  it('starts each row after the heights of the rows before it, and ends with the whole', () => {
    const rows = gridRowsOf({
      sections: [section({ key: 'one', title: 'One', cards: ['a', 'b', 'c'] })],
      open: new Set(['one']),
      columnsOf: () => 2,
    })
    const heightOf = (row: (typeof rows)[number]) => (row.kind === GRID_ROWS.header ? 50 : 300)
    expect(rowOffsetsOf({ rows, heightOf })).toEqual([0, 50, 350, 650])
  })
})
