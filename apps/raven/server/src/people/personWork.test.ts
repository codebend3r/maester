import { CREDIT_JOBS, FILMOGRAPHY_DEPARTMENTS } from '@raven/core'
import { describe, expect, it } from 'vitest'
import { titleIdsOf, workOf } from '@/people/personWork'

const { acting, directing, producing } = FILMOGRAPHY_DEPARTMENTS

describe("a person's work", () => {
  it('groups titles by what they did, the kind they do most first, each title once, and names the first', () => {
    const credits = [
      { itemId: 3, job: CREDIT_JOBS.director },
      { itemId: 3, job: CREDIT_JOBS.producer },
      { itemId: 2, job: CREDIT_JOBS.director },
      { itemId: 1, job: CREDIT_JOBS.cast },
      { itemId: 1, job: CREDIT_JOBS.guest },
    ]
    expect(workOf({ credits, most: 1 })).toEqual([
      { department: directing, titles: 2, firstIds: [3] },
      { department: acting, titles: 1, firstIds: [1] },
      { department: producing, titles: 1, firstIds: [3] },
    ])
    expect(titleIdsOf(credits)).toEqual([3, 2, 1])
  })

  it('has none for someone who only writes or creates', () => {
    expect(
      workOf({
        credits: [
          { itemId: 1, job: CREDIT_JOBS.writer },
          { itemId: 2, job: CREDIT_JOBS.creator },
        ],
        most: 20,
      }),
    ).toEqual([])
  })
})
