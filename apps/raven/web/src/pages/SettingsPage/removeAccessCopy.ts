/** What the dialog Remove access opens says: its question, its choices, and each choice named for its account. */
export const REMOVE_ACCESS_COPY = {
  title: (email: string) => `Remove access for ${email}?`,
  hint: 'Remove access takes the account off this raven. Suspend keeps it: they can still sign in, but see only a notice to email you until you restore their access.',
  remove: 'Remove access',
  removeFor: (email: string) => `Yes, remove access for ${email}`,
  suspend: 'Suspend',
  suspendFor: (email: string) => `Suspend ${email}`,
  cancelFor: (email: string) => `Cancel removing ${email}`,
} as const
