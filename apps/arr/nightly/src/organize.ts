import { HTTP_METHODS, isRecord } from '@shared/http'
import type { AskClaude } from '@/claude'
import type { ArrClient } from '@/client'
import {
  MOVIE_DESTINATIONS,
  MOVIE_KINDS,
  TV_DESTINATIONS,
  destinationPath,
  firstMovieKind,
  firstTvKind,
  movieCandidates,
  tvCandidates,
  type Destination,
} from '@/classify'
import { ARR_KINDS, QUERY_KEYS, ROUTES, type ArrKind } from '@/constants'
import { createFileSystem } from '@/fileSystem'
import { isRecordArray, readNumber, readString } from '@/guards'
import { KIND_SPECS } from '@/kinds'
import { isUnder } from '@/pathing'
import { inSequence } from '@/sequence'
import type { Item } from '@/types'

type Choice = { item: Item; options: readonly string[] }

export type Decide = (choice: Choice) => Promise<string | undefined>

type CreateDecideArgs = { askClaude: AskClaude | undefined }

const DECIDE_SYSTEM =
  'You file a requested title into a media library. Answer with exactly one word from the options, nothing else.'
const DECIDE_TOKENS = 20

// Without a key there is no one to ask, so every title takes the rules' first pick.
export const createDecide = ({ askClaude }: CreateDecideArgs): Decide => {
  if (!askClaude) return async () => undefined
  return async ({ item, options }) =>
    askClaude({
      system: DECIDE_SYSTEM,
      prompt: `Title: ${item.title}\nGenres: ${item.genres.join(', ')}\nRuntime: ${item.runtime} minutes\nOverview: ${item.overview}\nOptions: ${options.join(', ')}`,
      maxTokens: DECIDE_TOKENS,
    }).then(
      (answer) => answer.toLowerCase().replace(/[^a-z-]/g, ''),
      () => undefined,
    )
}

type PickArgs<Kind extends string> = {
  item: Item
  decide: Decide
  options: readonly Kind[]
  fallback: Kind
}

// The rules pick when there is no real choice; with several options the model answers, and only one of the options counts.
const pick = async <Kind extends string>({
  item,
  decide,
  options,
  fallback,
}: PickArgs<Kind>): Promise<Kind> => {
  if (options.length < 2) return options[0] ?? fallback
  const answer = await decide({ item, options })
  return options.find((kind) => kind === answer) ?? fallback
}

type ChooseArgs = { item: Item; decide: Decide }

type ChooseDestination = (args: ChooseArgs) => Promise<Destination>

const chooseMovieDestination: ChooseDestination = async ({ item, decide }) => {
  const candidates = movieCandidates(item)
  const options = candidates.length === 0 ? [] : [MOVIE_KINDS.movie, ...candidates]
  return MOVIE_DESTINATIONS[await pick({ item, decide, options, fallback: firstMovieKind(item) })]
}

// Lidarr has no requests to file.
const DESTINATION_CHOOSERS = {
  [ARR_KINDS.sonarr]: async ({ item, decide }) =>
    TV_DESTINATIONS[
      await pick({ item, decide, options: tvCandidates(item), fallback: firstTvKind(item) })
    ],
  [ARR_KINDS.radarr]: chooseMovieDestination,
  [ARR_KINDS.lidarr]: undefined,
} as const satisfies Record<ArrKind, ChooseDestination | undefined>

type OrganizeArgs = {
  client: ArrClient
  items: readonly Item[]
  isDryRun: boolean
  decide: Decide
}

const OUTCOMES = { moved: 'moved', held: 'held' } as const

type Outcome = { status: (typeof OUTCOMES)[keyof typeof OUTCOMES]; entry: string }

export type Organized = { moved: string[]; held: string[] }

const MOVE_COMMANDS = ['MoveSeries', 'MoveMovie'] as const
const RUNNING = ['queued', 'started'] as const

const isMoveCommand = (name: string): boolean => MOVE_COMMANDS.some((move) => move === name)
const isRunning = (status: string): boolean => RUNNING.some((running) => running === status)

type ClientArgs = { client: ArrClient }

// Ids of the titles a move is already queued or running for, so a second night does not queue it twice.
const movingIds = async ({ client }: ClientArgs): Promise<Set<number>> => {
  const body = await client.request({ method: HTTP_METHODS.get, path: ROUTES.command })
  const commands = (isRecordArray(body) ? body : []).filter(
    (record) =>
      isMoveCommand(readString({ record, key: 'name' })) &&
      isRunning(readString({ record, key: 'status' })),
  )
  return new Set(
    commands.flatMap((record) => {
      const command = isRecord(record.body) ? record.body : {}
      const movieIds = Array.isArray(command.movieIds) ? command.movieIds : []
      return [readNumber({ record: command, key: 'seriesId' }), ...movieIds].filter(
        (id): id is number => typeof id === 'number' && id > 0,
      )
    }),
  )
}

type EntriesArgs = { results: readonly Outcome[]; status: Outcome['status'] }

const entriesOf = ({ results, status }: EntriesArgs): string[] =>
  results.filter((result) => result.status === status).map(({ entry }) => entry)

// Files every title still in Seerr's Requests folder into its library root, through the arr so its paths stay right.
export const organizeRequests = async ({
  client,
  items,
  isDryRun,
  decide,
}: OrganizeArgs): Promise<Organized> => {
  const { requestsRoot, kind } = client.instance
  const chooseDestination = DESTINATION_CHOOSERS[kind]
  const staged = requestsRoot
    ? items.filter((item) => isUnder({ path: item.path, root: requestsRoot }))
    : []
  if (!chooseDestination || staged.length === 0) return { moved: [], held: [] }
  const fileSystem = createFileSystem({ client })
  const busy = await movingIds({ client })
  const { collection } = KIND_SPECS[kind]
  const results = await inSequence({
    items: staged,
    run: async (item): Promise<Outcome> => {
      const held = (reason: string): Outcome => ({
        status: OUTCOMES.held,
        entry: `${item.title}: ${reason}`,
      })
      if (busy.has(item.id)) return held('a move is already running')
      const destination = await chooseDestination({ item, decide })
      const target = destinationPath({ kind, item, destination })
      if (!(await fileSystem.hasFolder(destination.root))) {
        return held(`${destination.root} is not a folder the instance can see`)
      }
      if (await fileSystem.hasFolder(target)) return held(`${target} already exists, merge by hand`)
      if (!isDryRun) {
        await client.request({
          method: HTTP_METHODS.put,
          path: `${collection}/${item.id}`,
          query: { [QUERY_KEYS.moveFiles]: 'true' },
          body: { ...item.record, path: target },
        })
      }
      return { status: OUTCOMES.moved, entry: `${item.title}: ${item.path} to ${target}` }
    },
  })
  return {
    moved: entriesOf({ results, status: OUTCOMES.moved }),
    held: entriesOf({ results, status: OUTCOMES.held }),
  }
}
