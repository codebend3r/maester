import { CAPTION_SIZES, type CaptionSize, VIDEO_QUALITIES, type VideoQuality } from '@raven/core'
import { VIDEO_QUALITY_NAMES } from '@raven/ui/headless'

type BothProps = { first: string; second: string }

export const WELCOME_COPY = {
  title: 'How do you like to watch?',
  // For a device that still has Raven's own picks, and for one whose viewer has changed any.
  picked: 'Raven picked these for you. Change any now, or later in Settings.',
  chosen: 'These are your choices so far. Change any now, or later in Settings.',
  audio: 'Audio',
  audioLanguage: 'Audio language',
  audioHint: 'Played whenever a video has it; otherwise the video\u2019s own language.',
  audioDefault: 'Each video\u2019s own language',
  audioOther: 'Another language',
  audioOtherLabel: 'Another audio language',
  quality: 'Quality',
  videoQuality: 'Video quality',
  qualityHint:
    'The most picture a video plays at. Larger videos are converted down when the server can.',
  subtitles: 'Subtitles',
  subtitlesOff: 'Off',
  subtitlesOffHint: 'No subtitles unless you turn them on while watching.',
  subtitlesOn: 'On',
  subtitlesOnHint: 'Shown on every video that has them.',
  subtitleLanguage: 'Subtitle language',
  subtitleLanguageAny: 'Any language',
  look: 'Subtitle look',
  size: 'Text size',
  colour: 'Text colour',
  sample: 'Aa',
  preview: 'Subtitle preview',
  previewLine: 'This is how your subtitles will look.',
  // Two settings as one value, as a closed row says them.
  both: ({ first, second }: BothProps) => `${first} \u00b7 ${second}`,
  later: 'Not now',
  save: 'Save',
  saved: 'Saved. You can change these any time in Settings.',
  kept: 'Nothing changed. You can set these any time in Settings.',
} as const

// Each quality in the few letters a segment has room for; its full name is what is read aloud.
export const QUALITY_SEGMENTS = {
  ...VIDEO_QUALITY_NAMES,
  [VIDEO_QUALITIES.highest]: 'Best',
} as const satisfies Record<VideoQuality, string>

// Each subtitle size as a segment shows it, read aloud by its `CAPTION_SIZE_NAMES`.
export const SIZE_SEGMENTS = {
  [CAPTION_SIZES.small]: 'S',
  [CAPTION_SIZES.medium]: 'M',
  [CAPTION_SIZES.large]: 'L',
  [CAPTION_SIZES.largest]: 'XL',
} as const satisfies Record<CaptionSize, string>
