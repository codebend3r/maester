import { describe, expect, it } from 'bun:test'
import { sleep } from '@/sleep'

describe('sleep', () => {
  it('settles once the time has passed', async () => {
    const started = Date.now()
    await sleep(20)
    expect(Date.now() - started).toBeGreaterThanOrEqual(15)
  })
})
