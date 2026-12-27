import { parseWebVtt } from '@raven/core'
import { describe, expect, it } from 'vitest'
import { assWithoutNotes, vttWithoutNotes } from '@/ffmpeg/assNotes'

// What is left of each cue's text, one second a cue.
const shown = (...texts: string[]): string[] => {
  const cues = texts.map((text, at) => `00:0${at}.000 --> 00:0${at + 1}.000\n${text}`)
  return parseWebVtt(vttWithoutNotes(['WEBVTT', ...cues].join('\n\n'))).map((cue) => cue.text)
}

describe('assWithoutNotes', () => {
  it('drops the notes and keeps the overrides, escaped braces and other lines', () => {
    const file = (text: string): string =>
      ['; {a header}', `Dialogue: 0,0:00:01.00,0:00:02.00,Main,,0,0,0,,${text}`, ''].join('\r\n')
    expect(
      assWithoutNotes(file(String.raw`{\an8}Get on,{Note, \Nmore} {\i1}now{\i0} \{x\} {`)),
    ).toBe(file(String.raw`{\an8}Get on, {\i1}now{\i0} \{x\} {`))
  })
})

describe('vttWithoutNotes', () => {
  it('drops every note in braces and keeps the line around them', () => {
    expect(shown('Sorry, Speedwagon. {So britishy} {Old bean?}')).toEqual(['Sorry, Speedwagon.'])
    expect(shown('<i>Mine for coal.{Changed the order. -Toni}</i>')).toEqual([
      '<i>Mine for coal.</i>',
    ])
  })

  it('ends a note at its first closing brace, as ASS does', () => {
    expect(shown('One {a{b} two} three')).toEqual(['One  two} three'])
  })

  it('drops a note that runs over a blank line', () => {
    expect(shown('One {first\n\nsecond} two')).toEqual(['One  two'])
  })

  it('drops a cue that was only a note, whatever its style', () => {
    expect(shown('{Needed?}', '<b><i>{Needed?}</i></b>', 'Yes')).toEqual(['Yes'])
  })

  it('keeps a brace that never closes, and the cues after it', () => {
    expect(shown('An open { brace', 'Next {note}line')).toEqual(['An open { brace', 'Next line'])
  })

  it('keeps escaped braces, which are text', () => {
    expect(shown(String.raw`A \{word\} here`)).toEqual([String.raw`A \{word\} here`])
  })
})
