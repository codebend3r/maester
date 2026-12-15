import { mock } from 'bun:test'

/**
 * happy-dom's <video> plays nothing, so the pretend browser plays every file and streams
 * none. Registered once in the preload: Bun's module mocks are shared by every test file.
 */
mock.module('@/lib/canPlay', () => ({
  browserCanPlay: () => true,
  browserCanStream: () => false,
}))
