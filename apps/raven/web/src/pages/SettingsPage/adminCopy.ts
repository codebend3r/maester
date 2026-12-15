import {
  DIRECT_PLAYS,
  HW_ACCELS,
  MAX_HEIGHTS,
  QUALITIES,
  TITLE_DISPLAYS,
  TRANSCODINGS,
} from '@raven/core'
import { ADMIN_CHOICE_LABELS, ADMIN_SHARED_COPY, ENCODER_NAMES } from '@raven/ui/headless'

export const ADMIN_COPY = {
  ...ADMIN_SHARED_COPY,
  tabs: {
    label: 'Admin',
    playback: 'Playback and display',
    server: 'Server',
    access: 'Access',
    users: 'Users',
  },
  hint: 'Shows scans running across every library. Cancelling stops only the work running now; scans can be started again from each library.',
  fullScan: 'Full scan',
  quickScan: 'Quick scan',
} as const

// The words of each of Admin's playback and display choices, and of each encoder it names.
export const ADMIN_CHOICES_COPY = {
  titles: {
    [TITLE_DISPLAYS.logo]: {
      label: ADMIN_CHOICE_LABELS.titles[TITLE_DISPLAYS.logo],
      hint: 'A movie’s or show’s page shows its title as TMDB’s logo art where it has one, else in words.',
    },
    [TITLE_DISPLAYS.text]: {
      label: ADMIN_CHOICE_LABELS.titles[TITLE_DISPLAYS.text],
      hint: 'Every movie’s and show’s page spells its title out in type.',
    },
  },

  directPlay: {
    [DIRECT_PLAYS.auto]: {
      label: ADMIN_CHOICE_LABELS.directPlay[DIRECT_PLAYS.auto],
      hint: 'The original file plays as it is when the browser takes it; otherwise the server converts it.',
    },
    [DIRECT_PLAYS.force]: {
      label: ADMIN_CHOICE_LABELS.directPlay[DIRECT_PLAYS.force],
      hint: 'The original file is always sent, whatever the check says, unless another audio track is picked and the server can remux for it. For a browser the check underrates; a file it cannot decode will not play.',
    },
  },

  transcoding: {
    [TRANSCODINGS.on]: {
      label: ADMIN_CHOICE_LABELS.transcoding[TRANSCODINGS.on],
      hint: 'Video is repackaged when the browser can decode it and re-encoded when it cannot.',
    },
    [TRANSCODINGS.remuxOnly]: {
      label: ADMIN_CHOICE_LABELS.transcoding[TRANSCODINGS.remuxOnly],
      hint: 'Video is never re-encoded; a file the browser cannot decode will not play. Easy on the CPU.',
    },
    [TRANSCODINGS.off]: {
      label: ADMIN_CHOICE_LABELS.transcoding[TRANSCODINGS.off],
      hint: 'Nothing is converted; only files the browser plays as they are play.',
    },
  },

  maxHeight: {
    [MAX_HEIGHTS.uhd]: {
      label: ADMIN_CHOICE_LABELS.maxHeight[MAX_HEIGHTS.uhd],
      hint: 'Transcodes keep the full frame.',
    },
    [MAX_HEIGHTS.fullHd]: {
      label: ADMIN_CHOICE_LABELS.maxHeight[MAX_HEIGHTS.fullHd],
      hint: 'A 4K file is scaled to 1080p; a smaller one is left alone.',
    },
    [MAX_HEIGHTS.hd]: {
      label: ADMIN_CHOICE_LABELS.maxHeight[MAX_HEIGHTS.hd],
      hint: 'For a slow network or a small screen.',
    },
  },

  quality: {
    [QUALITIES.low]: {
      label: ADMIN_CHOICE_LABELS.quality[QUALITIES.low],
      hint: 'Smallest stream; fine on a phone.',
    },
    [QUALITIES.medium]: {
      label: ADMIN_CHOICE_LABELS.quality[QUALITIES.medium],
      hint: 'A good picture at a moderate bitrate.',
    },
    [QUALITIES.high]: {
      label: ADMIN_CHOICE_LABELS.quality[QUALITIES.high],
      hint: 'Near the source; needs a fast network.',
    },
  },

  hwAccel: {
    [HW_ACCELS.auto]: {
      label: ADMIN_CHOICE_LABELS.hwAccel[HW_ACCELS.auto],
      hint: 'The GPU this machine has, after a test encode; else the CPU.',
    },
    [HW_ACCELS.none]: {
      label: ADMIN_CHOICE_LABELS.hwAccel[HW_ACCELS.none],
      hint: 'libx264 on the CPU, whatever the machine has.',
    },
    [HW_ACCELS.vaapi]: {
      label: ADMIN_CHOICE_LABELS.hwAccel[HW_ACCELS.vaapi],
      hint: 'An Intel or AMD GPU on Linux, through its render node.',
    },
    [HW_ACCELS.videotoolbox]: {
      label: ADMIN_CHOICE_LABELS.hwAccel[HW_ACCELS.videotoolbox],
      hint: 'The media engine in a Mac.',
    },
  },

  encoders: ENCODER_NAMES,
} as const
