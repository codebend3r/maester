import { HLS_IDLE_MS, HLS_PREPARED_MS, STREAM_TIME_SHIFT } from '@raven/core'
import { describe, expect, it } from 'vitest'
import { HLS_INIT_GRACE_MS } from '@/hls/hlsSessions'
import { eventually } from '@/test/app'
import { PACE, argAfter, hlsSessionsHarness } from '@/test/hlsSessions'

// What a warm-up and a resume ask of the sessions: a run primed at the spot, and a session held for its player.
describe('HlsSessions warm-ups', () => {
  const { open, mintIn, videoOf, boundary } = hlsSessionsHarness()

  describe('a warm-up', () => {
    const ASK = 'remux at 35'
    type HeldProps = { key: string; owner?: string | null }
    const held = ({ key, owner = 'account-1' }: HeldProps) => ({ key, owner, ask: ASK })
    const keyOf = (n: number) => `warm-key-${String(n).padStart(8, '0')}`

    it('hands its held session to the claim that asks the same, once', () => {
      const { sessions } = open()
      const session = mintIn({ sessions })
      sessions.hold({ ...held({ key: keyOf(1) }), session: session.id })

      expect(sessions.claim({ ...held({ key: keyOf(1) }), mediaId: 1 })).toMatchObject({
        id: session.id,
      })
      expect(sessions.claim({ ...held({ key: keyOf(1) }), mediaId: 1 })).toBeNull()
    })

    it('hands nothing to another account, another ask or another media', () => {
      const { sessions } = open()
      const session = mintIn({ sessions })
      sessions.hold({ ...held({ key: keyOf(1) }), session: session.id })

      expect(
        sessions.claim({ ...held({ key: keyOf(1), owner: 'account-2' }), mediaId: 1 }),
      ).toBeNull()
      expect(
        sessions.claim({ ...held({ key: keyOf(1) }), ask: 'remux at 0', mediaId: 1 }),
      ).toBeNull()
      expect(sessions.claim({ ...held({ key: keyOf(1) }), mediaId: 2 })).toBeNull()
      expect(sessions.claim({ ...held({ key: keyOf(1) }), mediaId: 1 })).toMatchObject({
        id: session.id,
      })
    })

    it('keeps its session past the idle rest, and ends it unclaimed after its wait', async () => {
      const { ffmpeg, sessions, advance } = open({ pace: PACE })
      const session = mintIn({ sessions })
      await sessions.prime({ session: session.id })
      sessions.hold({ ...held({ key: keyOf(1) }), session: session.id })

      advance(HLS_IDLE_MS)
      expect(ffmpeg.runAt(0).kill).not.toHaveBeenCalled()
      advance(HLS_PREPARED_MS - HLS_IDLE_MS)

      expect(sessions.get({ mediaId: 1, session: session.id })).toBeNull()
      await eventually({ read: async () => ffmpeg.alive(), check: (alive) => alive.length === 0 })
    })

    it('holds two an account and four in all, ending the oldest past either', () => {
      const { sessions } = open()
      const minted = [
        ['account-1', 1],
        ['account-1', 2],
        ['account-1', 3],
        ['account-2', 4],
        ['account-3', 5],
        ['account-4', 6],
      ].map(([owner, n]) => {
        const session = mintIn({ sessions })
        sessions.hold({
          ...held({ key: keyOf(Number(n)), owner: String(owner) }),
          session: session.id,
        })
        return session
      })
      const kept = minted.map(
        (session) => sessions.get({ mediaId: 1, session: session.id }) !== null,
      )

      // The first of account-1's three, then the oldest of the five past the server's four.
      expect(kept).toEqual([false, false, true, true, true, true])
    })

    it("counts the server's four after an account's own overflow has ended", () => {
      const { sessions } = open()
      const minted = [
        ['account-2', 1],
        ['account-1', 2],
        ['account-3', 3],
        ['account-1', 4],
        ['account-1', 5],
      ].map(([owner, n]) => {
        const session = mintIn({ sessions })
        sessions.hold({
          ...held({ key: keyOf(Number(n)), owner: String(owner) }),
          session: session.id,
        })
        return session
      })
      const kept = minted.map(
        (session) => sessions.get({ mediaId: 1, session: session.id }) !== null,
      )

      // account-1's oldest goes, which leaves four: account-2's, the oldest of all, stays.
      expect(kept).toEqual([true, false, true, true, true])
    })
  })

  it('primes a resumed session with one run at its start, which its init and segment share', async () => {
    const { ffmpeg, sessions } = open()
    const at = boundary(5)
    const session = mintIn({ sessions, start: { offset: at, segment: 5 } })

    await sessions.prime({ session: session.id })
    expect(ffmpeg.runs).toHaveLength(1)
    const init = await sessions.init({ session: session.id })
    const fifth = await sessions.segment({ session: session.id, n: 5 })

    expect(ffmpeg.runs).toHaveLength(1)
    expect(argAfter({ args: ffmpeg.runAt(0).args, flag: '-segment_start_number' })).toBe('5')
    expect((await videoOf({ init, media: fifth })).firstPts).toBeCloseTo(at + STREAM_TIME_SHIFT, 3)
  })

  it('primes a session once, leaving the run a request started', async () => {
    const { ffmpeg, sessions } = open()
    const session = mintIn({ sessions })

    const first = sessions.segment({ session: session.id, n: 0 })
    await sessions.prime({ session: session.id })
    await first

    expect(ffmpeg.runs).toHaveLength(1)
  })

  it('starts the init grace run at the segment a resumed session opens at', async () => {
    const { ffmpeg, sessions, advance, pending } = open()
    const session = mintIn({ sessions, start: { offset: boundary(3), segment: 3 } })

    const init = sessions.init({ session: session.id })
    await eventually({ read: async () => pending(), check: (count) => count >= 3 })
    advance(HLS_INIT_GRACE_MS)

    expect((await init).length).toBeGreaterThan(0)
    expect(argAfter({ args: ffmpeg.runAt(0).args, flag: '-segment_start_number' })).toBe('3')
  })
})
