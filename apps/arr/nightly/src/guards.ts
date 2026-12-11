import { isRecord } from '@shared/http'

export const isRecordArray = (value: unknown): value is Record<string, unknown>[] =>
  Array.isArray(value) && value.every(isRecord)

const isStringArray = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((entry) => typeof entry === 'string')

type ReadArgs = { record: Record<string, unknown>; key: string }

export const readString = ({ record, key }: ReadArgs): string => {
  const value = record[key]
  return typeof value === 'string' ? value : ''
}

export const readNumber = ({ record, key }: ReadArgs): number => {
  const value = record[key]
  return typeof value === 'number' ? value : 0
}

export const readBool = ({ record, key }: ReadArgs): boolean => record[key] === true

export const readStrings = ({ record, key }: ReadArgs): string[] => {
  const value = record[key]
  return isStringArray(value) ? value : []
}

const readRecord = ({ record, key }: ReadArgs): Record<string, unknown> => {
  const value = record[key]
  return isRecord(value) ? value : {}
}

// A count from the record's `statistics` block, where the arrs keep their file totals.
export const readStatistic = ({ record, key }: ReadArgs): number =>
  readNumber({ record: readRecord({ record, key: 'statistics' }), key })

export const messageOf = (error: unknown): string =>
  error instanceof Error ? error.message : String(error)
