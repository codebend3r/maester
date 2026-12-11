import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'
import { TITLED_PAGES } from '@/components/AppShell/titledPages'
import { pageNameAt, titleOf } from '@/lib/pageTitles'

// Names the section on show in the tab's title, so a tab, a bookmark and the history each say where they lead.
export const usePageTitle = (): void => {
  const { pathname } = useLocation()
  const title = titleOf(pageNameAt({ pathname, pages: TITLED_PAGES }))
  useEffect(() => {
    document.title = title
  }, [title])
}
