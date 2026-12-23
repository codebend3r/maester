import { useMediaQuery } from '@/lib/useMediaQuery'

/**
 * Under this width the side menu is down to its icons whatever the toggle
 * says. The stylesheet lays the menu out by the same `max-width: 64rem`, so
 * the two always agree.
 */
export const MEDIUM_SCREEN = '(max-width: 64rem)'

// Whether the screen is too narrow for the open side menu, following it as the window resizes.
export const useIsMediumScreen = (): boolean => useMediaQuery(MEDIUM_SCREEN)
