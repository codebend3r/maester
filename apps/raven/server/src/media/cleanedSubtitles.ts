import { readFile, rm, writeFile } from 'node:fs/promises'
import { temporary } from '@/fileNames'
import { assWithoutNotes } from '@/ffmpeg/assNotes'
import { type TextSubtitle, assExtractArgs, isCleaned } from '@/ffmpeg/textSubtitles'
import { ASS_SUBTITLE, isAssSubtitle } from '@/ffmpeg/tracks'

type WithCleanedSubtitlesProps = {
  input: string
  // Where the cleaned tracks are kept while `use` runs, as hidden files.
  dir: string
  textSubtitles: readonly TextSubtitle[]
  extract: (args: string[]) => Promise<void>
  use: (textSubtitles: readonly TextSubtitle[]) => Promise<void>
}

/**
 * Runs `use` with each ASS track read from a copy without its makers' notes, which ffmpeg would
 * write into an MP4 as words. The copies are gone once it ends. A file with no ASS track is not
 * read here at all.
 */
export const withCleanedSubtitles = async ({
  input,
  dir,
  textSubtitles,
  extract,
  use,
}: WithCleanedSubtitlesProps): Promise<void> => {
  const subtitles = textSubtitles.map((subtitle) =>
    isAssSubtitle(subtitle.track)
      ? { ...subtitle, cleaned: temporary({ dir, extension: ASS_SUBTITLE }) }
      : subtitle,
  )
  const cleaned = subtitles.filter(isCleaned)
  if (cleaned.length === 0) return use(textSubtitles)
  const paths = cleaned.map((subtitle) => subtitle.cleaned)
  try {
    await extract(assExtractArgs({ input, subtitles: cleaned }))
    await Promise.all(
      paths.map(async (path) => writeFile(path, assWithoutNotes(await readFile(path, 'utf8')))),
    )
    await use(subtitles)
  } finally {
    await Promise.all(paths.map((path) => rm(path, { force: true })))
  }
}
