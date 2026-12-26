import { describe, expect, it } from 'bun:test'

import { captionedPosterLeastOf } from '@/layouts/captionedPosters'
import { gridColumnsOf } from '@/layouts/gridRows'
import { CARD_SHAPES } from '@/queries/cards'
import { CARD_FACES } from '@/queries/libraryGrid'

const GAP = 16

const POSTERS = { shape: CARD_SHAPES.poster, faces: CARD_FACES.cards, isShelf: false } as const

const fitOf = (room: number) => {
  const fit = gridColumnsOf({
    room,
    gap: GAP,
    leastOf: () => captionedPosterLeastOf({ room, gap: GAP }),
  })
  return { columns: fit.columnsOf(POSTERS), width: Math.round(fit.widthOf(POSTERS)) }
}

describe('captionedPosterLeastOf', () => {
  it('stands two posters across every phone', () => {
    expect([288, 358, 408].map((room) => fitOf(room).columns)).toEqual([2, 2, 2])
  })

  it('keeps an iPad’s posters near 264 points, however it is held', () => {
    expect(fitOf(788)).toEqual({ columns: 3, width: 252 })
    expect(fitOf(1148)).toEqual({ columns: 4, width: 275 })
    expect(fitOf(1334)).toEqual({ columns: 5, width: 254 })
  })

  it('never stands more than eight across', () => {
    expect(fitOf(4000).columns).toBe(8)
  })
})
