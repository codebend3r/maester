import { type Infer, isBoolean, isNumber, isString, nullable, object } from '@/schema'

/**
 * The small frames the server makes of a video for a TV's film strip: `count` of them, one every
 * `interval` seconds from its start, frame `n` showing `n * interval`. They are made spread over
 * the whole video first and then filled in, so `step` says which are ready: every `step`-th
 * frame, all of them at 1, none yet at null. `isDone` says no more will come, as of a video none
 * could be made of, which stays at null. `version` names the file they are of, so a frame's
 * address at it can be cached for good.
 */
export const isVideoFrames = object({
  version: isString,
  interval: isNumber,
  count: isNumber,
  step: nullable(isNumber),
  isDone: isBoolean,
})

export type VideoFrames = Infer<typeof isVideoFrames>
