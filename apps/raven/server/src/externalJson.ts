import { isNumber, isRecord, isString } from '@raven/core'

/**
 * Reading JSON another service sent (TMDB, OMDb, MDBList, MusicBrainz, the
 * music services, Sonarr and Radarr, ffprobe): each field may be missing or
 * of another type, so each reader answers its fallback instead of failing.
 */

// A string, as it was sent; null for anything else.
export const stringOf = (value: unknown): string | null => (isString(value) ? value : null)

// A string with something in it, trimmed; null for anything else.
export const textOf = (value: unknown): string | null =>
  isString(value) && value.trim() !== '' ? value.trim() : null

// A string with something in it, as it was sent; null for anything else.
export const sentTextOf = (value: unknown): string | null =>
  isString(value) && value.trim() !== '' ? value : null

// A number; null for anything else.
export const numberOf = (value: unknown): number | null => (isNumber(value) ? value : null)

// A list, or none: a service leaves a field out as often as it sends an empty list.
export const arrayOf = (value: unknown): unknown[] => (Array.isArray(value) ? value : [])

// A record, or an empty one.
export const recordOf = (value: unknown): Record<string, unknown> => (isRecord(value) ? value : {})

// The records in a list, anything else in it dropped.
export const recordsOf = (value: unknown): Array<Record<string, unknown>> =>
  arrayOf(value).filter(isRecord)

type AtProps = { record: Record<string, unknown>; key: string }

// The list under `key`, or none.
export const listAt = ({ record, key }: AtProps): unknown[] => arrayOf(record[key])

// The record under `key`, or an empty one.
export const recordAt = ({ record, key }: AtProps): Record<string, unknown> => recordOf(record[key])

// An answer's JSON, or null when its body is not JSON.
export const jsonOf = (response: Response): Promise<unknown> => response.json().catch(() => null)
