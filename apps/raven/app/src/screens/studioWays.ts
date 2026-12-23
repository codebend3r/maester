import { APP_SCREENS } from '@/routes'

// A route of the navigator's stack, as far as the ways off a studio's page read it.
type StackRoute = { name: string }

const STUDIO_SCREENS: ReadonlySet<string> = new Set([APP_SCREENS.studios, APP_SCREENS.studio])

/**
 * How many pages of the studios stand on top of the stack, the one open among them: what Close
 * takes off to reach the page the studios were opened from. Null when nothing is under them, as
 * for a studio opened by a link.
 */
export const studiosOnTop = (routes: readonly StackRoute[]): number | null => {
  const under = routes.findLastIndex(({ name }) => !STUDIO_SCREENS.has(name))
  return under === -1 ? null : routes.length - 1 - under
}
