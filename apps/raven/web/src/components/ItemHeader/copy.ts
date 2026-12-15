import { CREDIT_JOBS, type HeaderCreditJob } from '@raven/core'

export const ITEM_HEADER_COPY = {
  dot: '·',
  rated: 'Rated ',
  admin: 'Admin',
  credits: {
    [CREDIT_JOBS.director]: 'Director',
    [CREDIT_JOBS.writer]: 'Writer',
  } as const satisfies Record<HeaderCreditJob, string>,
} as const
