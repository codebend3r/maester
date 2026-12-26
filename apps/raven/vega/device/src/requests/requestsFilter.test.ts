import { beforeEach, describe, expect, it } from 'bun:test'

import { useRequestsFilter } from '@/requests/requestsFilter'

describe('useRequestsFilter', () => {
  beforeEach(() => useRequestsFilter.setState(useRequestsFilter.getInitialState()))

  it('shows the requested titles until they are hidden, and again once they are not', () => {
    const isHiding = () => useRequestsFilter.getState().isHidingRequested
    expect(isHiding()).toBe(false)
    useRequestsFilter.getState().setHidingRequested(true)
    expect(isHiding()).toBe(true)
    useRequestsFilter.getState().setHidingRequested(false)
    expect(isHiding()).toBe(false)
  })
})
