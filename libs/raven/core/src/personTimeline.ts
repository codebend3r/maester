import {
  FILMOGRAPHY_DEPARTMENTS,
  type FilmographyCredit,
  type FilmographyDepartment,
  type FilmographyEntry,
  isFilmographyDepartment,
} from '@/contract/people'
import { requestKeyOf } from '@/contract/requests'
import { joinedOrNull } from '@/joined'
import { PERSON_COPY, openingFilmography } from '@/people'
import { type Infer, oneOf } from '@/schema'
import { unique } from '@/unique'

// The two ways a person's page shows their work: their career over the years, or their films by kind of work.
export const PERSON_VIEWS = { timeline: 'timeline', films: 'films' } as const

export const isPersonView = oneOf(Object.values(PERSON_VIEWS))

export type PersonView = Infer<typeof isPersonView>

export const DEFAULT_PERSON_VIEW: PersonView = PERSON_VIEWS.timeline

/**
 * The line a career runs along has two sides: what they directed, or only worked on behind the
 * camera, above it, and what they acted in below it.
 */
export const TIMELINE_LANES = { behind: 'behind', screen: 'screen' } as const

export type TimelineLane = (typeof TIMELINE_LANES)[keyof typeof TIMELINE_LANES]

type TabWordsProps = { name: string; count: number }

type LanesWordsProps = { above: string; below: string }

// The timeline's words, and the switch's between it and the films, the same in every client.
export const TIMELINE_COPY = {
  views: {
    [PERSON_VIEWS.timeline]: 'Timeline',
    [PERSON_VIEWS.films]: 'Films',
  } as const satisfies Record<PersonView, string>,
  switcher: 'Show their work as',
  label: 'Career timeline',
  did: {
    [FILMOGRAPHY_DEPARTMENTS.acting]: 'Acted',
    [FILMOGRAPHY_DEPARTMENTS.directing]: 'Directed',
    [FILMOGRAPHY_DEPARTMENTS.writing]: 'Wrote',
    [FILMOGRAPHY_DEPARTMENTS.producing]: 'Produced',
    [FILMOGRAPHY_DEPARTMENTS.crew]: 'Crew',
  } as const satisfies Record<FilmographyDepartment, string>,
  as: (part: string) => `as ${part}`,
  asThemselves: 'as themselves',
  behindOnly: 'Behind the camera only',
  lanes: {
    directed: 'Directed',
    behind: 'Behind the camera',
    screen: 'Acted in',
  },
  sides: ({ above, below }: LanesWordsProps) => `Above the line: ${above}. Below it: ${below}.`,
  decade: (first: number) => `${first}s`,
  // A kind of work's button on the apps, with how many films it holds, and the same read out.
  tab: ({ name, count }: TabWordsProps) => `${name} ${count}`,
  tabSaid: ({ name, count }: TabWordsProps) => `${name}, ${count}`,
} as const

// One kind of work on a title: "Directed", drawn filled, or any other, drawn outlined.
export type TimelineJob = { department: FilmographyDepartment; word: string; isLead: boolean }

// A title once on the timeline, whatever they did on it.
export type TimelineTitle = {
  key: string
  entry: FilmographyEntry
  // Its year, or that it has none yet.
  when: string
  // The side of the line its poster stands on.
  lane: TimelineLane
  // What they did, directing first; none where everything they ever did is the same one thing.
  jobs: TimelineJob[]
  // Their work behind the camera, "Directed · Wrote"; null with none, or where it is all they ever do.
  behind: string | null
  // Who they played, "as Tony Mendez"; null for a title that names no part, or they do not act in.
  part: string | null
  // What stands under its name on its side of the line; null for nothing.
  fact: string | null
  // Who they played in a title that stands over the line, said under its year; null for nobody.
  plate: string | null
  // What stands under it on a list: who they played, or that someone who acts elsewhere never appears in it.
  note: string | null
  // What they did in a line: "Directed · as Tony Mendez".
  words: string
}

export type TimelineDecade<Title extends TimelineTitle = TimelineTitle> = {
  name: string
  titles: Title[]
}

// The order what they did on a title is said in: directing first, acting last, beside who they played.
const JOB_ORDER: readonly FilmographyDepartment[] = [
  FILMOGRAPHY_DEPARTMENTS.directing,
  FILMOGRAPHY_DEPARTMENTS.writing,
  FILMOGRAPHY_DEPARTMENTS.producing,
  FILMOGRAPHY_DEPARTMENTS.crew,
  FILMOGRAPHY_DEPARTMENTS.acting,
]

const { acting, directing } = FILMOGRAPHY_DEPARTMENTS

type DidProps = { entry: FilmographyEntry; department: FilmographyDepartment }

const didOn = ({ entry, department }: DidProps): boolean =>
  entry.credits.some((credit) => credit.department === department)

const playedOf = ({ role, isSelf }: FilmographyCredit): string[] => {
  if (isSelf) return [TIMELINE_COPY.asThemselves]
  return role ? [TIMELINE_COPY.as(role)] : []
}

// Who they played in a title, each part once: "as Joe, as Bob".
const partOf = (entry: FilmographyEntry): string | null => {
  const parts = unique(
    entry.credits.filter((credit) => credit.department === acting).flatMap(playedOf),
  )
  return parts.length === 0 ? null : parts.join(', ')
}

const laneOf = (entry: FilmographyEntry): TimelineLane => {
  if (didOn({ entry, department: directing })) return TIMELINE_LANES.behind
  return didOn({ entry, department: acting }) ? TIMELINE_LANES.screen : TIMELINE_LANES.behind
}

// The kinds of work anywhere on the timeline.
const kindsIn = (entries: readonly FilmographyEntry[]): FilmographyDepartment[] =>
  isFilmographyDepartment.values.filter((department) =>
    entries.some((entry) => didOn({ entry, department })),
  )

type LineWordsProps = Pick<TimelineTitle, 'behind' | 'part' | 'words'> & {
  // What stands for their acting: the part, else that they acted; null for a title they do not act in.
  played: string | null
}

type LineWords = Pick<TimelineTitle, 'fact' | 'plate'>

// What a title says on each side of the line: over it their work behind the camera, who they played under its year.
const LINE_WORDS = {
  [TIMELINE_LANES.behind]: ({ behind, played }) => ({ fact: behind, plate: played }),
  [TIMELINE_LANES.screen]: ({ behind, part, words }) => ({
    fact: behind === null ? part : words,
    plate: null,
  }),
} as const satisfies Record<TimelineLane, (props: LineWordsProps) => LineWords>

const { separator } = PERSON_COPY

type TitleOfProps = { entry: FilmographyEntry; kinds: readonly FilmographyDepartment[] }

const timelineTitleOf = ({ entry, kinds }: TitleOfProps): TimelineTitle => {
  const did = JOB_ORDER.filter((department) => didOn({ entry, department }))
  const part = partOf(entry)
  const played = did.includes(acting) ? (part ?? TIMELINE_COPY.did[acting]) : null
  const crewed = did
    .filter((department) => department !== acting)
    .map((department) => TIMELINE_COPY.did[department])
  // Someone with one kind of work is not told of it on every title.
  const isVaried = kinds.length > 1
  const behind = isVaried ? joinedOrNull({ parts: crewed, separator }) : null
  const unseen = kinds.includes(acting) && played === null ? TIMELINE_COPY.behindOnly : null
  const words = [...crewed, ...(played === null ? [] : [played])].join(separator)
  const lane = laneOf(entry)
  return {
    key: requestKeyOf(entry),
    entry,
    when: entry.year === null ? PERSON_COPY.undated : String(entry.year),
    lane,
    jobs: isVaried
      ? did.map((department) => ({
          department,
          word: TIMELINE_COPY.did[department],
          isLead: department === directing,
        }))
      : [],
    behind,
    part,
    note: part ?? unseen,
    words,
    ...LINE_WORDS[lane]({ behind, part, played, words }),
  }
}

const decadeOf = (year: number | null): string =>
  year === null ? PERSON_COPY.undated : TIMELINE_COPY.decade(Math.floor(year / 10) * 10)

/**
 * A career, newest first as the server lists it: every title once, with what they did on it.
 * Appearances as themselves are left out unless they are all there is, as the films open.
 */
export const timelineTitlesOf = (entries: readonly FilmographyEntry[]): TimelineTitle[] => {
  const shown = openingFilmography({ entries, department: null })
  const kinds = kindsIn(shown)
  return shown.map((entry) => timelineTitleOf({ entry, kinds }))
}

// The timeline a decade at a time, for a list read down the page: the undated first, then the newest.
export const timelineDecadesOf = <Title extends TimelineTitle>(
  titles: readonly Title[],
): TimelineDecade<Title>[] =>
  unique(titles.map(({ entry }) => decadeOf(entry.year))).map((name) => ({
    name,
    titles: titles.filter(({ entry }) => decadeOf(entry.year) === name),
  }))

// The timeline along a line, for a wide screen: the oldest first, and what has no date yet last.
export const timelineLineOf = <Title extends TimelineTitle>(titles: readonly Title[]): Title[] =>
  titles.toReversed()

/**
 * The line that says which side is which, for someone whose work stands on both; null for one.
 * Above is "Directed" where they directed all of it, else "Behind the camera".
 */
export const timelineLegendOf = (titles: readonly TimelineTitle[]): string | null => {
  const above = titles.filter(({ lane }) => lane === TIMELINE_LANES.behind)
  const hasBelow = titles.some(({ entry }) => didOn({ entry, department: acting }))
  if (above.length === 0 || !hasBelow) return null
  const hasDirectedAll = above.every(({ entry }) => didOn({ entry, department: directing }))
  const { lanes, sides } = TIMELINE_COPY
  return sides({ above: hasDirectedAll ? lanes.directed : lanes.behind, below: lanes.screen })
}
