import { type ExecutionContext, createParamDecorator } from '@nestjs/common'

// The request itself, for a pipe to read what a route takes from its caller.
export const requestOf = createParamDecorator(
  (_data: unknown, context: ExecutionContext): unknown => context.switchToHttp().getRequest(),
)
