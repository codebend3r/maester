import type { ReactNode } from 'react'
import { AccountMenu } from '@/components/AccountMenu/AccountMenu'
import { BrowseBar } from '@/components/AppShell/BrowseBar'
import { StreamingPill } from '@/components/StreamingPill/StreamingPill'
import { ThemePicker } from '@/components/ThemePicker/ThemePicker'
import { useServerReach } from '@/stores/serverReach'

type ShellBarProps = {
  // The bar's and its corner's classes, which each shell lays out its own way.
  className: string
  cornerClassName: string
  hasMusic: boolean
  // What the bar holds under its places while the server answers: Raven's search.
  search?: ReactNode
}

/**
 * The bar over a shell's page: the row of browsing places, the search where the shell has one,
 * and in its corner who is streaming, for whoever may manage while someone is, then the theme and
 * account buttons. While the server is out of reach it keeps only the theme button, since the
 * rest needs the server.
 */
export const ShellBar = ({ className, cornerClassName, hasMusic, search }: ShellBarProps) => {
  const isOffline = useServerReach((state) => state.isOffline)
  return (
    <div className={className}>
      {!isOffline && <BrowseBar hasMusic={hasMusic} />}
      {!isOffline && search}
      <div className={cornerClassName}>
        <StreamingPill />
        <ThemePicker />
        {!isOffline && <AccountMenu />}
      </div>
    </div>
  )
}
