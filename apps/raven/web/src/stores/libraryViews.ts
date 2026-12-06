import {
  type Infer,
  exactPartial,
  isLibraryView,
  isMediaSort,
  isMusicSort,
  isRecord,
  isSortDirection,
  object,
  wholeNumberIn,
} from '@raven/core'
import { create } from 'zustand'
import { STORE_KEYS, keptInStorage } from '@/stores/storage'

/**
 * How one library was last left on this browser: its videos' sort and view,
 * or for a music library its albums' sort, the way it runs and a random one's deal.
 */
const isLibraryChoice = exactPartial({
  sort: isMediaSort,
  view: isLibraryView,
  albums: object({ sort: isMusicSort, order: isSortDirection, seed: wholeNumberIn({ min: 0 }) }),
})

export type LibraryChoice = Infer<typeof isLibraryChoice>

type LibraryChoices = Record<number, LibraryChoice>

type RememberProps = { libraryId: number; choice: LibraryChoice }

type LibraryViewsState = {
  choices: LibraryChoices
  // Keeps what `choice` names as the library's, beside what else it kept.
  remember: (props: RememberProps) => void
}

// Nothing kept, the one value, so a selector reading it gives the same answer each time.
const NO_CHOICE: LibraryChoice = {}

type LibraryChoiceOfProps = { choices: LibraryChoices; libraryId: number }

// What was kept for a library, or nothing kept.
export const libraryChoiceOf = ({ choices, libraryId }: LibraryChoiceOfProps): LibraryChoice =>
  choices[libraryId] ?? NO_CHOICE

// The choices read back from localStorage, each library's kept only where it is a choice.
const restoredChoices = (saved: unknown): Pick<LibraryViewsState, 'choices'> => {
  if (!isRecord(saved) || !isRecord(saved.choices)) return { choices: {} }
  const choices: LibraryChoices = Object.fromEntries(
    Object.entries(saved.choices).flatMap(([libraryId, choice]) =>
      isLibraryChoice(choice) ? [[Number(libraryId), choice]] : [],
    ),
  )
  return { choices }
}

/**
 * The sort and view each library was last left in, kept on this browser
 * across visits, so a library opened again without them in its address opens
 * the way it was left.
 */
export const useLibraryViews = create<LibraryViewsState>()(
  keptInStorage({
    key: STORE_KEYS.libraryViews,
    name: 'raven/libraryViews',
    state: (set) => ({
      choices: {},
      remember: ({ libraryId, choice }) =>
        set(({ choices }) => ({
          choices: { ...choices, [libraryId]: { ...choices[libraryId], ...choice } },
        })),
    }),
    keep: ({ choices }) => ({ choices }),
    restore: restoredChoices,
  }),
)
