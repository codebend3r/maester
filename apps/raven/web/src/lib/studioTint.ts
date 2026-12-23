import type { Studio } from '@raven/core'

const TINT_PROPERTY = '--studio-tint'

/**
 * Gives an element its studio's own colour as `--studio-tint`, which its styles draw its ground
 * from. A studio with none leaves it to the stylesheet's stand-in.
 */
export const wearTint =
  (tint: Studio['tint']) =>
  (element: HTMLElement | null): void => {
    if (tint === null) element?.style.removeProperty(TINT_PROPERTY)
    else element?.style.setProperty(TINT_PROPERTY, tint)
  }
