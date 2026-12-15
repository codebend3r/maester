import { BadRequestException, type PipeTransform } from '@nestjs/common'
import type { Guard } from '@raven/core'

type RouteBodyProps<T> = {
  // The route of `ROUTES` the body is sent to; its guard is the one the client's call is typed by.
  route: { body: Guard<T> }
  // What a 400 says when the body is not what the route takes.
  message: string
}

/**
 * A pipe for `@Body()` that lets through only a body the route's own guard passes, and answers
 * anything else with a 400 saying what was wrong with it.
 */
export const routeBody = <T>({ route, message }: RouteBodyProps<T>): PipeTransform<unknown, T> => ({
  transform: (body) => {
    if (!route.body(body)) throw new BadRequestException(message)
    return body
  },
})
