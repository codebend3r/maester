import {
  ITEM_TYPES,
  type LiveDownload,
  type LiveStream,
  MEDIA_PURPOSE_PARAM,
  type MediaItem,
  PLAYBACK_MODES,
  type PlaybackMode,
  STREAM_PURPOSES,
} from '@/contract'
import { formatRuntime } from '@/format'
import { cardMarkOf } from '@/items'
import { joinedOrNull } from '@/joined'
import { resolutionLabel } from '@/media'
import { plural } from '@/plural'
import { pathWithQuery } from '@/query'

type ClientProps = Pick<LiveStream, 'device' | 'browser'>

type WatcherProps = { viewer: string; device: string }

type StopStreamProps = ClientProps & { title: string }

type StopDownloadProps = { title: string; device: string }

const peopleStreaming = (people: number): string =>
  `${plural({ n: people, one: 'person', many: 'people' })} streaming`

// What each way of sending a stream is called.
export const STREAM_MODE_LABELS = {
  [PLAYBACK_MODES.direct]: 'Direct play',
  [PLAYBACK_MODES.remux]: 'Remuxing',
  [PLAYBACK_MODES.transcode]: 'Transcoding',
} as const satisfies Record<PlaybackMode, string>

// The words every Raven says about who is streaming: the indicator's, the badge's and the Streams page's.
export const STREAMING_COPY = {
  title: 'Streams',
  // The indicator's, in the top right corner of every page.
  streaming: (people: number) => `${people} streaming`,
  // The badge's, which shows the number alone, and the line under the page's heading.
  people: peopleStreaming,
  openStreams: (people: number) => `${peopleStreaming(people)}. Open Streams`,
  nobodyStreaming: 'Nobody is streaming right now',
  downloading: 'Downloading',
  client: ({ device, browser }: ClientProps) => `${device}, ${browser}`,
  watcher: ({ viewer, device }: WatcherProps) => `${viewer} on ${device}`,
  stop: 'Stop',
  stopStream: ({ title, device, browser }: StopStreamProps) =>
    `Stop ${title} on ${device}, ${browser}`,
  stopDownload: ({ title, device }: StopDownloadProps) => `Stop downloading ${title} to ${device}`,
  couldNotStop: (reason: string) => `Could not stop it: ${reason}`,
} as const

/**
 * A file request's address naming itself a download, after whatever query it
 * has: the server's Streams page then lists it under Downloading, and never
 * as someone streaming. Every app that keeps a file asks for it through this.
 */
export const asDownloadUrl = (url: string): string =>
  pathWithQuery({ path: url, query: { [MEDIA_PURPOSE_PARAM]: STREAM_PURPOSES.download } })

export const isLiveDownload = (stream: LiveStream): stream is LiveDownload =>
  stream.purpose === STREAM_PURPOSES.download

/**
 * Who a stream belongs to: its account, or on a server without accounts the
 * client that asks for it, the closest thing to a person it can name.
 */
const personOf = ({ viewer, device, browser, address }: LiveStream): string =>
  viewer ?? [device, browser, address].join(' ')

/**
 * How many people are streaming, the owner among them: people and not
 * screens, so an account playing on two devices is one. A download is kept
 * for later rather than watched, so whoever only downloads does not count.
 */
export const streamingPeopleIn = (streams: readonly LiveStream[]): number =>
  new Set(streams.filter((stream) => !isLiveDownload(stream)).map(personOf)).size

// The line under a Streams page's title, counting the people; null when none stream, as while only downloads run.
export const streamsLineOf = (streams: readonly LiveStream[]): string | null => {
  const people = streamingPeopleIn(streams)
  return people > 0 ? STREAMING_COPY.people(people) : null
}

// Who is watching on what: "sam@example.com on iPhone", or the client alone on a server without accounts.
export const watcherWordsOf = ({ viewer, device, browser }: LiveStream): string =>
  viewer === null
    ? STREAMING_COPY.client({ device, browser })
    : STREAMING_COPY.watcher({ viewer, device })

type NameWords = Pick<StreamCard, 'title' | 'place'>

// A film's name over its year and length, an episode's show over its place and name.
const nameWordsOf = ({ item, title, year, duration }: MediaItem): NameWords => {
  if (item !== null && item.type === ITEM_TYPES.episode && item.show !== null) {
    return {
      title: item.show.title,
      place: joinedOrNull({ parts: [cardMarkOf(item), item.title], separator: ' ' }),
    }
  }
  const released = item?.year ?? year
  return {
    title: item?.title ?? title,
    place: joinedOrNull({
      parts: [released === null ? null : String(released), formatRuntime(duration)],
      separator: ' · ',
    }),
  }
}

type ShareOfProps = { done: number; whole: number }

const shareOf = ({ done, whole }: ShareOfProps): number =>
  whole > 0 ? Math.min(Math.max(done / whole, 0), 1) : 0

// One stream as a device's Streams page draws it, in the words every Raven says.
export type StreamCard = {
  // What Stop names it by.
  id: string
  media: MediaItem
  title: string
  // The line under the title: "S3.E5 Chicanery", or "2025 · 1h 58m"; null when nothing is known.
  place: string | null
  watcher: string
  // How far along the video, or the download, is: 0 to 1.
  share: number
  // How it reaches the device and the picture's size: "Direct play", "4K".
  tags: readonly string[]
  // What Stop says aloud.
  stopLabel: string
}

const streamCardOf = (stream: LiveStream): StreamCard => {
  const { id, media, device, browser, mode } = stream
  const words = nameWordsOf(media)
  const { title } = words
  const resolution = resolutionLabel(media)
  const sizes = resolution === null ? [] : [resolution]
  const shared = { ...words, id, media, watcher: watcherWordsOf(stream) }
  if (isLiveDownload(stream)) {
    return {
      ...shared,
      share: shareOf({ done: stream.received, whole: media.size }),
      tags: [STREAMING_COPY.downloading, ...sizes],
      stopLabel: STREAMING_COPY.stopDownload({ title, device }),
    }
  }
  return {
    ...shared,
    share: shareOf({ done: stream.position ?? 0, whole: media.duration ?? 0 }),
    tags: [STREAM_MODE_LABELS[mode], ...sizes],
    stopLabel: STREAMING_COPY.stopStream({ title, device, browser }),
  }
}

// Every stream as a card: those being watched first, then the downloads, each in the server's order.
export const streamCardsOf = (streams: readonly LiveStream[]): StreamCard[] =>
  [...streams.filter((stream) => !isLiveDownload(stream)), ...streams.filter(isLiveDownload)].map(
    streamCardOf,
  )
