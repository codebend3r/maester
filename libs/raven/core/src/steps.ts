// Which way a step through a run of things goes: to the one before, or the one after.
export const STEPS = { previous: -1, next: 1 } as const

export type Step = (typeof STEPS)[keyof typeof STEPS]
