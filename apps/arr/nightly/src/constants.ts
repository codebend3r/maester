export const ARR_KINDS = {
  sonarr: 'sonarr',
  radarr: 'radarr',
  lidarr: 'lidarr',
} as const
export type ArrKind = (typeof ARR_KINDS)[keyof typeof ARR_KINDS]

export const ENV_KEYS = {
  anthropicApiKey: 'ANTHROPIC_API_KEY',
  model: 'ARR_MODEL',
  stepSummary: 'GITHUB_STEP_SUMMARY',
} as const

export const CLI_FLAGS = { dryRun: '--dry-run' } as const

const ARR_PREFIXES = Object.values(ARR_KINDS)
  .map((kind) => kind.toUpperCase())
  .join('|')

// `SONARR_VERMITHOR_URL`, `_API_KEY` and `_REQUESTS` name one instance; the same pairs Sparrow's `.env` holds.
export const INSTANCE_ENV = {
  url: new RegExp(`^(${ARR_PREFIXES})_([A-Z0-9]+)_URL$`),
  apiKeySuffix: 'API_KEY',
  requestsSuffix: 'REQUESTS',
} as const

export const ROUTES = {
  command: '/command',
  health: '/health',
  filesystem: '/filesystem',
  movieEditor: '/movie/editor',
  episode: '/episode',
  episodeMonitor: '/episode/monitor',
  album: '/album',
  albumMonitor: '/album/monitor',
} as const

export const QUERY_KEYS = {
  moveFiles: 'moveFiles',
  path: 'path',
  includeFiles: 'includeFiles',
  allowFolders: 'allowFoldersWithoutTrailingSlashes',
  seriesId: 'seriesId',
  artistId: 'artistId',
} as const

export const SERIES_TYPES = { anime: 'anime' } as const

export const ARR_API_KEY_HEADER = 'X-Api-Key'

export const ANTHROPIC = {
  url: 'https://api.anthropic.com/v1/messages',
  version: '2023-06-01',
  versionHeader: 'anthropic-version',
  keyHeader: 'x-api-key',
  userRole: 'user',
  defaultModel: 'claude-sonnet-5-5',
} as const

export const HEALTH = {
  error: 'error',
  rootFolderSource: 'RootFolderCheck',
  missingRoot: /^Missing root folder: (.+)$/,
} as const

// What became of an invalid path; the phrases are also the report's words.
export const PATH_OUTCOMES = {
  repointed: 'repointed to the folder that exists',
  wouldRepoint: 'would repoint',
  nowhere: 'no folder of that name exists anywhere else, fix by hand',
  several: 'folders of that name exist in several places, fix by hand',
} as const

export const TIMING = {
  requestMs: 120_000,
  retries: 6,
  backoffMs: 2_000,
} as const

export const LOCKED_MARKER = 'database is locked'
