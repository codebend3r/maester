import { HttpException } from '@nestjs/common'
import { HTTP_STATUSES } from '@shared/server'
import { refusalOf } from '@/rateLimits/limitRequests'

type RefuseProps = Parameters<typeof refusalOf>[0]

// Refuses a request from a guard, with 429 and when to try again.
export const refuse = (props: RefuseProps): never => {
  throw new HttpException(refusalOf(props), HTTP_STATUSES.tooManyRequests)
}
