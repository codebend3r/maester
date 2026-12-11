import { ARR_KINDS, INSTANCE_ENV, type ArrKind } from '@/constants'
import type { Instance } from '@/types'

type Env = Readonly<Record<string, string | undefined>>

const isArrKind = (value: string): value is ArrKind =>
  Object.values<string>(ARR_KINDS).includes(value)

type ReadInstancesArgs = { env: Env }

export const readInstances = ({ env }: ReadInstancesArgs): Instance[] =>
  Object.entries(env).flatMap(([key, url]) => {
    const match = INSTANCE_ENV.url.exec(key)
    if (!match) return []
    const [, prefix = '', name = ''] = match
    const kind = prefix.toLowerCase()
    const apiKey = env[`${prefix}_${name}_${INSTANCE_ENV.apiKeySuffix}`]
    if (!isArrKind(kind) || !url || !apiKey) return []
    const requestsRoot = env[`${prefix}_${name}_${INSTANCE_ENV.requestsSuffix}`]
    return [
      { kind, name, url: url.replace(/\/$/, ''), apiKey, requestsRoot: requestsRoot || undefined },
    ]
  })

type LabelArgs = { instance: Instance }

export const instanceLabel = ({ instance }: LabelArgs): string =>
  `${instance.kind} ${instance.name}`
