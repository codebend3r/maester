import { useQuery } from '@tanstack/react-query'
import { Button } from '@raven/ui'
import { type PinList, pinStandingOf, pinsCustomQuery, usePinList } from '@raven/ui/headless'
import { type AccountKeeping, useAccountKeeping } from '@/lib/accountData'
import { ACCESS_KINDS, useAccessState } from '@/lib/accessState'
import { type PinnedLibrary, usePinnedLibraries } from '@/lib/pins'
import { PINS_COPY } from '@/pages/SettingsPage/pinsCopy'
import { Section } from '@/pages/SettingsPage/Section'
import settings from '@/pages/SettingsPage/SettingsPage.module.scss'
import styles from '@/pages/SettingsPage/PinsSection.module.scss'
import { Alert, ALERT_TONES } from '@/components/Alert/Alert'

type PinRowProps = {
  pinned: PinnedLibrary
  above: PinnedLibrary | undefined
  below: PinnedLibrary | undefined
  list: PinList
}

// One pin: its name and server, and Move up, Move down and Unpin.
const PinRow = ({ pinned: { pin, library, serverNote }, above, below, list }: PinRowProps) => {
  const { name } = library
  return (
    <li className={styles.pin}>
      <span className={styles.facts}>
        <span className={styles.name}>{name}</span>
        {serverNote !== undefined && <span className={styles.server}>{serverNote}</span>}
      </span>
      <span className={styles.actions}>
        <Button
          icon="up"
          aria-label={PINS_COPY.moveUp(name)}
          title={PINS_COPY.moveUp(name)}
          disabled={above === undefined}
          onClick={() => above !== undefined && list.move({ pin, past: above.pin })}
        />
        <Button
          icon="down"
          aria-label={PINS_COPY.moveDown(name)}
          title={PINS_COPY.moveDown(name)}
          disabled={below === undefined}
          onClick={() => below !== undefined && list.move({ pin, past: below.pin })}
        />
        <Button
          icon="close"
          aria-label={PINS_COPY.unpinName(name)}
          title={PINS_COPY.unpinName(name)}
          onClick={() => list.unpin(pin)}
        />
      </span>
    </li>
  )
}

type PinListEditorProps = { keeping: AccountKeeping; isOwner: boolean }

const PinListEditor = ({ keeping, isOwner }: PinListEditorProps) => {
  const pinned = usePinnedLibraries()
  const isCustom = !!useQuery(pinsCustomQuery(keeping)).data
  const list = usePinList({
    ...keeping,
    setPins: (pins) => keeping.client.setPins({ pins }),
    resetPins: () => keeping.client.resetPins(),
  })
  return (
    <>
      <p className={settings.hint}>{pinStandingOf({ isOwner, isCustom })}</p>
      {pinned.length === 0 && <p className={settings.hint}>{PINS_COPY.none}</p>}
      {pinned.length > 0 && (
        <ol className={styles.pins} aria-label={PINS_COPY.list}>
          {pinned.map((entry, index) => (
            <PinRow
              key={entry.key}
              pinned={entry}
              above={pinned[index - 1]}
              below={pinned[index + 1]}
              list={list}
            />
          ))}
        </ol>
      )}
      {!isOwner && isCustom && (
        <Button
          icon="reset"
          className={styles.reset}
          disabled={list.isResetting}
          onClick={list.reset}
        >
          {list.isResetting ? PINS_COPY.resetting : PINS_COPY.reset}
        </Button>
      )}
      {list.failure !== null && (
        <Alert tone={ALERT_TONES.error}>{PINS_COPY.failed(list.failure.message)}</Alert>
      )}
    </>
  )
}

/**
 * The account's pinned libraries in their order, to move, unpin, or put back to the owner's
 * default. Only an approved, signed-in account keeps pins, so the section shows only to one.
 */
export const PinsSection = () => {
  const keeping = useAccountKeeping()
  const access = useAccessState()
  const isApproved = access.kind === ACCESS_KINDS.approved
  const isOwner = isApproved && access.account.isOwner
  return (
    keeping !== null &&
    isApproved && (
      <Section icon="pin" title={PINS_COPY.heading} help={PINS_COPY.help}>
        <PinListEditor keeping={keeping} isOwner={isOwner} />
      </Section>
    )
  )
}
