import { DESKTOP_REQUESTS, KEYS, formatBytes } from '@raven/core'
import { BUTTON_TONES, Button } from '@raven/ui'
import { SETTING_ROWS, SETTING_SCOPES } from '@raven/ui/headless'
import {
  type ComponentType,
  type KeyboardEvent,
  type RefObject,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react'
import { RowBlock, RowProblem } from '@/components/SettingRows/RowNotes'
import { SettingGroup } from '@/components/SettingRows/SettingGroup'
import { ROW_FOLDS, SettingRow } from '@/components/SettingRows/SettingRow'
import { SwitchRow } from '@/components/SettingRows/SwitchRow'
import { handled } from '@/lib/handled'
import { useChangeDownloads, useDownloads, useSpace } from '@/downloads/downloadsApi'
import { DOWNLOADS_SECTION_COPY } from '@/downloads/copy'
import { useComputerName } from '@/stores/desktop'
import { useDownloadsHost } from '@/stores/downloadsHost'
import styles from '@/downloads/DownloadsSection.module.scss'
import { COMMON_COPY } from '@/lib/copy'

const ROWS = SETTING_ROWS.storage

// Whether the section asks before deleting every download, or offers to.
const ASK_STATES = { idle: 'idle', asking: 'asking' } as const

type AskState = (typeof ASK_STATES)[keyof typeof ASK_STATES]

type ButtonRef = RefObject<HTMLButtonElement | null>

type DeleteAllViewProps = {
  question: string
  questionId: string
  isDeleting: boolean
  hasDownloads: boolean
  // The room the downloads take, once it is read.
  used: number | null
  askButton: ButtonRef
  cancelButton: ButtonRef
  onDeleteAll: () => void
  onAsk: () => void
  onBack: () => void
  onBackKey: (event: KeyboardEvent) => void
}

const DeleteAllQuestion = ({
  question,
  questionId,
  isDeleting,
  cancelButton,
  onDeleteAll,
  onBack,
  onBackKey,
}: DeleteAllViewProps) => (
  <SettingRow label={<span id={questionId}>{question}</span>} fold={ROW_FOLDS.control}>
    {/* aria-disabled, not disabled: disabling the focused button would drop focus to the page. */}
    <Button
      tone={BUTTON_TONES.danger}
      aria-describedby={questionId}
      aria-disabled={isDeleting}
      onClick={onDeleteAll}
      onKeyDown={onBackKey}
    >
      {ROWS.deleteAllShort}
    </Button>
    <Button ref={cancelButton} onClick={onBack} onKeyDown={onBackKey}>
      {COMMON_COPY.cancel}
    </Button>
  </SettingRow>
)

const DeleteAllRow = ({ used, hasDownloads, askButton, onAsk }: DeleteAllViewProps) => (
  <SettingRow
    label={ROWS.deleteAll}
    hint={hasDownloads ? ROWS.deleteAllFrees(formatBytes(used ?? 0)) : ROWS.nothing}
  >
    <Button
      ref={askButton}
      tone={BUTTON_TONES.danger}
      aria-label={ROWS.deleteAll}
      disabled={!hasDownloads}
      onClick={onAsk}
    >
      {ROWS.deleteAllShort}
    </Button>
  </SettingRow>
)

const DELETE_ALL_VIEWS = {
  [ASK_STATES.idle]: DeleteAllRow,
  [ASK_STATES.asking]: DeleteAllQuestion,
} as const satisfies Record<AskState, ComponentType<DeleteAllViewProps>>

type UsageProps = { used: number; free: number; where: string }

// The room downloads take and what is left, over the bar that measures one against the other.
const Usage = ({ used, free, where }: UsageProps) => (
  <RowBlock>
    <p className={styles.usage}>
      <span className={styles.used}>{ROWS.used(formatBytes(used))}</span>
      <span className={styles.free}>
        {ROWS.free(formatBytes(free))} {where}
      </span>
    </p>
    <meter
      className={styles.bar}
      min={0}
      max={used + free}
      value={used}
      aria-label={ROWS.used(formatBytes(used))}
    />
  </RowBlock>
)

// The room downloads take, what a new one starts with, where they are, and deleting them all.
export const DownloadsSection = () => {
  const host = useDownloadsHost()
  const downloads = useDownloads()
  const space = useSpace()
  const computer = useComputerName()
  const change = useChangeDownloads()
  const askButton = useRef<HTMLButtonElement>(null)
  const showButton = useRef<HTMLButtonElement>(null)
  const cancelButton = useRef<HTMLButtonElement>(null)
  const wasAsking = useRef(false)
  const questionId = useId()
  const [isAsking, setIsAsking] = useState(false)
  const [isDeleting, setIsDeleting] = useState(false)
  const isDeletingNow = useRef(false)

  const data = downloads.data ?? null
  const hasDownloads = (data?.downloads.length ?? 0) > 0
  const used = space.data?.used ?? null

  /**
   * Focus follows the swap: into the question, then back to the button that asked, or beside it
   * once nothing is left to delete.
   */
  useEffect(() => {
    const was = wasAsking.current
    wasAsking.current = isAsking
    if (isAsking) return cancelButton.current?.focus()
    if (!was) return
    const asker = askButton.current
    if (asker !== null && !asker.disabled) return asker.focus()
    showButton.current?.focus()
  }, [isAsking])

  const deleteAll = async () => {
    if (isDeletingNow.current) return
    isDeletingNow.current = true
    setIsDeleting(true)
    await change({ type: DESKTOP_REQUESTS.deleteAllDownloads })
    isDeletingNow.current = false
    setIsDeleting(false)
    setIsAsking(false)
  }

  const backOnEscape = (event: KeyboardEvent) => {
    if (event.key !== KEYS.escape) return
    event.preventDefault()
    setIsAsking(false)
  }

  const question =
    used === null
      ? DOWNLOADS_SECTION_COPY.deleteAllQuestion
      : DOWNLOADS_SECTION_COPY.deleteAllFreeing(used)
  const DeleteAllView = DELETE_ALL_VIEWS[isAsking ? ASK_STATES.asking : ASK_STATES.idle]

  return (
    <SettingGroup
      heading={ROWS.heading}
      scope={SETTING_SCOPES.device}
      scopeName={DOWNLOADS_SECTION_COPY.scope[host.kind](computer)}
    >
      {space.data !== undefined && (
        <Usage {...space.data} where={DOWNLOADS_SECTION_COPY.where[host.kind](computer)} />
      )}
      {data !== null && host.canAutoDelete && (
        <SwitchRow
          label={COMMON_COPY.deleteOnceWatched}
          hint={DOWNLOADS_SECTION_COPY.deleteOnceWatchedHint}
          isOn={data.shouldAutoDelete}
          onChange={(shouldAutoDelete) =>
            handled(change({ type: DESKTOP_REQUESTS.setDownloadDefaults, shouldAutoDelete }))
          }
        />
      )}
      {host.canShowFolder && (
        <SettingRow label={DOWNLOADS_SECTION_COPY.folder}>
          <Button
            ref={showButton}
            onClick={() => handled(change({ type: DESKTOP_REQUESTS.showDownloadsFolder }))}
          >
            {DOWNLOADS_SECTION_COPY.showInFinder}
          </Button>
        </SettingRow>
      )}
      <DeleteAllView
        question={question}
        questionId={questionId}
        isDeleting={isDeleting}
        hasDownloads={hasDownloads}
        used={used}
        askButton={askButton}
        cancelButton={cancelButton}
        onDeleteAll={() => handled(deleteAll())}
        onAsk={() => setIsAsking(true)}
        onBack={() => setIsAsking(false)}
        onBackKey={backOnEscape}
      />
      {downloads.isError && <RowProblem>{downloads.error.message}</RowProblem>}
    </SettingGroup>
  )
}
