import { describe, expect, it } from 'bun:test'

import { HLS_WARM_KINDS, PLAYBACK_MODES, isPrepareKey } from '@/contract'
import { WARM_CLAIM_MS, newWarmKey, warmLedgerFor } from '@/warmUps'

describe('warmLedgerFor', () => {
  const askAt = (start: number) => ({
    mediaId: 7,
    mode: PLAYBACK_MODES.remux,
    audio: 1,
    burn: null,
    quality: null,
    start,
  })

  const ledgerAt = () => {
    const clock = { now: 1_000 }
    const ledger = warmLedgerFor({ now: () => clock.now, newKey: () => 'warm-key-0123456789' })
    return { clock, ledger }
  }

  it('hands the held warm-up to the same ask once, as a claim', () => {
    const { ledger } = ledgerAt()
    const warm = ledger.prepare()
    expect(warm).toEqual({ kind: HLS_WARM_KINDS.prepare, key: 'warm-key-0123456789' })
    ledger.hold({ ask: askAt(600), warm })

    expect(ledger.claim(askAt(0))).toBeNull()
    expect(ledger.claim(askAt(600))).toEqual({
      kind: HLS_WARM_KINDS.prepared,
      key: 'warm-key-0123456789',
    })
    expect(ledger.claim(askAt(600))).toBeNull()
  })

  it('claims nothing once the server may have let its session go', () => {
    const { clock, ledger } = ledgerAt()
    ledger.hold({ ask: askAt(600), warm: ledger.prepare() })
    clock.now += WARM_CLAIM_MS
    expect(ledger.claim(askAt(600))).toBeNull()
  })

  it('matches an ask by its whole second, as the server converts from it', () => {
    const { ledger } = ledgerAt()
    ledger.hold({ ask: askAt(600.4), warm: ledger.prepare() })
    expect(ledger.claim(askAt(600.9))).not.toBeNull()
  })

  it('makes keys the server takes', () => {
    expect(isPrepareKey(newWarmKey())).toBe(true)
  })
})
