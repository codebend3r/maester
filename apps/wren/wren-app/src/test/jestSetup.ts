import { jest } from '@jest/globals'
import type * as Audio from '@raven/audio'
import { configure } from '@testing-library/react-native'
import type * as NativeTest from '@/test/nativeWithFakeDisk'
import { Dimensions } from 'react-native'
import { setUpTests } from 'react-native-reanimated'
import 'react-native-gesture-handler/jestSetup'

/**
 * A loaded CI runner can spend seconds on a file's first render while jest compiles what
 * the screen imports, past the library's one second wait.
 */
configure({ asyncUtilTimeout: 10_000 })

// No screen test reaches the network: a call no test answers fails as it would on a device offline.
globalThis.fetch = async () => {
  throw new TypeError('Network request failed')
}

/**
 * Reanimated's and Worklets' documented jest setup: worklets run on the JS thread, from
 * Worklets' own mock, and animations on jest's timers.
 */
jest.mock('react-native-worklets', () => jest.requireActual('react-native-worklets/src/mock'))
setUpTests()

/**
 * React Native's jest window is 750 by 1334, wide enough for Wren's tablet layout. The screens
 * are tested on a phone, an iPhone 16's window, unless a test sets a tablet's itself.
 */
export const PHONE_WINDOW = { width: 393, height: 852, scale: 3, fontScale: 1 } as const

// The same iPhone held sideways.
export const SIDEWAYS_WINDOW = { width: 852, height: 393, scale: 3, fontScale: 1 } as const

Dimensions.set({ window: PHONE_WINDOW, screen: PHONE_WINDOW })

/**
 * `WrenRoot` mounts the audio host on every screen, and jest has no native player: each call
 * resolves, and a test reads what the host asked of it.
 */
jest.mock('@raven/audio', () => ({
  ...jest.requireActual<typeof Audio>('@raven/audio'),
  audioPlayer: {
    setWindow: jest.fn(async () => undefined),
    setNext: jest.fn(async () => undefined),
    play: jest.fn(async () => undefined),
    pause: jest.fn(async () => undefined),
    seekTo: jest.fn(async () => undefined),
    setVolume: jest.fn(async () => undefined),
    setRate: jest.fn(async () => undefined),
    stop: jest.fn(async () => undefined),
    answerBrowse: jest.fn(async () => undefined),
    clearBrowseCache: jest.fn(async () => undefined),
    onEvent: jest.fn(() => ({ remove: () => undefined })),
  },
}))

/**
 * jest has no AsyncStorage native module: Wren's prefs and downloads read nothing back and
 * keep what they write for the test alone.
 */
jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: async () => null,
    setItem: async () => undefined,
    removeItem: async () => undefined,
  },
}))

// jest has no file system: the downloads' disk is a fake one (`nativeWithFakeDisk`).
jest.mock('@raven/native', () =>
  jest.requireActual<typeof NativeTest>('@/test/nativeWithFakeDisk').nativeWithFakeDisk(),
)
