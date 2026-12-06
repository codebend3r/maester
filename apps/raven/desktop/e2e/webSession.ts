import { makeClips, makeMusicClip, makeTrackClip } from '@/e2e/clips'
import { type FixtureServer, startWebFixture } from '@/e2e/fixtureServer'
import {
  closeApp,
  freshUserData,
  type Launched,
  launchApp,
  removeDir,
  serverEnv,
  signIn,
} from '@/e2e/harness'

type WebSessionProps = {
  // Whether the server keeps what is watched: spots, favourites and watched marks.
  isViewingKept?: boolean
  // Whether the server holds a music library, with one album of one track.
  hasMusic?: boolean
}

/**
 * Raven signed in to a fixture server for a describe's tests, which run in order in the one
 * window: `start` in `beforeAll`, `stop` in `afterAll`.
 */
export type WebSession = {
  server: () => FixtureServer
  running: () => Launched
  // Launches Raven on a profile of its own against a new server and signs the fixture's account in.
  start: () => Promise<void>
  // Quits Raven and launches it again on the same profile and server, as a person reopening it does.
  relaunch: () => Promise<void>
  // Quits Raven, closes the server and removes every folder the session made.
  stop: () => Promise<void>
}

export const webSession = ({
  isViewingKept = false,
  hasMusic = false,
}: WebSessionProps = {}): WebSession => {
  let userData = ''
  let folders: readonly string[] = []
  let started: FixtureServer | null = null
  let launched: Launched | null = null

  const server = (): FixtureServer => {
    if (started === null) throw new Error('The fixture server is not running.')
    return started
  }

  const running = (): Launched => {
    if (launched === null) throw new Error('Raven is not running.')
    return launched
  }

  const launch = async (): Promise<void> => {
    launched = await launchApp({ userData, env: serverEnv({ origin: server().origin }) })
  }

  const quit = async (): Promise<void> => {
    const open = launched
    launched = null
    if (open !== null) await closeApp({ app: open.app })
  }

  return {
    server,
    running,
    start: async () => {
      userData = await freshUserData()
      const [clips, track, music] = await Promise.all([
        makeClips(),
        makeTrackClip(),
        hasMusic ? makeMusicClip() : null,
      ])
      folders = [clips.folder, track.folder, ...(music === null ? [] : [music.folder])]
      started = await startWebFixture({
        clips: {
          first: clips.first,
          second: clips.second,
          tracks: track.path,
          ...(music === null ? {} : { music: music.path }),
        },
        isViewingKept,
      })
      await launch()
      await signIn({ page: running().page })
    },
    relaunch: async () => {
      await quit()
      await launch()
    },
    stop: async () => {
      await quit().finally(async () => {
        await Promise.all([
          started === null ? undefined : started.close(),
          userData === '' ? undefined : removeDir(userData),
          ...folders.map((folder) => removeDir(folder)),
        ])
      })
    },
  }
}
