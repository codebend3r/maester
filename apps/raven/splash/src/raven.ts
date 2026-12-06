import '@/pageBase'
import '@/styles/landing.scss'
import '@/styles/installNote.scss'

import { showLandingDownload } from '@/landingDownload'
import { CATALOGS, PATHS } from '@/releases'

await showLandingDownload({ catalogs: [CATALOGS.desktop], versionsPath: PATHS.versions })
