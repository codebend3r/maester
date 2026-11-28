import { DEVICE_LINK_PATH } from '@raven/core'

/**
 * The route only Wren on phones and tablets has, beside the shared ones (`WREN_ROUTES`): where
 * it approves the code a TV shows, at the path Wren on the web and raven web approve it at.
 * Wren on TV is what signs in, so it has none.
 */
export const LINK_ROUTE = { path: DEVICE_LINK_PATH, screen: 'link' } as const
