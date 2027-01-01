import { SETTING_ROWS } from '@raven/ui/headless'

const { users: USERS } = SETTING_ROWS

// What the dialog Remove access opens says: its question, its choices, and each choice named for its account.
export const REMOVE_ACCESS_COPY = {
  title: USERS.removeAsk,
  hint: USERS.removeHint,
  // What the other choice does, where the account can be suspended instead.
  suspendHint:
    'Suspend keeps the account: they can still sign in, but see only a notice to email you until you restore their access.',
  remove: 'Remove access',
  removeFor: (email: string) => `Yes, remove access for ${email}`,
  suspend: USERS.suspend,
  suspendFor: (email: string) => `Suspend ${email}`,
  cancelFor: (email: string) => `Cancel removing ${email}`,
} as const
