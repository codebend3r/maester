import { afterEach, beforeEach, expect, it, jest } from '@jest/globals'
import { File } from 'expo-file-system'

import type * as Downloader from '@/downloads/downloader'

type TaskOptions = { headers: Record<string, string>; sessionType: string }

type FakeTask = { state: string; downloadAsync: () => Promise<unknown> }

type CreateTask = (uri: string, part: unknown, options: TaskOptions) => FakeTask

// What each download task's download settles with; jest lets a mock factory read only `mock` names.
const mockDownloadAsync = jest.fn<() => Promise<unknown>>()

jest.mock('expo-file-system', () => ({
  Paths: { document: 'file:///documents/' },
  Directory: jest.fn(),
  DownloadTask: { fromSavable: jest.fn() },
  File: class {
    static createDownloadTask = jest.fn<CreateTask>((_uri, part) => ({
      state: 'active',
      downloadAsync: () => mockDownloadAsync().then(() => part),
    }))
    static downloadFileAsync = jest.fn<() => Promise<void>>()
    parentDirectory = { create: jest.fn() }
    exists = false
    size = 123
    delete = jest.fn()
    moveSync = jest.fn()
  },
}))

const { deviceDisk } = jest.requireActual<typeof Downloader>('@/downloads/downloader')
const SOURCE = {
  uri: 'http://127.0.0.1:8490/api/media/4/file?t=ticket',
  headers: { Cookie: 'raven_unlock=fixture' },
} as const
const PATH = 'downloads/server/4/media.flac'

beforeEach(() => {
  jest.clearAllMocks()
  mockDownloadAsync.mockResolvedValue(undefined)
  jest.spyOn(globalThis, 'fetch')
})

afterEach(() => {
  jest.restoreAllMocks()
})

it("downloads a track's own file through a download task in the app's session, asking the server to prepare nothing", async () => {
  await expect(
    deviceDisk.fetch({ source: SOURCE, path: PATH, signal: null, onProgress: null }),
  ).resolves.toBe(123)
  expect(File.createDownloadTask).toHaveBeenCalledWith(
    SOURCE.uri,
    expect.any(File),
    expect.objectContaining({ headers: SOURCE.headers, sessionType: 'foreground' }),
  )
  expect(fetch).not.toHaveBeenCalled()
  expect(File.downloadFileAsync).not.toHaveBeenCalled()
})

it('fails a download the server refuses, after starting over a couple of times', async () => {
  mockDownloadAsync.mockRejectedValue(new Error('server returned HTTP 403'))
  await expect(
    deviceDisk.fetch({ source: SOURCE, path: PATH, signal: null, onProgress: null }),
  ).rejects.toThrow('server returned HTTP 403')
  expect(File.createDownloadTask).toHaveBeenCalledTimes(3)
})
