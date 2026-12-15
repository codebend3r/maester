import '@/pageBase'
import '@/styles/landing.scss'
import '@/styles/installNote.scss'

import { wireCopyButtons } from '@/copyCommand'
import { showLandingDownload } from '@/landingDownload'
import { CATALOGS, PATHS } from '@/releases'

wireCopyButtons()
await showLandingDownload({ catalogs: [CATALOGS.desktop], versionsPath: PATHS.versions })
