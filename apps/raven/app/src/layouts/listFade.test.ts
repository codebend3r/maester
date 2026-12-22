import { describe, expect, it } from 'bun:test'

import { listFadeOf } from '@/layouts/listFade'

const fadeAt = (offset: number) =>
  listFadeOf({ span: { offset, height: 500, content: 800 }, length: 32 })

describe('listFadeOf', () => {
  it('fades only the edge rows run on past', () => {
    expect(fadeAt(0)).toEqual({ start: 0, end: 32 })
    expect(fadeAt(150)).toEqual({ start: 32, end: 32 })
    expect(fadeAt(300)).toEqual({ start: 32, end: 0 })
  })

  it('takes a scroll that stops a fraction short as its end', () => {
    expect(fadeAt(299.6)).toEqual({ start: 32, end: 0 })
  })

  it('fades neither edge of a list that fits', () => {
    expect(listFadeOf({ span: { offset: 0, height: 500, content: 200 }, length: 32 })).toEqual({
      start: 0,
      end: 0,
    })
  })
})
