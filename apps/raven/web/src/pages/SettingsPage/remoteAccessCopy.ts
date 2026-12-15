import { REMOTE_ACCESS_SHARED_COPY } from '@raven/ui/headless'

type StreamsHintProps = { quality: string; streams: number }

type CheckedAtProps = { at: string }

// The words of Admin's Remote Access section, modelled on Plex's settings of that name.
export const REMOTE_ACCESS_COPY = {
  ...REMOTE_ACCESS_SHARED_COPY,
  help: 'How raven is reached from outside your home network: a port your router forwards to the NAS, a hostname with a trusted certificate, and how much of your upload a remote viewer may take.',
  route: 'How raven is reached',
  internet: 'Internet',
  enable: 'Enable remote access',
  enableHint: 'Offers the public address below to every app away from home.',
  hostname: 'Public hostname',
  hostnameHint:
    'The name your certificate is for, such as your Synology DDNS name. A name, never an IP address: the address may change.',
  publicPort: 'Manually specify public port',
  publicPortHint: 'The port your router forwards from the internet.',
  privatePort: 'Private port',
  privatePortHint:
    "The port on the NAS the router forwards to: the reverse proxy rule's. Blank when it is the same as the public port.",
  privatePortPlaceholder: 'Same as public',
  uploadMbps: 'Internet upload speed (Mbps)',
  uploadHint:
    'A remote stream may use all of it, as with Plex. Players away from home transcode a file over this or the limit below.',
  remoteLimit: 'Limit remote stream bitrate',
  remoteLimitHint:
    'Viewers away from home play a file over this size as a transcode at it; one under it plays as it is.',
  streamsHint: ({ quality, streams }: StreamsHintProps) =>
    `Remote transcodes are held to ${quality}; your upload carries ${streams} at once.`,
  apply: 'Apply',
  checkAgain: 'Check again',
  checking: 'Checking from outside your network',
  checkedAt: ({ at }: CheckedAtProps) => `Checked ${at}.`,
  notForwarded:
    "raven can not see the addresses of viewers away from home, so it can not tell them apart or from home. Add an X-Forwarded-For header to the reverse proxy rule, and name the proxy's address in RAVEN_TRUSTED_PROXIES.",
} as const
