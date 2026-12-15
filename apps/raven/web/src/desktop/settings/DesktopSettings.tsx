import { DownloadsSection } from '@/downloads/DownloadsSection'
import { ThisComputerSection } from '@/desktop/settings/ThisComputerSection'
import { UpdatesSection } from '@/desktop/settings/UpdatesSection'

// Raven's own settings, which Settings shows only inside the app.
export const DesktopSettings = () => (
  <>
    <DownloadsSection />
    <ThisComputerSection />
    <UpdatesSection />
  </>
)
