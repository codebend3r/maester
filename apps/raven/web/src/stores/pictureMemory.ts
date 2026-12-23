import {
  type Infer,
  type ServerId,
  isNumber,
  isServerId,
  isString,
  listOf,
  nullable,
  object,
  oneOf,
} from '@raven/core'
import { create } from 'zustand'
import { LOGO_TONES, type LogoTone } from '@/lib/logoTone'
import { STORE_KEYS, keptInStorage } from '@/stores/storage'

// Home's sections whose pictures are fetched ahead on the next visit.
export const HOME_PICTURE_SECTIONS = {
  binge: 'binge',
  hero: 'hero',
  continueWatching: 'continueWatching',
} as const

export type HomePictureSection = (typeof HOME_PICTURE_SECTIONS)[keyof typeof HOME_PICTURE_SECTIONS]

// Four shows' backdrops and logos, the first title's three pictures, and a phone's or a desktop's first tiles.
const PAINTED_KEPT = {
  [HOME_PICTURE_SECTIONS.binge]: 8,
  [HOME_PICTURE_SECTIONS.hero]: 3,
  [HOME_PICTURE_SECTIONS.continueWatching]: 12,
} as const satisfies Record<HomePictureSection, number>

const ART_KEPT = 60

const TONES_KEPT = 100

// Which of a show's or film's pictures there are, by version, so their addresses are known before its page is read.
const isTitleArt = object({
  id: isNumber,
  backdropVersion: nullable(isString),
  logoVersion: nullable(isString),
})

export type TitleArt = Infer<typeof isTitleArt>

const isPainted = object({
  [HOME_PICTURE_SECTIONS.binge]: listOf(isString),
  [HOME_PICTURE_SECTIONS.hero]: listOf(isString),
  [HOME_PICTURE_SECTIONS.continueWatching]: listOf(isString),
})

const isToneMark = object({ src: isString, tone: oneOf(Object.values(LOGO_TONES)) })

const isPictureMemory = object({
  serverId: nullable(isServerId),
  art: listOf(isTitleArt),
  painted: isPainted,
  tones: listOf(isToneMark),
})

type PictureMemory = Infer<typeof isPictureMemory>

type FollowServerProps = { serverId: ServerId | null }

type NotePaintedProps = { section: HomePictureSection; src: string }

type NoteToneProps = { src: string; tone: LogoTone }

type PictureMemoryState = PictureMemory & {
  noteArt: (art: TitleArt) => void
  // Notes the very file the browser picked and drew in one of Home's sections.
  notePainted: (props: NotePaintedProps) => void
  noteTone: (props: NoteToneProps) => void
  // Empties the memory once another server is in use, since an id names a title on one server only.
  followServer: (props: FollowServerProps) => void
  // Empties the memory, which stays the server's it is of.
  forget: () => void
}

const NOTHING_KEPT: PictureMemory = {
  serverId: null,
  art: [],
  painted: {
    [HOME_PICTURE_SECTIONS.binge]: [],
    [HOME_PICTURE_SECTIONS.hero]: [],
    [HOME_PICTURE_SECTIONS.continueWatching]: [],
  },
  tones: [],
}

/**
 * What this browser remembers of the pictures it drew, kept across visits: never their bytes,
 * which the browser's own cache keeps for good under their versioned addresses, but what has to be
 * known to ask for them, so a return visit draws them without waiting for the server's answers.
 * It is the account's, so signing out empties it. A note already kept changes nothing, so a visit
 * that shows what the last one did writes nothing.
 */
export const usePictureMemory = create<PictureMemoryState>()(
  keptInStorage({
    key: STORE_KEYS.pictureMemory,
    name: 'raven/pictureMemory',
    state: (set, get) => ({
      ...NOTHING_KEPT,
      noteArt: ({ id, backdropVersion, logoVersion }) => {
        const { art } = get()
        const isKept = art.some(
          (kept) =>
            kept.id === id &&
            kept.backdropVersion === backdropVersion &&
            kept.logoVersion === logoVersion,
        )
        if (isKept) return
        const others = art.filter((kept) => kept.id !== id)
        set({ art: [{ id, backdropVersion, logoVersion }, ...others].slice(0, ART_KEPT) })
      },
      notePainted: ({ section, src }) => {
        const { painted } = get()
        if (src === '' || painted[section].includes(src)) return
        const kept = [src, ...painted[section]].slice(0, PAINTED_KEPT[section])
        set({ painted: { ...painted, [section]: kept } })
      },
      noteTone: ({ src, tone }) => {
        const { tones } = get()
        if (tones.some((kept) => kept.src === src && kept.tone === tone)) return
        const others = tones.filter((kept) => kept.src !== src)
        set({ tones: [{ src, tone }, ...others].slice(0, TONES_KEPT) })
      },
      followServer: ({ serverId }) => {
        if (get().serverId !== serverId) set({ ...NOTHING_KEPT, serverId })
      },
      forget: () => set({ ...NOTHING_KEPT, serverId: get().serverId }),
    }),
    keep: ({ serverId, art, painted, tones }) => ({ serverId, art, painted, tones }),
    restore: (saved) => (isPictureMemory(saved) ? saved : NOTHING_KEPT),
  }),
)
