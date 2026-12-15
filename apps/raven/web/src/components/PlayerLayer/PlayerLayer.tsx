import { AudioHost } from '@raven/ui'
import type { ComponentType } from 'react'
import { Outlet } from 'react-router-dom'
import { NowPlayingBar, useIsBarShown } from '@/components/NowPlayingBar/NowPlayingBar'
import { Welcome } from '@/components/WelcomeDialog/WelcomeDialog'
import { DesktopAudioHost } from '@/desktop/audio/DesktopAudioHost'
import { api } from '@/lib/api'
import { type AppHostKind, APP_HOSTS, useAppHost } from '@/stores/appHost'
import styles from '@/components/PlayerLayer/PlayerLayer.module.scss'

type AudioHostProps = Parameters<typeof AudioHost>[0]

// Where the music plays: Raven's own engine, or the browser's.
const AUDIO_HOSTS = {
  [APP_HOSTS.desktop]: DesktopAudioHost,
  [APP_HOSTS.browser]: AudioHost,
} as const satisfies Record<AppHostKind, ComponentType<AudioHostProps>>

/**
 * Music under both shells, Raven's and the music mode's: the engine once,
 * and the now-playing bar along the foot of the screen while a track
 * plays; in Raven, the strip the window is dragged by. The shell is the outlet, so going from one mode to the other
 * swaps the shell and leaves the engine, and what it plays, where it is.
 */
export const PlayerLayer = () => {
  const host = useAppHost()
  const isBarShown = useIsBarShown()
  const Audio = AUDIO_HOSTS[host.kind]
  return (
    <div className={isBarShown ? `${styles.layer} ${styles.withBar}` : styles.layer}>
      {/* The window has no title bar of its own: this strip is what it is dragged by. */}
      {host.shouldDrawDragStrip && <div className={styles.titlebar} aria-hidden="true" />}
      <div className={styles.shell}>
        <Outlet />
      </div>
      <div className={styles.player}>
        <Audio api={api} />
        <NowPlayingBar />
      </div>
      <Welcome />
    </div>
  )
}
