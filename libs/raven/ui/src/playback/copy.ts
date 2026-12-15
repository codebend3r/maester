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

// What a browser's media error means to the viewer.
export const MEDIA_FAILURE_COPY = {
  network: 'The connection to the server dropped.',
  decode: "The browser couldn't decode this file.",
  unsupported: "The browser couldn't open this file.",
  stopped: 'Playback stopped unexpectedly.',
} as const

// What the player says when Raven's media origin cannot be reached; nothing falls back to the web host.
export const MEDIA_PLANE_COPY = {
  unreachable: (host: string) =>
    `Couldn't reach raven at ${host}, so this can't play. Remote Access may be off, or the router no longer forwards its port.`,
} as const
