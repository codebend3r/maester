import { useEffect } from 'react'

import { useOpeningFocus } from '@/layouts/focus'
import { requestTVFocus } from '@/layouts/tvFocus'

type UseOpeningTabProps = {
  // The open page's tab, once drawn.
  tab: unknown
  isEmpty: boolean
}

/**
 * Starts the remote on the open page's tab where the page has nothing else to start on: the tab
 * pressed to open it went with the page before.
 */
export const useOpeningTab = ({ tab, isEmpty }: UseOpeningTabProps): void => {
  const { isOpening } = useOpeningFocus()
  const isAsked = isOpening && isEmpty && tab !== null
  useEffect(() => {
    if (isAsked) requestTVFocus(tab)
  }, [isAsked, tab])
}
