import { PAGE_ORIGIN } from '@raven/core'
import { pageGuards } from '@shared/desktop'

// What keeps Raven's window on its page, `http://localhost:47484`.
export const PAGE_GUARDS = pageGuards({ pageOrigin: PAGE_ORIGIN })
