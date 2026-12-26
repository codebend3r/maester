import { STREAMING_COPY } from '@raven/core'

type ProgressProps = { position: string; duration: string }

type ClientProps = { device: string; browser: string }

type DetailsToggleProps = { isOpen: boolean; title: string }

type ReceivedProps = { received: string; size: string }

// The words every Raven's Streams page says, then the web's own.
export const STREAMS_COPY = {
  ...STREAMING_COPY,
  // Every converted stream's audio, whatever the track was.
  convertedAudio: 'AAC stereo',
  starting: 'Starting',
  progress: ({ position, duration }: ProgressProps) => `${position} of ${duration}`,
  device: ({ device, browser }: ClientProps) => `${device} · ${browser}`,
  originalFile: 'The original file',
  copiedAsItIs: 'Copied as it is',
  convertedToH264: 'Converted to H.264',
  convertedTo: (quality: string) => `Converted to ${quality}`,
  viewer: 'Viewer',
  deviceTerm: 'Device',
  address: 'Address',
  video: 'Video',
  picture: 'Picture',
  codec: 'Codec',
  sentAs: 'Sent as',
  audio: 'Audio',
  track: 'Track',
  format: 'Format',
  bandwidth: 'Bandwidth',
  sendingNow: 'Sending now',
  measuring: 'Measuring',
  fileAverage: 'File average',
  mode: 'Mode',
  howItPlays: 'How it plays',
  detailsToggle: ({ isOpen, title }: DetailsToggleProps) =>
    `${isOpen ? 'Hide' : 'Show'} the details of ${title}`,
  whatItDownloads: 'What it downloads',
  received: ({ received, size }: ReceivedProps) => `${received} of ${size}`,
  downloadRate: 'Download rate ',
  streaming: 'Streaming',
  download: 'download',
  downloads: 'downloads',
  nothingDownloading: 'Nothing is downloading right now',
  lookingForStreams: 'Looking for streams',
  noAnswer: (reason: string) => `The server did not answer: ${reason}`,
} as const
