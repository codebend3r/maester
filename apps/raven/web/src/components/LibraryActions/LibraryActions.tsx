import { type Library, LIBRARY_KINDS, matchTypeFor } from '@raven/core'
import { type ReactNode, useState } from 'react'
import { AdminOnly } from '@/components/AdminOnly/AdminOnly'
import {
  BUTTON_TONES,
  Button,
  ButtonLink,
  type ButtonTone,
  type IconName,
  useToasts,
} from '@raven/ui'
import { useRatingsRefreshDone } from '@/components/LibraryActions/useRatingsRefreshDone'
import { LIBRARY_DIALOG_MODES, LibraryDialog } from '@/components/LibraryDialog/LibraryDialog'
import styles from '@/components/LibraryActions/LibraryActions.module.scss'
import { Alert, type AlertTone } from '@/components/Alert/Alert'
import { LIBRARY_ACTIONS_COPY } from '@/components/LibraryActions/copy'
import { Spinner } from '@/components/Spinner/Spinner'
import { api } from '@/lib/api'
import { useServerLibraryActions } from '@raven/ui/headless'
import { useCanMatch } from '@/lib/useCanMatch'
import { COMMON_COPY } from '@/lib/copy'
import { libraryHistoryPath } from '@/lib/appPaths'

/**
 * Quick scan, Full scan, Update ratings and Match again for a library, each
 * of the first three with the Cancel that stops it. The caller holds them, as
 * their errors show on its page below the tabs and in its row below the
 * scan's status. A queued markers scan, a merge and a rematch of covers
 * each say so in a toast.
 */
export const useLibraryActions = (library: Library) => {
  const showToast = useToasts((state) => state.show)
  const actions = useServerLibraryActions({
    api,
    library,
    onMarkersQueued: () => showToast(LIBRARY_ACTIONS_COPY.markersQueued),
    onAlbumsMerged: (merged) => showToast(LIBRARY_ACTIONS_COPY.albumsMerged(merged)),
    onCoversRematching: (albums) => showToast(LIBRARY_ACTIONS_COPY.coversRematching(albums)),
  })
  useRatingsRefreshDone(library)
  return actions
}

type LibraryActionErrorsProps = {
  actions: ReturnType<typeof useLibraryActions>
  tone?: AlertTone
  className: string
}

/**
 * Why a scan, Update ratings, a cancel or Match again was refused, one line
 * each, for the caller to place where its errors show.
 */
export const LibraryActionErrors = ({
  actions: {
    quickScan,
    cancelQuickScan,
    fullScan,
    cancelFullScan,
    scanMarkers,
    updateRatings,
    cancelRatings,
    rematch,
    mergeAlbums,
    rematchCovers,
  },
  tone,
  className,
}: LibraryActionErrorsProps) =>
  [
    { verb: LIBRARY_ACTIONS_COPY.verbs.quickScan, failure: quickScan.error },
    { verb: LIBRARY_ACTIONS_COPY.verbs.cancelQuickScan, failure: cancelQuickScan.error },
    { verb: LIBRARY_ACTIONS_COPY.verbs.fullScan, failure: fullScan.error },
    { verb: LIBRARY_ACTIONS_COPY.verbs.cancelFullScan, failure: cancelFullScan.error },
    { verb: LIBRARY_ACTIONS_COPY.verbs.updateRatings, failure: updateRatings.error },
    { verb: LIBRARY_ACTIONS_COPY.verbs.cancelRatings, failure: cancelRatings.error },
    { verb: LIBRARY_ACTIONS_COPY.verbs.rematch, failure: rematch.error },
    { verb: LIBRARY_ACTIONS_COPY.verbs.scanMarkers, failure: scanMarkers.error },
    { verb: LIBRARY_ACTIONS_COPY.verbs.mergeAlbums, failure: mergeAlbums.error },
    { verb: LIBRARY_ACTIONS_COPY.verbs.rematchCovers, failure: rematchCovers.error },
  ].map(
    ({ verb, failure }) =>
      failure && (
        <Alert key={verb} tone={tone} className={className}>
          {LIBRARY_ACTIONS_COPY.couldNot({ verb, message: failure.message })}
        </Alert>
      ),
  )

// How the buttons are laid out: packed in rows, or one to a line down a rail or a menu.
export const LIBRARY_ACTION_LAYOUTS = { rows: 'rows', list: 'list' } as const

type LibraryActionLayout = (typeof LIBRARY_ACTION_LAYOUTS)[keyof typeof LIBRARY_ACTION_LAYOUTS]

// What a layout gives each run of buttons, and the tone of each button in it.
type ActionLook = { run: string | undefined; tone: ButtonTone }

const ACTION_LOOKS = {
  [LIBRARY_ACTION_LAYOUTS.rows]: { run: styles.row, tone: BUTTON_TONES.quiet },
  [LIBRARY_ACTION_LAYOUTS.list]: { run: styles.list, tone: BUTTON_TONES.ghost },
} as const satisfies Record<LibraryActionLayout, ActionLook>

type OneOffActionProps = {
  tone: ButtonTone
  label: string
  icon: IconName
  whose: ReactNode
  title: string
  isPending: boolean
  onRun: () => void
}

// One of a music library's one-off actions: a button that runs it, a spinner beside its name until the server answers.
const OneOffAction = ({ tone, label, icon, whose, title, isPending, onRun }: OneOffActionProps) => (
  <Button tone={tone} icon={icon} disabled={isPending} title={title} onClick={onRun}>
    {isPending && <Spinner />}
    {label}
    {whose}
  </Button>
)

type LongActionProps = {
  tone: ButtonTone
  label: string
  // What the button wears until it runs, when the spinner takes its place.
  icon: IconName
  whose: ReactNode
  title: string
  cancelTitle: string
  isRunning: boolean
  isDisabled: boolean
  isCancelling: boolean
  onStart: () => void
  onCancel: () => void
}

/**
 * One of a library's long actions: a button that starts it, and, while it
 * runs, shows a spinner and becomes the button that cancels it, in the same
 * place, so there is never a second button to look for. Its name says which
 * it is, and names its library to a screen reader.
 */
const LongAction = ({
  tone,
  label,
  icon,
  whose,
  title,
  cancelTitle,
  isRunning,
  isDisabled,
  isCancelling,
  onStart,
  onCancel,
}: LongActionProps) => (
  <Button
    tone={tone}
    icon={isRunning ? undefined : icon}
    disabled={isRunning ? isCancelling : isDisabled}
    title={isRunning ? cancelTitle : title}
    onClick={isRunning ? onCancel : onStart}
  >
    {isRunning && <Spinner />}
    {isRunning ? LIBRARY_ACTIONS_COPY.cancel(label) : label}
    {whose}
  </Button>
)

type MatchAgainTitleProps = {
  matchType: string
  canMatch: boolean
  unmatched: number
}

// What Match again says on hover: what it does, or why it cannot now.
const matchAgainTitle = ({ matchType, canMatch, unmatched }: MatchAgainTitleProps): string => {
  if (!canMatch) return LIBRARY_ACTIONS_COPY.tmdbDown
  if (unmatched === 0) return LIBRARY_ACTIONS_COPY.nothingToMatch(matchType)
  return LIBRARY_ACTIONS_COPY.matchAgainTitle(matchType)
}

type LibraryActionsProps = {
  library: Library
  isShut: boolean
  // What goes last in it: the library page's Lock.
  trail?: ReactNode
  actions: ReturnType<typeof useLibraryActions>
  // Rows on a library's card; a list down its page's rail and in its Manage menu.
  layout?: LibraryActionLayout
}

/**
 * A library's history, and Quick scan, Full scan, Update ratings, Match again and Edit with the
 * admin lock off, down its page's rail and on its card on the Libraries page,
 * as words alone. Each names its library to a screen reader, as the list has
 * the same buttons on every card.
 */
export const LibraryActions = ({
  library,
  isShut,
  trail,
  layout = LIBRARY_ACTION_LAYOUTS.rows,
  actions: {
    quickScan,
    cancelQuickScan,
    fullScan,
    cancelFullScan,
    updateRatings,
    cancelRatings,
    rematch,
    scanMarkers,
    mergeAlbums,
    rematchCovers,
    isQuickScanning,
    isFullScanning,
    isUpdatingRatings,
    isBusy,
  },
}: LibraryActionsProps) => {
  const [isEditing, setEditing] = useState(false)
  const matchType = matchTypeFor(library.settings.kind)
  // Files only leave pending while TMDB answers, so Match again waits on it.
  const canMatch = useCanMatch({ isEnabled: matchType != null })
  const whose = <span className="visually-hidden"> {library.name}</span>
  // Merging albums and rematching covers are a music library's alone.
  const isMusic = library.settings.kind === LIBRARY_KINDS.music
  const look = ACTION_LOOKS[layout]

  return (
    <>
      <div className={look.run}>
        <ButtonLink
          tone={look.tone}
          icon="history"
          to={libraryHistoryPath(library.id)}
          title={LIBRARY_ACTIONS_COPY.historyTitle}
        >
          {COMMON_COPY.history}
          {whose}
        </ButtonLink>
        <AdminOnly>
          {matchType && (
            <Button
              tone={look.tone}
              icon="search"
              disabled={!canMatch || library.unmatchedCount === 0 || rematch.isPending}
              title={matchAgainTitle({ matchType, canMatch, unmatched: library.unmatchedCount })}
              onClick={() => rematch.mutate()}
            >
              {LIBRARY_ACTIONS_COPY.matchAgain}
              {whose}
            </Button>
          )}
          <Button
            tone={look.tone}
            icon="edit"
            title={LIBRARY_ACTIONS_COPY.editTitle}
            disabled={isShut}
            onClick={() => setEditing(true)}
          >
            {LIBRARY_ACTIONS_COPY.edit}
            {whose}
          </Button>
          {isEditing && (
            <LibraryDialog
              mode={{ kind: LIBRARY_DIALOG_MODES.edit, library }}
              onClose={() => setEditing(false)}
            />
          )}
        </AdminOnly>
        {trail}
      </div>
      <AdminOnly>
        <div className={look.run}>
          <LongAction
            tone={look.tone}
            label={LIBRARY_ACTIONS_COPY.quickScan}
            icon="forward"
            whose={whose}
            title={LIBRARY_ACTIONS_COPY.quickScanTitle}
            cancelTitle={LIBRARY_ACTIONS_COPY.cancelQuickScanTitle}
            isRunning={isQuickScanning}
            isDisabled={isBusy}
            isCancelling={cancelQuickScan.isPending}
            onStart={() => quickScan.mutate()}
            onCancel={() => cancelQuickScan.mutate()}
          />
          <LongAction
            tone={look.tone}
            label={LIBRARY_ACTIONS_COPY.fullScan}
            icon="rescan"
            whose={whose}
            title={LIBRARY_ACTIONS_COPY.fullScanTitle}
            cancelTitle={LIBRARY_ACTIONS_COPY.cancelFullScanTitle}
            isRunning={isFullScanning}
            isDisabled={isBusy}
            isCancelling={cancelFullScan.isPending}
            onStart={() => fullScan.mutate()}
            onCancel={() => cancelFullScan.mutate()}
          />
          {matchType && (
            <Button
              tone={look.tone}
              icon="skipNext"
              disabled={isBusy}
              onClick={() => scanMarkers.mutate()}
            >
              {LIBRARY_ACTIONS_COPY.scanMarkers}
              {whose}
            </Button>
          )}
          {isMusic && (
            <>
              <OneOffAction
                tone={look.tone}
                label={LIBRARY_ACTIONS_COPY.mergeAlbums}
                icon="shuffle"
                whose={whose}
                title={LIBRARY_ACTIONS_COPY.mergeAlbumsTitle}
                isPending={mergeAlbums.isPending}
                onRun={() => mergeAlbums.mutate()}
              />
              <OneOffAction
                tone={look.tone}
                label={LIBRARY_ACTIONS_COPY.rematchCovers}
                icon="image"
                whose={whose}
                title={LIBRARY_ACTIONS_COPY.rematchCoversTitle}
                isPending={rematchCovers.isPending}
                onRun={() => rematchCovers.mutate()}
              />
            </>
          )}
          <LongAction
            tone={look.tone}
            label={LIBRARY_ACTIONS_COPY.updateRatings}
            icon="gauge"
            whose={whose}
            title={LIBRARY_ACTIONS_COPY.updateRatingsTitle}
            cancelTitle={LIBRARY_ACTIONS_COPY.cancelRatingsTitle}
            isRunning={isUpdatingRatings}
            isDisabled={isBusy}
            isCancelling={cancelRatings.isPending}
            onStart={() => updateRatings.mutate()}
            onCancel={() => cancelRatings.mutate()}
          />
        </div>
      </AdminOnly>
    </>
  )
}
