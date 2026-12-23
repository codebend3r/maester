import { DOWNLOAD_SOURCES, type DownloadAsk, IGNORED, inFolder } from '@raven/native/headless'

import { awaitCopy } from '@/downloads/awaitCopy'
import { DOWNLOAD_COPY } from '@/downloads/copy'
import {
  ART_FILE,
  DOWNLOAD_KINDS,
  DOWNLOAD_STATES,
  DOWNLOAD_WAYS,
  type DownloadEntry,
  LOGO_FILE,
  type SettledStatus,
  failedWith,
  folderOfEntry,
} from '@/downloads/downloadEntries'
import { type RunProps, fetchBytes } from '@/downloads/runContext'

type FetchPictureProps = RunProps & { uri: string | null; file: string }

// A picture's path once saved beside the file, or null; a picture that fails costs the download nothing.
const fetchPicture = async ({
  entry,
  context: { server, device },
  uri,
  file,
}: FetchPictureProps): Promise<string | null> => {
  if (uri === null) return null
  const path = inFolder({ folder: folderOfEntry(entry), file })
  try {
    const headers = await server.pictureHeaders(uri)
    await device.disk.fetchPicture({ source: { uri, headers }, path })
    return path
  } catch {
    return null
  }
}

/**
 * Saves the title art and the poster or cover as the file starts, so Downloads shows what is
 * coming while it comes. A download asked for before entries kept their title art reads it from the server.
 */
const keepPictures = async ({ entry, context }: RunProps): Promise<void> => {
  const logoUri =
    entry.logoUri === undefined
      ? await context.server.titleArtOf(entry.group).catch(() => null)
      : entry.logoUri
  const [logoPath, artPath] = await Promise.all([
    fetchPicture({ entry, context, uri: logoUri, file: LOGO_FILE }),
    fetchPicture({ entry, context, uri: entry.artUri, file: ART_FILE }),
  ])
  context.update({ logoUri, logoPath, artPath })
}

// A video's file's tracks, kept for its pickers offline; none for the copy, or when they cannot be read.
const keepTracks = async ({ entry, context }: RunProps): Promise<void> => {
  if (entry.kind !== DOWNLOAD_KINDS.video || entry.way !== DOWNLOAD_WAYS.file) return
  const tracks = await context.server.tracks(entry.mediaId).catch(() => null)
  if (tracks !== null) context.update({ tracks })
}

// Which bytes a download asks for: the file, the copy once it is made, or a track as it is kept.
const askOf = (entry: DownloadEntry): DownloadAsk => {
  const { mediaId } = entry
  if (entry.kind === DOWNLOAD_KINDS.track) {
    return { kind: DOWNLOAD_SOURCES.track, mediaId, kbps: entry.kbps }
  }
  return entry.way === DOWNLOAD_WAYS.copy
    ? { kind: DOWNLOAD_SOURCES.copy, mediaId, shouldWait: false }
    : { kind: DOWNLOAD_SOURCES.file, mediaId }
}

// The bytes of one download, from the server's copy where it needs one to the file on the disk.
const fetchFile = async ({ entry, context }: RunProps): Promise<SettledStatus> => {
  const settled = entry.way === DOWNLOAD_WAYS.copy ? await awaitCopy({ entry, context }) : null
  if (settled !== null) return settled
  const ask = askOf(entry)
  const outcome = await context.server.source(ask)
  if (!outcome.ok) return failedWith(outcome.message)
  await keepTracks({ entry, context })
  context.update({ status: { state: DOWNLOAD_STATES.downloading } })
  try {
    const bytes = await fetchBytes({
      entry,
      context,
      ask,
      source: outcome.source,
      signal: context.signal,
      onBytes: IGNORED,
    })
    return { state: DOWNLOAD_STATES.done, bytes }
  } catch {
    return failedWith(DOWNLOAD_COPY.failed)
  }
}

/**
 * One download from start to finish: the server's copy where it needs one, the source by ticket,
 * a video's tracks, then the bytes onto the disk, read as they come, with its pictures beside
 * them. The file never waits on its pictures, and the queue only for the few seconds one may take.
 */
export const fetchOne = async ({ entry, context }: RunProps): Promise<SettledStatus> => {
  const [outcome] = await Promise.all([
    fetchFile({ entry, context }),
    keepPictures({ entry, context }),
  ])
  return outcome
}
