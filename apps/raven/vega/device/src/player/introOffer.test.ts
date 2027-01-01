import { describe, expect, it, mock } from 'bun:test'

import { VEGA_COPY } from '@/copy'
import { introOfferOf } from '@/player/introOffer'

const skip = mock(() => {})
const undo = mock(() => {})

describe('introOfferOf', () => {
  it('offers Skip intro only over the first seconds of one', () => {
    const offer = introOfferOf({ isInside: true, isPrompting: true, skip, undo: null })
    expect(offer).toEqual({ label: VEGA_COPY.player.skipIntro, onSelect: skip })
    expect(introOfferOf({ isInside: true, isPrompting: false, skip, undo: null })).toBeNull()
    expect(introOfferOf({ isInside: false, isPrompting: false, skip, undo: null })).toBeNull()
  })

  it('offers the way back once the intro skipped by itself', () => {
    const offer = introOfferOf({ isInside: false, isPrompting: false, skip, undo })
    expect(offer).toEqual({ label: VEGA_COPY.player.undoSkip, onSelect: undo })
  })
})
