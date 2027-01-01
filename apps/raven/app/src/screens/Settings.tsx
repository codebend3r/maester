import {
  KeyedView,
  SETTINGS_GROUPS,
  SETTINGS_SECTIONS,
  type SettingsSectionId,
  type ViewOf,
  type ViewsOf,
  isSettingsSection,
  settingsGroupsOf,
} from '@raven/ui/headless'
import { useLocalSearchParams, useRouter } from 'expo-router'
import type { ComponentType } from 'react'

import { useOwnerId } from '@/account/useOwnerId'
import { SettingsLayout, canDownload } from '@/layouts'
import type { SettingsSectionProps } from '@/layouts/settingsKit'
import { useGoBack } from '@/layouts/useGoBack'
import { type AppQueries, useAppQueries } from '@/queries/useAppQueries'
import { APP_ROUTE_PARAMS, settingsHrefOf } from '@/routes'
import { AboutSection, AboutValue } from '@/screens/settings/AboutSection'
import { AccountSection } from '@/screens/settings/AccountSection'
import { AppearanceSection, AppearanceValue } from '@/screens/settings/AppearanceSection'
import { AudioSection, AudioValue } from '@/screens/settings/AudioSection'
import { DownloadsSection, DownloadsValue } from '@/screens/settings/DownloadsSection'
import { LibrarySection, LibraryValue } from '@/screens/settings/LibrarySection'
import { PlaybackSection, PlaybackValue } from '@/screens/settings/PlaybackSection'
import { RemoteAccessSection, RemoteAccessValue } from '@/screens/settings/RemoteAccessSection'
import { RequestsSection, RequestsValue } from '@/screens/settings/RequestsSection'
import { ServersSection, ServersValue } from '@/screens/settings/ServersSection'
import { StreamingSection, StreamingValue } from '@/screens/settings/StreamingSection'
import { SubtitlesSection, SubtitlesValue } from '@/screens/settings/SubtitlesSection'
import { UsersSection, UsersValue } from '@/screens/settings/UsersSection'
import { useProfileFace } from '@/screens/settings/useProfileFace'

type SectionView = {
  Rows: ComponentType
  // What the section is set to, as the phone's list says it; a component, since each reads its own store.
  Value: ComponentType
}

// The account says who it is on its own card, and no one is signed in where it is a plain row.
const NoValue = () => null

// Every section's settings, and what each says for itself in the phone's list.
const SECTION_VIEWS = {
  [SETTINGS_SECTIONS.account]: { Rows: AccountSection, Value: NoValue },
  [SETTINGS_SECTIONS.appearance]: { Rows: AppearanceSection, Value: AppearanceValue },
  [SETTINGS_SECTIONS.playback]: { Rows: PlaybackSection, Value: PlaybackValue },
  [SETTINGS_SECTIONS.subtitles]: { Rows: SubtitlesSection, Value: SubtitlesValue },
  [SETTINGS_SECTIONS.audio]: { Rows: AudioSection, Value: AudioValue },
  [SETTINGS_SECTIONS.downloads]: { Rows: DownloadsSection, Value: DownloadsValue },
  [SETTINGS_SECTIONS.servers]: { Rows: ServersSection, Value: ServersValue },
  [SETTINGS_SECTIONS.requests]: { Rows: RequestsSection, Value: RequestsValue },
  [SETTINGS_SECTIONS.about]: { Rows: AboutSection, Value: AboutValue },
  [SETTINGS_SECTIONS.streaming]: { Rows: StreamingSection, Value: StreamingValue },
  [SETTINGS_SECTIONS.library]: { Rows: LibrarySection, Value: LibraryValue },
  [SETTINGS_SECTIONS.remoteAccess]: { Rows: RemoteAccessSection, Value: RemoteAccessValue },
  [SETTINGS_SECTIONS.users]: { Rows: UsersSection, Value: UsersValue },
} as const satisfies Record<SettingsSectionId, SectionView>

const Section = ({ section }: SettingsSectionProps) => {
  const { Rows } = SECTION_VIEWS[section]
  return <Rows />
}

const Value = ({ section }: SettingsSectionProps) => {
  const { Value: Words } = SECTION_VIEWS[section]
  return <Words />
}

// The sections only the server's owner has.
const OWNER_SECTIONS: ReadonlySet<SettingsSectionId> = new Set(
  settingsGroupsOf(() => true)
    .filter(({ group }) => group === SETTINGS_GROUPS.server)
    .flatMap(({ sections }) => sections),
)

// The sections a server gives: what it holds for the device, and what the account asked of it.
const SERVER_SECTIONS: ReadonlySet<SettingsSectionId> = new Set([
  SETTINGS_SECTIONS.downloads,
  SETTINGS_SECTIONS.requests,
])

type SettingsViewProps = { hasServer: boolean; isOwner: boolean }

const SettingsView = ({ hasServer, isOwner }: SettingsViewProps) => {
  const router = useRouter()
  const goBack = useGoBack()
  const named = useLocalSearchParams()[APP_ROUTE_PARAMS.section]
  const profile = useProfileFace({ isOwner })
  const groups = settingsGroupsOf((section) => {
    if (section === SETTINGS_SECTIONS.downloads && !canDownload) return false
    if (OWNER_SECTIONS.has(section)) return isOwner
    return hasServer || !SERVER_SECTIONS.has(section)
  })
  return (
    <SettingsLayout
      Section={Section}
      Value={Value}
      asked={isSettingsSection(named) ? named : null}
      groups={groups}
      onBack={goBack}
      onOpen={(section) => router.push(settingsHrefOf(section))}
      profile={profile}
    />
  )
}

type ServerSettingsProps = { session: AppQueries }

const ServerSettings = ({ session }: ServerSettingsProps) => (
  <SettingsView hasServer isOwner={useOwnerId(session) !== null} />
)

const DeviceSettings = () => <SettingsView hasServer={false} isOwner={false} />

// Whether Settings has a server to read, which gives it the server's sections.
const SETTINGS_SOURCES = { device: 'device', server: 'server' } as const

type SettingsSourceProps = {
  [SETTINGS_SOURCES.device]: Record<string, never>
  [SETTINGS_SOURCES.server]: ServerSettingsProps
}

const SETTINGS_VIEWS = {
  [SETTINGS_SOURCES.device]: DeviceSettings,
  [SETTINGS_SOURCES.server]: ServerSettings,
} as const satisfies ViewsOf<SettingsSourceProps>

const settingsViewOf = (session: AppQueries | null): ViewOf<SettingsSourceProps> =>
  session === null
    ? { key: SETTINGS_SOURCES.device, props: {} }
    : { key: SETTINGS_SOURCES.server, props: { session } }

/**
 * `/settings`, and `/settings/[section]` for one section of it: the viewer's own sections, then
 * the server's for its approved owner alone, in the order every Raven lists them.
 */
export const Settings = () => (
  <KeyedView<SettingsSourceProps> view={settingsViewOf(useAppQueries())} views={SETTINGS_VIEWS} />
)
