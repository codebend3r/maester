export const SOUND_OUTPUT_COPY = {
  heading: 'Sound output',
  scope: (computer: string) => `This ${computer}`,
  output: 'Output',
  profiles: {
    pcm: {
      label: 'Speakers or TV',
      hint: 'Decoded here, up to 7.1, for whatever is plugged in.',
    },
    passthrough: {
      label: 'Receiver',
      hint: 'Dolby Digital and DTS go to the receiver to decode.',
    },
    headphones: {
      label: 'Headphones',
      hint: 'Mixed down to stereo, or spatial on AirPods.',
    },
  },
  formatHint: 'Sent to the receiver as it is.',
  passthroughNote: 'TrueHD, DTS-HD MA and E-AC3 play as PCM.',
  volumeOnReceiver: 'Volume is set on your receiver.',
  noFormats: 'No format is on, so all sound plays as PCM.',
  spatial: 'Spatial audio',
  spatialHint: 'For AirPods that support it.',
  device: 'Device',
  systemDefault: 'System default',
  noDeviceList: 'The list of devices is unavailable.',
  saved: 'Saved. It applies to the video you play next.',
  unsaved: 'Raven could not save the sound output. Try again.',
  engineNotRunning: "Raven's video engine is not running, so the sound settings wait until it is.",
} as const

export const UPDATES_COPY = {
  unreadable: 'Raven could not read its update settings.',
  unchanged: 'Raven could not change its update check. Try again.',
  unchecked: 'Raven could not check for updates. Try again.',
  unopened: 'Raven could not open the release page. Try again.',
  checkDaily: 'Check for updates daily',
  checkDailyHint: 'Asks GitHub for the newest release, and sends nothing else.',
  notChecked: 'Not checked yet.',
  lastChecked: (at: string) => `Last checked ${at}.`,
  updates: 'Updates',
  updatesHint: 'Raven never installs one by itself.',
  checkNow: 'Check now',
  whatsNew: "See what's new",
} as const
