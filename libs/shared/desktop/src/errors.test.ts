import { describe, expect, it } from 'bun:test'
import { readdir, realpath } from 'node:fs/promises'
import { ERROR_CODES, errorText, isFsError, isMissingFile } from '@/errors'

describe('isMissingFile', () => {
  it('is true for an Error with code ENOENT', () => {
    const missing = Object.assign(new Error('missing'), { code: ERROR_CODES.missingFile })
    expect(isMissingFile(missing)).toBe(true)
  })

  it('is false for other errors and non-errors', () => {
    expect(isMissingFile(Object.assign(new Error('x'), { code: ERROR_CODES.noSpace }))).toBe(false)
    expect(isMissingFile(new Error('x'))).toBe(false)
    expect(isMissingFile({ code: ERROR_CODES.missingFile })).toBe(false)
    expect(isMissingFile(ERROR_CODES.missingFile)).toBe(false)
    expect(isMissingFile(null)).toBe(false)
  })
})

const MISSING = '/Volumes/raven-missing-volume/Secret Film.mkv'

const rejectionOf = (run: () => Promise<unknown>): Promise<unknown> =>
  run().then(
    () => null,
    (error: unknown) => error,
  )

describe('errorText', () => {
  it('names only the call and the code of a real file system error, never its path', async () => {
    const error = await rejectionOf(() => realpath(MISSING))
    expect(isFsError(error)).toBe(true)
    // Node names the call `realpath`, Bun `lstat`.
    expect(errorText(error)).toMatch(/^[a-z]+ ENOENT$/)
    const listing = await rejectionOf(() => readdir('/Volumes/raven-missing-volume'))
    expect(errorText(listing)).toBe('scandir ENOENT')
  })

  it('is the message of any other error, and the text of anything else thrown', () => {
    expect(errorText(new Error('its page is gone.'))).toBe('its page is gone.')
    expect(errorText(Object.assign(new Error('timed out'), { code: 'ETIMEDOUT' }))).toBe(
      'timed out',
    )
    expect(errorText('plain')).toBe('plain')
  })
})
