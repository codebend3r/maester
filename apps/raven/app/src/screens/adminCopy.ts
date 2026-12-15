import {
  ADMIN_SHARED_COPY,
  LIBRARY_ACTIONS_SHARED_COPY,
  REMOTE_ACCESS_SHARED_COPY,
  SERVER_SETTINGS_COPY,
  USERS_ACTION_COPY,
} from '@raven/ui/headless'

type RunningProps = { library: string; work: string }

type TabLabelProps = { status: string; count: number }

type NamedProps = { label: string; library: string }

const albumWordOf = (count: number): string => (count === 1 ? 'album' : 'albums')

// The words of the owner's settings, the web's Admin page's own.
export const ADMIN_COPY = {
  ...ADMIN_SHARED_COPY,
  ...SERVER_SETTINGS_COPY,
  ...USERS_ACTION_COPY,
  help: 'How the server works for every viewer. Only the owner sees these.',
  cancel: 'Cancel',
  saveFailed: 'Could not save: ',
  reading: 'Reading the settings',
  detectMarkersHint:
    "Listens to each season in the background for the intro and end theme its episodes share, and looks for each film's credits crawl, so players offer Skip intro and count down to what is next from the credits.",
  scansHint:
    'Shows scans running across every library. Cancelling stops only the work running now; scans can be started again from each library on the Libraries page.',
  noScans: 'No scan is running.',
  running: ({ library, work }: RunningProps) => `${library}: ${work}`,
  users: 'Users',
  usersHint: 'Who may use this raven. Each new account waits here until you approve it.',
  accounts: 'Accounts',
  owner: 'Owner',
  changeFailed: 'Could not change access: ',
  removeAsk: (email: string) => `Remove access for ${email}?`,
  removeHint:
    'Remove access takes the account off this raven. Suspend keeps it: they can still sign in, but see only a notice to email you until you restore their access.',
  suspend: 'Suspend',
  resetSent: (email: string) =>
    `A link to choose a new password is on its way to ${email}. It opens Raven in a browser.`,
  tabLabel: ({ status, count }: TabLabelProps) => `${status} (${count})`,
} as const

// Remote Access's words, the web's where the app shows the same thing, to read only.
export const REMOTE_ACCESS_COPY = {
  ...REMOTE_ACCESS_SHARED_COPY,
  help: 'How raven is reached from outside your home network. Change it in raven on the web or the desktop.',
  remoteLimit: 'Remote stream limit',
  checkedAt: (at: string) => `Checked ${at}.`,
} as const

// A library's long actions, the web's library actions' words.
export const LIBRARY_ACTIONS_COPY = {
  ...LIBRARY_ACTIONS_SHARED_COPY,
  named: ({ label, library }: NamedProps) => `${label} ${library}`,
  noAlbumsMerged: 'No duplicate albums found.',
  albumsMerged: (count: number) => `Merged ${count} duplicate ${albumWordOf(count)}.`,
} as const
