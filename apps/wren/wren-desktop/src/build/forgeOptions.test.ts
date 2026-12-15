import { describe, expect, it } from 'bun:test'
import { adHocArgs } from '@/build/forgeOptions'

describe('adHocArgs', () => {
  it('seals the whole app ad hoc', () => {
    expect(adHocArgs({ app: '/out/Wren.app' })).toEqual([
      '--force',
      '--deep',
      '--sign',
      '-',
      '/out/Wren.app',
    ])
  })
})
