import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals'
import { REMOTE_KEYS } from '@raven/native/headless'
import type * as NativeHeadless from '@raven/native/headless'
import { act, renderHook } from '@testing-library/react-native'

import { FOCUS_NOTICES, useFocusOnceDrawn } from '@/ui/useFocusOnceDrawn'

// What the fork hands a remote listener: the key's name, or a focus notice's.
type RemoteEvent = { eventType: string }

type RemoteListener = (event: RemoteEvent) => void

const mockRequestTVFocus = jest.fn<(instance: unknown) => void>()
const mockListening: { listeners: ReadonlySet<RemoteListener> } = { listeners: new Set() }

jest.mock('@raven/native/headless', () => ({
  ...jest.requireActual<typeof NativeHeadless>('@raven/native/headless'),
  requestTVFocus: (instance: unknown) => mockRequestTVFocus(instance),
}))
jest.mock('react-native/Libraries/Components/TV/TVEventHandler', () => ({
  __esModule: true,
  default: {
    addListener: (listener: RemoteListener) => {
      mockListening.listeners = new Set([...mockListening.listeners, listener])
      return {
        remove: () => {
          mockListening.listeners = new Set(
            [...mockListening.listeners].filter((each) => each !== listener),
          )
        },
      }
    },
  },
}))

// One tick of the hold's check, and long enough for every check it ever makes.
const TICK_MS = 200
const WHOLE_HOLD_MS = 60_000

const CONTROL = { name: 'Shuffle all' }

const sendRemote = async (event: RemoteEvent) =>
  act(async () => {
    ;[...mockListening.listeners].forEach((listener) => listener(event))
  })

const pass = async (ms: number) =>
  act(async () => {
    jest.advanceTimersByTime(ms)
  })

const drawnControl = async () => {
  const { result } = await renderHook(() =>
    useFocusOnceDrawn({ view: { current: CONTROL }, isAsked: true }),
  )
  await act(async () => result.current.onDrawn())
  return result
}

describe('useFocusOnceDrawn', () => {
  beforeEach(() => {
    jest.useFakeTimers()
    mockRequestTVFocus.mockClear()
    mockListening.listeners = new Set()
  })
  afterEach(() => {
    jest.useRealTimers()
  })

  it('asks for the remote as the control is drawn', async () => {
    await drawnControl()
    expect(mockRequestTVFocus).toHaveBeenCalledWith(CONTROL)
  })

  it('asks no more while the control has the remote', async () => {
    const control = await drawnControl()
    await act(async () => control.current.onReached())
    mockRequestTVFocus.mockClear()
    await pass(TICK_MS * 5)
    expect(mockRequestTVFocus).not.toHaveBeenCalled()
  })

  it('takes the remote back when it is pulled away before the person uses it', async () => {
    const control = await drawnControl()
    await act(async () => control.current.onReached())
    await act(async () => control.current.onLeft())
    mockRequestTVFocus.mockClear()
    await pass(TICK_MS)
    expect(mockRequestTVFocus).toHaveBeenCalledWith(CONTROL)
  })

  it('lets the remote go once the person presses a key', async () => {
    const control = await drawnControl()
    await act(async () => control.current.onReached())
    await sendRemote({ eventType: REMOTE_KEYS.down })
    await act(async () => control.current.onLeft())
    mockRequestTVFocus.mockClear()
    await pass(TICK_MS * 5)
    expect(mockRequestTVFocus).not.toHaveBeenCalled()
    expect(mockListening.listeners.size).toBe(0)
  })

  it('keeps holding through the focus notices the fork may send', async () => {
    const control = await drawnControl()
    await sendRemote({ eventType: FOCUS_NOTICES.blur })
    await sendRemote({ eventType: FOCUS_NOTICES.focus })
    await act(async () => control.current.onLeft())
    mockRequestTVFocus.mockClear()
    await pass(TICK_MS)
    expect(mockRequestTVFocus).toHaveBeenCalledWith(CONTROL)
  })

  it('stops holding after its last check', async () => {
    await drawnControl()
    await pass(WHOLE_HOLD_MS)
    mockRequestTVFocus.mockClear()
    await pass(WHOLE_HOLD_MS)
    expect(mockRequestTVFocus).not.toHaveBeenCalled()
    expect(mockListening.listeners.size).toBe(0)
  })

  it('never asks for a control that did not open its screen', async () => {
    const { result } = await renderHook(() =>
      useFocusOnceDrawn({ view: { current: CONTROL }, isAsked: false }),
    )
    await act(async () => result.current.onDrawn())
    await pass(TICK_MS * 5)
    expect(mockRequestTVFocus).not.toHaveBeenCalled()
  })
})
