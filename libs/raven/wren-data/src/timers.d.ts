/**
 * The timers every JavaScript runtime has, which no lib this package compiles with declares: the
 * browser's come with the DOM, React Native's and Bun's with their own types, none of which this
 * package loads.
 */
declare type TimerHandle = { readonly __timer: unique symbol }
declare function setTimeout(handler: () => void, ms: number): TimerHandle
declare function clearTimeout(handle: TimerHandle): void
