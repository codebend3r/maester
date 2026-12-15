// No DOM or Node types here (see tsconfig.json), yet every runtime that imports this has a timer.
declare const setTimeout: (callback: () => void, ms: number) => unknown

// A promise that settles after `ms` milliseconds.
export const sleep = (ms: number): Promise<void> =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, ms)
  })
