import '@/pageBase'
import '@/styles/landing.scss'

import { showLandingDownload } from '@/landingDownload'
import { CATALOGS, PATHS } from '@/releases'

await showLandingDownload({ catalogs: [CATALOGS.desktop], versionsPath: PATHS.versions })
