import type { NestFastifyApplication } from '@nestjs/platform-fastify'
import { SAFE_HEADERS } from '@shared/http'

type SendSafeHeadersProps = { app: NestFastifyApplication }

/**
 * Sends `SAFE_HEADERS` with every answer, the API's included, so nothing a client once sent the
 * server is ever read as a script. Call it before any hook that may refuse a request, so a refusal
 * carries them too. They go on the raw response, which an event stream answers through by itself.
 */
export const sendSafeHeaders = ({ app }: SendSafeHeadersProps): void => {
  app
    .getHttpAdapter()
    .getInstance()
    .addHook('onRequest', async (_request, reply) => {
      Object.entries(SAFE_HEADERS).forEach(([name, value]) => reply.raw.setHeader(name, value))
    })
}
