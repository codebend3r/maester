import { Subject } from 'rxjs'
import { describe, expect, it } from 'vitest'
import { OpenStreams, STREAMS_PER_ACCOUNT } from '@/events/openStreams'

// Opens `count` streams for `account`, and says which have ended and what each heard.
const openedOn = (streams: OpenStreams) => {
  const source = new Subject<string>()
  const open = (account: string) => {
    const state = { isEnded: false, heard: new Array<string>() }
    const subscription = streams.held({ account, stream: source }).subscribe({
      next: (value) => state.heard.push(value),
      complete: () => {
        state.isEnded = true
      },
    })
    return { state, hangUp: () => subscription.unsubscribe() }
  }
  const openMany = (account: string) =>
    Array.from({ length: STREAMS_PER_ACCOUNT }, () => open(account))
  return { source, open, openMany }
}

describe('OpenStreams', () => {
  it('ends the oldest stream of an account that opens one too many, and no other', () => {
    const { source, open, openMany } = openedOn(new OpenStreams())
    const other = open('b')
    const held = openMany('a')
    expect(held.some(({ state }) => state.isEnded)).toBe(false)
    const newest = open('a')
    expect(held.map(({ state }) => state.isEnded).indexOf(true)).toBe(0)
    expect(held.filter(({ state }) => state.isEnded)).toHaveLength(1)
    source.next('changed')
    expect(newest.state.heard).toEqual(['changed'])
    expect(other.state).toEqual({ isEnded: false, heard: ['changed'] })
  })

  it('makes room as a stream hangs up', () => {
    const { open, openMany } = openedOn(new OpenStreams())
    const held = openMany('a')
    held.at(5)?.hangUp()
    open('a')
    expect(held.some(({ state }) => state.isEnded)).toBe(false)
  })
})
