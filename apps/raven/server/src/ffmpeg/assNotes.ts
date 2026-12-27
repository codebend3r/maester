import { type SubtitleCue, cueRuns, formatWebVtt, parseWebVtt } from '@raven/core'

/**
 * A note in braces, up to the first closing one, as ASS reads it. Braces that open with a
 * backslash hold an override (`{\an8}`), and `\{` is an escaped brace. A brace that never closes
 * is text, so in WebVTT the match stops at the next cue's timing.
 */
const ASS_NOTE = /(?<!\\)\{(?!\\)(?:(?!-->)[^}])*\}/g

const DIALOGUE_LINE = /^Dialogue:.*$/gm

// An ASS file without its makers' notes, its overrides and styles kept.
export const assWithoutNotes = (ass: string): string =>
  ass.replace(DIALOGUE_LINE, (line) => line.replace(ASS_NOTE, ''))

// A cue that was only a note is left with nothing, or with the empty tags of its style.
const hasWords = ({ text }: SubtitleCue): boolean =>
  cueRuns(text).some((run) => run.text.trim() !== '')

/**
 * An ASS track's WebVTT without the notes its makers left between braces ("{Is this line
 * necessary?}"). ASS never shows them, but ffmpeg only drops the braces that hold an override
 * (`{\an8}`) and writes the rest out as words. Only for ASS: braces in SRT are the line's own.
 */
export const vttWithoutNotes = (vtt: string): string =>
  formatWebVtt({
    cues: parseWebVtt(vtt.replace(ASS_NOTE, '')).filter(hasWords),
    timestampMap: null,
  })
