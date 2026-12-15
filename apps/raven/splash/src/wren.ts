import '@/pageBase'
import '@/styles/themes.scss'
import '@/styles/installNote.scss'
import '@/styles/wren.scss'

import { wireCopyButtons } from '@/copyCommand'
import { showLandingDownload } from '@/landingDownload'
import { CATALOGS, PATHS } from '@/releases'

wireCopyButtons()
await showLandingDownload({ catalogs: [CATALOGS.wrenDesktop], versionsPath: PATHS.devBuilds })
