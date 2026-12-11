import type { ArrKind, PATH_OUTCOMES } from '@/constants'

export type Instance = {
  kind: ArrKind
  name: string
  url: string
  apiKey: string
  requestsRoot: string | undefined
}

// One series, movie or artist, read off the instance's list the same way for every kind.
export type Item = {
  id: number
  title: string
  path: string
  isMonitored: boolean
  fileCount: number
  genres: string[]
  isAnimeType: boolean
  runtime: number
  overview: string
  record: Record<string, unknown>
}

type UnresolvedPath = {
  title: string
  path: string
  outcome: typeof PATH_OUTCOMES.nowhere | typeof PATH_OUTCOMES.several
}

type ResolvedPath = {
  title: string
  path: string
  outcome: typeof PATH_OUTCOMES.repointed | typeof PATH_OUTCOMES.wouldRepoint
  target: string
}

export type InvalidPath = UnresolvedPath | ResolvedPath

export type InstanceReport = {
  label: string
  untracked: number
  healthErrors: string[]
  invalidPaths: InvalidPath[]
  moved: string[]
  held: string[]
  skipped: string[]
  failure: string | undefined
}
