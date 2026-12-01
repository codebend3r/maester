import { describe, expect, it } from 'bun:test'
import { ERROR_CODES, isMissingFile } from '@/errors'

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
