import {
  CAPTION_COLOURS,
  CAPTION_SIZES,
  type CaptionColour,
  type CaptionSize,
  DATE_FORMATS,
  DATE_FORMAT_LABELS,
  DIRECT_PLAYS,
  type DateFormat,
  EQ_PRESET_NAMES,
  HW_ACCELS,
  LEVELLING_MODES,
  type LevellingMode,
  MAX_HEIGHTS,
  type MaxHeight,
  QUALITIES,
  THEME_MODES,
  TITLE_DISPLAYS,
  TRANSCODINGS,
  type ThemeMode,
  VIDEO_QUALITIES,
  VISUALIZERS,
  VISUALIZER_COPY,
  type VideoQuality,
  type Visualizer,
} from '@raven/core'
import { CAPTION_COLOUR_NAMES, CAPTION_SIZE_NAMES, VIDEO_QUALITY_NAMES } from '@/playback/copy'
import { MUSIC_QUALITIES, type MusicQuality } from '@/stores/playerPrefs'

// The sizes a conversion may be held to, the smallest first, as every picker lists them.
export const HEIGHT_CHOICES: readonly MaxHeight[] = Object.values(MAX_HEIGHTS).toSorted(
  (first, second) => first - second,
)

// Every value a setting takes, with its name and the sentence its picker says under it.
export type SettingChoices<V extends string | number> = Record<V, { label: string; hint: string }>

// What a quality under the highest means for a file larger than it.
const heldTo = (quality: VideoQuality) => ({
  label: VIDEO_QUALITY_NAMES[quality],
  hint: `Anything larger is converted to ${VIDEO_QUALITY_NAMES[quality]} when the server can.`,
})

// The equalizer's presets, and Custom, which it is once a band is moved by hand.
export const EQ_CHOICE_NAMES = { ...EQ_PRESET_NAMES, custom: 'custom' } as const

/**
 * Each choice a setting offers, in the same words in every app's picker. A value added in
 * `@raven/core` cannot go unlabelled.
 */
export const SETTING_CHOICES = {
  themeMode: {
    [THEME_MODES.system]: {
      label: 'Match device',
      hint: 'One theme while your device is light, another while it is dark.',
    },
    [THEME_MODES.single]: {
      label: 'One theme',
      hint: 'The same theme, whether your device is light or dark.',
    },
  } as const satisfies SettingChoices<ThemeMode>,
  dateFormat: {
    [DATE_FORMATS.monthFirst]: {
      label: DATE_FORMAT_LABELS[DATE_FORMATS.monthFirst],
      hint: 'The month before the day.',
    },
    [DATE_FORMATS.dayFirst]: {
      label: DATE_FORMAT_LABELS[DATE_FORMATS.dayFirst],
      hint: 'The day before the month.',
    },
  } as const satisfies SettingChoices<DateFormat>,
  videoQuality: {
    [VIDEO_QUALITIES.highest]: {
      label: VIDEO_QUALITY_NAMES[VIDEO_QUALITIES.highest],
      hint: 'Every video plays at the best quality it has.',
    },
    [VIDEO_QUALITIES.p2160]: heldTo(VIDEO_QUALITIES.p2160),
    [VIDEO_QUALITIES.p1440]: heldTo(VIDEO_QUALITIES.p1440),
    [VIDEO_QUALITIES.p1080]: heldTo(VIDEO_QUALITIES.p1080),
    [VIDEO_QUALITIES.p720]: heldTo(VIDEO_QUALITIES.p720),
    [VIDEO_QUALITIES.p480]: heldTo(VIDEO_QUALITIES.p480),
  } as const satisfies SettingChoices<VideoQuality>,
  captionSize: {
    [CAPTION_SIZES.small]: { label: CAPTION_SIZE_NAMES.small, hint: 'For a screen close to you.' },
    [CAPTION_SIZES.medium]: {
      label: CAPTION_SIZE_NAMES.medium,
      hint: 'The size subtitles start at.',
    },
    [CAPTION_SIZES.large]: {
      label: CAPTION_SIZE_NAMES.large,
      hint: 'Easier to read from the sofa.',
    },
    [CAPTION_SIZES.largest]: {
      label: CAPTION_SIZE_NAMES.largest,
      hint: 'For a screen across the room.',
    },
  } as const satisfies SettingChoices<CaptionSize>,
  captionColour: {
    [CAPTION_COLOURS.white]: {
      label: CAPTION_COLOUR_NAMES.white,
      hint: 'The colour subtitles start in.',
    },
    [CAPTION_COLOURS.yellow]: {
      label: CAPTION_COLOUR_NAMES.yellow,
      hint: 'Stands apart from white text in the picture.',
    },
    [CAPTION_COLOURS.cyan]: {
      label: CAPTION_COLOUR_NAMES.cyan,
      hint: 'Stays clear on warm scenes.',
    },
    [CAPTION_COLOURS.green]: {
      label: CAPTION_COLOUR_NAMES.green,
      hint: 'Easy on the eyes in the dark.',
    },
  } as const satisfies SettingChoices<CaptionColour>,
  musicQuality: {
    [MUSIC_QUALITIES.original]: {
      label: 'Original',
      hint: 'The file as it is, lossless where it was ripped so.',
    },
    [MUSIC_QUALITIES.low]: {
      label: `${MUSIC_QUALITIES.low} kbps`,
      hint: 'The smallest, for a slow or metered network.',
    },
    [MUSIC_QUALITIES.standard]: {
      label: `${MUSIC_QUALITIES.standard} kbps`,
      hint: 'Few ears tell it from the file.',
    },
    [MUSIC_QUALITIES.high]: {
      label: `${MUSIC_QUALITIES.high} kbps`,
      hint: 'The best a converted track sounds.',
    },
  } as const satisfies SettingChoices<MusicQuality>,
  levelling: {
    [LEVELLING_MODES.off]: {
      label: 'Off',
      hint: 'Every track plays as loud as it was mastered.',
    },
    [LEVELLING_MODES.track]: {
      label: 'Track',
      hint: 'Brings every track to one loudness, for a shuffle.',
    },
    [LEVELLING_MODES.album]: {
      label: 'Album',
      hint: 'Keeps an album at one loudness, its quiet songs quiet.',
    },
  } as const satisfies SettingChoices<LevellingMode>,
  equalizer: {
    [EQ_PRESET_NAMES.flat]: { label: 'Flat', hint: 'Every band as it was recorded.' },
    [EQ_PRESET_NAMES.bassBoost]: { label: 'Bass boost', hint: 'Lifts the lows.' },
    [EQ_PRESET_NAMES.trebleBoost]: { label: 'Treble boost', hint: 'Lifts the highs.' },
    [EQ_PRESET_NAMES.vocal]: { label: 'Vocal', hint: 'Brings voices forward.' },
    [EQ_PRESET_NAMES.loudness]: {
      label: 'Loudness',
      hint: 'Lifts the lows and the highs, for listening quietly.',
    },
    [EQ_CHOICE_NAMES.custom]: { label: 'Custom', hint: 'The bands as you set them.' },
  } as const satisfies SettingChoices<(typeof EQ_CHOICE_NAMES)[keyof typeof EQ_CHOICE_NAMES]>,
  visualizer: {
    [VISUALIZERS.rounded]: {
      label: VISUALIZER_COPY.labels[VISUALIZERS.rounded],
      hint: '16 rounded bars.',
    },
    [VISUALIZERS.mirrored]: {
      label: VISUALIZER_COPY.labels[VISUALIZERS.mirrored],
      hint: '28 thin bars, mirrored about a centre line.',
    },
    [VISUALIZERS.led]: {
      label: VISUALIZER_COPY.labels[VISUALIZERS.led],
      hint: '12 columns of lit blocks, green to amber to red.',
    },
    [VISUALIZERS.peakHold]: {
      label: VISUALIZER_COPY.labels[VISUALIZERS.peakHold],
      hint: '14 bars, each under a cap that marks its last high point.',
    },
    [VISUALIZERS.skyline]: {
      label: VISUALIZER_COPY.labels[VISUALIZERS.skyline],
      hint: '45 columns with no gaps, as one silhouette.',
    },
  } as const satisfies SettingChoices<Visualizer>,
  directPlay: {
    [DIRECT_PLAYS.auto]: {
      label: 'When it can play',
      hint: 'The file is sent as it is to a device that plays it, and converted for one that cannot.',
    },
    [DIRECT_PLAYS.force]: {
      label: 'Always',
      hint: 'The file is sent whatever the check says; a device that cannot decode it plays nothing.',
    },
  },
  transcoding: {
    [TRANSCODINGS.on]: {
      label: 'Remux and transcode',
      hint: 'Video is repackaged, and re-encoded when a device cannot decode it.',
    },
    [TRANSCODINGS.remuxOnly]: {
      label: 'Remux only',
      hint: 'Video is never re-encoded, which is easy on the server.',
    },
    [TRANSCODINGS.off]: {
      label: 'Off',
      hint: 'Only files a device plays as they are play.',
    },
  },
  maxHeight: {
    [MAX_HEIGHTS.uhd]: { label: '4K', hint: 'Converted video keeps the full frame.' },
    [MAX_HEIGHTS.fullHd]: { label: '1080p', hint: 'A 4K file is scaled down to 1080p.' },
    [MAX_HEIGHTS.hd]: { label: '720p', hint: 'For a slow network or a small screen.' },
  } as const satisfies SettingChoices<MaxHeight>,
  quality: {
    [QUALITIES.low]: { label: 'Low', hint: 'The smallest stream, fine on a phone.' },
    [QUALITIES.medium]: { label: 'Medium', hint: 'A good picture at a moderate size.' },
    [QUALITIES.high]: { label: 'High', hint: 'Near the source, and needs a fast network.' },
  },
  hwAccel: {
    [HW_ACCELS.auto]: {
      label: 'Auto',
      hint: 'The graphics chip this server has, else the processor.',
    },
    [HW_ACCELS.none]: { label: 'CPU only', hint: 'The processor, whatever else the server has.' },
    [HW_ACCELS.vaapi]: { label: 'VAAPI', hint: 'An Intel or AMD graphics chip on Linux.' },
    [HW_ACCELS.videotoolbox]: { label: 'VideoToolbox', hint: 'The media engine in a Mac.' },
  },
  titles: {
    [TITLE_DISPLAYS.logo]: {
      label: 'Logo',
      hint: 'The title as its own art where TMDB has some, else in words.',
    },
    [TITLE_DISPLAYS.text]: { label: 'Text', hint: 'Every title spelled out in type.' },
  },
} as const
