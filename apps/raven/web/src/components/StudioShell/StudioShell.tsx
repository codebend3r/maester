import { useLocation } from 'react-router-dom'
import { FollowServer } from '@/components/AppShell/FollowServer'
import { usePageTitle } from '@/components/AppShell/usePageTitle'
import { ShellOutlet } from '@/components/ShellOutlet/ShellOutlet'
import { useScrollReset } from '@/lib/useScrollReset'

/**
 * The frame of a studio's page, over the same player as Raven's own: none of the menus, so the
 * studio has the whole screen, and what keeps every shell's pages in step with the server and
 * scrolled where they were left. `data-full-screen` gives back the room of a phone's tab bar.
 */
export const StudioShell = () => {
  const { key } = useLocation()
  usePageTitle()
  useScrollReset()
  return (
    <main data-full-screen>
      <FollowServer />
      <ShellOutlet pageKey={key} />
    </main>
  )
}
