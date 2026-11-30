import '@/pageBase'
import '@/styles/landing.scss'
import '@/styles/devBuilds.scss'

import { showLandingDownload } from '@/landingDownload'
import { CATALOGS, PATHS } from '@/releases'

await showLandingDownload({ catalogs: [CATALOGS.wrenDesktop], versionsPath: PATHS.devBuilds })
