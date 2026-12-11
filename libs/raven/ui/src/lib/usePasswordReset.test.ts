import { describe, expect, it, mock } from 'bun:test'
import { RESET_NOTICES, type ResetOutcome } from '@raven/core'
import { act, renderHook, waitFor } from '@testing-library/react'
import { usePasswordReset } from '@/lib/usePasswordReset'

type SendProps = { email: string }

const renderReset = (answer: () => Promise<ResetOutcome>) => {
  const send = mock((_props: SendProps) => answer())
  const { result } = renderHook(() => usePasswordReset({ send }))
  return { send, result }
}

describe('usePasswordReset', () => {
  it('sends the trimmed address and keeps what it came to', async () => {
    const { send, result } = renderReset(async () => RESET_NOTICES.sent)

    act(() => result.current.request({ email: ' friend@maester.test ' }))

    await waitFor(() => expect(result.current.notice).toBe(RESET_NOTICES.sent))
    expect(send).toHaveBeenCalledWith({ email: 'friend@maester.test' })
    expect(result.current.isBusy).toBe(false)
  })

  it('asks for the address first and sends nothing without one', () => {
    const { send, result } = renderReset(async () => RESET_NOTICES.sent)

    act(() => result.current.request({ email: '  ' }))

    expect(result.current.notice).toBe(RESET_NOTICES.needsEmail)
    expect(send).not.toHaveBeenCalled()
  })

  it('sends once while a request is still on its way', () => {
    const { send, result } = renderReset(() => new Promise(() => undefined))

    act(() => result.current.request({ email: 'friend@maester.test' }))
    act(() => result.current.request({ email: 'friend@maester.test' }))

    expect(send).toHaveBeenCalledTimes(1)
    expect(result.current.isBusy).toBe(true)
  })

  it('reads a send that rejects as out of reach', async () => {
    const { result } = renderReset(async () => {
      throw new Error('offline')
    })

    act(() => result.current.request({ email: 'friend@maester.test' }))

    await waitFor(() => expect(result.current.notice).toBe(RESET_NOTICES.unreachable))
  })

  it('forgets the notice when cleared', async () => {
    const { result } = renderReset(async () => RESET_NOTICES.rateLimited)

    act(() => result.current.request({ email: 'friend@maester.test' }))
    await waitFor(() => expect(result.current.notice).toBe(RESET_NOTICES.rateLimited))
    act(() => result.current.clear())

    expect(result.current.notice).toBeNull()
  })
})
