import { describe, expect, it } from 'vitest'
import {
  assExtractArgs,
  isCleaned,
  textSubtitleInputs,
  textSubtitleMaps,
  textSubtitlesOf,
  trackTagArgs,
} from '@/ffmpeg/textSubtitles'
import { textSubtitle } from '@/test/textSubtitles'

// Two ASS tracks read from files of their own, around an SRT one read from the video's.
const MIXED = [
  textSubtitle({ stream: 0, cleaned: '/a.ass' }),
  textSubtitle({ stream: 1, cleaned: null }),
  textSubtitle({ stream: 3, cleaned: '/b.ass' }),
]

describe('textSubtitlesOf', () => {
  it("numbers the text tracks among all of the file's subtitles", () => {
    const { track } = textSubtitle({ stream: 0, cleaned: null })
    const picture = { ...track, supported: false }
    expect(textSubtitlesOf([picture, track])).toEqual([{ track, stream: 1, cleaned: null }])
  })
})

describe('a copy with cleaned tracks', () => {
  it('maps each cleaned track to its own input, and the others to the file', () => {
    expect(textSubtitleInputs(MIXED)).toEqual(['-i', '/a.ass', '-i', '/b.ass'])
    expect(textSubtitleMaps(MIXED).join(' ')).toBe('-map 1:s:0 -map 0:s:1 -map 2:s:0')
  })

  it("takes every stream's tags from the file, in the copy's order", () => {
    const args = trackTagArgs({ audio: [1, 0], textSubtitles: MIXED }).join(' ')
    expect(args).toContain('-map_metadata:s:a:0 0:s:a:1 -map_metadata:s:a:1 0:s:a:0')
    expect(args).toContain('-map_metadata:s:s:2 0:s:s:3')
  })

  it('copies only the cleaned tracks out, each to its own path', () => {
    const args = assExtractArgs({ input: '/film.mkv', subtitles: MIXED.filter(isCleaned) })
    expect(args.join(' ')).toContain(
      '-map 0:s:0 -c copy -f ass /a.ass -map 0:s:3 -c copy -f ass /b.ass',
    )
  })
})
