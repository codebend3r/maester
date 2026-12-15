import { WREN_PAGE_ORIGIN } from '@raven/wren'
import { pageGuards } from '@shared/desktop'

// What keeps Wren's window on its page, `http://localhost:47485`.
export const PAGE_GUARDS = pageGuards({ pageOrigin: WREN_PAGE_ORIGIN })
