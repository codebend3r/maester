import { DISPLAY_CHOICES } from '@raven/core'
import {
  SETTING_CHOICES,
  SETTING_ROWS,
  SETTING_SCOPES,
  useServerActiveWork,
  useServerSettingsSaves,
} from '@raven/ui/headless'

import {
  SettingsAction,
  SettingsChoice,
  SettingsFact,
  SettingsGroup,
  SettingsNotice,
  SettingsToggle,
} from '@/layouts'
import { SETTINGS_COPY } from '@/screens/settings/copy'
import { optionsFrom } from '@/screens/settings/options'
import { type OwnerProps, type SessionProps, forOwner } from '@/screens/settings/sectionViews'

const { titles: TITLES, scans: SCANS } = SETTING_ROWS

const TITLE_OPTIONS = optionsFrom({
  values: DISPLAY_CHOICES.titles,
  words: SETTING_CHOICES.titles,
})

// How a title's page names it, and whether episodes are listened to for their intros and credits.
const TitlesGroup = ({ session: { api, queries } }: SessionProps) => {
  const { playback, display, save, saveDisplay } = useServerSettingsSaves({ api, queries })
  const error = display.error ?? playback.error
  const failure = save.failure ?? saveDisplay.failure
  return (
    <SettingsGroup heading={TITLES.heading} scope={SETTING_SCOPES.everyone}>
      {(display.isPending || playback.isPending) && <SettingsNotice text={SETTINGS_COPY.reading} />}
      {display.data !== undefined && (
        <SettingsChoice
          hint={TITLES.displayHint}
          label={TITLES.display}
          onChoose={(titles) => saveDisplay.mutate({ titles })}
          options={TITLE_OPTIONS}
          value={display.data.titles}
        />
      )}
      {playback.data !== undefined && (
        <SettingsToggle
          hint={TITLES.markersHint}
          isOn={playback.data.settings.detectMarkers}
          label={TITLES.markers}
          onToggle={(isOn) => save.mutate({ detectMarkers: isOn })}
        />
      )}
      {error !== null && <SettingsNotice isAlert text={error.message} />}
      {failure !== null && (
        <SettingsNotice isAlert text={SETTINGS_COPY.saveFailed(failure.message)} />
      )}
    </SettingsGroup>
  )
}

// What runs across every library, read again every two seconds while open, and the one press that stops it all.
const ScansGroup = ({ session: { api, queries } }: SessionProps) => {
  const { state, running, cancel, error } = useServerActiveWork({
    api,
    librariesQuery: queries.librariesQuery,
  })
  const isIdle = running.length === 0
  return (
    <SettingsGroup heading={SCANS.heading} note={SCANS.note} scope={SETTING_SCOPES.everyone}>
      {state.isPending && <SettingsNotice text={SETTINGS_COPY.scans.reading} />}
      {running.map(({ library, kind }) => (
        <SettingsFact
          key={`${library.id}-${kind}`}
          label={library.name}
          value={SCANS.working[kind]}
        />
      ))}
      {state.data !== undefined && (
        <SettingsAction
          button={{
            text: SCANS.cancelAll,
            isDisabled: cancel.isPending || isIdle,
            onPress: () => cancel.mutate(),
          }}
          hint={isIdle ? SCANS.none : null}
          label={SCANS.running}
        />
      )}
      {error !== null && <SettingsNotice isAlert text={error.message} />}
    </SettingsGroup>
  )
}

// What the server does with its libraries, for everyone. Each library's own scans are on its card on the Libraries page.
export const LibrarySection = forOwner(({ session }: OwnerProps) => (
  <>
    <TitlesGroup session={session} />
    <ScansGroup session={session} />
  </>
))

// How many scans run; nothing while none does.
export const LibraryValue = forOwner(({ session: { api, queries } }: OwnerProps) => {
  const { running } = useServerActiveWork({ api, librariesQuery: queries.librariesQuery })
  return running.length > 0 && SCANS.countRunning(running.length)
})
