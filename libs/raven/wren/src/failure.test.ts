import { describe, expect, it } from 'bun:test'
import { ApiError } from '@raven/core'
import { HTTP_STATUSES } from '@shared/http'

import { FAILURE_COPY, failureCopyOf } from '@/failure'

describe('failureCopyOf', () => {
  it('says a server out of reach in its own words', () => {
    const error = new ApiError({
      status: HTTP_STATUSES.badGateway,
      message: 'Bad gateway',
      isServerUnreachable: true,
    })
    expect(failureCopyOf(error)).toBe(FAILURE_COPY.unreachable)
  })

  it('says a refusal and a thing gone by their status', () => {
    const refused = new ApiError({ status: HTTP_STATUSES.forbidden, message: 'no' })
    const missing = new ApiError({ status: HTTP_STATUSES.notFound, message: 'gone' })
    expect(failureCopyOf(refused)).toBe(FAILURE_COPY.refused)
    expect(failureCopyOf(missing)).toBe(FAILURE_COPY.missing)
  })

  it("says any other refusal in Raven's own words", () => {
    const taken = new ApiError({
      status: HTTP_STATUSES.conflict,
      message: 'A playlist named Road already exists.',
    })
    const invalid = new ApiError({ status: HTTP_STATUSES.badRequest, message: 'name must be text' })
    expect(failureCopyOf(taken)).toBe('A playlist named Road already exists.')
    expect(failureCopyOf(invalid)).toBe('name must be text')
  })

  it('never says a server fault or a message the runtime wrote', () => {
    const fault = new ApiError({
      status: HTTP_STATUSES.internalServerError,
      message: 'Internal server error',
    })
    const blank = new ApiError({ status: HTTP_STATUSES.badRequest, message: '' })
    expect(failureCopyOf(fault)).toBe(FAILURE_COPY.failed)
    expect(failureCopyOf(blank)).toBe(FAILURE_COPY.failed)
    expect(failureCopyOf(new TypeError('Failed to fetch'))).toBe(FAILURE_COPY.failed)
    expect(failureCopyOf('nope')).toBe(FAILURE_COPY.failed)
  })
})
