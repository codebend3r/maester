import { create } from 'zustand'

type LogoShape = { uri: string; ratio: number }

type LogoShapes = {
  // Each logo's width over its height, by its address.
  ratios: Record<string, number>
  note: (shape: LogoShape) => void
}

/**
 * The shape of every logo drawn so far, which only its own file says. Kept for the run, so a logo
 * drawn again stands at its size at once, and the first reading stands: a sharper copy rounds a
 * hair differently, and sizing by it could ask for the other copy again.
 */
export const useLogoShapes = create<LogoShapes>()((set) => ({
  ratios: {},
  note: ({ uri, ratio }) =>
    set((state) =>
      state.ratios[uri] === undefined ? { ratios: { ...state.ratios, [uri]: ratio } } : state,
    ),
}))
