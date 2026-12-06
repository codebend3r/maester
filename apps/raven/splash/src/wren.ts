import '@/pageBase'
import '@/styles/themes.scss'
import '@/styles/installNote.scss'
import '@/styles/wren.scss'

import { showLandingDownload } from '@/landingDownload'
import { CATALOGS, PATHS } from '@/releases'

await showLandingDownload({ catalogs: [CATALOGS.wrenDesktop], versionsPath: PATHS.devBuilds })
