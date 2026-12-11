import { HTTP_METHODS } from '@shared/http'
import type { ArrClient } from '@/client'
import { HEALTH, ROUTES } from '@/constants'
import { isRecordArray, readString } from '@/guards'

type Health = { errors: string[]; missingRoots: string[] }

type HealthArgs = { client: ArrClient }

export const readHealth = async ({ client }: HealthArgs): Promise<Health> => {
  const body = await client.request({ method: HTTP_METHODS.get, path: ROUTES.health })
  const errors = (isRecordArray(body) ? body : []).filter(
    (record) => readString({ record, key: 'type' }) === HEALTH.error,
  )
  return {
    errors: errors.map((record) => readString({ record, key: 'message' })),
    missingRoots: errors
      .filter((record) => readString({ record, key: 'source' }) === HEALTH.rootFolderSource)
      .flatMap(
        (record) => HEALTH.missingRoot.exec(readString({ record, key: 'message' }))?.[1] ?? [],
      ),
  }
}
