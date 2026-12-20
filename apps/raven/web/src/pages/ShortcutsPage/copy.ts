export const SHORTCUTS_COPY = {
  sideMenu: 'Collapse or expand the side menu, on a screen wide enough for it',
  pinned: (place: number) => `Open pinned library ${place} in the side menu`,
  title: 'Shortcuts',
  intro: 'Keys that work while a video plays, and around raven. Press',
  introKey: '?',
  introEnd: 'in the player for the same list.',
  whilePlaying: 'While a video plays',
  aroundRaven: 'Around raven',
} as const
