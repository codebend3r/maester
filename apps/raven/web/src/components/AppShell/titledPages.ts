import { NAV_PLACES } from '@/components/AppShell/navPlaces'
import { APP_PATHS } from '@/lib/appPaths'
import type { TitledPage } from '@/lib/pageTitles'

// Every section the frame links to but home, which is the site itself.
export const TITLED_PAGES: TitledPage[] = Object.values(NAV_PLACES)
  .filter(({ to }) => to !== APP_PATHS.home)
  .map(({ to, label }) => ({ path: to, name: label }))
