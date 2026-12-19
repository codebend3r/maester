import { isRecord } from '@raven/core'
import { useLayoutEffect } from 'react'
import { create } from 'zustand'
import { keptInStorage, STORE_KEYS } from '@/stores/storage'

// The sizes a card view draws its cards at, smallest first.
export const CARD_SIZES = {
  extraSmall: 'extraSmall',
  small: 'small',
  medium: 'medium',
  large: 'large',
  extraLarge: 'extraLarge',
} as const

export type CardSize = (typeof CARD_SIZES)[keyof typeof CARD_SIZES]

export const CARD_SIZE_ORDER = Object.values(CARD_SIZES)

// How much of its own least width each grid gives a card at each size.
const CARD_SCALES = {
  [CARD_SIZES.extraSmall]: 0.7,
  [CARD_SIZES.small]: 0.85,
  [CARD_SIZES.medium]: 1,
  [CARD_SIZES.large]: 1.2,
  [CARD_SIZES.extraLarge]: 1.45,
} as const satisfies Record<CardSize, number>

// The custom property every card grid multiplies its least card width by.
const CARD_SCALE_PROPERTY = '--card-scale'

const isCardSize = (value: unknown): value is CardSize =>
  CARD_SIZE_ORDER.some((size) => size === value)

// One size along: smaller or larger.
export const CARD_SIZE_STEPS = { smaller: -1, larger: 1 } as const

type CardSizeSteps = (typeof CARD_SIZE_STEPS)[keyof typeof CARD_SIZE_STEPS]

type SteppedFromProps = { size: CardSize; steps: CardSizeSteps }

// The size `steps` along from `size`, held at either end.
const steppedFrom = ({ size, steps }: SteppedFromProps): CardSize =>
  CARD_SIZE_ORDER[CARD_SIZE_ORDER.indexOf(size) + steps] ?? size

// Whether `size` has no further to go that way, so its button is greyed out.
export const isAtCardSizeEnd = ({ size, steps }: SteppedFromProps): boolean =>
  steppedFrom({ size, steps }) === size

// Each library's own size, by its id; one never changed has none.
type CardSizes = Record<number, CardSize>

type CardSizeState = {
  sizes: CardSizes
  // Whether one size goes for every library and card view, Settings' choice; off, each library keeps its own.
  isShared: boolean
  // The one size, worn while `isShared`.
  shared: CardSize
  // The library on screen, whose size the cards wear and the controls change; null on any other page.
  shown: number | null
  show: (libraryId: number | null) => void
  setShared: (isShared: boolean) => void
  // The one size while shared, else the library on screen's; with neither, nothing changes.
  setSize: (size: CardSize) => void
  // One size smaller or larger, held at either end.
  step: (steps: CardSizeSteps) => void
}

type CardSizeChoices = Pick<CardSizeState, 'sizes' | 'isShared' | 'shared' | 'shown'>

/**
 * The size cards are drawn at now: the one size while it is shared, else the
 * library on screen's own, medium until it is changed and with none on screen.
 */
export const shownCardSizeOf = ({ sizes, isShared, shared, shown }: CardSizeChoices): CardSize => {
  if (isShared) return shared
  return (shown === null ? undefined : sizes[shown]) ?? CARD_SIZES.medium
}

type WithSizeProps = { state: CardSizeChoices; size: CardSize }

// `size` kept where it belongs: as the one size while shared, else as the library on screen's.
const withSize = ({ state, size }: WithSizeProps): Partial<CardSizeChoices> => {
  if (state.isShared) return { shared: size }
  if (state.shown === null) return {}
  return { sizes: { ...state.sizes, [state.shown]: size } }
}

type KeptSizes = Partial<Pick<CardSizeState, 'sizes' | 'isShared' | 'shared'>>

// What localStorage kept, part by part: each library's size only where it is one.
const restoredSizes = (saved: unknown): KeptSizes => {
  if (!isRecord(saved)) return {}
  const sizes: CardSizes = Object.fromEntries(
    Object.entries(isRecord(saved.sizes) ? saved.sizes : {}).flatMap(([libraryId, size]) =>
      isCardSize(size) ? [[Number(libraryId), size]] : [],
    ),
  )
  return {
    sizes,
    ...(typeof saved.isShared === 'boolean' ? { isShared: saved.isShared } : {}),
    ...(isCardSize(saved.shared) ? { shared: saved.shared } : {}),
  }
}

/**
 * How large cards are drawn on this browser, kept across visits. Every
 * library has a size of its own, so the covers of one can be large while the
 * posters of another stay small, unless Settings shares one size, which then
 * goes for every library and every other card view.
 */
export const useCardSize = create<CardSizeState>()(
  keptInStorage({
    key: STORE_KEYS.cardSize,
    name: 'raven/cardSize',
    state: (set) => ({
      sizes: {},
      isShared: false,
      shared: CARD_SIZES.medium,
      shown: null,
      show: (shown) => set({ shown }),
      setShared: (isShared) => set({ isShared }),
      setSize: (size) => set((state) => withSize({ state, size })),
      step: (steps) =>
        set((state) =>
          withSize({ state, size: steppedFrom({ size: shownCardSizeOf(state), steps }) }),
        ),
    }),
    keep: ({ sizes, isShared, shared }) => ({ sizes, isShared, shared }),
    restore: restoredSizes,
  }),
)

const applyCardSize = (state: CardSizeState): void =>
  document.documentElement.style.setProperty(
    CARD_SCALE_PROPERTY,
    String(CARD_SCALES[shownCardSizeOf(state)]),
  )

applyCardSize(useCardSize.getState())
useCardSize.subscribe(applyCardSize)

/**
 * Puts `libraryId` on screen for as long as its page is, so its cards wear its
 * own size and the size controls change it alone, while no size is shared. Before paint, so a library
 * never flashes at another's size.
 */
export const useShownLibraryCardSize = (libraryId: number | null): void => {
  const show = useCardSize((state) => state.show)
  useLayoutEffect(() => {
    show(libraryId)
    return () => show(null)
  }, [libraryId, show])
}
