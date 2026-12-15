import {
  CAPTION_COLOURS,
  CAPTION_SIZES,
  type CaptionColour,
  type CaptionSize,
  PLAYBACK_MODES,
  type PlaybackMode,
  VIDEO_QUALITIES,
  type VideoQuality,
} from '@raven/core'

type MenuPillLabelProps = { title: string; value: string }

type DroppedFramesProps = { dropped: string; total: string }

type ScaledSizeProps = { size: string; scale: number }

type FrameSizeProps = { size: string; name: string }

type ScrubberPositionProps = { shown: string; total: string }

type TranscodedProps = { size: string; quality: string }

type StepDownWithNeedProps = { carried: string | null; noun: string; needed: string }

type SkipFlashProps = { isBack: boolean; seconds: number }

export const CONTROLS_COPY = {
  mute: 'Mute (m)',
  unmute: 'Unmute (m)',
  subtitlesOn: 'On',
  subtitlesOff: 'Off',
  menuPillLabel: ({ title, value }: MenuPillLabelProps) => `${title}: ${value}`,
  separator: ' · ',
  showLength: (endsAt: string) => `${endsAt}, show the length`,
  showEndTime: (length: string) => `Length ${length}, show the end time`,
  nothingUpNext: 'Nothing up next',
  next: (upNext: string) => `Next: ${upNext}`,
  fullScreen: 'Full screen',
  exitFullScreen: 'Exit full screen',
  fullScreenShortcut: (label: string) => `${label} (f)`,
  restart: 'Back to the start (Home)',
  previous: (title: string) => `Previous: ${title}`,
  back: 'Back 10 seconds (j)',
  play: 'Play (k)',
  pause: 'Pause (k)',
  forward: 'Forward 10 seconds (l)',
  volume: 'Volume',
} as const

export const SETTINGS_MENU_COPY = {
  loadingSubtitles: 'Loading subtitles',
  subtitlesFailed: 'These subtitles could not be loaded.',
  tracksUnavailable: 'Tracks unavailable.',
  readingTracks: 'Reading tracks',
  noAudioTracks: 'No audio tracks.',
  off: 'Off',
  on: 'On',
  speed: 'Speed',
  normalSpeed: 'Normal',
  rate: (speed: number) => `${speed}×`,
  autoplay: 'Autoplay',
  shuffle: 'Shuffle',
  nowPlaying: 'Now playing',
  playbackInfo: 'Playback info',
  closeMenu: 'Close menu',
  subtitleSize: 'Subtitle size',
  subtitleColour: 'Subtitle colour',
} as const

// Each subtitle size by its name, wherever a player or a settings page offers it.
export const CAPTION_SIZE_NAMES = {
  [CAPTION_SIZES.small]: 'Small',
  [CAPTION_SIZES.medium]: 'Medium',
  [CAPTION_SIZES.large]: 'Large',
  [CAPTION_SIZES.largest]: 'Largest',
} as const satisfies Record<CaptionSize, string>

// Each preferred video quality by its name, wherever the welcome or a settings page offers it.
export const VIDEO_QUALITY_NAMES = {
  [VIDEO_QUALITIES.highest]: 'Highest available',
  [VIDEO_QUALITIES.p2160]: '4K',
  [VIDEO_QUALITIES.p1440]: '2K',
  [VIDEO_QUALITIES.p1080]: '1080p',
  [VIDEO_QUALITIES.p720]: '720p',
  [VIDEO_QUALITIES.p480]: '480p',
} as const satisfies Record<VideoQuality, string>

// Each subtitle size as the player menu's narrow row shows it; the radio still reads its full name.
export const CAPTION_SIZE_SHORT_NAMES = {
  [CAPTION_SIZES.small]: 'SM',
  [CAPTION_SIZES.medium]: 'MD',
  [CAPTION_SIZES.large]: 'LG',
  [CAPTION_SIZES.largest]: 'XL',
} as const satisfies Record<CaptionSize, string>

// Each subtitle colour by its name.
export const CAPTION_COLOUR_NAMES = {
  [CAPTION_COLOURS.white]: 'White',
  [CAPTION_COLOURS.yellow]: 'Yellow',
  [CAPTION_COLOURS.cyan]: 'Cyan',
  [CAPTION_COLOURS.green]: 'Green',
} as const satisfies Record<CaptionColour, string>

// Each way of playing by its one name, wherever a player shows it: the chips, the info panel, the TVs' corner.
export const PLAYBACK_MODE_NAMES = {
  [PLAYBACK_MODES.direct]: 'Direct play',
  [PLAYBACK_MODES.remux]: 'Remux',
  [PLAYBACK_MODES.transcode]: 'Transcode',
} as const satisfies Record<PlaybackMode, string>

export const PLAYBACK_INFO_COPY = {
  hdr: 'HDR',
  sdr: 'SDR',
  standardDefinition: 'SD',
  frameSize: ({ size, name }: FrameSizeProps) => `${size} (${name})`,
  scaledSize: ({ size, scale }: ScaledSizeProps) => `${size} at ${scale}×`,
  fourK: '4K',
  height: (height: number) => `${height}p`,
  transcoded: ({ size, quality }: TranscodedProps) =>
    `H.264, re-encoded up to ${size} at ${quality} quality`,
  reencoded: 'H.264, re-encoded',
  conversion: 'Conversion',
  videoCodec: 'Video codec',
  copied: (codec: string) => `${codec}, copied as it is`,
  audioCodec: 'Audio codec',
  stereoAac: 'AAC stereo, re-encoded',
  readingStreams: "Reading the file's streams",
  streamsFailed: "The file's streams could not be read.",
  originalFile: 'Original file',
  container: 'Container',
  size: 'Size',
  bitrate: 'Bitrate',
  bitDepth: 'Bit depth',
  bits: (depth: number) => `${depth}-bit`,
  resolution: 'Resolution',
  frameRate: 'Frame rate',
  videoBitrate: 'Video bitrate',
  range: 'Range',
  audioTrack: 'Audio track',
  channels: 'Channels',
  audioBitrate: 'Audio bitrate',
  sampleRate: 'Sample rate',
  heading: 'Playback info',
  close: 'Close playback info',
  playback: 'Playback',
  player: 'Player',
  method: 'Method',
  delivery: 'Delivery',
  asItIs: 'The file as it is',
  fragmented: 'Fragmented MP4 through MSE',
  video: 'Video',
  playerSize: 'Player size',
  decodedSize: 'Decoded size',
  droppedFrames: 'Dropped frames',
  droppedOf: ({ dropped, total }: DroppedFramesProps) => `${dropped} of ${total}`,
} as const

export const STAGE_COPY = {
  undoSkip: 'Undo skip',
  skipIntro: 'Skip intro',
  skipCredits: 'Skip credits',
  back: 'Back',
  upNextLabel: (label: string) => `Up next: ${label}`,
  upNext: 'Up next',
  resumedAt: (time: string) => `Resumed at ${time}`,
  startOver: 'Start over',
  playingAs: 'Playing as',
  goTo: (name: string) => `Go to ${name}`,
} as const

export const UNPLAYABLE_COPY = {
  back: 'Back',
  cannotPlay: "This video can't play in this browser.",
  tryAnyway: 'Try playing anyway',
  report: 'Report this error',
  playerHint:
    'The file is served untouched, so a player that handles every format, like VLC or IINA, can open the same link.',
} as const

export const SCRUBBER_COPY = {
  seek: 'Seek',
  position: ({ shown, total }: ScrubberPositionProps) => `${shown} of ${total}`,
} as const

export const SHORTCUTS_TIP_COPY = {
  heading: 'Play with your keyboard',
  dismiss: 'Got it',
} as const

export const DOLBY_VISION_NOTICE_COPY = {
  heading: 'Why the colours look off',
  body: 'This video is in Dolby Vision profile 5, which no browser can show, so its colours come out purple and green. It keeps playing as it is.',
  advice:
    'To see it as it should look, play it on a device with Dolby Vision, such as an Apple TV 4K or a Dolby Vision TV.',
  otherVersions: 'Or go back and pick another version of it.',
  dismiss: 'Keep watching',
} as const

export const SHORTCUTS_DIALOG_COPY = {
  heading: 'Keyboard shortcuts',
  close: 'Close shortcuts',
  fullScreen: 'Show shortcuts full screen',
  leaveFullScreen: 'Leave full screen shortcuts',
} as const

export const UP_NEXT_CARD_COPY = {
  oneSecond: '1 second',
  seconds: (seconds: number) => `${seconds} seconds`,
  nextSeason: 'Next season',
  upNext: 'Up next',
  playsIn: (time: string) => `Plays in ${time}`,
  sceneAfter: 'A scene follows the credits',
  playNextSeason: 'Play next season',
  playNow: 'Play now',
  watchCredits: 'Watch credits',
} as const

export const PRELOADER_COPY = {
  loading: 'Loading',
} as const

export const PLAYBACK_FACTS_COPY = {
  hdr: (resolution: string) => `${resolution} HDR`,
  height: (height: number) => `${height}p`,
  subtitlesOff: 'Off',
  stepDown: (carried: string | null) =>
    `Switched to a transcode because the connection carried only ${carried}.`,
  stepDownWithNeed: ({ carried, noun, needed }: StepDownWithNeedProps) =>
    `Switched to a transcode because the connection carried ${carried} and ${noun} needs ${needed}.`,
  endsAt: (clock: string) => `Ends at ${clock}`,
} as const

export const PLAY_CHOICES_COPY = {
  playAs: 'Play as',
  quality: 'Quality',
  original: 'Play original quality',
  serverSize: "Converted at the server's size",
  convertTo: (label: string) => `Convert to ${label}`,
} as const

export const PLAYER_ACTIONS_COPY = {
  muted: 'Muted',
  soundOn: 'Sound on',
  normalSpeed: 'Normal speed',
  rate: (rate: number) => `${rate}×`,
  noSubtitles: 'No subtitles',
  subtitlesOn: 'on',
  subtitles: (language: string) => `Subtitles: ${language}`,
  subtitlesOff: 'Subtitles off',
  play: 'Play',
  pause: 'Pause',
  percent: (percent: number) => `${percent}%`,
  subtitleSize: (size: string) => `Subtitle size: ${size}`,
  skip: ({ isBack, seconds }: SkipFlashProps) => `${isBack ? 'Back' : 'Forward'} ${seconds}s`,
  holdForward: (rate: number) => `Playing at ${rate}× speed`,
  holdBack: (rate: number) => `Rewinding at ${rate}× speed`,
} as const

// What a browser's media error means to the viewer.
export const MEDIA_FAILURE_COPY = {
  network: 'The connection to the server dropped.',
  decode: "The browser couldn't decode this file.",
  unsupported: "The browser couldn't open this file.",
  stopped: 'Playback stopped unexpectedly.',
} as const

// What Playback info names as playing the picture in a browser.
export const HTML_ENGINE_COPY = { engineName: 'HTML video' } as const

export const NATIVE_ENGINE_COPY = {
  couldNotPlay: 'Raven could not play this video.',
  couldNotOpen: 'Raven could not open this video.',
  // What Playback info names as playing the picture.
  engineName: 'mpv',
} as const

// What the player says when raven's media origin cannot be reached; nothing falls back to the web host.
export const MEDIA_PLANE_COPY = {
  unreachable: (host: string) =>
    `Couldn't reach raven at ${host}, so this can't play. Remote Access may be off, or the router no longer forwards its port.`,
} as const
